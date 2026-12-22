import {
  ClassroomAnnouncement,
  ClassroomAssignment,
  ClassroomAttachment,
  ClassroomCourse,
} from '../types';
import {
  parseClassroomDueDate,
  sanitizeFirestoreId,
  sortAssignmentsByPriority,
  ClassroomDueDate,
  ClassroomDueTime,
} from '../utils/assignments';

export class ClassroomAuthError extends Error {
  constructor(message: string = 'Tu sesión de Google Classroom expiró. Vuelve a iniciar sesión.') {
    super(message);
    this.name = 'ClassroomAuthError';
  }
}

interface RawMaterial {
  driveFile?: {
    driveFile?: {
      id?: string;
      title?: string;
      alternateLink?: string;
      thumbnailUrl?: string;
    };
  };
  link?: {
    url?: string;
    title?: string;
    thumbnailUrl?: string;
  };
  youtubeVideo?: {
    title?: string;
    alternateLink?: string;
    thumbnailUrl?: string;
  };
  form?: {
    title?: string;
    formUrl?: string;
    thumbnailUrl?: string;
  };
}

interface RawCourseWork {
  id: string;
  courseId: string;
  title?: string;
  description?: string;
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
  dueDate?: ClassroomDueDate;
  dueTime?: ClassroomDueTime;
  maxPoints?: number;
  workType?: string;
  materials?: RawMaterial[];
}

interface RawSubmission {
  courseWorkId?: string;
  state?: ClassroomAssignment['submissionState'];
  assignedGrade?: number;
}

interface RawAnnouncement {
  id: string;
  text?: string;
  alternateLink?: string;
  updateTime?: string;
  materials?: RawMaterial[];
}

function normalizeAttachments(materials?: RawMaterial[]): ClassroomAttachment[] {
  if (!Array.isArray(materials)) return [];
  const items: ClassroomAttachment[] = [];

  for (const m of materials) {
    if (m.driveFile?.driveFile?.id) {
      items.push({
        kind: 'drive',
        driveFile: {
          id: m.driveFile.driveFile.id,
          title: m.driveFile.driveFile.title || 'Archivo de Drive',
          alternateLink: m.driveFile.driveFile.alternateLink,
          thumbnailUrl: m.driveFile.driveFile.thumbnailUrl,
        },
      });
    } else if (m.link?.url) {
      items.push({
        kind: 'link',
        link: {
          url: m.link.url,
          title: m.link.title || m.link.url,
          thumbnailUrl: m.link.thumbnailUrl,
        },
      });
    } else if (m.youtubeVideo?.alternateLink) {
      items.push({
        kind: 'youtube',
        link: {
          url: m.youtubeVideo.alternateLink,
          title: m.youtubeVideo.title || 'Video de YouTube',
          thumbnailUrl: m.youtubeVideo.thumbnailUrl,
        },
      });
    } else if (m.form?.formUrl) {
      items.push({
        kind: 'form',
        link: {
          url: m.form.formUrl,
          title: m.form.title || 'Formulario de Google',
          thumbnailUrl: m.form.thumbnailUrl,
        },
      });
    }
  }
  return items;
}

async function classroomFetch<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) {
    throw new ClassroomAuthError();
  }
  if (!res.ok) {
    let detail = `Error HTTP ${res.status}`;
    try {
      const json = (await res.json()) as { error?: { message?: string } };
      if (json.error?.message) detail = json.error.message;
    } catch {
      // ignore body parse failure
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export interface ClassroomSyncResult {
  courses: ClassroomCourse[];
  assignments: ClassroomAssignment[];
  announcements: ClassroomAnnouncement[];
}

export async function syncClassroomData(accessToken: string): Promise<ClassroomSyncResult> {
  const coursesData = await classroomFetch<{ courses?: ClassroomCourse[] }>(
    'https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE&pageSize=30',
    accessToken
  );

  const courses = Array.isArray(coursesData.courses) ? coursesData.courses : [];
  if (courses.length === 0) {
    return { courses: [], assignments: [], announcements: [] };
  }

  const allAssignments: ClassroomAssignment[] = [];
  const allAnnouncements: ClassroomAnnouncement[] = [];

  await Promise.all(
    courses.map(async (course) => {
      const [cwRes, subRes, annRes] = await Promise.allSettled([
        classroomFetch<{ courseWork?: RawCourseWork[] }>(
          `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(course.id)}/courseWork?orderBy=dueDate%20desc&pageSize=40`,
          accessToken
        ),
        classroomFetch<{ studentSubmissions?: RawSubmission[] }>(
          `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(course.id)}/courseWork/-/studentSubmissions?userId=me&pageSize=60`,
          accessToken
        ),
        classroomFetch<{ announcements?: RawAnnouncement[] }>(
          `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(course.id)}/announcements?pageSize=10`,
          accessToken
        ),
      ]);

      // Propagate 401 expiry immediately
      if (cwRes.status === 'rejected' && cwRes.reason instanceof ClassroomAuthError) {
        throw cwRes.reason;
      }

      const submissionMap = new Map<string, RawSubmission>();
      if (subRes.status === 'fulfilled' && Array.isArray(subRes.value.studentSubmissions)) {
        for (const s of subRes.value.studentSubmissions) {
          if (s.courseWorkId) submissionMap.set(s.courseWorkId, s);
        }
      }

      if (cwRes.status === 'fulfilled' && Array.isArray(cwRes.value.courseWork)) {
        for (const cw of cwRes.value.courseWork) {
          const sub = submissionMap.get(cw.id);
          allAssignments.push({
            id: cw.id,
            courseId: course.id,
            courseName: course.name,
            title: cw.title || 'Tarea sin título',
            description: cw.description || '',
            alternateLink: cw.alternateLink,
            creationTime: cw.creationTime,
            updateTime: cw.updateTime,
            dueDateIso: parseClassroomDueDate(cw.dueDate, cw.dueTime),
            maxPoints: typeof cw.maxPoints === 'number' ? cw.maxPoints : null,
            workType: cw.workType,
            attachments: normalizeAttachments(cw.materials),
            submissionState: sub?.state || 'NEW',
            assignedGrade: typeof sub?.assignedGrade === 'number' ? sub.assignedGrade : null,
            assignmentKey: sanitizeFirestoreId(`cw_${course.id}_${cw.id}`),
          });
        }
      }

      if (annRes.status === 'fulfilled' && Array.isArray(annRes.value.announcements)) {
        for (const ann of annRes.value.announcements) {
          if (!ann.text && (!ann.materials || ann.materials.length === 0)) continue;
          allAnnouncements.push({
            id: ann.id,
            courseId: course.id,
            courseName: course.name,
            text: ann.text || '',
            alternateLink: ann.alternateLink,
            updateTime: ann.updateTime,
            attachments: normalizeAttachments(ann.materials),
          });
        }
      }
    })
  );

  allAnnouncements.sort((a, b) => {
    const ta = a.updateTime ? Date.parse(a.updateTime) : 0;
    const tb = b.updateTime ? Date.parse(b.updateTime) : 0;
    return tb - ta;
  });

  return {
    courses,
    assignments: sortAssignmentsByPriority(allAssignments),
    announcements: allAnnouncements.slice(0, 30),
  };
}
