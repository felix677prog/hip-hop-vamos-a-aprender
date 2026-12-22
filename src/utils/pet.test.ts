import test from 'node:test';
import assert from 'node:assert/strict';
import { clampBlur, clampOverlayOpacity, resolveEyeHex, sanitizePetName } from './pet';

test('sanitizePetName trims, caps length, and falls back to default name', () => {
  assert.equal(sanitizePetName('  Michi   Flow  '), 'Michi Flow');
  assert.equal(sanitizePetName('   '), 'Flow');
  assert.equal(sanitizePetName('A'.repeat(40)).length, 24);
});

test('clampBlur and clampOverlayOpacity stay inside safe visual bounds', () => {
  assert.equal(clampBlur(-5), 0);
  assert.equal(clampBlur(10.6), 11);
  assert.equal(clampBlur(50), 28);
  assert.equal(clampOverlayOpacity(0.05), 0.25);
  assert.equal(clampOverlayOpacity(1.2), 0.95);
  assert.equal(clampOverlayOpacity(0.65), 0.65);
});

test('resolveEyeHex supports single colors and heterochromia', () => {
  assert.deepEqual(resolveEyeHex('verde'), { left: '#16a34a', right: '#16a34a' });
  assert.deepEqual(resolveEyeHex('heterocromia'), { left: '#2563eb', right: '#d97706' });
});
