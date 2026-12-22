import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import * as webpush from 'web-push';
import type { Express, Request, Response } from 'express';
import {
  computeSubscriptionId,
  normalizeVapidKey,
  normalizeVapidSubject,
  parsePushState,
  sanitizePushPayload,
  sanitizePushSubscription,
  serializePushState,
  type PushNotificationPayload,
  type StoredPushJob,
  type StoredPushSubscription,
} from '../src/utils/push.ts';

const MAX_SUBSCRIPTIONS_PER_USER = 8;
const MAX_JOBS_PER_USER = 40;
const DISPATCH_INTERVAL_MS = 30_000;

function readFirebaseApiKey(): string {
  if (process.env.FIREBASE_WEB_API_KEY?.trim()) {
    return process.env.FIREBASE_WEB_API_KEY.trim();
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

async function verifyFirebaseIdToken(idToken: string): Promise<string | null> {
  const apiKey = readFirebaseApiKey();
  if (!apiKey || !idToken || idToken.length > 4096) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { users?: Array<{ localId?: string }> };
    const uid = data.users?.[0]?.localId;
    return typeof uid === 'string' && uid.length > 0 ? uid : null;
  } catch {
    return null;
  }
}

function safeTimingEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function registerPushRoutes(app: Express) {
  const vapidPublicKey = normalizeVapidKey(process.env.VAPID_PUBLIC_KEY);
  const vapidPrivateKey = normalizeVapidKey(process.env.VAPID_PRIVATE_KEY);
  const vapidSubject = normalizeVapidSubject(process.env.VAPID_SUBJECT);
  const dispatchSecret = (process.env.PUSH_DISPATCH_SECRET || '').trim();
  const statePath = (process.env.PUSH_STATE_PATH || '').trim();

  type VapidConfigIssue = 'missing_both' | 'missing_public' | 'missing_private' | 'invalid_details' | null;
  let isConfigured = false;
  let configIssue: VapidConfigIssue = null;

  if (!vapidPublicKey && !vapidPrivateKey) {
    configIssue = 'missing_both';
    console.info(
      '[Web Push] VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY not configured yet. Local tray notifications remain active.'
    );
  } else if (!vapidPublicKey) {
    configIssue = 'missing_public';
    console.error('[Web Push] VAPID_PUBLIC_KEY is missing.');
  } else if (!vapidPrivateKey) {
    configIssue = 'missing_private';
    console.error('[Web Push] VAPID_PRIVATE_KEY is missing.');
  } else {
    try {
      webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
      isConfigured = true;
      configIssue = null;
    } catch (err) {
      configIssue = 'invalid_details';
      console.error('Invalid VAPID configuration:', err instanceof Error ? err.message : err);
    }
  }

  // Per-user device subscriptions and scheduled reminders
  const subscriptionsByUser = new Map<string, Map<string, StoredPushSubscription>>();
  const jobsByUser = new Map<string, Map<string, StoredPushJob>>();

  function loadPersistedState() {
    if (!statePath) return;
    try {
      if (!fs.existsSync(statePath)) return;
      const raw = fs.readFileSync(statePath, 'utf8');
      const restored = parsePushState(raw);
      for (const sub of restored.subscriptions) {
        let userSubs = subscriptionsByUser.get(sub.uid);
        if (!userSubs) {
          userSubs = new Map();
          subscriptionsByUser.set(sub.uid, userSubs);
        }
        userSubs.set(sub.id, sub);
      }
      for (const job of restored.jobs) {
        let userJobs = jobsByUser.get(job.uid);
        if (!userJobs) {
          userJobs = new Map();
          jobsByUser.set(job.uid, userJobs);
        }
        userJobs.set(job.id, job);
      }
    } catch (err) {
      console.error(
        '[Web Push] Could not load persisted state:',
        err instanceof Error ? err.message : err
      );
    }
  }

  function persistState() {
    if (!statePath) return;
    try {
      const allSubs: StoredPushSubscription[] = [];
      for (const userSubs of subscriptionsByUser.values()) {
        for (const sub of userSubs.values()) allSubs.push(sub);
      }
      const allJobs: StoredPushJob[] = [];
      for (const userJobs of jobsByUser.values()) {
        for (const job of userJobs.values()) allJobs.push(job);
      }
      const dir = path.dirname(statePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmpPath = `${statePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, serializePushState(allSubs, allJobs), {
        encoding: 'utf8',
        mode: 0o600,
      });
      fs.renameSync(tmpPath, statePath);
    } catch (err) {
      console.error(
        '[Web Push] Could not persist state:',
        err instanceof Error ? err.message : err
      );
    }
  }

  loadPersistedState();

  async function requireAuthUid(req: Request, res: Response): Promise<string | null> {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Inicia sesión para gestionar notificaciones.' });
      return null;
    }
    const uid = await verifyFirebaseIdToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Sesión inválida o expirada. Vuelve a abrir la app.' });
      return null;
    }
    return uid;
  }

  async function sendToUser(uid: string, rawPayload: PushNotificationPayload): Promise<{
    sent: number;
    removed: number;
    errors: number;
  }> {
    const userSubs = subscriptionsByUser.get(uid);
    if (!userSubs || userSubs.size === 0) {
      return { sent: 0, removed: 0, errors: 0 };
    }

    const payload = sanitizePushPayload(rawPayload);
    const serialized = JSON.stringify(payload);
    let sent = 0;
    let removed = 0;
    let errors = 0;

    for (const [subId, entry] of [...userSubs.entries()]) {
      try {
        await webpush.sendNotification(entry.subscription, serialized, {
          TTL: 60 * 60, // 1 hour
          urgency: 'high',
        });
        sent += 1;
      } catch (err) {
        const statusCode =
          err && typeof err === 'object' && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          userSubs.delete(subId);
          removed += 1;
        } else {
          errors += 1;
        }
      }
    }

    if (removed > 0) {
      persistState();
    }

    return { sent, removed, errors };
  }

  async function dispatchDueJobs(): Promise<number> {
    if (!isConfigured) return 0;
    const now = Date.now();
    let dispatchedCount = 0;
    let stateDirty = false;

    for (const [uid, userJobs] of jobsByUser.entries()) {
      for (const job of userJobs.values()) {
        if (!job.sent && job.triggerAtMs <= now) {
          // Only dispatch reminders that are not stale by more than 24 hours
          if (now - job.triggerAtMs <= 24 * 60 * 60 * 1000) {
            const result = await sendToUser(uid, {
              title: job.title,
              body: job.body,
              tag: job.id,
              url: job.url,
            });
            if (result.sent > 0) {
              dispatchedCount += result.sent;
            }
          }
          job.sent = true;
          stateDirty = true;
        }
      }
    }
    if (stateDirty) {
      persistState();
    }
    return dispatchedCount;
  }

  const timer = setInterval(() => {
    void dispatchDueJobs();
  }, DISPATCH_INTERVAL_MS);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  app.get('/api/push/public-key', (_req: Request, res: Response) => {
    res.json({
      configured: isConfigured,
      publicKey: isConfigured ? vapidPublicKey : null,
      persistent: Boolean(statePath),
      hasPublicKey: Boolean(vapidPublicKey),
      hasPrivateKey: Boolean(vapidPrivateKey),
      configIssue,
    });
  });

  app.post('/api/push/subscribe', async (req: Request, res: Response) => {
    const uid = await requireAuthUid(req, res);
    if (!uid) return;

    const cleanSub = sanitizePushSubscription((req.body as { subscription?: unknown })?.subscription);
    if (!cleanSub) {
      res.status(400).json({ error: 'Suscripción de notificaciones inválida.' });
      return;
    }

    let userSubs = subscriptionsByUser.get(uid);
    if (!userSubs) {
      userSubs = new Map();
      subscriptionsByUser.set(uid, userSubs);
    }

    const subId = computeSubscriptionId(cleanSub.endpoint);
    if (!userSubs.has(subId) && userSubs.size >= MAX_SUBSCRIPTIONS_PER_USER) {
      const oldestKey = [...userSubs.entries()].sort((a, b) => a[1].updatedAtMs - b[1].updatedAtMs)[0]?.[0];
      if (oldestKey) userSubs.delete(oldestKey);
    }

    userSubs.set(subId, {
      id: subId,
      uid,
      subscription: cleanSub,
      updatedAtMs: Date.now(),
    });
    persistState();

    res.json({ ok: true, id: subId, configured: isConfigured });
  });

  app.post('/api/push/unsubscribe', async (req: Request, res: Response) => {
    const uid = await requireAuthUid(req, res);
    if (!uid) return;

    const endpoint = (req.body as { endpoint?: unknown })?.endpoint;
    const userSubs = subscriptionsByUser.get(uid);
    if (userSubs && typeof endpoint === 'string' && endpoint.length > 0) {
      const subId = computeSubscriptionId(endpoint);
      userSubs.delete(subId);
      persistState();
    } else if (userSubs && userSubs.size > 0) {
      userSubs.clear();
      persistState();
    }

    res.json({ ok: true });
  });

  app.post('/api/push/schedule', async (req: Request, res: Response) => {
    const uid = await requireAuthUid(req, res);
    if (!uid) return;

    const rawReminders = (req.body as { reminders?: unknown })?.reminders;
    if (!Array.isArray(rawReminders)) {
      res.status(400).json({ error: 'Lista de recordatorios inválida.' });
      return;
    }

    let userJobs = jobsByUser.get(uid);
    if (!userJobs) {
      userJobs = new Map();
      jobsByUser.set(uid, userJobs);
    }

    const nextIds = new Set<string>();
    const now = Date.now();

    for (const item of rawReminders.slice(0, MAX_JOBS_PER_USER)) {
      if (!item || typeof item !== 'object') continue;
      const candidate = item as {
        id?: unknown;
        title?: unknown;
        body?: unknown;
        triggerAtIso?: unknown;
        url?: unknown;
        done?: unknown;
      };
      if (candidate.done === true) continue;
      if (typeof candidate.id !== 'string' || !candidate.id.trim()) continue;
      if (typeof candidate.triggerAtIso !== 'string') continue;

      const triggerAtMs = Date.parse(candidate.triggerAtIso);
      if (Number.isNaN(triggerAtMs) || triggerAtMs < now - 60_000) continue;

      const safeId = candidate.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
      nextIds.add(safeId);
      const existing = userJobs.get(safeId);
      const cleanPayload = sanitizePushPayload({
        title: typeof candidate.title === 'string' ? candidate.title : 'Recordatorio',
        body: typeof candidate.body === 'string' ? candidate.body : 'Revisa tus tareas pendientes.',
        tag: safeId,
        url: typeof candidate.url === 'string' ? candidate.url : '/?tab=alertas',
      });

      userJobs.set(safeId, {
        id: safeId,
        uid,
        title: cleanPayload.title,
        body: cleanPayload.body,
        url: cleanPayload.url || '/?tab=alertas',
        triggerAtMs,
        sent: existing && existing.triggerAtMs === triggerAtMs ? existing.sent : false,
      });
    }

    // Remove deleted/completed reminders from the server schedule
    for (const existingId of [...userJobs.keys()]) {
      if (!nextIds.has(existingId)) {
        userJobs.delete(existingId);
      }
    }
    persistState();

    res.json({ ok: true, scheduled: userJobs.size, configured: isConfigured });
  });

  app.post('/api/push/test', async (req: Request, res: Response) => {
    const uid = await requireAuthUid(req, res);
    if (!uid) return;

    if (!isConfigured) {
      res.status(503).json({
        error:
          'Falta configurar VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en Render para enviar notificaciones con la app cerrada.',
      });
      return;
    }

    const userSubs = subscriptionsByUser.get(uid);
    if (!userSubs || userSubs.size === 0) {
      res.status(400).json({
        error: 'Este dispositivo aún no está suscrito. Pulsa «Activar alertas» primero.',
      });
      return;
    }

    const body = req.body as {
      delaySeconds?: number;
      title?: string;
      body?: string;
      url?: string;
    };
    const delaySeconds = Math.max(0, Math.min(15, Number(body?.delaySeconds || 0)));
    const payload = sanitizePushPayload({
      title: body?.title || 'Hip-hop vamos a aprender',
      body: body?.body || 'Prueba real en segundo plano recibida en tu bandeja.',
      tag: `test_${Date.now()}`,
      url: body?.url || '/?tab=alertas',
    });

    if (delaySeconds > 0) {
      setTimeout(() => {
        void sendToUser(uid, payload);
      }, delaySeconds * 1000);
      res.json({ ok: true, scheduledInSeconds: delaySeconds });
      return;
    }

    const result = await sendToUser(uid, payload);
    if (result.sent === 0) {
      res.status(502).json({
        error:
          'No se pudo entregar la notificación push. Activa las alertas nuevamente en este celular.',
      });
      return;
    }
    res.json({ ok: true, sent: result.sent });
  });

  // Protected endpoint so a free external cron job can wake Render and dispatch due reminders
  app.post('/api/push/dispatch', async (req: Request, res: Response) => {
    if (!dispatchSecret) {
      res.status(503).json({ error: 'PUSH_DISPATCH_SECRET no está configurado.' });
      return;
    }
    const provided = getBearerToken(req);
    if (!provided || !safeTimingEquals(provided, dispatchSecret)) {
      res.status(401).json({ error: 'No autorizado.' });
      return;
    }
    const dispatched = await dispatchDueJobs();
    res.json({ ok: true, dispatched });
  });
}
