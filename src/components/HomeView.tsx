import React, { useMemo } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Inbox,
  RefreshCw,
  ScanLine,
  Sparkles,
} from 'lucide-react';
import type {
  AssignmentFilterMode,
  ClassroomAnnouncement,
  ClassroomAssignment,
  ClassroomCourse,
  InAppNotification,
  MascotMood,
} from '../types';
import {
  bucketAssignments,
  classifyUrgency,
  formatRelativeDue,
  formatShortDate,
  summarizeTaskPreview,
  urgencyLabel,
} from '../utils/assignments';
import { usePersonalization } from '../context/PersonalizationContext';
import { MascotAvatar } from './MascotCard';

interface HomeViewProps {
  studentName: string;
  userEmail?: string;
  userPhoto?: string;
  courses: ClassroomCourse[];
  assignments: ClassroomAssignment[];
  announcements: ClassroomAnnouncement[];
  notifications: InAppNotification[];
  capiBrief: string;
  capiBriefLoading: boolean;
  capiBriefError: string | null;
  needsClassroomReconnect: boolean;
  lastSyncedAtIso: string;
  onRefreshBrief: () => void;
  onOpenAssignment: (assignment: ClassroomAssignment) => void;
  onOpenFilteredTasks: (mode: AssignmentFilterMode) => void;
  onNavigateTab: (tab: 'tareas' | 'escaner' | 'equipos' | 'alertas' | 'personalizar') => void;
  onReconnectAndSync: () => void;
  isSyncing: boolean;
}

