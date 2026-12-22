import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  CheckSquare,
  Clock,
  Plus,
  Send,
  Square,
  Trash2,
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
import {
  getPushStatus,
  isNotificationsSupported,
  sendServerPushTest,
  showTrayNotification,
  subscribeDeviceToWebPush,
  syncScheduledRemindersToServer,
  unsubscribeDeviceFromWebPush,
  type PushStatus,
} from '../services/pushService';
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
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [testingNow, setTestingNow] = useState(false);
  const [testingDelayed, setTestingDelayed] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushStatus>({
    supported: isNotificationsSupported(),
    swSupported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    pushSupported: typeof window !== 'undefined' && 'PushManager' in window,
    permission: isNotificationsSupported() ? Notification.permission : 'unsupported',
    serverReachable: true,
    serverConfigured: false,
    configIssue: null,
    subscribed: false,
  });

  const refreshStatus = useCallback(async () => {
    const status = await getPushStatus();
    setPushStatus(status);
    return status;
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const handleEnableAlerts = async () => {
    setBusy(true);
    setNotice(null);
    try {
      if (!isNotificationsSupported()) {
        setNotice({
          kind: 'err',
          text: 'Este navegador no admite notificaciones. Abre la app desde Chrome en Android.',
        });
        return;
      }

      const perm = await Notification.requestPermission();
      const enabled = perm === 'granted';
      await updateUserSettings(uid, { browserNotifications: enabled });
      onSettingsChanged({ ...settings, browserNotifications: enabled });

      if (!enabled) {
        await refreshStatus();
        setNotice({
          kind: 'err',
          text:
            perm === 'denied'
              ? 'El permiso quedó bloqueado. En Android: mantén pulsado el ícono de la app → Información → Notificaciones y actívalas.'
              : 'No se otorgó el permiso de notificaciones.',
        });
        return;
      }

      const subResult = await subscribeDeviceToWebPush();
      await showTrayNotification(
        `${pet.name} listo en tu bandeja`,
        subResult.subscribed
          ? 'Ya recibirás avisos con ícono, vibración y sonido incluso con la app cerrada.'
          : 'Notificaciones de bandeja activadas en este dispositivo.',
        { tag: 'welcome-alert', url: '/?tab=alertas' }
      );
      await syncScheduledRemindersToServer(reminders);
      await refreshStatus();

      if (subResult.subscribed) {
        setNotice({
          kind: 'ok',
          text: 'Listo: tu Android ya está conectado para recibir alertas con la app cerrada.',
        });
      } else if (!subResult.serverReachable) {
        setNotice({
          kind: 'warn',
          text:
            subResult.error ||
            'Avisos locales activados, pero el servidor aún está despertando o sin conexión.',
        });
      } else if (!subResult.serverConfigured) {
        setNotice({
          kind: 'warn',
          text:
            subResult.error ||
            'Avisos locales activados. Para recibirlos con la app cerrada, falta configurar las claves VAPID en Render.',
        });
      } else {
        setNotice({
          kind: 'warn',
          text: subResult.error || 'Se activó el permiso local, pero no se pudo conectar el push en segundo plano.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await unsubscribeDeviceFromWebPush();
      await updateUserSettings(uid, { browserNotifications: false });
      onSettingsChanged({ ...settings, browserNotifications: false });
      await refreshStatus();
      setNotice({
        kind: 'ok',
        text: 'Se desconectaron las notificaciones en segundo plano para este dispositivo.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSendTestNow = async () => {
    setTestingNow(true);
    setNotice(null);
    try {
      if (!isNotificationsSupported() || Notification.permission !== 'granted') {
        setNotice({
          kind: 'warn',
          text: 'Primero pulsa «Activar alertas» arriba.',
        });
        return;
      }
      const shown = await showTrayNotification(
        `${pet.name} dice: ¡Ey bro!`,
        'Así llegan tus recordatorios a la bandeja de tu Android con ícono, vibración y sonido.',
        { tag: `local-test-${Date.now()}`, url: '/?tab=alertas' }
      );
      setNotice(
        shown
          ? {
              kind: 'ok',
              text: 'Aviso enviado a la bandeja de tu celular. Desliza hacia abajo para verlo.',
            }
          : {
              kind: 'err',
              text: 'Android no mostró el aviso. Revisa los permisos del sistema y el modo No molestar.',
            }
      );
    } finally {
      setTestingNow(false);
    }
  };

  const handleSendTestDelayed = async () => {
    setTestingDelayed(true);
    setNotice(null);
    try {
      if (!isNotificationsSupported() || Notification.permission !== 'granted') {
        setNotice({
          kind: 'warn',
          text: 'Primero pulsa «Activar alertas» arriba.',
        });
        return;
      }

      if (!pushStatus.subscribed) {
        const subResult = await subscribeDeviceToWebPush();
        await refreshStatus();
        if (!subResult.subscribed) {
          setNotice({
            kind: 'warn',
            text: !subResult.serverReachable
              ? subResult.error || 'El servidor está despertando o sin conexión. Intenta de nuevo en unos segundos.'
              : !subResult.serverConfigured
              ? `${subResult.error || 'Falta agregar VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en Render.'} Mientras tanto puedes usar «Probar ahora».`
              : subResult.error || 'No se pudo suscribir este dispositivo a Web Push.',
          });
          return;
        }
      }

      const result = await sendServerPushTest({
        delaySeconds: 5,
        title: `${pet.name} en segundo plano`,
        body: 'Prueba real recibida incluso con la app minimizada o cerrada.',
        url: '/?tab=alertas',
      });

      if (result.ok) {
        setNotice({
          kind: 'ok',
          text: 'Enviado. Minimiza o cierra la app ahora: en 5 segundos llegará a tu bandeja.',
        });
      } else {
        setNotice({
          kind: 'err',
          text: result.error || 'No se pudo programar la prueba en 5 s.',
        });
      }
    } finally {
      setTestingDelayed(false);
    }
  };

  const handleChangeLeadTime = async (hours: number) => {
    await updateUserSettings(uid, { notifyBeforeHours: hours });
    onSettingsChanged({ ...settings, notifyBeforeHours: hours });
    setNotice({
      kind: 'ok',
      text: `Te avisaremos ${hours} horas antes de cada fecha de entrega.`,
    });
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
      const updated = [...reminders, created].sort(
        (a, b) => Date.parse(a.triggerAtIso) - Date.parse(b.triggerAtIso)
      );
      onRemindersChanged(updated);
      await syncScheduledRemindersToServer(updated);
      setTitle('');
      setNote('');
      setAssignmentId('');
      setNotice({
        kind: 'ok',
        text: pushStatus.subscribed
          ? 'Recordatorio guardado y programado para tu bandeja.'
          : 'Recordatorio guardado. Activa alertas arriba para recibirlo en tu celular.',
      });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error al guardar recordatorio.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDone = async (r: CustomReminder) => {
    await toggleReminderDone(uid, r.id, !r.done);
    const updated = reminders.map((x) => (x.id === r.id ? { ...x, done: !x.done } : x));
    onRemindersChanged(updated);
    await syncScheduledRemindersToServer(updated);
  };

  const handleDelete = async (id: string) => {
    await deleteReminder(uid, id);
    const updated = reminders.filter((x) => x.id !== id);
    onRemindersChanged(updated);
    await syncScheduledRemindersToServer(updated);
  };

  const permissionLabel =
    pushStatus.permission === 'granted'
      ? 'Permitidas'
      : pushStatus.permission === 'denied'
      ? 'Bloqueadas en el sistema'
      : pushStatus.permission === 'unsupported'
      ? 'No compatible'
      : 'Sin activar';

  const backgroundLabel = pushStatus.subscribed
    ? 'Conectado (app cerrada)'
    : !pushStatus.serverReachable
    ? 'Servidor despertando / sin conexión'
    : pushStatus.serverConfigured
    ? 'Listo para conectar'
    : pushStatus.configIssue === 'invalid_details'
    ? 'Revisa formato de claves VAPID'
    : pushStatus.configIssue === 'missing_public'
    ? 'Falta VAPID_PUBLIC_KEY en Render'
    : pushStatus.configIssue === 'missing_private'
    ? 'Falta VAPID_PRIVATE_KEY en Render'
    : 'Pendiente de claves en Render';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink tracking-tight">
          Alertas y recordatorios
        </h1>
        <p className="text-sm text-muted mt-1">
          Recibe tus avisos en la bandeja de tu Android con ícono, vibración y sonido del sistema.
        </p>
      </div>

      {/* Preferences & Android Web Push Diagnostics */}
      <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <MascotAvatar mood={pushStatus.permission === 'granted' ? 'celebrate' : 'alert'} size="md" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-ink">
                Avisos en tu celular con {pet.name}
              </h2>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted mt-1">
                <span>
                  Permiso:{' '}
                  <strong
                    className={
                      pushStatus.permission === 'granted'
                        ? 'text-done'
                        : pushStatus.permission === 'denied'
                        ? 'text-danger'
                        : 'text-ink'
                    }
                  >
                    {permissionLabel}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Segundo plano:{' '}
                  <strong className={pushStatus.subscribed ? 'text-done' : 'text-ink'}>
                    {backgroundLabel}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleEnableAlerts()}
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand text-white text-xs sm:text-sm font-semibold rounded-2xl hover:bg-brand-hover active:scale-[0.98] transition-all whitespace-nowrap min-h-[42px] disabled:opacity-60"
            >
              <BellRing className="w-4 h-4" />
              {pushStatus.permission === 'granted' ? 'Actualizar conexión' : 'Activar alertas'}
            </button>
            {pushStatus.subscribed && (
              <button
                type="button"
                onClick={() => void handleDisablePush()}
                disabled={busy}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-canvas border border-hairline text-muted hover:text-danger text-xs font-semibold rounded-2xl active:scale-[0.98] transition-all whitespace-nowrap min-h-[42px] disabled:opacity-60"
              >
                <BellOff className="w-4 h-4" />
                Desactivar
              </button>
            )}
          </div>
        </div>

        {/* Two clear Android test actions */}
        <div className="pt-4 border-t border-hairline flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleSendTestNow()}
            disabled={testingNow}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-canvas border border-hairline text-ink text-xs sm:text-sm font-semibold rounded-2xl hover:border-brand/50 active:scale-[0.98] transition-all whitespace-nowrap min-h-[42px] disabled:opacity-60"
          >
            <Bell className="w-4 h-4 text-brand" />
            {testingNow ? 'Enviando...' : 'Probar ahora'}
          </button>
          <button
            type="button"
            onClick={() => void handleSendTestDelayed()}
            disabled={testingDelayed}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-canvas border border-hairline text-ink text-xs sm:text-sm font-semibold rounded-2xl hover:border-brand/50 active:scale-[0.98] transition-all whitespace-nowrap min-h-[42px] disabled:opacity-60"
          >
            <Send className="w-4 h-4 text-brand" />
            {testingDelayed ? 'Programando...' : 'Probar en 5 s (cierra la app)'}
          </button>
        </div>

        {pushStatus.permission === 'denied' && (
          <div className="text-xs text-danger bg-danger-soft border border-danger/20 rounded-2xl px-4 py-3 leading-relaxed">
            Android tiene bloqueadas las notificaciones de esta app. Mantén presionado su ícono en tu pantalla → <strong>Información de la app</strong> → <strong>Notificaciones</strong> → actívalas, y luego vuelve aquí.
          </div>
        )}

        <div className="pt-4 border-t border-hairline flex flex-wrap items-center justify-between gap-4">
          <span className="text-sm font-medium text-ink">
            ¿Con cuánta anticipación te aviso antes de una entrega?
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {[2, 6, 12, 24, 48, 72].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => void handleChangeLeadTime(h)}
                className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-xl transition-all whitespace-nowrap min-h-[36px] active:scale-[0.96] ${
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
          <div
            role="status"
            className={`flex items-start gap-2 text-xs font-medium rounded-2xl px-4 py-3 ${
              notice.kind === 'ok'
                ? 'text-done bg-done-soft'
                : notice.kind === 'warn'
                ? 'text-alert bg-alert-soft'
                : 'text-danger bg-danger-soft'
            }`}
          >
            {notice.kind === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{notice.text}</span>
          </div>
        )}
      </section>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Live detected alerts */}
        <section className="lg:col-span-5 bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl overflow-hidden">
          <div className="px-6 py-4 border-b border-hairline flex items-center gap-2">
            <Bell className="w-4 h-4 text-brand" />
            <h2 className="font-display text-lg font-semibold text-ink">
              Próximos avisos ({notifications.length})
            </h2>
          </div>
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted">
              Todo tranquilo por ahora. Cuando una tarea entre en tu ventana de {settings.notifyBeforeHours}h aparecerá aquí.
            </div>
          ) : (
            <ul className="divide-y divide-hairline">
              {notifications.map((n) => (
                <li key={n.id} className="px-6 py-4">
                  <p className="text-sm font-semibold text-ink">{n.title}</p>
                  <p className="text-xs text-muted mt-0.5">{n.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Custom reminders */}
        <section className="lg:col-span-7 bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl p-5 sm:p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-ink">
            Mis recordatorios programados
          </h2>

          <form
            onSubmit={handleCreateReminder}
            className="grid sm:grid-cols-2 gap-3 bg-canvas border border-hairline rounded-2xl p-4"
          >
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
                className="w-full px-3.5 py-2 text-sm bg-surface border border-hairline rounded-xl text-ink focus:outline-none focus:border-brand min-h-[42px]"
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
                className="w-full px-3.5 py-2 text-sm bg-surface border border-hairline rounded-xl text-ink focus:outline-none focus:border-brand min-h-[42px]"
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
                className="w-full px-3.5 py-2 text-sm bg-surface border border-hairline rounded-xl text-ink focus:outline-none focus:border-brand min-h-[42px]"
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
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-brand text-white text-xs font-semibold rounded-2xl hover:bg-brand-hover active:scale-[0.98] transition-all min-h-[40px] disabled:opacity-60"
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
                    className="p-2 text-muted hover:text-danger shrink-0"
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
