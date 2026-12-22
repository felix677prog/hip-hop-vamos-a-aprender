import type {
  ClassroomAnnouncement,
  ClassroomAssignment,
  ClassroomCourse,
} from '../types';

export interface CachedClassroomSnapshot {
  courses: ClassroomCourse[];
  assignments: ClassroomAssignment[];
  announcements: ClassroomAnnouncement[];
  syncedAtIso: string;
}

const CACHE_PREFIX = 'hiphop_classroom_cache_v1_';

/**
 * Caches ONLY non-secret Classroom display metadata per user UID in localStorage
 * so the user opens straight into their workspace without losing context on reload.
 * OAuth access tokens are NEVER stored here.
 */
export function saveClassroomCache(uid: string, snapshot: CachedClassroomSnapshot): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${CACHE_PREFIX}${uid}`, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadClassroomCache(uid: string): CachedClassroomSnapshot | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedClassroomSnapshot>;
    if (!Array.isArray(parsed.courses) || !Array.isArray(parsed.assignments)) {
      return null;
    }
    return {
      courses: parsed.courses,
      assignments: parsed.assignments,
      announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
      syncedAtIso: typeof parsed.syncedAtIso === 'string' ? parsed.syncedAtIso : '',
    };
  } catch {
    return null;
  }
}

export function clearClassroomCache(uid?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (uid) {
      window.localStorage.removeItem(`${CACHE_PREFIX}${uid}`);
    } else {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(CACHE_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      for (const k of keysToRemove) {
        window.localStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage errors
  }
}
