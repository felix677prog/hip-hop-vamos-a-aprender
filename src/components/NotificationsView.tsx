import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  CheckSquare,
  Plus,
  Square,
  Trash2,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import type {
  ClassroomAssignment,
  CustomReminder,
  InAppNotification,
  UserSettings,
} from '../types';
import { formatShortDate } from '../utils/assignments';
import {
  createReminder,
  deleteReminder,
  toggleReminderDone,
  updateUserSettings,
} from '../services/firestoreService';
import { usePersonalization } from '../context/PersonalizationContext';
import { MascotAvatar } from './MascotCard';

interface NotificationsViewProps {
  uid: string;
  settings: UserSettings;
  onSettingsChanged: (next: UserSettings) => void;
  assignments: ClassroomAssignment[];
  notifications: InAppNotification[];
  reminders: CustomReminder[];
  onRemindersChanged: (next: CustomReminder[]) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  uid,
  settings,
  onSettingsChanged,
  assignments,
  notifications,
  reminders,
  onRemindersChanged,
}) => {
  const { pet } = usePersonalization();
  const [title, setTitle] = useState('');
  const [assignmentId, setAssignmentId] = useState('');
  const [dateTimeLocal, setDateTimeLocal] = useState(() => {
    const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [note, setNote] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const browserSupported = typeof window !== 'undefined' && 'Notification' in window;
  const permissionState = browserSupported ? Notification.permission : 'denied';

  const handleEnableBrowserPush = async () => {
    if (!browserSupported) {
      setNotice('Tu navegador no admite notificaciones directas.');
      return;
    }
    const perm = await Notification.requestPermission();
    const enabled = perm === 'granted';
    await updateUserSettings(uid, { browserNotifications: enabled });
    onSettingsChanged({ ...settings, browserNotifications: enabled });
    if (enabled) {
      new Notification('Hip-hop vamos a aprender activado', {
        body: '¡Listo bro! Te avisaré directo aquí cuando suban tareas o venzan pronto.',
      });
      setNotice('Notificaciones del navegador activadas.');
    } else {
      setNotice('El navegador bloqueó el permiso. Puedes activarlo en la configuración del sitio.');
    }
  };

  const handleSendTest = () => {
    if (!browserSupported || Notification.permission !== 'granted') {
      setNotice('Activa primero el permiso de notificaciones arriba.');
      return;
    }
    new Notification(`${pet.name} dice: ¡Ey bro!`, {
      body: 'Así te llegarán tus recordatorios al instante, sin esperar correos de Classroom.',
    });
    setNotice('Notificación de prueba enviada.');
  };

  const handleChangeLeadTime = async (hours: number) => {
    await updateUserSettings(uid, { notifyBeforeHours: hours });
    onSettingsChanged({ ...settings, notifyBeforeHours: hours });
    setNotice(`Te avisaremos ${hours} horas antes de cada fecha de entrega.`);
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateTimeLocal) return;
    setBusy(true);
    setNotice(null);
    try {
      const linked = assignments.find((a) => a.assignmentKey === assignmentId);
      const iso = new Date(dateTimeLocal).toISOString();
      const created = await createReminder(uid, {
        title,
        assignmentId: linked?.assignmentKey || '',
        courseName: linked?.courseName || '',
        triggerAtIso: iso,
        note,
      });
      onRemindersChanged(
        [...reminders, created].sort((a, b) => Date.parse(a.triggerAtIso) - Date.parse(b.triggerAtIso))
      );
      setTitle('');
      setNote('');
      setAssignmentId('');
      setNotice('Recordatorio guardado.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Error al guardar recordatorio.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDone = async (r: CustomReminder) => {
    await toggleReminderDone(uid, r.id, !r.done);
    onRemindersChanged(reminders.map((x) => (x.id === r.id ? { ...x, done: !x.done } : x)));
  };

  const handleDelete = async (id: string) => {
    await deleteReminder(uid, id);
    onRemindersChanged(reminders.filter((x) => x.id !== id));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink tracking-tight">
          Alertas y recordatorios directos
        </h1>
        <p className="text-sm text-muted mt-1">
          Entérate en el momento sin depender de correos tardíos de Classroom.
        </p>
      </div>

      {/* Preferences card */}
      <section className="bg-surface border border-hairline rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <MascotAvatar mood="alert" size="md" />
            <div>
              <h2 className="font-display text-lg font-bold text-ink">
                Avisos en tiempo real de {pet.name}
              </h2>
              <p className="text-sm text-muted">
                Estado del navegador:{' '}
                <strong className="text-ink">
                  {permissionState === 'granted'
                    ? 'Activadas'
                    : permissionState === 'denied'
                    ? 'Bloqueadas o no disponibles'
                    : 'Sin activar'}
                </strong>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleEnableBrowserPush}
              className="inline-flex items-center gap-2 px-4 py-2 bg-brand text-white text-sm font-semibold rounded-lg hover:bg-brand-hover whitespace-nowrap"
            >
              <BellRing className="w-4 h-4" />
              {permissionState === 'granted' ? 'Re-verificar permiso' : 'Activar alertas'}
            </button>
            {permissionState === 'granted' && (
              <button
                type="button"
                onClick={handleSendTest}
                className="px-4 py-2 bg-canvas border border-hairline text-ink text-sm font-medium rounded-lg hover:bg-surface whitespace-nowrap"
              >
                Probar aviso
              </button>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-hairline flex flex-wrap items-center justify-between gap-4">
          <span className="text-sm font-medium text-ink">
            ¿Con cuánta anticipación te aviso antes de que venza una tarea?
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {[2, 6, 12, 24, 48, 72].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => void handleChangeLeadTime(h)}
                className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  settings.notifyBeforeHours === h
                    ? 'bg-brand text-white'
                    : 'bg-canvas border border-hairline text-muted hover:text-ink'
                }`}
              >
                {h}h
              </button>
            ))}
          </div>
        </div>

        {notice && (
          <p className="text-xs text-brand bg-brand-soft rounded-lg px-3.5 py-2">{notice}</p>
        )}
      </section>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Live detected alerts */}
        <section className="lg:col-span-5 bg-surface border border-hairline rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-hairline flex items-center gap-2">
            <Bell className="w-4 h-4 text-brand" />
            <h2 className="font-display text-lg font-semibold text-ink">
              Alertas detectadas ({notifications.length})
            </h2>
          </div>
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted">
              Todo tranquilo por ahora. Cuando una tarea entre en tu ventana de {settings.notifyBeforeHours}h aparecerá aquí.
            </div>
          ) : (
            <ul className="divide-y divide-hairline">
              {notifications.map((n) => (
                <li key={n.id} className="px-6 py-4 flex items-start gap-3">
                  <AlertTriangle
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      n.kind === 'overdue' ? 'text-danger' : 'text-alert'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-semibold text-ink">{n.title}</p>
                    <p className="text-xs text-muted mt-0.5">{n.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Custom reminders */}
        <section className="lg:col-span-7 bg-surface border border-hairline rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-ink">
            Mis recordatorios personalizados
          </h2>

          <form onSubmit={handleCreateReminder} className="grid sm:grid-cols-2 gap-3 bg-canvas border border-hairline rounded-xl p-4">
            <div className="sm:col-span-2">
              <label htmlFor="rem-title" className="block text-xs font-semibold text-muted mb-1">
                ¿Qué te recuerdo?
              </label>
              <input
                id="rem-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej: Empezar portada y conclusiones"
                className="w-full px-3.5 py-2 text-sm bg-surface border border-hairline rounded-lg focus:outline-none focus:border-brand"
              />
            </div>

            <div>
              <label htmlFor="rem-date" className="block text-xs font-semibold text-muted mb-1">
                Fecha y hora
              </label>
              <input
                id="rem-date"
                type="datetime-local"
                required
                value={dateTimeLocal}
                onChange={(e) => setDateTimeLocal(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-surface border border-hairline rounded-lg focus:outline-none focus:border-brand"
              />
            </div>

            <div>
              <label htmlFor="rem-task" className="block text-xs font-semibold text-muted mb-1">
                Tarea relacionada (opcional)
              </label>
              <select
                id="rem-task"
                value={assignmentId}
                onChange={(e) => setAssignmentId(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-surface border border-hairline rounded-lg focus:outline-none focus:border-brand"
              >
                <option value="">Ninguna</option>
                {assignments.map((a) => (
                  <option key={a.assignmentKey} value={a.assignmentKey}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 flex items-center justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand text-white text-xs font-semibold rounded-lg hover:bg-brand-hover disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                Agregar recordatorio
              </button>
            </div>
          </form>

          {reminders.length === 0 ? (
            <p className="text-sm text-muted text-center py-4">
              Aún no creas recordatorios propios.
            </p>
          ) : (
            <ul className="divide-y divide-hairline">
              {reminders.map((r) => (
                <li key={r.id} className="py-3 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void handleToggleDone(r)}
                    className="flex items-start gap-2.5 text-left min-w-0"
                  >
                    {r.done ? (
                      <CheckSquare className="w-4 h-4 text-done mt-0.5 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-muted mt-0.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          r.done ? 'line-through text-muted' : 'text-ink'
                        }`}
                      >
                        {r.title}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-muted font-mono tabular-nums mt-0.5">
                        <Clock className="w-3 h-3" />
                        <span>{formatShortDate(r.triggerAtIso)}</span>
                        {r.courseName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans truncate">{r.courseName}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(r.id)}
                    aria-label={`Eliminar recordatorio ${r.title}`}
                    className="p-1.5 text-muted hover:text-danger shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
