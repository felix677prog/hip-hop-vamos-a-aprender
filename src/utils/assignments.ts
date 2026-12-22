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
