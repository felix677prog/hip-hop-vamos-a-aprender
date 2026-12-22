export interface PushSubscriptionData {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}

const ALLOWED_PUSH_HOST_PATTERNS: RegExp[] = [
  /^fcm\.googleapis\.com$/i,
  /^android\.googleapis\.com$/i,
  /^updates\.push\.services\.mozilla\.com$/i,
  /^push\.services\.mozilla\.com$/i,
  /^web\.push\.apple\.com$/i,
  /^[a-z0-9-]+\.push\.apple\.com$/i,
  /^[a-z0-9-]+\.notify\.windows\.com$/i,
  /^notify\.windows\.com$/i,
  /^updates\.push\.opera\.com$/i,
  /^api\.push\.samsung\.com$/i,
  /^[a-z0-9-]+\.push\.samsung\.com$/i,
];

/**
 * Converts a URL-safe base64 VAPID public key string into a Uint8Array
 * compatible with PushManager.subscribe({ applicationServerKey }).
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const cleaned = base64String.trim();
  const padding = '='.repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, '+').replace(/_/g, '/');

  const rawData =
    typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');

  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Validates that a Web Push endpoint uses HTTPS and belongs to a known browser push service
 * to prevent SSRF or arbitrary outbound requests from the backend.
 */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  if (typeof endpoint !== 'string' || endpoint.length < 16 || endpoint.length > 1000) {
    return false;
  }
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return ALLOWED_PUSH_HOST_PATTERNS.some((pattern) => pattern.test(parsed.hostname));
  } catch {
    return false;
  }
}

/**
 * Allows only safe relative in-app paths for notification click deep links.
 */
export function sanitizeNotificationUrl(raw?: string | null): string {
  if (typeof raw !== 'string') return '/?tab=alertas';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/?tab=alertas';
  }
  return trimmed.slice(0, 200);
}

export function sanitizePushSubscription(raw: unknown): PushSubscriptionData | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as {
    endpoint?: unknown;
    expirationTime?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };
  if (typeof candidate.endpoint !== 'string' || !isAllowedPushEndpoint(candidate.endpoint)) {
    return null;
  }
  const p256dh = candidate.keys?.p256dh;
  const auth = candidate.keys?.auth;
  if (typeof p256dh !== 'string' || p256dh.length < 20 || p256dh.length > 200) {
    return null;
  }
  if (typeof auth !== 'string' || auth.length < 10 || auth.length > 100) {
    return null;
  }
  return {
    endpoint: candidate.endpoint,
    expirationTime:
      typeof candidate.expirationTime === 'number' ? candidate.expirationTime : null,
    keys: {
      p256dh,
      auth,
    },
  };
}

export function sanitizePushPayload(input: Partial<PushNotificationPayload>): PushNotificationPayload {
  const title =
    typeof input.title === 'string' && input.title.trim().length > 0
      ? input.title.trim().slice(0, 80)
      : 'Hip-hop vamos a aprender';
  const body =
    typeof input.body === 'string' && input.body.trim().length > 0
      ? input.body.trim().slice(0, 220)
      : 'Tienes un recordatorio pendiente en tus materias.';
  const tag =
    typeof input.tag === 'string' && input.tag.trim().length > 0
      ? input.tag.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)
      : 'hiphop-alert';
  const url = sanitizeNotificationUrl(input.url);
  return { title, body, tag, url };
}

