import { ClassroomAssignment, UrgencyStatus } from '../types';

export interface ClassroomDueDate {
  year: number;
  month: number;
  day: number;
}

export interface ClassroomDueTime {
  hours?: number;
  minutes?: number;
  seconds?: number;
}

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : 'item';
}

export function parseClassroomDueDate(
  dueDate?: ClassroomDueDate | null,
  dueTime?: ClassroomDueTime | null
): string | null {
  if (!dueDate || typeof dueDate.year !== 'number' || typeof dueDate.month !== 'number' || typeof dueDate.day !== 'number') {
    return null;
  }
  const hours = dueTime?.hours ?? 23;
  const minutes = dueTime?.minutes ?? 59;
  const seconds = dueTime?.seconds ?? 0;
  const utcDate = new Date(Date.UTC(dueDate.year, dueDate.month - 1, dueDate.day, hours, minutes, seconds));
  if (Number.isNaN(utcDate.getTime())) return null;
  return utcDate.toISOString();
}

export function isSubmissionDone(state: ClassroomAssignment['submissionState']): boolean {
  return state === 'TURNED_IN' || state === 'RETURNED';
}

export function classifyUrgency(
  dueDateIso: string | null,
  submissionState: ClassroomAssignment['submissionState'],
  nowMs: number = Date.now()
): UrgencyStatus {
  if (isSubmissionDone(submissionState)) {
    return 'submitted';
  }
  if (!dueDateIso) {
    return 'no_date';
  }
  const dueMs = Date.parse(dueDateIso);
  if (Number.isNaN(dueMs)) {
    return 'no_date';
  }
  const diffMs = dueMs - nowMs;
  if (diffMs < 0) return 'overdue';
  if (diffMs <= 24 * 60 * 60 * 1000) return 'urgent_24h';
  if (diffMs <= 72 * 60 * 60 * 1000) return 'soon_3d';
  return 'upcoming';
}

export function formatRelativeDue(dueDateIso: string | null, nowMs: number = Date.now()): string {
  if (!dueDateIso) return 'Sin fecha límite';
  const dueMs = Date.parse(dueDateIso);
  if (Number.isNaN(dueMs)) return 'Sin fecha límite';

  const diffMs = dueMs - nowMs;
  const absMinutes = Math.round(Math.abs(diffMs) / 60000);
  const absHours = Math.floor(absMinutes / 60);
  const absDays = Math.floor(absHours / 24);

  if (diffMs < 0) {
    if (absDays >= 1) return `Venció hace ${absDays} ${absDays === 1 ? 'día' : 'días'}`;
    if (absHours >= 1) return `Venció hace ${absHours} h`;
    return `Venció hace ${Math.max(1, absMinutes)} min`;
  }

  if (absHours < 1) return `Vence en ${Math.max(1, absMinutes)} min`;
  if (absHours < 24) return `Vence en ${absHours} h`;
  if (absDays === 1) return 'Vence mañana';
  return `Vence en ${absDays} días`;
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return 'Sin fecha';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function urgencyLabel(status: UrgencyStatus): string {
  switch (status) {
    case 'submitted':
      return 'Entregada';
    case 'overdue':
      return 'Vencida';
    case 'urgent_24h':
      return 'Vence hoy';
    case 'soon_3d':
      return 'Próxima';
    case 'upcoming':
      return 'A tiempo';
    default:
      return 'Sin fecha';
  }
}

export function sortAssignmentsByPriority(
  assignments: ClassroomAssignment[],
  nowMs: number = Date.now()
): ClassroomAssignment[] {
  const rank: Record<UrgencyStatus, number> = {
    urgent_24h: 0,
    overdue: 1,
    soon_3d: 2,
    upcoming: 3,
    no_date: 4,
    submitted: 5,
  };

  return [...assignments].sort((a, b) => {
    const ua = classifyUrgency(a.dueDateIso, a.submissionState, nowMs);
    const ub = classifyUrgency(b.dueDateIso, b.submissionState, nowMs);
    if (rank[ua] !== rank[ub]) return rank[ua] - rank[ub];
    const ta = a.dueDateIso ? Date.parse(a.dueDateIso) : Number.MAX_SAFE_INTEGER;
    const tb = b.dueDateIso ? Date.parse(b.dueDateIso) : Number.MAX_SAFE_INTEGER;
    return ta - tb;
  });
}

export function findNewAssignmentIds(
  previousIds: string[],
  currentIds: string[]
): string[] {
  if (previousIds.length === 0) return [];
  const prevSet = new Set(previousIds);
  return currentIds.filter((id) => !prevSet.has(id));
}

export function computeDueSoonAlerts(
  assignments: ClassroomAssignment[],
  notifyBeforeHours: number,
  nowMs: number = Date.now()
): ClassroomAssignment[] {
  const windowMs = Math.max(0.5, notifyBeforeHours) * 60 * 60 * 1000;
  return assignments.filter((a) => {
    if (isSubmissionDone(a.submissionState) || !a.dueDateIso) return false;
    const dueMs = Date.parse(a.dueDateIso);
    if (Number.isNaN(dueMs)) return false;
    const diff = dueMs - nowMs;
    return diff > 0 && diff <= windowMs;
  });
}

const JOIN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateJoinCode(length: number = 6): string {
  const chars: string[] = [];
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(Math.random() * JOIN_ALPHABET.length);
    chars.push(JOIN_ALPHABET[idx]);
  }
  return chars.join('');
}

