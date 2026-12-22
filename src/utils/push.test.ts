import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSubscriptionId,
  isAllowedPushEndpoint,
  sanitizeNotificationUrl,
  sanitizePushPayload,
  sanitizePushSubscription,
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
