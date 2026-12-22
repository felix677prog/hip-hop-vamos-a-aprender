import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AlertCircle, RefreshCw, LogOut, Moon, Sun, ArrowLeftRight } from 'lucide-react';
import {
  clearAccessToken,
  googleSignIn,
  initAuth,
  logout,
  reconnectClassroom,
  switchGoogleAccount,
} from './services/firebase';
import { ClassroomAuthError, syncClassroomData } from './services/classroom';
import {
  ensureUserProfile,
  listReminders,
  listUserTeams,
  updateUserSettings,
} from './services/firestoreService';
import { fetchMascotBrief } from './services/aiService';
import {
  showTrayNotification,
  subscribeDeviceToWebPush,
  syncScheduledRemindersToServer,
  unsubscribeDeviceFromWebPush,
} from './services/pushService';
import {
  bucketAssignments,
  computeDueSoonAlerts,
  findNewAssignmentIds,
  formatRelativeDue,
} from './utils/assignments';
import {
  clearClassroomCache,
  loadClassroomCache,
  saveClassroomCache,
} from './utils/classroomCache';
import type {
  AssignmentFilterMode,
  ClassroomAnnouncement,
  ClassroomAssignment,
  ClassroomCourse,
  CustomReminder,
  InAppNotification,
  NavTab,
  TeamRoom,
  UserSettings,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignedOutLanding } from './components/SignedOutLanding';
import { SidebarNav } from './components/SidebarNav';
import { HomeView } from './components/HomeView';
import { AssignmentsView } from './components/AssignmentsView';
import { ScannerView } from './components/ScannerView';
import { TeamsView } from './components/TeamsView';
import { NotificationsView } from './components/NotificationsView';
import { CustomizeView } from './components/CustomizeView';
import { MascotAvatar } from './components/MascotCard';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PersonalizationProvider, usePersonalization } from './context/PersonalizationContext';

function WallpaperBackdrop() {
  const { appearance } = usePersonalization();
  if (!appearance.wallpaperDataUrl) return null;

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
      aria-hidden="true"
    >
      <img
        src={appearance.wallpaperDataUrl}
        alt=""
        className="w-full h-full object-cover scale-110 transition-[filter] duration-200"
        style={{ filter: `blur(${appearance.wallpaperBlur}px)` }}
      />
      <div
        className="absolute inset-0 bg-canvas transition-opacity duration-200"
        style={{ opacity: appearance.wallpaperOpacity }}
      />
    </div>
  );
}

