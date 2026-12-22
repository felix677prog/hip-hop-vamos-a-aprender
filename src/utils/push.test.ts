import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSubscriptionId,
  isAllowedPushEndpoint,
  normalizeVapidKey,
  normalizeVapidSubject,
  parsePushState,
  sanitizeNotificationUrl,
  sanitizePushPayload,
  sanitizePushSubscription,
  serializePushState,
  urlBase64ToUint8Array,
} from './push';

test('urlBase64ToUint8Array decodes URL-safe base64 VAPID keys', () => {
  const sample = Buffer.from('hello-push-key').toString('base64url');
  const bytes = urlBase64ToUint8Array(sample);
  assert.equal(Buffer.from(bytes).toString('utf8'), 'hello-push-key');
});

test('isAllowedPushEndpoint permits HTTPS browser push hosts and blocks SSRF targets', () => {
  assert.equal(
    isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc1234567890'),
    true
  );
  assert.equal(
    isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc12345'),
    true
  );
  assert.equal(
    isAllowedPushEndpoint('https://web.push.apple.com/QAbcdefghijklmnop'),
    true
  );
  assert.equal(isAllowedPushEndpoint('http://fcm.googleapis.com/fcm/send/abc12345'), false);
  assert.equal(isAllowedPushEndpoint('https://127.0.0.1/secret'), false);
  assert.equal(isAllowedPushEndpoint('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isAllowedPushEndpoint('https://evil.example.com/push'), false);
});

test('sanitizeNotificationUrl restricts deep links to relative in-app paths', () => {
  assert.equal(sanitizeNotificationUrl('/?tab=alertas'), '/?tab=alertas');
  assert.equal(sanitizeNotificationUrl('/?tab=tareas'), '/?tab=tareas');
  assert.equal(sanitizeNotificationUrl('https://evil.com'), '/?tab=alertas');
  assert.equal(sanitizeNotificationUrl('//evil.com'), '/?tab=alertas');
  assert.equal(sanitizeNotificationUrl('javascript:alert(1)'), '/?tab=alertas');
});

test('sanitizePushSubscription validates required fields cleanly', () => {
  const valid = sanitizePushSubscription({
    endpoint: 'https://fcm.googleapis.com/fcm/send/token-example-12345',
    expirationTime: null,
    keys: {
      p256dh: 'BM0EXAMPLEKEY1234567890ABCDEFGHIJ',
      auth: 'AUTHKEY12345678',
    },
  });
  assert.ok(valid);
  assert.equal(valid.endpoint.startsWith('https://fcm.googleapis.com/'), true);

  assert.equal(sanitizePushSubscription({ endpoint: 'https://evil.com', keys: {} }), null);
  assert.equal(
    sanitizePushSubscription({
      endpoint: 'https://fcm.googleapis.com/fcm/send/token-example-12345',
      keys: { p256dh: 'short', auth: 'short' },
    }),
    null
  );
});

test('sanitizePushPayload clamps text and produces stable subscription IDs', () => {
  const payload = sanitizePushPayload({
    title: '  Entrega hoy  ',
    body: 'Tienes tarea pendiente de Matemáticas.',
    tag: 'rem 123!',
    url: '/?tab=alertas',
  });
  assert.equal(payload.title, 'Entrega hoy');
  assert.equal(payload.tag, 'rem_123_');
  assert.equal(payload.url, '/?tab=alertas');

  const idA = computeSubscriptionId('https://fcm.googleapis.com/fcm/send/abc');
  const idB = computeSubscriptionId('https://fcm.googleapis.com/fcm/send/abc');
  assert.equal(idA, idB);
  assert.match(idA, /^sub_[a-z0-9]+$/);
});

test('serializePushState and parsePushState round-trip valid records and prune stale/invalid data', () => {
  const now = 1_700_000_000_000;
  const sub = sanitizePushSubscription({
    endpoint: 'https://fcm.googleapis.com/fcm/send/token-valid-99999',
    expirationTime: null,
    keys: {
      p256dh: 'BM0EXAMPLEKEY1234567890ABCDEFGHIJ',
      auth: 'AUTHKEY12345678',
    },
  });
  assert.ok(sub);

  const serialized = serializePushState(
    [
      { id: computeSubscriptionId(sub.endpoint), uid: 'user_1', subscription: sub, updatedAtMs: now },
      {
        id: 'bad',
        uid: 'user_bad',
        subscription: { endpoint: 'https://evil.example/push', keys: { p256dh: 'BM0EXAMPLEKEY1234567890ABCDEFGHIJ', auth: 'AUTHKEY12345678' } },
        updatedAtMs: now,
      },
    ],
    [
      {
        id: 'job_future',
        uid: 'user_1',
        title: 'Entrega de cálculo',
        body: 'Subir PDF',
        url: '/?tab=alertas',
        triggerAtMs: now + 3_600_000,
        sent: false,
      },
      {
        id: 'job_stale',
        uid: 'user_1',
        title: 'Viejo',
        body: 'Expirado',
        url: '/?tab=alertas',
        triggerAtMs: now - 48 * 3_600_000,
        sent: false,
      },
    ],
    now
  );

  const restored = parsePushState(serialized, now);
  assert.equal(restored.subscriptions.length, 1);
  assert.equal(restored.subscriptions[0].uid, 'user_1');
  assert.equal(restored.jobs.length, 1);
  assert.equal(restored.jobs[0].id, 'job_future');

  // Corrupt JSON or wrong schema version safely returns empty collections
  assert.deepEqual(parsePushState('{not-json', now), { subscriptions: [], jobs: [] });
  assert.deepEqual(parsePushState('{"version":99}', now), { subscriptions: [], jobs: [] });
});

test('parsePushState re-sanitizes endpoints and deep-link URLs loaded from disk', () => {
  const now = 1_700_000_000_000;
  const tampered = JSON.stringify({
    version: 1,
    subscriptions: [
      {
        id: 'sub_evil',
        uid: 'u1',
        subscription: {
          endpoint: 'https://169.254.169.254/latest/meta-data',
          keys: { p256dh: 'BM0EXAMPLEKEY1234567890ABCDEFGHIJ', auth: 'AUTHKEY12345678' },
        },
        updatedAtMs: now,
      },
    ],
    jobs: [
      {
        id: 'job bad!',
        uid: 'u1',
        title: 'Test',
        body: 'Body',
        url: 'https://phishing.example',
        triggerAtMs: now + 60_000,
        sent: false,
      },
    ],
  });

  const restored = parsePushState(tampered, now);
  assert.equal(restored.subscriptions.length, 0);
  assert.equal(restored.jobs.length, 1);
  assert.equal(restored.jobs[0].id, 'job_bad_');
  assert.equal(restored.jobs[0].url, '/?tab=alertas');
});

test('normalizeVapidKey and normalizeVapidSubject clean accidental quotes, spaces, and bare emails', () => {
  assert.equal(normalizeVapidKey('  "abc 123\nxyz"  '), 'abc123xyz');
  assert.equal(normalizeVapidKey("'KEY_VAL'"), 'KEY_VAL');
  assert.equal(normalizeVapidKey(''), '');

  assert.equal(normalizeVapidSubject('felix@example.com'), 'mailto:felix@example.com');
  assert.equal(normalizeVapidSubject('"mailto:felix@example.com"'), 'mailto:felix@example.com');
  assert.equal(normalizeVapidSubject('https://example.com'), 'https://example.com');
  assert.equal(normalizeVapidSubject(''), 'mailto:contacto@example.com');
});

