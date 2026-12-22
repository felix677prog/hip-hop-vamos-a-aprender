import React from 'react';
import {
  ArrowRight,
  Bell,
  Clock,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import type {
  ClassroomAnnouncement,
  ClassroomAssignment,
  ClassroomCourse,
  InAppNotification,
  MascotMood,
} from '../types';
import {
  classifyUrgency,
  formatRelativeDue,
  formatShortDate,
  isSubmissionDone,
  urgencyLabel,
} from '../utils/assignments';
import { usePersonalization } from '../context/PersonalizationContext';
import { MascotAvatar } from './MascotCard';

interface HomeViewProps {
  studentName: string;
  courses: ClassroomCourse[];
  assignments: ClassroomAssignment[];
  announcements: ClassroomAnnouncement[];
  notifications: InAppNotification[];
  capiBrief: string;
  capiBriefLoading: boolean;
  capiBriefError: string | null;
  onRefreshBrief: () => void;
  onOpenAssignment: (assignment: ClassroomAssignment) => void;
  onNavigateTab: (tab: 'tareas' | 'escaner' | 'equipos' | 'alertas') => void;
  onSync: () => void;
  isSyncing: boolean;
}

export const HomeView: React.FC<HomeViewProps> = ({
  studentName,
  courses,
  assignments,
  announcements,
  notifications,
  capiBrief,
  capiBriefLoading,
  capiBriefError,
  onRefreshBrief,
  onOpenAssignment,
  onNavigateTab,
  onSync,
  isSyncing,
}) => {
  const { pet } = usePersonalization();
  const firstName = studentName.split(' ')[0] || 'bro';
  const pending = assignments.filter((a) => !isSubmissionDone(a.submissionState));
  const submitted = assignments.filter((a) => isSubmissionDone(a.submissionState));
  const urgent = pending.filter((a) => {
    const u = classifyUrgency(a.dueDateIso, a.submissionState);
    return u === 'urgent_24h' || u === 'soon_3d' || u === 'overdue';
  });
  const overdue = pending.filter((a) => classifyUrgency(a.dueDateIso, a.submissionState) === 'overdue');

  let mood: MascotMood = 'wave';
  if (overdue.length > 0 || urgent.some((a) => classifyUrgency(a.dueDateIso, a.submissionState) === 'urgent_24h')) {
    mood = 'alert';
  } else if (pending.length === 0 && submitted.length > 0) {
    mood = 'celebrate';
  } else if (pending.length > 0) {
    mood = 'focus';
  }

  const fallbackGreeting =
    pending.length === 0
      ? `¡Qué onda, ${firstName}! No tienes tareas pendientes en Classroom ahorita. Disfruta el respiro o adelanta apuntes.`
      : overdue.length > 0
      ? `Ey ${firstName}, ojo que traes ${overdue.length} ${overdue.length === 1 ? 'entrega vencida' : 'entregas vencidas'} y ${pending.length} pendientes. Le entramos juntos a la más rápida.`
      : `¿Qué tal, ${firstName}? Tienes ${pending.length} ${pending.length === 1 ? 'tarea pendiente' : 'tareas pendientes'}. Vamos a revisar la que vence pronto.`;

  const topQueue = pending.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Pet Companion Hero Card */}
      <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-6">
        <MascotAvatar mood={mood} size="lg" float />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 text-xs text-muted mb-1.5">
            <span className="font-semibold text-brand">{pet.name}</span>
            <span aria-hidden="true">·</span>
            <span>Tu gato compañero de Classroom</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink tracking-tight leading-snug mb-2">
            {capiBriefLoading ? 'Revisando tus entregas...' : capiBrief || fallbackGreeting}
          </h1>
          {capiBriefError && (
            <p className="text-xs text-danger mb-2">{capiBriefError}</p>
          )}
          <div className="flex flex-wrap items-center gap-3 mt-4">
            {topQueue[0] ? (
              <button
                type="button"
                onClick={() => onOpenAssignment(topQueue[0])}
                className="inline-flex items-center gap-2 px-4 py-2 bg-brand text-white text-sm font-semibold rounded-lg hover:bg-brand-hover transition-colors whitespace-nowrap"
              >
                Ver tarea prioritaria
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateTab('escaner')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-brand text-white text-sm font-semibold rounded-lg hover:bg-brand-hover transition-colors whitespace-nowrap"
              >
                Abrir escáner PDF
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onRefreshBrief}
              disabled={capiBriefLoading}
              className="inline-flex items-center gap-2 px-4 py-2 bg-canvas border border-hairline text-ink text-sm font-medium rounded-lg hover:bg-surface transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4 text-brand" />
              {capiBriefLoading ? 'Pensando...' : `Preguntar a ${pet.name}`}
            </button>
          </div>
        </div>
      </section>

      {/* 4-column real Classroom KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-hairline rounded-2xl p-5">
          <div className="text-xs text-muted mb-1">Por entregar</div>
          <div className="font-display text-3xl font-bold text-ink tabular-nums">{pending.length}</div>
        </div>
        <div className="bg-surface border border-hairline rounded-2xl p-5">
          <div className="text-xs text-muted mb-1">Vencen pronto / vencidas</div>
          <div className={`font-display text-3xl font-bold tabular-nums ${urgent.length > 0 ? 'text-alert' : 'text-ink'}`}>
            {urgent.length}
          </div>
        </div>
        <div className="bg-surface border border-hairline rounded-2xl p-5">
          <div className="text-xs text-muted mb-1">Entregadas</div>
          <div className="font-display text-3xl font-bold text-done tabular-nums">{submitted.length}</div>
        </div>
        <div className="bg-surface border border-hairline rounded-2xl p-5">
          <div className="text-xs text-muted mb-1">Materias activas</div>
          <div className="font-display text-3xl font-bold text-ink tabular-nums">{courses.length}</div>
        </div>
      </section>

      {/* Two-column body: Priority queue + Direct alerts / announcements */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-surface border border-hairline rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-hairline flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-ink">Entregas prioritarias</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('tareas')}
              className="text-sm font-medium text-brand hover:text-brand-hover whitespace-nowrap"
            >
              Ver todas
            </button>
          </div>

          {topQueue.length === 0 ? (
            <div className="p-10 text-center">
              <CheckCircle2 className="w-8 h-8 text-done mx-auto mb-3" />
              <p className="font-display font-semibold text-ink mb-1">
                {courses.length === 0
                  ? 'No encontramos cursos activos en tu Classroom'
                  : 'Todo al día por ahora'}
              </p>
              <p className="text-sm text-muted mb-4">
                {courses.length === 0
                  ? 'Asegúrate de haber iniciado sesión con tu cuenta escolar de Google.'
                  : 'No hay tareas pendientes en tus materias activas.'}
              </p>
              <button
                type="button"
                onClick={onSync}
                disabled={isSyncing}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-canvas border border-hairline rounded-lg hover:bg-surface"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                Volver a sincronizar
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-hairline">
              {topQueue.map((task) => {
                const status = classifyUrgency(task.dueDateIso, task.submissionState);
                const statusClass =
                  status === 'overdue'
                    ? 'text-danger'
                    : status === 'urgent_24h'
                    ? 'text-alert'
                    : 'text-muted';
                return (
                  <li key={task.assignmentKey}>
                    <button
                      type="button"
                      onClick={() => onOpenAssignment(task)}
                      className="w-full text-left px-6 py-4 hover:bg-canvas transition-colors flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-muted mb-1 truncate">
                          <span className="truncate">{task.courseName}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold whitespace-nowrap ${statusClass}`}>
                            {urgencyLabel(status)}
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
                        </div>
                        <p className="text-sm font-semibold text-ink truncate">{task.title}</p>
                        <div className="flex items-center gap-1.5 text-xs text-muted mt-1 font-mono tabular-nums">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatRelativeDue(task.dueDateIso)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatShortDate(task.dueDateIso)}</span>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-muted shrink-0" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="lg:col-span-5 space-y-6">
          {/* Direct Alerts */}
          <section className="bg-surface border border-hairline rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-hairline flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
                <Bell className="w-4 h-4 text-brand" />
                Avisos directos
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('alertas')}
                className="text-sm font-medium text-brand hover:text-brand-hover whitespace-nowrap"
              >
                Configurar
              </button>
            </div>
            {notifications.length === 0 ? (
              <div className="px-6 py-8 text-sm text-muted text-center">
                Sin avisos urgentes en este momento.
              </div>
            ) : (
              <ul className="divide-y divide-hairline">
                {notifications.slice(0, 4).map((n) => (
                  <li key={n.id} className="px-6 py-3.5">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          n.kind === 'overdue' ? 'text-danger' : 'text-alert'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">{n.title}</p>
                        <p className="text-xs text-muted mt-0.5">{n.body}</p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Recent Announcements */}
          <section className="bg-surface border border-hairline rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-hairline">
              <h2 className="font-display text-lg font-semibold text-ink">Últimos anuncios</h2>
            </div>
            {announcements.length === 0 ? (
              <div className="px-6 py-8 text-sm text-muted text-center">
                Tus profes no han publicado anuncios recientes.
              </div>
            ) : (
              <ul className="divide-y divide-hairline">
                {announcements.slice(0, 3).map((ann) => (
                  <li key={ann.id} className="px-6 py-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-muted mb-1">
                      <span className="truncate font-medium">{ann.courseName}</span>
                      {ann.alternateLink && (
                        <a
                          href={ann.alternateLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-brand hover:underline whitespace-nowrap shrink-0"
                        >
                          Abrir
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <p className="text-sm text-ink line-clamp-3 leading-relaxed">{ann.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