function HipHopStudyApp() {
  const { pet, appearance, toggleTheme } = usePersonalization();
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isSwitchingAccount, setIsSwitchingAccount] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    if (typeof window === 'undefined') return 'inicio';
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    const valid: NavTab[] = ['inicio', 'tareas', 'escaner', 'equipos', 'alertas', 'personalizar'];
    return tabParam && valid.includes(tabParam as NavTab) ? (tabParam as NavTab) : 'inicio';
  });
  const [courses, setCourses] = useState<ClassroomCourse[]>([]);
  const [assignments, setAssignments] = useState<ClassroomAssignment[]>([]);
  const [announcements, setAnnouncements] = useState<ClassroomAnnouncement[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [newTaskIds, setNewTaskIds] = useState<string[]>([]);
  const knownIdsRef = useRef<string[]>([]);

  const [settings, setSettings] = useState<UserSettings>({
    uid: '',
    email: '',
    notifyBeforeHours: 24,
    browserNotifications: false,
    streakCount: 1,
    lastSyncAtIso: '',
  });
  const [reminders, setReminders] = useState<CustomReminder[]>([]);
  const [teams, setTeams] = useState<TeamRoom[]>([]);

  const [assignmentFilter, setAssignmentFilter] = useState<AssignmentFilterMode>('por_entregar');
  const [selectedAssignment, setSelectedAssignment] = useState<ClassroomAssignment | null>(null);
  const [scannerAssignment, setScannerAssignment] = useState<ClassroomAssignment | null>(null);
  const [pendingTeamAssignment, setPendingTeamAssignment] = useState<ClassroomAssignment | null>(null);
  const [lastSyncedAtIso, setLastSyncedAtIso] = useState<string>('');
  const [needsClassroomReconnect, setNeedsClassroomReconnect] = useState(false);

  const [capiBrief, setCapiBrief] = useState('');
  const [capiBriefLoading, setCapiBriefLoading] = useState(false);
  const [capiBriefError, setCapiBriefError] = useState<string | null>(null);

  const refreshTeams = useCallback(async (uid: string) => {
    const list = await listUserTeams(uid);
    setTeams(list);
  }, []);

  const runClassroomSync = useCallback(
    async (token: string, signedInUser: User) => {
      setIsSyncing(true);
      setSyncError(null);
      try {
        const result = await syncClassroomData(token);
        const currentIds = result.assignments.map((a) => a.assignmentKey);
        const detectedNew = findNewAssignmentIds(knownIdsRef.current, currentIds);
        knownIdsRef.current = currentIds;

        setCourses(result.courses);
        setAssignments(result.assignments);
        setAnnouncements(result.announcements);
        const syncedAt = new Date().toISOString();
        setLastSyncedAtIso(syncedAt);
        setNeedsClassroomReconnect(false);
        saveClassroomCache(signedInUser.uid, {
          courses: result.courses,
          assignments: result.assignments,
          announcements: result.announcements,
          syncedAtIso: syncedAt,
        });

        if (detectedNew.length > 0) {
          setNewTaskIds(detectedNew);
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            const firstNew = result.assignments.find((a) => a.assignmentKey === detectedNew[0]);
            void showTrayNotification(
              '¡Nueva tarea en Classroom!',
              firstNew
                ? `${firstNew.courseName}: ${firstNew.title}`
                : `Se detectaron ${detectedNew.length} tareas nuevas.`,
              { tag: `new-task-${detectedNew[0]}`, url: '/?tab=tareas' }
            );
          }
        }

        void updateUserSettings(signedInUser.uid, {
          lastSyncAtIso: syncedAt,
        }).catch(() => {});
      } catch (err) {
        if (err instanceof ClassroomAuthError) {
          clearAccessToken();
          setAccessToken(null);
          setNeedsClassroomReconnect(true);
          setSyncError(
            'Tu permiso de Google Classroom expiró. Pulsa «Actualizar Classroom» para traer datos frescos sin cerrar sesión.'
          );
        } else {
          setSyncError(
            err instanceof Error
              ? err.message
              : 'No se pudo sincronizar Google Classroom. Intenta de nuevo.'
          );
        }
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const loadWorkspaceMetadata = useCallback(
    async (signedInUser: User) => {
      const [profileSettings, loadedReminders] = await Promise.all([
        ensureUserProfile(
          signedInUser.uid,
          signedInUser.displayName || 'Estudiante',
          signedInUser.photoURL || '',
          signedInUser.email || ''
        ).catch(
          (): UserSettings => ({
            uid: signedInUser.uid,
            email: signedInUser.email || '',
            notifyBeforeHours: 24,
            browserNotifications: false,
            streakCount: 1,
            lastSyncAtIso: '',
          })
        ),
        listReminders(signedInUser.uid).catch(() => []),
      ]);
      setSettings(profileSettings);
      setReminders(loadedReminders);
      if (profileSettings.lastSyncAtIso) {
        setLastSyncedAtIso((prev) => prev || profileSettings.lastSyncAtIso);
      }
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        void subscribeDeviceToWebPush().then(() => syncScheduledRemindersToServer(loadedReminders));
      }
      await refreshTeams(signedInUser.uid).catch(() => {});
    },
    [refreshTeams]
  );

  const loadWorkspaceData = useCallback(
    async (signedInUser: User, token: string) => {
      await Promise.allSettled([
        loadWorkspaceMetadata(signedInUser),
        runClassroomSync(token, signedInUser),
      ]);
    },
    [loadWorkspaceMetadata, runClassroomSync]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);

        if (token) {
          setNeedsClassroomReconnect(false);
          void loadWorkspaceData(signedInUser, token);
        } else {
          const cached = loadClassroomCache(signedInUser.uid);
          if (cached) {
            setCourses(cached.courses);
            setAssignments(cached.assignments);
            setAnnouncements(cached.announcements);
            knownIdsRef.current = cached.assignments.map((a) => a.assignmentKey);
            setLastSyncedAtIso(cached.syncedAtIso);
          }
          setNeedsClassroomReconnect(true);
          void loadWorkspaceMetadata(signedInUser);
        }
      },
      () => {
        setUser(null);
        setAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, [loadWorkspaceData, loadWorkspaceMetadata]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsAuth(false);
      void loadWorkspaceData(result.user, result.accessToken);
    } catch (err) {
      console.error('Login failed:', err);
      setAuthNotice(
        'Se canceló el inicio de sesión o el navegador bloqueó la ventana emergente. Permite ventanas emergentes e intenta de nuevo.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSyncOrReconnect = useCallback(async () => {
    if (!user) return;
    if (accessToken) {
      await runClassroomSync(accessToken, user);
      return;
    }
    setIsSyncing(true);
    setSyncError(null);
    try {
      const result = await reconnectClassroom(user.email);
      setUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsClassroomReconnect(false);
      await runClassroomSync(result.accessToken, result.user);
    } catch (err) {
      setIsSyncing(false);
      setSyncError(
        err instanceof Error
          ? err.message
          : 'No se pudo renovar el acceso a Google Classroom. Intenta de nuevo.'
      );
    }
  }, [accessToken, runClassroomSync, user]);

  const handleSwitchAccount = async () => {
    setIsSwitchingAccount(true);
    setSyncError(null);
    try {
      const previousUid = user?.uid;
      const result = await switchGoogleAccount();
      if (previousUid && previousUid !== result.user.uid) {
        clearClassroomCache(previousUid);
      }
      knownIdsRef.current = [];
      setCourses([]);
      setAssignments([]);
      setAnnouncements([]);
      setNewTaskIds([]);
      setTeams([]);
      setReminders([]);
      setSelectedAssignment(null);
      setScannerAssignment(null);
      setPendingTeamAssignment(null);
      setCapiBrief('');
      setCapiBriefError(null);
      setLastSyncedAtIso('');

      setUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsClassroomReconnect(false);
      setNeedsAuth(false);
      await loadWorkspaceData(result.user, result.accessToken);
    } catch (err) {
      console.error('Account switch cancelled or failed:', err);
      setSyncError('No se cambió de cuenta. Puedes volver a intentarlo cuando gustes.');
    } finally {
      setIsSwitchingAccount(false);
    }
  };

  const handleLogout = async () => {
    const uidToClear = user?.uid;
    await unsubscribeDeviceFromWebPush();
    await logout();
    clearClassroomCache(uidToClear);
    knownIdsRef.current = [];
    setUser(null);
    setAccessToken(null);
    setCourses([]);
    setAssignments([]);
    setAnnouncements([]);
    setNewTaskIds([]);
    setTeams([]);
    setReminders([]);
    setSelectedAssignment(null);
    setScannerAssignment(null);
    setPendingTeamAssignment(null);
    setCapiBrief('');
    setLastSyncedAtIso('');
    setNeedsClassroomReconnect(false);
    setNeedsAuth(true);
  };

  const notifications = useMemo<InAppNotification[]>(() => {
    const list: InAppNotification[] = [];

    for (const id of newTaskIds) {
      const task = assignments.find((a) => a.assignmentKey === id);
      if (task) {
        list.push({
          id: `new_${id}`,
          kind: 'new_task',
          title: `Nueva tarea: ${task.title}`,
          body: `${task.courseName} · ${formatRelativeDue(task.dueDateIso)}`,
          courseName: task.courseName,
          assignmentKey: task.assignmentKey,
          timestampIso: new Date().toISOString(),
        });
      }
    }

    const dueSoon = computeDueSoonAlerts(assignments, settings.notifyBeforeHours);
    for (const task of dueSoon) {
      list.push({
        id: `soon_${task.assignmentKey}`,
        kind: 'due_soon',
        title: task.title,
        body: `${task.courseName} · ${formatRelativeDue(task.dueDateIso)}`,
        courseName: task.courseName,
        assignmentKey: task.assignmentKey,
        timestampIso: task.dueDateIso || new Date().toISOString(),
      });
    }

    return list;
  }, [assignments, newTaskIds, settings.notifyBeforeHours]);

  const assignmentBuckets = useMemo(() => bucketAssignments(assignments), [assignments]);
  const pendingCount = assignmentBuckets.porEntregar.length;

  const handleRefreshBrief = async () => {
    if (!user) return;
    setCapiBriefLoading(true);
    setCapiBriefError(null);
    try {
      const urgent = assignmentBuckets.vencenPronto.map((a) => a.title);

      const message = await fetchMascotBrief({
        studentName: user.displayName || 'bro',
        pendingCount: assignmentBuckets.porEntregar.length,
        overdueCount: 0,
        newCount: newTaskIds.length,
        urgentTitles: urgent,
        mascotName: pet.name,
      });
      setCapiBrief(message);
    } catch (err) {
      setCapiBriefError(err instanceof Error ? err.message : `${pet.name} no pudo responder ahora.`);
    } finally {
      setCapiBriefLoading(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-6 gap-4 relative z-10">
        <MascotAvatar mood="wave" size="md" float />
        <p className="text-sm text-muted font-medium">Preparando Hip-hop vamos a aprender...</p>
      </div>
    );
  }

  if (needsAuth || !user) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row relative z-10">
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'tareas') setSelectedAssignment(null);
        }}
        userName={user.displayName || 'Estudiante'}
        userPhoto={user.photoURL || ''}
        alertCount={notifications.length}
        pendingCount={pendingCount}
        isSyncing={isSyncing}
        isSwitchingAccount={isSwitchingAccount}
        onSync={() => void handleSyncOrReconnect()}
        onSwitchAccount={() => void handleSwitchAccount()}
        onLogout={() => void handleLogout()}
      />

      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-8">
        {/* Compact mobile header */}
        <header className="lg:hidden sticky top-0 z-20 h-14 px-4 bg-surface/92 backdrop-blur-md border-b border-hairline flex items-center justify-between gap-2">
          <span className="font-display text-sm font-bold text-ink truncate">
            Hip-hop vamos a aprender
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={appearance.theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
              className="p-2 rounded-lg bg-canvas border border-hairline text-ink"
            >
              {appearance.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-alert" />
              ) : (
                <Moon className="w-4 h-4 text-brand" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleSwitchAccount()}
              disabled={isSwitchingAccount}
              aria-label="Cambiar de cuenta Google"
              className="p-2 rounded-lg bg-canvas border border-hairline text-ink disabled:opacity-50"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleSyncOrReconnect()}
              disabled={isSyncing}
              aria-label="Sincronizar Classroom"
              className="p-2 rounded-lg bg-canvas border border-hairline text-ink disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Cerrar sesión"
              className="p-2 rounded-lg bg-canvas border border-hairline text-muted hover:text-danger"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex-1">
          {syncError && (
            <div
              role="alert"
              className="mb-6 flex items-center justify-between gap-3 bg-danger-soft border border-danger/20 text-danger rounded-xl px-4 py-3 text-sm"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {syncError}
              </span>
              <button
                type="button"
                onClick={() => void handleSyncOrReconnect()}
                className="text-xs font-semibold underline whitespace-nowrap"
              >
                {needsClassroomReconnect ? 'Actualizar Classroom' : 'Reintentar'}
              </button>
            </div>
          )}

          {activeTab === 'inicio' && (
            <HomeView
              studentName={user.displayName || 'bro'}
              userEmail={user.email || ''}
              userPhoto={user.photoURL || ''}
              courses={courses}
              assignments={assignments}
              announcements={announcements}
              notifications={notifications}
              capiBrief={capiBrief}
              capiBriefLoading={capiBriefLoading}
              capiBriefError={capiBriefError}
              needsClassroomReconnect={needsClassroomReconnect}
              lastSyncedAtIso={lastSyncedAtIso}
              onRefreshBrief={() => void handleRefreshBrief()}
              onOpenAssignment={(task) => {
                setSelectedAssignment(task);
                setActiveTab('tareas');
              }}
              onOpenFilteredTasks={(mode) => {
                setSelectedAssignment(null);
                setAssignmentFilter(mode);
                setActiveTab('tareas');
              }}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onReconnectAndSync={() => void handleSyncOrReconnect()}
              isSyncing={isSyncing}
            />
          )}

          {activeTab === 'tareas' && (
            <AssignmentsView
              uid={user.uid}
              accessToken={accessToken}
              courses={courses}
              assignments={assignments}
              filterMode={assignmentFilter}
              onFilterModeChange={setAssignmentFilter}
              selectedAssignment={selectedAssignment}
              onSelectAssignment={setSelectedAssignment}
              onSendToScanner={(task) => {
                setScannerAssignment(task);
                setActiveTab('escaner');
              }}
              onCreateTeamForAssignment={(task) => {
                setPendingTeamAssignment(task);
                setActiveTab('equipos');
              }}
              needsClassroomReconnect={needsClassroomReconnect}
              onReconnectClassroom={() => void handleSyncOrReconnect()}
              isSyncing={isSyncing}
            />
          )}

          {activeTab === 'escaner' && (
            <ScannerView
              assignments={assignments}
              linkedAssignment={scannerAssignment}
              onSelectLinkedAssignment={setScannerAssignment}
            />
          )}

          {activeTab === 'equipos' && (
            <TeamsView
              user={{
                uid: user.uid,
                displayName: user.displayName || 'Estudiante',
                photoUrl: user.photoURL || '',
              }}
              teams={teams}
              onTeamsChanged={() => refreshTeams(user.uid)}
              assignments={assignments}
              pendingCreateAssignment={pendingTeamAssignment}
              onConsumePendingCreate={() => setPendingTeamAssignment(null)}
            />
          )}

          {activeTab === 'alertas' && (
            <NotificationsView
              uid={user.uid}
              settings={settings}
              onSettingsChanged={setSettings}
              assignments={assignments}
              notifications={notifications}
              reminders={reminders}
              onRemindersChanged={setReminders}
            />
          )}

          {activeTab === 'personalizar' && (
            <CustomizeView
              userName={user.displayName || 'Estudiante'}
              userEmail={user.email || ''}
              userPhoto={user.photoURL || ''}
              onSwitchAccount={() => void handleSwitchAccount()}
              onLogout={() => void handleLogout()}
              isSwitchingAccount={isSwitchingAccount}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PersonalizationProvider>
        <WallpaperBackdrop />
        <HipHopStudyApp />
        <OfflineIndicator />
      </PersonalizationProvider>
    </ErrorBoundary>
  );
}
