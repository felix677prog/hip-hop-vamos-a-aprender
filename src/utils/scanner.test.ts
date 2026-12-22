import test from 'node:test';
import assert from 'node:assert/strict';
import { fitImageToPage, moveItem, parseDataUrl, sanitizePdfFilename } from './scanner';

test('fitImageToPage preserves aspect ratio inside A4 margins', () => {
  const landscape = fitImageToPage(2000, 1000, 210, 297, 10);
  assert.equal(Math.round(landscape.width), 190);
  assert.equal(Math.round(landscape.height), 95);
  assert.ok(landscape.y > 10);

  const portrait = fitImageToPage(1000, 2000, 210, 297, 10);
  assert.equal(Math.round(portrait.height), 277);
  assert.ok(portrait.x > 10);
});

test('moveItem reorders scanned pages safely', () => {
  assert.deepEqual(moveItem(['p1', 'p2', 'p3'], 2, 0), ['p3', 'p1', 'p2']);
  assert.deepEqual(moveItem(['p1', 'p2'], 0, 5), ['p1', 'p2']);
});

test('sanitizePdfFilename normalizes accents and ensures .pdf extension', () => {
  assert.equal(sanitizePdfFilename('Práctica #1: Álgebra Lineal'), 'Practica_1_Algebra_Lineal.pdf');
  assert.equal(sanitizePdfFilename('ensayo.pdf'), 'ensayo.pdf');
  assert.equal(sanitizePdfFilename('!!!'), 'HipHop_Tarea.pdf');
});

test('parseDataUrl extracts MIME type and base64 payload', () => {
  const parsed = parseDataUrl('data:image/jpeg;base64,/9j/4AAQ');
  assert.deepEqual(parsed, { mimeType: 'image/jpeg', base64: '/9j/4AAQ' });
  assert.equal(parseDataUrl('not-a-data-url'), null);
});