export const HomeView: React.FC<HomeViewProps> = ({
  studentName,
  userEmail,
  userPhoto,
  courses,
  assignments,
  announcements,
  notifications,
  capiBrief,
  capiBriefLoading,
  capiBriefError,
  needsClassroomReconnect,
  lastSyncedAtIso,
  onRefreshBrief,
  onOpenAssignment,
  onOpenFilteredTasks,
  onNavigateTab,
  onReconnectAndSync,
  isSyncing,
}) => {
  const { pet } = usePersonalization();
  const firstName = studentName.split(' ')[0] || 'bro';

  const buckets = useMemo(() => bucketAssignments(assignments), [assignments]);
  const totalTracked =
    buckets.porEntregar.length + buckets.entregadas.length + buckets.pasadas.length;
  const progressPct =
    totalTracked > 0 ? Math.round((buckets.entregadas.length / totalTracked) * 100) : 0;

  let mood: MascotMood = 'wave';
  if (buckets.vencenPronto.some((a) => classifyUrgency(a.dueDateIso, a.submissionState) === 'urgent_24h')) {
    mood = 'alert';
  } else if (buckets.porEntregar.length === 0 && buckets.entregadas.length > 0) {
    mood = 'celebrate';
  } else if (buckets.porEntregar.length > 0) {
    mood = 'focus';
  }

  const fallbackGreeting =
    buckets.porEntregar.length === 0
      ? `¡Todo tranquilo, ${firstName}! No tienes entregas próximas con fecha límite.`
      : buckets.vencenPronto.length > 0
      ? `Hola, ${firstName}. Tienes ${buckets.vencenPronto.length} ${buckets.vencenPronto.length === 1 ? 'entrega cercana' : 'entregas cercanas'} para enfocarte hoy.`
      : `Hola, ${firstName}. Llevas ${buckets.porEntregar.length} ${buckets.porEntregar.length === 1 ? 'tarea por entregar' : 'tareas por entregar'} con buen margen.`;

  const upcomingQueue = buckets.porEntregar.slice(0, 5);

  const syncedLabel = useMemo(() => {
    if (!lastSyncedAtIso) return '';
    const d = new Date(lastSyncedAtIso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('es-MX', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  }, [lastSyncedAtIso]);

  return (
    <div className="space-y-6">
      {/* Clean iOS-style Profile & Companion Hub */}
      <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl p-5 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab('personalizar')}
            className="flex items-center gap-3.5 min-w-0 text-left group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand active:scale-[0.99] transition-transform"
            aria-label="Abrir perfil y personalización"
          >
            {userPhoto ? (
              <img
                src={userPhoto}
                alt={studentName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover border border-hairline shrink-0"
              />
            ) : (
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-brand-soft text-brand font-display text-lg font-bold flex items-center justify-center shrink-0">
                {firstName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <span className="truncate">{userEmail || 'Sesión guardada en este dispositivo'}</span>
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight truncate group-hover:text-brand transition-colors">
                {studentName}
              </h1>
              {syncedLabel && (
                <p className="text-xs text-muted mt-0.5 tabular-nums">
                  Actualizado {syncedLabel}
                </p>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={onReconnectAndSync}
            disabled={isSyncing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-canvas border border-hairline text-xs font-semibold text-ink hover:bg-brand-soft hover:text-brand hover:border-brand/30 active:scale-[0.97] transition-all whitespace-nowrap shrink-0 min-h-[40px] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing
              ? 'Sincronizando...'
              : needsClassroomReconnect
              ? 'Actualizar Classroom'
              : 'Sincronizar'}
          </button>
        </div>

        {/* Companion message row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-4 border-t border-hairline">
          <MascotAvatar mood={mood} size="md" float />
          <div className="flex-1 min-w-0 space-y-2.5">
            <p className="text-sm sm:text-base font-medium text-ink leading-relaxed">
              {capiBriefLoading ? 'Revisando tus entregas...' : capiBrief || fallbackGreeting}
            </p>
            {capiBriefError && (
              <p className="text-xs text-danger">{capiBriefError}</p>
            )}

            {/* Calm progress bar */}
            {totalTracked > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs text-muted tabular-nums">
                  <span>Progreso de entregas con fecha</span>
                  <span className="font-semibold text-ink">
                    {buckets.entregadas.length}/{totalTracked} · {progressPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-canvas overflow-hidden">
                  <div
                    className="h-full w-full rounded-full bg-brand transition-transform duration-300 origin-left"
                    style={{ transform: `scaleX(${Math.min(100, Math.max(0, progressPct)) / 100})` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onRefreshBrief}
                disabled={capiBriefLoading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-brand text-white text-xs sm:text-sm font-semibold hover:bg-brand-hover active:scale-[0.98] transition-all whitespace-nowrap min-h-[40px] disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                {capiBriefLoading ? 'Pensando...' : `Preguntar a ${pet.name}`}
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('escaner')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-canvas border border-hairline text-ink text-xs sm:text-sm font-medium hover:bg-surface active:scale-[0.98] transition-all whitespace-nowrap min-h-[40px]"
              >
                <ScanLine className="w-4 h-4 text-brand" />
                Escanear PDF
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive iOS Bento KPI Tiles — every tile navigates straight to its filtered view */}
      <section aria-label="Resumen interactivo de tareas" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onOpenFilteredTasks('por_entregar')}
          className="text-left bg-surface/92 backdrop-blur-md border border-hairline hover:border-brand/50 rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3 active:scale-[0.97] transition-all group min-h-[112px]"
        >
          <div className="flex items-center justify-between gap-2 text-muted">
            <CalendarClock className="w-4 h-4 text-brand shrink-0" />
            <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-ink tabular-nums leading-none">
              {buckets.porEntregar.length}
            </div>
            <div className="text-xs font-medium text-muted mt-1.5">Por entregar</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenFilteredTasks('vencen_pronto')}
          className="text-left bg-surface/92 backdrop-blur-md border border-hairline hover:border-alert/60 rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3 active:scale-[0.97] transition-all group min-h-[112px]"
        >
          <div className="flex items-center justify-between gap-2 text-muted">
            <Clock className={`w-4 h-4 shrink-0 ${buckets.vencenPronto.length > 0 ? 'text-alert' : 'text-muted'}`} />
            <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
          <div>
            <div
              className={`font-display text-3xl font-bold tabular-nums leading-none ${
                buckets.vencenPronto.length > 0 ? 'text-alert' : 'text-ink'
              }`}
            >
              {buckets.vencenPronto.length}
            </div>
            <div className="text-xs font-medium text-muted mt-1.5">Vencen pronto</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenFilteredTasks('entregadas')}
          className="text-left bg-surface/92 backdrop-blur-md border border-hairline hover:border-done/60 rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3 active:scale-[0.97] transition-all group min-h-[112px]"
        >
          <div className="flex items-center justify-between gap-2 text-muted">
            <CheckCircle2 className="w-4 h-4 text-done shrink-0" />
            <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-done tabular-nums leading-none">
              {buckets.entregadas.length}
            </div>
            <div className="text-xs font-medium text-muted mt-1.5">Entregadas</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenFilteredTasks('sin_fecha')}
          className="text-left bg-surface/92 backdrop-blur-md border border-hairline hover:border-brand/50 rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3 active:scale-[0.97] transition-all group min-h-[112px]"
        >
          <div className="flex items-center justify-between gap-2 text-muted">
            <Inbox className="w-4 h-4 text-muted group-hover:text-brand transition-colors shrink-0" />
            <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-ink tabular-nums leading-none">
              {buckets.sinFecha.length}
            </div>
            <div className="text-xs font-medium text-muted mt-1.5">Sin fecha</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenFilteredTasks('materias')}
          className="col-span-2 md:col-span-1 text-left bg-surface/92 backdrop-blur-md border border-hairline hover:border-brand/50 rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3 active:scale-[0.97] transition-all group min-h-[112px]"
        >
          <div className="flex items-center justify-between gap-2 text-muted">
            <BookOpen className="w-4 h-4 text-brand shrink-0" />
            <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-ink tabular-nums leading-none">
              {courses.length}
            </div>
            <div className="text-xs font-medium text-muted mt-1.5">Materias activas</div>
          </div>
        </button>
      </section>

      {/* Main two-column workspace */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-hairline flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">Próximas entregas</h2>
                <p className="text-xs text-muted">Solo tareas pendientes con fecha límite vigente</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenFilteredTasks('por_entregar')}
                className="text-xs sm:text-sm font-semibold text-brand hover:text-brand-hover whitespace-nowrap shrink-0"
              >
                Ver todas
              </button>
            </div>

            {upcomingQueue.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="w-8 h-8 text-done mx-auto mb-2.5" />
                <p className="font-display font-semibold text-ink mb-1">
                  {courses.length === 0
                    ? 'Sincroniza tu cuenta para ver tus materias'
                    : 'No hay entregas próximas con fecha'}
                </p>
                <p className="text-sm text-muted mb-4">
                  {buckets.sinFecha.length > 0
                    ? `Tienes ${buckets.sinFecha.length} ${buckets.sinFecha.length === 1 ? 'tarea' : 'tareas'} en el apartado Sin fecha.`
                    : 'Disfruta tu ritmo y revisa cuando gustes.'}
                </p>
                {buckets.sinFecha.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onOpenFilteredTasks('sin_fecha')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-brand text-white rounded-2xl hover:bg-brand-hover active:scale-[0.98] transition-all"
                  >
                    Ver sin fecha ({buckets.sinFecha.length})
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onReconnectAndSync}
                    disabled={isSyncing}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-canvas border border-hairline rounded-2xl hover:bg-surface active:scale-[0.98] transition-all"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    {needsClassroomReconnect ? 'Actualizar Classroom' : 'Sincronizar ahora'}
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-hairline">
                {upcomingQueue.map((task) => {
                  const status = classifyUrgency(task.dueDateIso, task.submissionState);
                  const statusClass =
                    status === 'urgent_24h' ? 'text-alert font-semibold' : 'text-muted';
                  return (
                    <li key={task.assignmentKey}>
                      <button
                        type="button"
                        onClick={() => onOpenAssignment(task)}
                        className="w-full text-left px-6 py-4 hover:bg-canvas/70 active:scale-[0.995] transition-all flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                            <span className="font-semibold text-brand truncate max-w-[200px]">
                              {task.courseName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className={`whitespace-nowrap ${statusClass}`}>
                              {urgencyLabel(status)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums whitespace-nowrap">
                              {formatRelativeDue(task.dueDateIso)}
                            </span>
                          </div>
                          <p className="text-sm sm:text-base font-semibold text-ink truncate">
                            {task.title}
                          </p>
                          <p className="text-xs text-muted line-clamp-1">
                            {summarizeTaskPreview(task.description, 95)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="hidden sm:block text-[11px] font-mono tabular-nums text-muted">
                            {formatShortDate(task.dueDateIso)}
                          </span>
                          <ChevronRight className="w-4 h-4 text-muted" />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Dedicated Sin fecha shortcut card */}
          {buckets.sinFecha.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenFilteredTasks('sin_fecha')}
              className="w-full text-left bg-surface/92 backdrop-blur-md border border-hairline hover:border-brand/50 rounded-3xl px-6 py-4 flex items-center justify-between gap-4 active:scale-[0.99] transition-all group"
            >
              <div className="min-w-0 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-canvas border border-hairline flex items-center justify-center shrink-0">
                  <Inbox className="w-5 h-5 text-brand" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    Apartado: Tareas sin fecha límite
                  </p>
                  <p className="text-xs text-muted truncate">
                    {buckets.sinFecha.length}{' '}
                    {buckets.sinFecha.length === 1 ? 'actividad separada' : 'actividades separadas'}{' '}
                    de tus entregas con fecha
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted group-hover:text-brand group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          )}
        </div>

        {/* Right column: Calm alerts + announcements */}
        <div className="lg:col-span-5 space-y-5">
          <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-hairline flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
                <Bell className="w-4 h-4 text-brand" />
                Avisos próximos
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('alertas')}
                className="text-xs sm:text-sm font-semibold text-brand hover:text-brand-hover whitespace-nowrap"
              >
                Configurar
              </button>
            </div>
            {notifications.length === 0 ? (
              <div className="px-6 py-7 text-sm text-muted text-center">
                Todo en calma. Sin avisos próximos por ahora.
              </div>
            ) : (
              <ul className="divide-y divide-hairline">
                {notifications.slice(0, 4).map((n) => (
                  <li key={n.id} className="px-6 py-3.5">
                    <p className="text-sm font-semibold text-ink">{n.title}</p>
                    <p className="text-xs text-muted mt-0.5">{n.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-hairline">
              <h2 className="font-display text-lg font-semibold text-ink">Últimos anuncios</h2>
            </div>
            {announcements.length === 0 ? (
              <div className="px-6 py-7 text-sm text-muted text-center">
                Sin anuncios recientes en tus materias.
              </div>
            ) : (
              <ul className="divide-y divide-hairline">
                {announcements.slice(0, 3).map((ann) => (
                  <li key={ann.id} className="px-6 py-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-muted mb-1">
                      <span className="truncate font-medium text-ink">{ann.courseName}</span>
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
