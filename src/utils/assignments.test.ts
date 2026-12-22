import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyUrgency,
  computeDueSoonAlerts,
  findNewAssignmentIds,
  formatRelativeDue,
  isValidJoinCode,
  normalizeJoinCode,
  parseClassroomDueDate,
  sanitizeFirestoreId,
  sortAssignmentsByPriority,
} from './assignments';
import type { ClassroomAssignment } from '../types';

function makeAssignment(overrides: Partial<ClassroomAssignment>): ClassroomAssignment {
  return {
    id: '1',
    courseId: 'c1',
    courseName: 'Cálculo II',
    title: 'Guía 1',
    description: '',
    dueDateIso: null,
    maxPoints: 100,
    attachments: [],
    submissionState: 'NEW',
    assignedGrade: null,
    assignmentKey: 'cw_c1_1',
    ...overrides,
  };
}

test('parseClassroomDueDate builds valid ISO date from Classroom UTC fields', () => {
  const iso = parseClassroomDueDate({ year: 2026, month: 5, day: 20 }, { hours: 18, minutes: 30 });
  assert.equal(iso, '2026-05-20T18:30:00.000Z');
  assert.equal(parseClassroomDueDate(null, null), null);
});

test('classifyUrgency orders overdue, urgent_24h, soon_3d, upcoming, and submitted', () => {
  const now = Date.parse('2026-05-10T12:00:00.000Z');
  assert.equal(classifyUrgency('2026-05-09T10:00:00.000Z', 'NEW', now), 'overdue');
  assert.equal(classifyUrgency('2026-05-10T20:00:00.000Z', 'CREATED', now), 'urgent_24h');
  assert.equal(classifyUrgency('2026-05-12T12:00:00.000Z', 'NEW', now), 'soon_3d');
  assert.equal(classifyUrgency('2026-05-20T12:00:00.000Z', 'NEW', now), 'upcoming');
  assert.equal(classifyUrgency('2026-05-09T10:00:00.000Z', 'TURNED_IN', now), 'submitted');
  assert.equal(classifyUrgency(null, 'NEW', now), 'no_date');
});

test('formatRelativeDue returns natural Spanish labels', () => {
  const now = Date.parse('2026-05-10T12:00:00.000Z');
  assert.equal(formatRelativeDue('2026-05-10T15:00:00.000Z', now), 'Vence en 3 h');
  assert.equal(formatRelativeDue('2026-05-12T11:00:00.000Z', now), 'Vence mañana');
  assert.equal(formatRelativeDue('2026-05-08T12:00:00.000Z', now), 'Venció hace 2 días');
});

test('sortAssignmentsByPriority puts urgent_24h before overdue, soon, upcoming, submitted', () => {
  const now = Date.parse('2026-05-10T12:00:00.000Z');
  const sorted = sortAssignmentsByPriority(
    [
      makeAssignment({ id: 'done', submissionState: 'TURNED_IN', dueDateIso: '2026-05-10T13:00:00.000Z' }),
      makeAssignment({ id: 'later', dueDateIso: '2026-05-25T12:00:00.000Z' }),
      makeAssignment({ id: 'over', dueDateIso: '2026-05-09T12:00:00.000Z' }),
      makeAssignment({ id: 'today', dueDateIso: '2026-05-10T18:00:00.000Z' }),
    ],
    now
  );
  assert.deepEqual(
    sorted.map((a) => a.id),
    ['today', 'over', 'later', 'done']
  );
});

test('findNewAssignmentIds detects newly added Classroom tasks without flagging initial sync', () => {
  assert.deepEqual(findNewAssignmentIds([], ['a', 'b']), []);
  assert.deepEqual(findNewAssignmentIds(['a', 'b'], ['a', 'b', 'c']), ['c']);
});

test('computeDueSoonAlerts respects lead time window and skips submitted tasks', () => {
  const now = Date.parse('2026-05-10T12:00:00.000Z');
  const list = [
    makeAssignment({ id: 'in-6h', dueDateIso: '2026-05-10T18:00:00.000Z' }),
    makeAssignment({ id: 'in-6h-done', dueDateIso: '2026-05-10T18:00:00.000Z', submissionState: 'TURNED_IN' }),
    makeAssignment({ id: 'in-48h', dueDateIso: '2026-05-12T12:00:00.000Z' }),
  ];
  assert.deepEqual(
    computeDueSoonAlerts(list, 24, now).map((a) => a.id),
    ['in-6h']
  );
});

test('sanitizeFirestoreId and join code helpers keep IDs strictly valid', () => {
  assert.equal(sanitizeFirestoreId('cw/123:abc$def'), 'cw_123_abc_def');
  assert.equal(normalizeJoinCode('ab-c 123'), 'ABC123');
  assert.equal(isValidJoinCode('ABC123'), true);
  assert.equal(isValidJoinCode('ab!'), false);
});

test('bucketAssignments keeps no-date and overdue tasks out of porEntregar', async () => {
  const { bucketAssignments, summarizeTaskPreview, summarizeCoursesWithCounts } = await import('./assignments');
  const now = Date.parse('2026-05-10T12:00:00.000Z');
  const list = [
    makeAssignment({ id: 'soon', dueDateIso: '2026-05-11T10:00:00.000Z' }),
    makeAssignment({ id: 'future', dueDateIso: '2026-05-20T12:00:00.000Z' }),
    makeAssignment({ id: 'nodate', dueDateIso: null }),
    makeAssignment({ id: 'past', dueDateIso: '2026-05-05T12:00:00.000Z' }),
    makeAssignment({ id: 'done', dueDateIso: '2026-05-09T12:00:00.000Z', submissionState: 'TURNED_IN' }),
  ];

  const buckets = bucketAssignments(list, now);
  assert.deepEqual(buckets.porEntregar.map((a) => a.id), ['soon', 'future']);
  assert.deepEqual(buckets.vencenPronto.map((a) => a.id), ['soon']);
  assert.deepEqual(buckets.sinFecha.map((a) => a.id), ['nodate']);
  assert.deepEqual(buckets.entregadas.map((a) => a.id), ['done']);
  assert.deepEqual(buckets.pasadas.map((a) => a.id), ['past']);

  assert.equal(summarizeTaskPreview('  Hacer   resumen\ndel tema 2  '), 'Hacer resumen del tema 2');
  assert.equal(summarizeTaskPreview(''), 'Toca para ver las instrucciones y archivos adjuntos de la tarea.');
  assert.equal(summarizeTaskPreview('a'.repeat(50), 20).length, 21);

  const courseStats = summarizeCoursesWithCounts(
    [{ id: 'c1', name: 'Cálculo II', section: 'A' }],
    list,
    now
  );
  assert.equal(courseStats[0].porEntregarCount, 2);
  assert.equal(courseStats[0].vencenProntoCount, 1);
  assert.equal(courseStats[0].sinFechaCount, 1);
  assert.equal(courseStats[0].entregadasCount, 1);
  assert.equal(courseStats[0].totalCount, 5);
});
