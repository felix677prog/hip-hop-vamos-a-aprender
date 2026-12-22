import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Link2,
  Paperclip,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  Sparkles,
  Square,
  Users,
} from 'lucide-react';
import type {
  AssignmentBreakdown,
  AssignmentFilterMode,
  ClassroomAssignment,
  ClassroomCourse,
} from '../types';
import {
  bucketAssignments,
  classifyUrgency,
  formatRelativeDue,
  formatShortDate,
  summarizeCoursesWithCounts,
  summarizeTaskPreview,
  urgencyLabel,
} from '../utils/assignments';
import { analyzeAssignmentWithAI, chatWithCapi } from '../services/aiService';
import {
  loadSavedBreakdown,
  saveBreakdown,
  updateBreakdownCompletedSteps,
} from '../services/firestoreService';
import { usePersonalization } from '../context/PersonalizationContext';
import { MascotAvatar } from './MascotCard';

interface AssignmentsViewProps {
  uid: string;
  accessToken: string | null;
  courses: ClassroomCourse[];
  assignments: ClassroomAssignment[];
  filterMode: AssignmentFilterMode;
  onFilterModeChange: (mode: AssignmentFilterMode) => void;
  selectedAssignment: ClassroomAssignment | null;
  onSelectAssignment: (assignment: ClassroomAssignment | null) => void;
  onSendToScanner: (assignment: ClassroomAssignment) => void;
  onCreateTeamForAssignment: (assignment: ClassroomAssignment) => void;
  needsClassroomReconnect: boolean;
  onReconnectClassroom: () => void;
  isSyncing: boolean;
}

const FILTER_TITLES: Record<AssignmentFilterMode, { title: string; subtitle: string }> = {
  por_entregar: {
    title: 'Por entregar',
    subtitle: 'Solo tareas pendientes con fecha límite vigente, ordenadas por cercanía.',
  },
  vencen_pronto: {
    title: 'Vencen pronto',
    subtitle: 'Entregas que cierran en los próximos 3 días.',
  },
  sin_fecha: {
    title: 'Sin fecha límite',
    subtitle: 'Actividades separadas de tus entregas con fecha para mantener el foco limpio.',
  },
  entregadas: {
    title: 'Entregadas',
    subtitle: 'Historial de actividades ya enviadas o devueltas por tus profesores.',
  },
  materias: {
    title: 'Materias activas',
    subtitle: 'Toca cualquier materia para ver sus tareas organizadas y qué pide cada una.',
  },
  pasadas: {
    title: 'Fechas pasadas',
    subtitle: 'Actividades cuya fecha límite ya pasó.',
  },
};

