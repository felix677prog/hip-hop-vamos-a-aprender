export type NavTab = 'inicio' | 'tareas' | 'escaner' | 'equipos' | 'alertas' | 'personalizar';

export type AssignmentFilterMode =
  | 'por_entregar'
  | 'vencen_pronto'
  | 'sin_fecha'
  | 'entregadas'
  | 'materias'
  | 'pasadas';

export type MascotMood = 'wave' | 'focus' | 'celebrate' | 'alert';

export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  room?: string;
  alternateLink?: string;
  courseState?: string;
}

export interface DriveFileAttachment {
  id: string;
  title: string;
  alternateLink?: string;
  thumbnailUrl?: string;
  mimeType?: string;
}

export interface LinkAttachment {
  url: string;
  title: string;
  thumbnailUrl?: string;
}

export interface ClassroomAttachment {
  kind: 'drive' | 'link' | 'youtube' | 'form';
  driveFile?: DriveFileAttachment;
  link?: LinkAttachment;
}

export type UrgencyStatus =
  | 'submitted'
  | 'overdue'
  | 'urgent_24h'
  | 'soon_3d'
  | 'upcoming'
  | 'no_date';

export interface ClassroomAssignment {
  id: string;
  courseId: string;
  courseName: string;
  title: string;
  description: string;
  alternateLink?: string;
  creationTime?: string;
  updateTime?: string;
  dueDateIso: string | null;
  maxPoints: number | null;
  workType?: string;
  attachments: ClassroomAttachment[];
  submissionState: 'NEW' | 'CREATED' | 'TURNED_IN' | 'RETURNED' | 'RECLAIMED_BY_STUDENT';
  assignedGrade: number | null;
  assignmentKey: string;
}

export interface ClassroomAnnouncement {
  id: string;
  courseId: string;
  courseName: string;
  text: string;
  alternateLink?: string;
  updateTime?: string;
  attachments: ClassroomAttachment[];
}

export interface BreakdownSection {
  id: string;
  titulo: string;
  detalle: string;
  checklist: string[];
}

export interface AssignmentBreakdown {
  uid: string;
  assignmentKey: string;
  courseName: string;
  title: string;
  tldr: string;
  formatoEntrega: string;
  tiempoEstimado: string;
  rubricaResumen: string;
  consejosCapi: string;
  apartados: BreakdownSection[];
  completedSteps: string[];
}

export interface ScanReviewResult {
  estadoGeneral: 'listo' | 'casi_listo' | 'necesita_ajustes';
  legibilidad: string;
  puntosCumplidos: string[];
  queFalta: string[];
  tipsMejora: string[];
  comentarioCapi: string;
}

export type ScanFilter = 'original' | 'clean' | 'bw';

export interface ScannedPage {
  id: string;
  name: string;
  sourceUrl: string;
  mimeType: string;
  rotation: 0 | 90 | 180 | 270;
  filter: ScanFilter;
  width: number;
  height: number;
}

export interface CustomReminder {
  id: string;
  uid: string;
  title: string;
  assignmentId: string;
  courseName: string;
  triggerAtIso: string;
  note: string;
  done: boolean;
}

export interface UserSettings {
  uid: string;
  email: string;
  notifyBeforeHours: number;
  browserNotifications: boolean;
  streakCount: number;
  lastSyncAtIso: string;
}

export interface TeamRoom {
  id: string;
  name: string;
  description: string;
  joinCode: string;
  ownerId: string;
  linkedCourseName: string;
  linkedAssignmentTitle: string;
  linkedAssignmentId: string;
}

export interface TeamMember {
  uid: string;
  displayName: string;
  photoUrl: string;
  role: 'owner' | 'member';
  joinCode: string;
}

export interface TeamMessage {
  id: string;
  teamId: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  isAi: boolean;
  createdAtMs: number;
}

export interface TeamSubtask {
  id: string;
  teamId: string;
  title: string;
  assigneeName: string;
  status: 'pendiente' | 'en_curso' | 'listo';
  createdBy: string;
}

export interface TeamPoll {
  id: string;
  teamId: string;
  question: string;
  options: string[];
  createdBy: string;
}

export interface TeamPollVote {
  voterId: string;
  voterName: string;
  optionIndex: number;
}

export interface TeamNote {
  id: string;
  teamId: string;
  title: string;
  content: string;
  linkUrl: string;
  createdBy: string;
  authorName: string;
}

export interface InAppNotification {
  id: string;
  kind: 'new_task' | 'due_soon' | 'overdue' | 'reminder';
  title: string;
  body: string;
  courseName?: string;
  assignmentKey?: string;
  timestampIso: string;
}