export function computeSubscriptionId(endpoint: string): string {
  let hash = 2166136261;
  for (let i = 0; i < endpoint.length; i++) {
    hash ^= endpoint.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `sub_${(hash >>> 0).toString(36)}`;
}

/**
 * Strips accidental wrapping quotes and internal whitespace from pasted VAPID keys.
 */
export function normalizeVapidKey(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value.replace(/\s+/g, '');
}

/**
 * Normalizes VAPID_SUBJECT, automatically adding mailto: for bare email addresses.
 */
export function normalizeVapidSubject(raw?: string | null): string {
  const fallback = 'mailto:contacto@example.com';
  if (typeof raw !== 'string') return fallback;
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  if (!value) return fallback;
  if (/^(mailto:|https?:\/\/)/i.test(value)) return value;
  if (value.includes('@') && !value.includes(' ')) return `mailto:${value}`;
  return value;
}

export interface StoredPushSubscription {
  id: string;
  uid: string;
  subscription: PushSubscriptionData;
  updatedAtMs: number;
}

export interface StoredPushJob {
  id: string;
  uid: string;
  title: string;
  body: string;
  url: string;
  triggerAtMs: number;
  sent: boolean;
}

export interface PersistedPushState {
  version: 1;
  subscriptions: StoredPushSubscription[];
  jobs: StoredPushJob[];
}

const MAX_PERSISTED_SUBSCRIPTIONS = 200;
const MAX_PERSISTED_JOBS = 400;
const STALE_JOB_WINDOW_MS = 24 * 60 * 60 * 1000;

export function serializePushState(
  subscriptions: Iterable<StoredPushSubscription>,
  jobs: Iterable<StoredPushJob>,
  nowMs: number = Date.now()
): string {
  const validSubs = [...subscriptions]
    .filter((s) => Boolean(s?.uid) && Boolean(sanitizePushSubscription(s.subscription)))
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, MAX_PERSISTED_SUBSCRIPTIONS);

  const validJobs = [...jobs]
    .filter(
      (j) =>
        Boolean(j?.id) &&
        Boolean(j?.uid) &&
        Number.isFinite(j.triggerAtMs) &&
        nowMs - j.triggerAtMs <= STALE_JOB_WINDOW_MS
    )
    .sort((a, b) => a.triggerAtMs - b.triggerAtMs)
    .slice(0, MAX_PERSISTED_JOBS);

  const payload: PersistedPushState = {
    version: 1,
    subscriptions: validSubs,
    jobs: validJobs,
  };
  return JSON.stringify(payload);
}

export function parsePushState(
  raw: string,
  nowMs: number = Date.now()
): { subscriptions: StoredPushSubscription[]; jobs: StoredPushJob[] } {
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedPushState>;
    if (!parsed || parsed.version !== 1) {
      return { subscriptions: [], jobs: [] };
    }

    const subscriptions: StoredPushSubscription[] = [];
    if (Array.isArray(parsed.subscriptions)) {
      for (const item of parsed.subscriptions.slice(0, MAX_PERSISTED_SUBSCRIPTIONS)) {
        if (!item || typeof item !== 'object') continue;
        const uid = typeof item.uid === 'string' ? item.uid.trim() : '';
        const cleanSub = sanitizePushSubscription(item.subscription);
        if (!uid || uid.length > 128 || !cleanSub) continue;
        const id = computeSubscriptionId(cleanSub.endpoint);
        const updatedAtMs =
          typeof item.updatedAtMs === 'number' && Number.isFinite(item.updatedAtMs)
            ? item.updatedAtMs
            : nowMs;
        subscriptions.push({ id, uid, subscription: cleanSub, updatedAtMs });
      }
    }

    const jobs: StoredPushJob[] = [];
    if (Array.isArray(parsed.jobs)) {
      for (const item of parsed.jobs.slice(0, MAX_PERSISTED_JOBS)) {
        if (!item || typeof item !== 'object') continue;
        const uid = typeof item.uid === 'string' ? item.uid.trim() : '';
        const rawId = typeof item.id === 'string' ? item.id.trim() : '';
        const triggerAtMs = typeof item.triggerAtMs === 'number' ? item.triggerAtMs : NaN;
        if (!uid || uid.length > 128 || !rawId || !Number.isFinite(triggerAtMs)) continue;
        if (nowMs - triggerAtMs > STALE_JOB_WINDOW_MS) continue;
        const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
        const cleanPayload = sanitizePushPayload({
          title: item.title,
          body: item.body,
          tag: safeId,
          url: item.url,
        });
        jobs.push({
          id: safeId,
          uid,
          title: cleanPayload.title,
          body: cleanPayload.body,
          url: cleanPayload.url || '/?tab=alertas',
          triggerAtMs,
          sent: item.sent === true,
        });
      }
    }

    return { subscriptions, jobs };
  } catch {
    return { subscriptions: [], jobs: [] };
  }
}