export function normalizeJoinCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

export function isValidJoinCode(code: string): boolean {
  return /^[A-Z0-9]{6,10}$/.test(code);
}

export interface AssignmentBuckets {
  porEntregar: ClassroomAssignment[];
  vencenPronto: ClassroomAssignment[];
  sinFecha: ClassroomAssignment[];
  entregadas: ClassroomAssignment[];
  pasadas: ClassroomAssignment[];
}

/**
 * Separates Classroom assignments into clean user-friendly buckets:
 * - porEntregar: pending tasks WITH a future due date (excludes no-date and overdue)
 * - vencenPronto: pending tasks due within 72 hours (urgent_24h + soon_3d)
 * - sinFecha: pending tasks with NO due date (kept in their own dedicated section)
 * - entregadas: submitted or returned tasks
 * - pasadas: pending tasks whose due date has already passed
 */
export function bucketAssignments(
  assignments: ClassroomAssignment[],
  nowMs: number = Date.now()
): AssignmentBuckets {
  const porEntregar: ClassroomAssignment[] = [];
  const vencenPronto: ClassroomAssignment[] = [];
  const sinFecha: ClassroomAssignment[] = [];
  const entregadas: ClassroomAssignment[] = [];
  const pasadas: ClassroomAssignment[] = [];

  for (const task of sortAssignmentsByPriority(assignments, nowMs)) {
    const urgency = classifyUrgency(task.dueDateIso, task.submissionState, nowMs);
    if (urgency === 'submitted') {
      entregadas.push(task);
    } else if (urgency === 'no_date') {
      sinFecha.push(task);
    } else if (urgency === 'overdue') {
      pasadas.push(task);
    } else {
      porEntregar.push(task);
      if (urgency === 'urgent_24h' || urgency === 'soon_3d') {
        vencenPronto.push(task);
      }
    }
  }

  return { porEntregar, vencenPronto, sinFecha, entregadas, pasadas };
}

export function summarizeTaskPreview(description: string | undefined | null, maxLen: number = 110): string {
  const cleaned = (description || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return 'Toca para ver las instrucciones y archivos adjuntos de la tarea.';
  }
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen).trimEnd()}…`;
}

export interface CourseSummary {
  courseId: string;
  courseName: string;
  section: string;
  porEntregarCount: number;
  vencenProntoCount: number;
  sinFechaCount: number;
  entregadasCount: number;
  totalCount: number;
  alternateLink?: string;
}

export function summarizeCoursesWithCounts(
  courses: { id: string; name: string; section?: string; alternateLink?: string }[],
  assignments: ClassroomAssignment[],
  nowMs: number = Date.now()
): CourseSummary[] {
  return courses.map((course) => {
    const courseTasks = assignments.filter((a) => a.courseId === course.id);
    const buckets = bucketAssignments(courseTasks, nowMs);
    return {
      courseId: course.id,
      courseName: course.name,
      section: course.section || '',
      porEntregarCount: buckets.porEntregar.length,
      vencenProntoCount: buckets.vencenPronto.length,
      sinFechaCount: buckets.sinFecha.length,
      entregadasCount: buckets.entregadas.length,
      totalCount: courseTasks.length,
      alternateLink: course.alternateLink,
    };
  });
}