export const AssignmentsView: React.FC<AssignmentsViewProps> = ({
  uid,
  accessToken,
  courses,
  assignments,
  filterMode,
  onFilterModeChange,
  selectedAssignment,
  onSelectAssignment,
  onSendToScanner,
  onCreateTeamForAssignment,
  needsClassroomReconnect,
  onReconnectClassroom,
  isSyncing,
}) => {
  const { pet } = usePersonalization();
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all');
  const [courseDrilldownId, setCourseDrilldownId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Breakdown state for selected assignment
  const [breakdown, setBreakdown] = useState<AssignmentBreakdown | null>(null);
  const [attachmentNotes, setAttachmentNotes] = useState<string[]>([]);
  const [loadingBreakdown, setLoadingBreakdown] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  // Contextual chat state
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Reset course drilldown whenever user leaves 'materias'
  useEffect(() => {
    if (filterMode !== 'materias') {
      setCourseDrilldownId(null);
    }
  }, [filterMode]);

  useEffect(() => {
    setBreakdown(null);
    setAttachmentNotes([]);
    setAnalyzeError(null);
    setChatHistory([]);
    setChatError(null);

    if (!selectedAssignment) return;
    let cancelled = false;
    setLoadingBreakdown(true);
    loadSavedBreakdown(uid, selectedAssignment.assignmentKey)
      .then((saved) => {
        if (!cancelled && saved) setBreakdown(saved);
      })
      .catch(() => {
        // non-blocking load failure
      })
      .finally(() => {
        if (!cancelled) setLoadingBreakdown(false);
      });
    return () => {
      cancelled = true;
    };
  }, [uid, selectedAssignment?.assignmentKey]);

  const buckets = useMemo(() => bucketAssignments(assignments), [assignments]);
  const courseSummaries = useMemo(
    () => summarizeCoursesWithCounts(courses, assignments),
    [courses, assignments]
  );

  const activeList = useMemo(() => {
    let source: ClassroomAssignment[];
    switch (filterMode) {
      case 'vencen_pronto':
        source = buckets.vencenPronto;
        break;
      case 'sin_fecha':
        source = buckets.sinFecha;
        break;
      case 'entregadas':
        source = buckets.entregadas;
        break;
      case 'pasadas':
        source = buckets.pasadas;
        break;
      default:
        source = buckets.porEntregar;
        break;
    }

    const q = searchQuery.trim().toLowerCase();
    return source.filter((a) => {
      if (selectedCourseId !== 'all' && a.courseId !== selectedCourseId) return false;
      if (q) {
        return (
          a.title.toLowerCase().includes(q) ||
          a.courseName.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [buckets, filterMode, searchQuery, selectedCourseId]);

  const tabs = useMemo(() => {
    const items: { id: AssignmentFilterMode; label: string; count: number }[] = [
      { id: 'por_entregar', label: 'Por entregar', count: buckets.porEntregar.length },
      { id: 'vencen_pronto', label: 'Vencen pronto', count: buckets.vencenPronto.length },
      { id: 'sin_fecha', label: 'Sin fecha', count: buckets.sinFecha.length },
      { id: 'entregadas', label: 'Entregadas', count: buckets.entregadas.length },
      { id: 'materias', label: 'Materias', count: courses.length },
    ];
    if (buckets.pasadas.length > 0 || filterMode === 'pasadas') {
      items.push({ id: 'pasadas', label: 'Pasadas', count: buckets.pasadas.length });
    }
    return items;
  }, [buckets, courses.length, filterMode]);

  const handleAnalyze = async () => {
    if (!selectedAssignment) return;
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const result = await analyzeAssignmentWithAI(selectedAssignment, accessToken, uid, pet.name);
      setBreakdown(result.breakdown);
      setAttachmentNotes(result.attachmentNotes);
      await saveBreakdown(result.breakdown);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'No se pudo analizar la tarea.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleToggleStep = async (stepKey: string) => {
    if (!breakdown || !selectedAssignment) return;
    const exists = breakdown.completedSteps.includes(stepKey);
    const updated = exists
      ? breakdown.completedSteps.filter((s) => s !== stepKey)
      : [...breakdown.completedSteps, stepKey];
    setBreakdown({ ...breakdown, completedSteps: updated });
    try {
      await updateBreakdownCompletedSteps(uid, selectedAssignment.assignmentKey, updated);
    } catch {
      setBreakdown(breakdown);
    }
  };

  const handleAskCapi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssignment || !chatInput.trim() || chatLoading) return;
    const userMsg = chatInput.trim();
    setChatInput('');
    setChatError(null);
    const nextHistory = [...chatHistory, { role: 'user' as const, text: userMsg }];
    setChatHistory(nextHistory);
    setChatLoading(true);
    try {
      const contextParts = [
        `Materia: ${selectedAssignment.courseName}`,
        `Tarea: ${selectedAssignment.title}`,
        `Instrucciones: ${selectedAssignment.description || 'Sin descripción'}`,
      ];
      if (breakdown) {
        contextParts.push(`Resumen IA: ${breakdown.tldr}`);
        contextParts.push(
          `Apartados: ${breakdown.apartados.map((s) => `${s.titulo}: ${s.detalle}`).join(' | ')}`
        );
      }
      const reply = await chatWithCapi(userMsg, contextParts.join('\n'), chatHistory, pet.name);
      setChatHistory([...nextHistory, { role: 'assistant', text: reply }]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : `Error al preguntar a ${pet.name}.`);
    } finally {
      setChatLoading(false);
    }
  };

  const renderTaskRow = (task: ClassroomAssignment) => {
    const status = classifyUrgency(task.dueDateIso, task.submissionState);
    const statusColor =
      status === 'urgent_24h'
        ? 'text-alert font-semibold'
        : status === 'submitted'
        ? 'text-done font-semibold'
        : 'text-muted';
    const dueLabel =
      status === 'no_date' ? 'Sin fecha límite' : formatRelativeDue(task.dueDateIso);

    return (
      <li key={task.assignmentKey}>
        <button
          type="button"
          onClick={() => onSelectAssignment(task)}
          className="w-full text-left px-5 sm:px-6 py-4 hover:bg-canvas/70 active:scale-[0.995] transition-all flex items-start sm:items-center justify-between gap-4"
        >
          <div className="min-w-0 space-y-1 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
              <span className="font-semibold text-brand truncate max-w-[220px]">
                {task.courseName}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`whitespace-nowrap ${statusColor}`}>
                {status === 'overdue' ? 'Fecha pasada' : urgencyLabel(status)}
              </span>
              {task.attachments.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">
                    {task.attachments.length}{' '}
                    {task.attachments.length === 1 ? 'adjunto' : 'adjuntos'}
                  </span>
                </>
              )}
              {task.assignedGrade != null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-done font-semibold whitespace-nowrap">
                    Nota: {task.assignedGrade}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-sm sm:text-base font-semibold text-ink truncate">{task.title}</h2>
            <p className="text-xs text-muted line-clamp-2 leading-relaxed">
              {summarizeTaskPreview(task.description, 125)}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 pt-0.5 sm:pt-0">
            <div className="text-right font-mono tabular-nums">
              <div className={`text-xs ${statusColor}`}>{dueLabel}</div>
              {task.dueDateIso && (
                <div className="text-[11px] text-muted">{formatShortDate(task.dueDateIso)}</div>
              )}
            </div>
            <ChevronRight className="w-4 h-4 text-muted shrink-0" />
          </div>
        </button>
      </li>
    );
  };

  if (selectedAssignment) {
    const status = classifyUrgency(selectedAssignment.dueDateIso, selectedAssignment.submissionState);
    const totalChecks = breakdown
      ? breakdown.apartados.reduce((acc, s) => acc + s.checklist.length, 0)
      : 0;
    const doneChecks = breakdown ? breakdown.completedSteps.length : 0;
    const hasDriveFiles = selectedAssignment.attachments.some((att) => att.kind === 'drive');

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectAssignment(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink transition-colors whitespace-nowrap min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver a tareas
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onCreateTeamForAssignment(selectedAssignment)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-surface border border-hairline text-ink rounded-2xl hover:bg-canvas active:scale-[0.98] transition-all whitespace-nowrap min-h-[40px]"
            >
              <Users className="w-3.5 h-3.5 text-brand" />
              Crear equipo
            </button>
            <button
              type="button"
              onClick={() => onSendToScanner(selectedAssignment)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-surface border border-hairline text-ink rounded-2xl hover:bg-canvas active:scale-[0.98] transition-all whitespace-nowrap min-h-[40px]"
            >
              <ScanLine className="w-3.5 h-3.5 text-brand" />
              Escanear entrega
            </button>
            {selectedAssignment.alternateLink && (
              <a
                href={selectedAssignment.alternateLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-canvas border border-hairline text-ink rounded-2xl hover:bg-surface active:scale-[0.98] transition-all whitespace-nowrap min-h-[40px]"
              >
                Abrir en Classroom
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* Assignment header */}
        <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted mb-2">
            <span className="font-semibold text-brand">{selectedAssignment.courseName}</span>
            <span aria-hidden="true">·</span>
            <span
              className={`font-semibold ${
                status === 'urgent_24h'
                  ? 'text-alert'
                  : status === 'submitted'
                  ? 'text-done'
                  : 'text-muted'
              }`}
            >
              {status === 'overdue' ? 'Fecha pasada' : urgencyLabel(status)}
            </span>
            {selectedAssignment.maxPoints != null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{selectedAssignment.maxPoints} pts</span>
              </>
            )}
            {selectedAssignment.assignedGrade != null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-done font-semibold">
                  Nota: {selectedAssignment.assignedGrade}
                </span>
              </>
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink tracking-tight mb-2">
            {selectedAssignment.title}
          </h1>

          <div className="flex items-center gap-2 text-sm text-muted font-mono tabular-nums mb-5">
            <Clock className="w-4 h-4 shrink-0" />
            <span>
              {status === 'no_date' ? 'Sin fecha límite' : formatRelativeDue(selectedAssignment.dueDateIso)}
            </span>
            {selectedAssignment.dueDateIso && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatShortDate(selectedAssignment.dueDateIso)}</span>
              </>
            )}
          </div>

          {selectedAssignment.description && (
            <div className="text-sm text-ink leading-relaxed whitespace-pre-wrap bg-canvas border border-hairline rounded-2xl p-4 mb-5">
              {selectedAssignment.description}
            </div>
          )}

          {/* Attachments */}
          <div>
            <h2 className="text-xs font-semibold text-muted mb-2.5 flex items-center gap-1.5">
              <Paperclip className="w-3.5 h-3.5" />
              Archivos y enlaces adjuntos ({selectedAssignment.attachments.length})
            </h2>
            {selectedAssignment.attachments.length === 0 ? (
              <p className="text-sm text-muted">
                Esta tarea no tiene archivos adjuntos. Puedes analizar las instrucciones de texto.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {selectedAssignment.attachments.map((att, idx) => {
                  const title = att.driveFile?.title || att.link?.title || 'Adjunto';
                  const href = att.driveFile?.alternateLink || att.link?.url;
                  const isDrive = att.kind === 'drive';
                  return (
                    <a
                      key={`${title}-${idx}`}
                      href={href || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between gap-3 px-4 py-3 bg-canvas border border-hairline rounded-2xl hover:border-brand/40 transition-colors"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        {isDrive ? (
                          <FileText className="w-4 h-4 text-brand shrink-0" />
                        ) : (
                          <Link2 className="w-4 h-4 text-muted shrink-0" />
                        )}
                        <span className="text-sm font-medium text-ink truncate">{title}</span>
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-muted shrink-0" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          {/* Primary AI Action */}
          <div className="mt-6 pt-6 border-t border-hairline flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <MascotAvatar mood={breakdown ? 'celebrate' : 'focus'} size="sm" />
              <div className="text-sm">
                <p className="font-semibold text-ink">
                  {breakdown ? 'Desglose listo y guardado' : '¿Analizamos los adjuntos sin abrirlos?'}
                </p>
                <p className="text-xs text-muted">
                  {pet.name} lee los archivos de Drive y te ordena todo punto por punto.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {needsClassroomReconnect && hasDriveFiles && (
                <button
                  type="button"
                  onClick={onReconnectClassroom}
                  disabled={isSyncing}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-canvas border border-hairline text-ink text-xs font-semibold rounded-2xl hover:border-brand/50 transition-colors whitespace-nowrap min-h-[42px] disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  Reconectar Classroom para leer adjuntos
                </button>
              )}
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={analyzing}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand text-white text-sm font-semibold rounded-2xl hover:bg-brand-hover active:scale-[0.98] transition-all whitespace-nowrap min-h-[42px] disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                {analyzing
                  ? 'Analizando archivos...'
                  : breakdown
                  ? 'Re-analizar con IA'
                  : 'Analizar punto por punto'}
              </button>
            </div>
          </div>

          {analyzeError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 text-sm text-danger bg-danger-soft border border-danger/20 rounded-2xl px-4 py-3"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{analyzeError}</span>
            </div>
          )}

          {attachmentNotes.length > 0 && (
            <div className="mt-4 text-xs text-muted space-y-1">
              {attachmentNotes.map((note, i) => (
                <p key={i}>• {note}</p>
              ))}
            </div>
          )}
        </section>

        {/* AI Breakdown + Chat Split */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 space-y-4">
            {loadingBreakdown && (
              <div className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl p-8 text-sm text-muted text-center">
                Cargando desglose guardado...
              </div>
            )}

            {!loadingBreakdown && !breakdown && (
              <div className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl p-10 text-center">
                <MascotAvatar mood="focus" size="lg" className="mx-auto mb-4" />
                <h2 className="font-display text-lg font-bold text-ink mb-1">
                  Todavía no hemos desglosado esta tarea
                </h2>
                <p className="text-sm text-muted max-w-md mx-auto">
                  Pulsa «Analizar punto por punto» arriba para que {pet.name} lea los adjuntos y te cree una lista clara por apartados.
                </p>
              </div>
            )}

            {breakdown && (
              <>
                <div className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-bold text-ink">En resumen</h2>
                    {totalChecks > 0 && (
                      <span className="text-xs font-mono tabular-nums text-brand font-semibold">
                        {doneChecks}/{totalChecks} pasos listos
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-ink leading-relaxed">{breakdown.tldr}</p>

                  <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-hairline text-sm">
                    <div>
                      <div className="text-xs text-muted mb-0.5">Formato de entrega</div>
                      <div className="font-semibold text-ink">{breakdown.formatoEntrega}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted mb-0.5">Tiempo estimado</div>
                      <div className="font-semibold text-ink">{breakdown.tiempoEstimado}</div>
                    </div>
                  </div>

                  {breakdown.rubricaResumen && (
                    <div className="pt-3 border-t border-hairline text-sm">
                      <div className="text-xs text-muted mb-1">Qué evaluará el profe</div>
                      <p className="text-ink leading-relaxed">{breakdown.rubricaResumen}</p>
                    </div>
                  )}

                  {breakdown.consejosCapi && (
                    <div className="bg-brand-soft rounded-2xl px-4 py-3 text-sm text-ink">
                      <strong className="text-brand">Consejo de {pet.name}:</strong> {breakdown.consejosCapi}
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  {breakdown.apartados.map((sec, idx) => (
                    <article
                      key={sec.id || idx}
                      className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl p-6"
                    >
                      <h3 className="font-display text-base font-bold text-ink mb-1.5">
                        {String(idx + 1).padStart(2, '0')}. {sec.titulo}
                      </h3>
                      <p className="text-sm text-muted leading-relaxed mb-4">{sec.detalle}</p>
                      <ul className="space-y-2">
                        {sec.checklist.map((item, cIdx) => {
                          const stepKey = `${sec.id || idx}__${cIdx}`;
                          const checked = breakdown.completedSteps.includes(stepKey);
                          return (
                            <li key={stepKey}>
                              <button
                                type="button"
                                onClick={() => handleToggleStep(stepKey)}
                                className="w-full text-left flex items-start gap-2.5 py-1 group"
                              >
                                {checked ? (
                                  <CheckSquare className="w-4 h-4 text-done mt-0.5 shrink-0" />
                                ) : (
                                  <Square className="w-4 h-4 text-muted group-hover:text-brand mt-0.5 shrink-0" />
                                )}
                                <span
                                  className={`text-sm ${
                                    checked ? 'line-through text-muted' : 'text-ink'
                                  }`}
                                >
                                  {item}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>

          <aside className="lg:col-span-5 bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl flex flex-col max-h-[600px]">
            <div className="px-5 py-4 border-b border-hairline flex items-center gap-3">
              <MascotAvatar mood="wave" size="sm" />
              <div>
                <h2 className="font-display text-base font-bold text-ink">Pregúntale a {pet.name}</h2>
                <p className="text-xs text-muted">Dudas de esta tarea al instante</p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 min-h-[220px]">
              {chatHistory.length === 0 && (
                <div className="text-sm text-muted bg-canvas border border-hairline rounded-2xl p-4">
                  Ey bro, pregúntame cualquier duda de «{selectedAssignment.title}»: ejemplos, cómo empezar o qué formato usar.
                </div>
              )}
              {chatHistory.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-brand text-white ml-8'
                      : 'bg-canvas border border-hairline text-ink mr-4'
                  }`}
                >
                  {m.text}
                </div>
              ))}
              {chatLoading && (
                <div className="text-xs text-muted px-2">{pet.name} está escribiendo...</div>
              )}
              {chatError && <div className="text-xs text-danger px-2">{chatError}</div>}
            </div>

            <form
              onSubmit={handleAskCapi}
              className="p-3 border-t border-hairline flex items-center gap-2"
            >
              <label htmlFor="capi-task-chat" className="sr-only">
                Pregunta a {pet.name} sobre esta tarea
              </label>
              <input
                id="capi-task-chat"
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ej: ¿cómo empiezo el punto 1?"
                className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-canvas border border-hairline rounded-2xl text-ink focus:outline-none focus:border-brand"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                aria-label={`Enviar pregunta a ${pet.name}`}
                className="p-2.5 bg-brand text-white rounded-2xl hover:bg-brand-hover active:scale-95 transition-all disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </aside>
        </div>
      </div>
    );
  }

  const headerInfo = FILTER_TITLES[filterMode];
  const drilldownCourse = courseDrilldownId
    ? courses.find((c) => c.id === courseDrilldownId) || null
    : null;
  const drilldownBuckets = drilldownCourse
    ? bucketAssignments(assignments.filter((a) => a.courseId === drilldownCourse.id))
    : null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink tracking-tight">
          {drilldownCourse ? drilldownCourse.name : headerInfo.title}
        </h1>
        <p className="text-sm text-muted mt-1">
          {drilldownCourse
            ? drilldownCourse.section || 'Tareas organizadas de esta materia.'
            : headerInfo.subtitle}
        </p>
      </div>

      {/* Horizontal iOS Segmented Control */}
      <div className="flex flex-col gap-3">
        <div
          role="tablist"
          aria-label="Filtrar tareas"
          className="flex items-center gap-1 p-1.5 bg-surface/92 backdrop-blur-md border border-hairline rounded-2xl overflow-x-auto no-scrollbar"
        >
          {tabs.map((tab) => {
            const active = filterMode === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  onFilterModeChange(tab.id);
                  if (tab.id === 'materias') setCourseDrilldownId(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 min-h-[38px] active:scale-[0.97] ${
                  active
                    ? 'bg-brand text-white'
                    : 'text-muted hover:text-ink hover:bg-canvas/70'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`font-mono tabular-nums ${active ? 'text-white/90' : 'text-muted'}`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & course filter (only when viewing lists, not materias overview) */}
        {filterMode !== 'materias' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px] sm:flex-none">
              <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar tarea o materia..."
                aria-label="Buscar tarea o materia"
                className="w-full sm:w-64 pl-9 pr-3 py-2 text-sm bg-surface/92 border border-hairline rounded-2xl text-ink focus:outline-none focus:border-brand min-h-[42px]"
              />
            </div>
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              aria-label="Filtrar por materia"
              className="px-3.5 py-2 text-sm bg-surface/92 border border-hairline rounded-2xl text-ink focus:outline-none focus:border-brand min-h-[42px]"
            >
              <option value="all">Todas las materias</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Materias tab: interactive iOS course cards & drilldown */}
      {filterMode === 'materias' ? (
        drilldownCourse && drilldownBuckets ? (
          <div className="space-y-5">
            <button
              type="button"
              onClick={() => setCourseDrilldownId(null)}
              className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink transition-colors whitespace-nowrap min-h-[40px]"
            >
              <ArrowLeft className="w-4 h-4" />
              Todas las materias
            </button>

            {drilldownBuckets.porEntregar.length === 0 &&
            drilldownBuckets.sinFecha.length === 0 &&
            drilldownBuckets.entregadas.length === 0 ? (
              <div className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl p-10 text-center">
                <BookOpen className="w-8 h-8 text-muted mx-auto mb-2.5" />
                <p className="font-display font-semibold text-ink">
                  Sin tareas registradas en esta materia
                </p>
              </div>
            ) : (
              <>
                {drilldownBuckets.porEntregar.length > 0 && (
                  <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl overflow-hidden">
                    <div className="px-6 py-3.5 border-b border-hairline flex items-center justify-between">
                      <h2 className="font-display text-base font-semibold text-ink">Por entregar</h2>
                      <span className="text-xs font-mono tabular-nums text-muted">
                        {drilldownBuckets.porEntregar.length}
                      </span>
                    </div>
                    <ul className="divide-y divide-hairline">
                      {drilldownBuckets.porEntregar.map(renderTaskRow)}
                    </ul>
                  </section>
                )}

                {drilldownBuckets.sinFecha.length > 0 && (
                  <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl overflow-hidden">
                    <div className="px-6 py-3.5 border-b border-hairline flex items-center justify-between">
                      <h2 className="font-display text-base font-semibold text-ink">Sin fecha límite</h2>
                      <span className="text-xs font-mono tabular-nums text-muted">
                        {drilldownBuckets.sinFecha.length}
                      </span>
                    </div>
                    <ul className="divide-y divide-hairline">
                      {drilldownBuckets.sinFecha.map(renderTaskRow)}
                    </ul>
                  </section>
                )}

                {drilldownBuckets.entregadas.length > 0 && (
                  <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl overflow-hidden">
                    <div className="px-6 py-3.5 border-b border-hairline flex items-center justify-between">
                      <h2 className="font-display text-base font-semibold text-ink">Entregadas</h2>
                      <span className="text-xs font-mono tabular-nums text-done font-semibold">
                        {drilldownBuckets.entregadas.length}
                      </span>
                    </div>
                    <ul className="divide-y divide-hairline">
                      {drilldownBuckets.entregadas.map(renderTaskRow)}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        ) : courseSummaries.length === 0 ? (
          <div className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl p-12 text-center">
            <BookOpen className="w-8 h-8 text-muted mx-auto mb-3" />
            <p className="font-display font-semibold text-ink mb-1">
              Aún no hay materias sincronizadas
            </p>
            <p className="text-sm text-muted">
              Pulsa Actualizar Classroom en Inicio para cargar tus cursos activos.
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {courseSummaries.map((c) => (
              <button
                key={c.courseId}
                type="button"
                onClick={() => setCourseDrilldownId(c.courseId)}
                className="text-left bg-surface/92 backdrop-blur-md border border-hairline hover:border-brand/50 rounded-3xl p-5 flex flex-col justify-between gap-4 active:scale-[0.98] transition-all group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-ink group-hover:text-brand transition-colors line-clamp-2">
                      {c.courseName}
                    </h2>
                    {c.section && (
                      <p className="text-xs text-muted mt-0.5 truncate">{c.section}</p>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted group-hover:text-brand shrink-0 mt-1" />
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted pt-3 border-t border-hairline">
                  <span>
                    <strong className="text-ink">{c.porEntregarCount}</strong> por entregar
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-ink">{c.sinFechaCount}</strong> sin fecha
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-done">{c.entregadasCount}</strong> entregadas
                  </span>
                </div>
              </button>
            ))}
          </div>
        )
      ) : (
        <div className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl overflow-hidden">
          {activeList.length === 0 ? (
            <div className="p-12 text-center">
              <CheckCircle2 className="w-8 h-8 text-muted mx-auto mb-3" />
              <p className="font-display font-semibold text-ink mb-1">
                No hay tareas en este apartado
              </p>
              <p className="text-sm text-muted">
                Cambia de pestaña arriba o ajusta tu búsqueda.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-hairline">{activeList.map(renderTaskRow)}</ul>
          )}
        </div>
      )}
    </div>
  );
};
