import { auth } from './firebase';
import {
  sanitizeNotificationUrl,
  urlBase64ToUint8Array,
} from '../utils/push';
import type { CustomReminder } from '../types';

type AndroidNotificationOptions = NotificationOptions & {
  vibrate?: number[];
  renotify?: boolean;
};

export type VapidConfigIssue =
  | 'missing_both'
  | 'missing_public'
  | 'missing_private'
  | 'invalid_details'
  | null;

export interface PushStatus {
  supported: boolean;
  swSupported: boolean;
  pushSupported: boolean;
  permission: NotificationPermission | 'unsupported';
  serverReachable: boolean;
  serverConfigured: boolean;
  configIssue: VapidConfigIssue;
  subscribed: boolean;
}

async function getIdTokenOrNull(): Promise<string | null> {
  try {
    const user = auth.currentUser;
    if (!user) return null;
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export function isNotificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function isServiceWorkerSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

export function isPushManagerSupported(): boolean {
  return typeof window !== 'undefined' && 'PushManager' in window && isServiceWorkerSupported();
}

/**
 * Displays a rich notification in the Android notification tray using the active
 * Service Worker registration (fixes the silent failure of `new Notification()` on Android Chrome PWAs).
 */
export async function showTrayNotification(
  title: string,
  body: string,
  opts?: { tag?: string; url?: string }
): Promise<boolean> {
  if (!isNotificationsSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const safeUrl = sanitizeNotificationUrl(opts?.url);
  const options: AndroidNotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/badge-paw-96x96.png',
    tag: opts?.tag || 'hiphop-alert',
    renotify: true,
    silent: false,
    vibrate: [200, 100, 200],
    data: { url: safeUrl },
  };

  // Android Chrome installed PWAs REQUIRE ServiceWorkerRegistration.showNotification()
  if (isServiceWorkerSupported()) {
    try {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<ServiceWorkerRegistration | null>((resolve) =>
          window.setTimeout(() => resolve(null), 4000)
        ),
      ]);
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, options);
        return true;
      }
    } catch {
      // Fall through to legacy desktop Notification constructor if possible
    }
  }

  // Fallback strictly for desktop browsers that allow direct Notification()
  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export async function fetchPushServerKey(): Promise<{
  reachable: boolean;
  configured: boolean;
  publicKey: string | null;
  configIssue: VapidConfigIssue;
}> {
  try {
    const res = await fetch('/api/push/public-key');
    if (!res.ok) return { reachable: false, configured: false, publicKey: null, configIssue: null };
    const data = (await res.json()) as {
      configured?: boolean;
      publicKey?: string | null;
      configIssue?: VapidConfigIssue;
    };
    return {
      reachable: true,
      configured: Boolean(data.configured && data.publicKey),
      publicKey: data.publicKey || null,
      configIssue: data.configIssue ?? null,
    };
  } catch {
    return { reachable: false, configured: false, publicKey: null, configIssue: null };
  }
}

export async function getPushStatus(): Promise<PushStatus> {
  const supported = isNotificationsSupported();
  const swSupported = isServiceWorkerSupported();
  const pushSupported = isPushManagerSupported();
  const permission: NotificationPermission | 'unsupported' = supported
    ? Notification.permission
    : 'unsupported';

  const { reachable, configured, configIssue } = await fetchPushServerKey();
  let subscribed = false;

  if (pushSupported && permission === 'granted') {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
      ]);
      if (reg) {
        const existing = await reg.pushManager.getSubscription();
        subscribed = Boolean(existing);
      }
    } catch {
      subscribed = false;
    }
  }

  return {
    supported,
    swSupported,
    pushSupported,
    permission,
    serverReachable: reachable,
    serverConfigured: configured,
    configIssue,
    subscribed,
  };
}

export function formatVapidIssueHint(issue: VapidConfigIssue): string {
  switch (issue) {
    case 'missing_public':
      return 'Falta VAPID_PUBLIC_KEY en Render (ya se detectó la clave privada).';
    case 'missing_private':
      return 'Falta VAPID_PRIVATE_KEY en Render (ya se detectó la clave pública).';
    case 'invalid_details':
      return 'Render tiene las claves VAPID, pero el formato no coincide (revisa espacios, comillas o el correo en VAPID_SUBJECT).';
    case 'missing_both':
    default:
      return 'Falta agregar VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en Render.';
  }
}

export async function subscribeDeviceToWebPush(): Promise<{
  subscribed: boolean;
  serverReachable: boolean;
  serverConfigured: boolean;
  configIssue?: VapidConfigIssue;
  error?: string;
}> {
  if (!isPushManagerSupported()) {
    return {
      subscribed: false,
      serverReachable: true,
      serverConfigured: false,
      error: 'Tu navegador no soporta alertas en segundo plano (Web Push).',
    };
  }

  const { reachable, configured, publicKey, configIssue } = await fetchPushServerKey();
  if (!reachable) {
    return {
      subscribed: false,
      serverReachable: false,
      serverConfigured: false,
      error: 'El servidor está despertando o sin conexión. Espera unos segundos y reintenta.',
    };
  }
  if (!configured || !publicKey) {
    return {
      subscribed: false,
      serverReachable: true,
      serverConfigured: false,
      configIssue,
      error: formatVapidIssueHint(configIssue),
    };
  }

  const idToken = await getIdTokenOrNull();
    if (!idToken) {
      return {
        subscribed: false,
        serverReachable: true,
        serverConfigured: true,
        error: 'Inicia sesión para conectar este celular.',
      };
    }

  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const applicationServerKey = urlBase64ToUint8Array(publicKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as BufferSource,
      });
    }

    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ subscription: subscription.toJSON() }),
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        subscribed: false,
        serverReachable: true,
        serverConfigured: true,
        error: errData.error || 'No se pudo registrar este dispositivo en el servidor.',
      };
    }

    return { subscribed: true, serverReachable: true, serverConfigured: true };
  } catch (err) {
    return {
      subscribed: false,
      serverReachable: true,
      serverConfigured: true,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo activar la suscripción push en este navegador.',
    };
  }
}

export async function unsubscribeDeviceFromWebPush(): Promise<void> {
  if (!isPushManagerSupported()) return;
  try {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2000)),
    ]);
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    const endpoint = sub?.endpoint || '';
    if (sub) {
      await sub.unsubscribe().catch(() => {});
    }
    const idToken = await getIdTokenOrNull();
    if (idToken) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
  } catch {
    // Non-blocking cleanup
  }
}

export async function sendServerPushTest(options: {
  delaySeconds: number;
  title: string;
  body: string;
  url?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const idToken = await getIdTokenOrNull();
  if (!idToken) {
    return { ok: false, error: 'Inicia sesión para probar el envío push.' };
  }

  try {
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(options),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean };
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || 'No se pudo enviar la prueba push desde el servidor.',
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor para enviar la prueba push.' };
  }
}

export async function syncScheduledRemindersToServer(reminders: CustomReminder[]): Promise<void> {
  const idToken = await getIdTokenOrNull();
  if (!idToken) return;

  const payload = reminders
    .filter((r) => !r.done && r.triggerAtIso)
    .map((r) => ({
      id: r.id,
      title: r.title,
      body: r.courseName ? `${r.courseName}${r.note ? ` · ${r.note}` : ''}` : r.note || 'Recordatorio de estudio',
      triggerAtIso: r.triggerAtIso,
      url: '/?tab=alertas',
      done: r.done,
    }));

  try {
    await fetch('/api/push/schedule', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ reminders: payload }),
    });
  } catch {
    // Non-blocking sync
  }
}
