import { AssignmentBreakdown, ClassroomAssignment, ScanReviewResult } from '../types';
import { formatShortDate } from '../utils/assignments';

export async function analyzeAssignmentWithAI(
  assignment: ClassroomAssignment,
  accessToken: string | null,
  uid: string,
  mascotName?: string
): Promise<{ breakdown: AssignmentBreakdown; attachmentNotes: string[] }> {
  const driveFiles = assignment.attachments
    .filter((a) => a.kind === 'drive' && a.driveFile?.id)
    .map((a) => ({
      id: a.driveFile!.id,
      title: a.driveFile!.title,
      mimeType: a.driveFile!.mimeType,
    }));

  const links = assignment.attachments
    .filter((a) => a.kind !== 'drive' && a.link?.url)
    .map((a) => ({
      title: a.link!.title,
      url: a.link!.url,
    }));

  const res = await fetch('/api/ai/analyze-assignment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify({
      title: assignment.title,
      description: assignment.description,
      courseName: assignment.courseName,
      dueText: assignment.dueDateIso ? formatShortDate(assignment.dueDateIso) : 'Sin fecha',
      maxPoints: assignment.maxPoints,
      driveFiles,
      links,
      mascotName,
    }),
  });

  const data = (await res.json()) as {
    breakdown?: {
      tldr: string;
      formatoEntrega: string;
      tiempoEstimado: string;
      rubricaResumen: string;
      consejosCapi: string;
      apartados: { id: string; titulo: string; detalle: string; checklist: string[] }[];
    };
    attachmentNotes?: string[];
    error?: string;
  };

  if (!res.ok || !data.breakdown) {
    throw new Error(data.error || 'No se pudo analizar la tarea con IA.');
  }

  return {
    breakdown: {
      uid,
      assignmentKey: assignment.assignmentKey,
      courseName: assignment.courseName,
      title: assignment.title,
      tldr: data.breakdown.tldr || '',
      formatoEntrega: data.breakdown.formatoEntrega || 'PDF recomendado',
      tiempoEstimado: data.breakdown.tiempoEstimado || 'Por definir',
      rubricaResumen: data.breakdown.rubricaResumen || '',
      consejosCapi: data.breakdown.consejosCapi || '',
      apartados: Array.isArray(data.breakdown.apartados) ? data.breakdown.apartados : [],
      completedSteps: [],
    },
    attachmentNotes: Array.isArray(data.attachmentNotes) ? data.attachmentNotes : [],
  };
}

export async function chatWithCapi(
  message: string,
  context?: string,
  history?: { role: 'user' | 'assistant'; text: string }[],
  mascotName?: string
): Promise<string> {
  const res = await fetch('/api/ai/chat-capi', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, context, history, mascotName }),
  });

  const data = (await res.json()) as { reply?: string; error?: string };
  if (!res.ok || !data.reply) {
    throw new Error(data.error || `${mascotName || 'Tu gato'} no pudo responder ahora mismo.`);
  }
  return data.reply;
}

export async function reviewScanWithAI(payload: {
  images: { mimeType: string; data: string }[];
  textContent?: string;
  assignmentTitle?: string;
  assignmentRequirements?: string;
  mascotName?: string;
}): Promise<ScanReviewResult> {
  const res = await fetch('/api/ai/review-scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as { review?: ScanReviewResult; error?: string };
  if (!res.ok || !data.review) {
    throw new Error(data.error || 'No se pudo revisar el documento escaneado.');
  }
  return data.review;
}

export async function fetchMascotBrief(payload: {
  studentName: string;
  pendingCount: number;
  urgentTitles: string[];
  newCount: number;
  overdueCount: number;
  mascotName?: string;
}): Promise<string> {
  const res = await fetch('/api/ai/mascot-brief', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as { message?: string; error?: string };
  if (!res.ok || !data.message) {
    throw new Error(data.error || `No se pudo cargar el mensaje de ${payload.mascotName || 'tu gato'}.`);
  }
  return data.message;
}
