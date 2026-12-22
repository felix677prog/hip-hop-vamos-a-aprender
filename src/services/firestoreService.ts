import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AssignmentBreakdown,
  CustomReminder,
  TeamMember,
  TeamMessage,
  TeamNote,
  TeamPoll,
  TeamPollVote,
  TeamRoom,
  TeamSubtask,
  UserSettings,
} from '../types';
import { generateJoinCode, normalizeJoinCode, sanitizeFirestoreId } from '../utils/assignments';

function makeRandomId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return sanitizeFirestoreId(`${prefix}_${Date.now()}_${rand}`);
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  photoUrl: string,
  email: string
): Promise<UserSettings> {
  const publicPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  const safeName = (displayName || 'Estudiante').slice(0, 80);
  const safePhoto = (photoUrl || '').slice(0, 500);
  const safeEmail = (email || '').slice(0, 160);

  try {
    await setDoc(doc(db, 'users', uid), {
      uid,
      displayName: safeName,
      photoUrl: safePhoto,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, publicPath);
  }

  try {
    const privRef = doc(db, 'users', uid, 'private', 'info');
    const snap = await getDoc(privRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid,
        email: String(data.email ?? safeEmail),
        notifyBeforeHours: Number(data.notifyBeforeHours ?? 24),
        browserNotifications: Boolean(data.browserNotifications ?? false),
        streakCount: Number(data.streakCount ?? 0),
        lastSyncAtIso: String(data.lastSyncAtIso ?? ''),
      };
    }

    const initial: UserSettings = {
      uid,
      email: safeEmail,
      notifyBeforeHours: 24,
      browserNotifications: false,
      streakCount: 1,
      lastSyncAtIso: new Date().toISOString(),
    };
    await setDoc(privRef, {
      ...initial,
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, privatePath);
  }
}

export async function updateUserSettings(
  uid: string,
  partial: Partial<Pick<UserSettings, 'notifyBeforeHours' | 'browserNotifications' | 'streakCount' | 'lastSyncAtIso'>>
): Promise<void> {
  const path = `users/${uid}/private/info`;
  try {
    const ref = doc(db, 'users', uid, 'private', 'info');
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      ...partial,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadSavedBreakdown(
  uid: string,
  assignmentKey: string
): Promise<AssignmentBreakdown | null> {
  const safeKey = sanitizeFirestoreId(assignmentKey);
  const path = `users/${uid}/breakdowns/${safeKey}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'breakdowns', safeKey));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid,
      assignmentKey: safeKey,
      courseName: String(d.courseName ?? ''),
      title: String(d.title ?? ''),
      tldr: String(d.tldr ?? ''),
      formatoEntrega: String(d.formatoEntrega ?? ''),
      tiempoEstimado: String(d.tiempoEstimado ?? ''),
      rubricaResumen: String(d.rubricaResumen ?? ''),
      consejosCapi: String(d.consejosCapi ?? ''),
      apartados: Array.isArray(d.apartados) ? d.apartados : [],
      completedSteps: Array.isArray(d.completedSteps) ? d.completedSteps : [],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveBreakdown(breakdown: AssignmentBreakdown): Promise<void> {
  const safeKey = sanitizeFirestoreId(breakdown.assignmentKey);
  const path = `users/${breakdown.uid}/breakdowns/${safeKey}`;
  try {
    await setDoc(doc(db, 'users', breakdown.uid, 'breakdowns', safeKey), {
      uid: breakdown.uid,
      assignmentKey: safeKey,
      courseName: breakdown.courseName.slice(0, 160),
      title: breakdown.title.slice(0, 240),
      tldr: breakdown.tldr.slice(0, 1200),
      formatoEntrega: breakdown.formatoEntrega.slice(0, 200),
      tiempoEstimado: breakdown.tiempoEstimado.slice(0, 100),
      rubricaResumen: breakdown.rubricaResumen.slice(0, 1200),
      consejosCapi: breakdown.consejosCapi.slice(0, 1000),
      apartados: breakdown.apartados.slice(0, 20),
      completedSteps: breakdown.completedSteps.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateBreakdownCompletedSteps(
  uid: string,
  assignmentKey: string,
  completedSteps: string[]
): Promise<void> {
  const safeKey = sanitizeFirestoreId(assignmentKey);
  const path = `users/${uid}/breakdowns/${safeKey}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'breakdowns', safeKey), {
      completedSteps: completedSteps.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listReminders(uid: string): Promise<CustomReminder[]> {
  const path = `users/${uid}/reminders`;
  try {
    const q = query(
      collection(db, 'users', uid, 'reminders'),
      where('uid', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          uid,
          title: String(d.title ?? ''),
          assignmentId: String(d.assignmentId ?? ''),
          courseName: String(d.courseName ?? ''),
          triggerAtIso: String(d.triggerAtIso ?? ''),
          note: String(d.note ?? ''),
          done: Boolean(d.done),
        };
      })
      .sort((a, b) => Date.parse(a.triggerAtIso) - Date.parse(b.triggerAtIso));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createReminder(
  uid: string,
  input: Omit<CustomReminder, 'id' | 'uid' | 'done'>
): Promise<CustomReminder> {
  const id = makeRandomId('rem');
  const path = `users/${uid}/reminders/${id}`;
  try {
    const payload = {
      uid,
      title: input.title.trim().slice(0, 160),
      assignmentId: (input.assignmentId || '').slice(0, 128),
      courseName: (input.courseName || '').slice(0, 160),
      triggerAtIso: input.triggerAtIso.slice(0, 64),
      note: (input.note || '').trim().slice(0, 400),
      done: false,
    };
    await setDoc(doc(db, 'users', uid, 'reminders', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleReminderDone(uid: string, id: string, done: boolean): Promise<void> {
  const path = `users/${uid}/reminders/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'reminders', id), {
      done,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteReminder(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/reminders/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reminders', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- TEAMS ----------

export async function listUserTeams(uid: string): Promise<TeamRoom[]> {
  const refsPath = `users/${uid}/teamRefs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'teamRefs'),
      where('uid', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    const teamIds = snap.docs.map((d) => String(d.data().teamId || d.id));
    if (teamIds.length === 0) return [];

    const teams = await Promise.all(
      teamIds.map(async (teamId): Promise<TeamRoom | null> => {
        try {
          const teamSnap = await getDoc(doc(db, 'teams', teamId));
          if (!teamSnap.exists()) return null;
          const d = teamSnap.data();
          return {
            id: teamSnap.id,
            name: String(d.name ?? ''),
            description: String(d.description ?? ''),
            joinCode: String(d.joinCode ?? ''),
            ownerId: String(d.ownerId ?? ''),
            linkedCourseName: String(d.linkedCourseName ?? ''),
            linkedAssignmentTitle: String(d.linkedAssignmentTitle ?? ''),
            linkedAssignmentId: String(d.linkedAssignmentId ?? ''),
          };
        } catch {
          return null;
        }
      })
    );
    return teams.filter((t): t is TeamRoom => t !== null);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, refsPath);
  }
}

export async function createTeamRoom(
  user: { uid: string; displayName: string; photoUrl: string },
  input: {
    name: string;
    description?: string;
    linkedCourseName?: string;
    linkedAssignmentTitle?: string;
    linkedAssignmentId?: string;
  }
): Promise<TeamRoom> {
  const teamId = makeRandomId('team');
  const joinCode = generateJoinCode(6);
  const path = `teams/${teamId}`;

  const teamData = {
    name: input.name.trim().slice(0, 100),
    description: (input.description || '').trim().slice(0, 300),
    joinCode,
    ownerId: user.uid,
    linkedCourseName: (input.linkedCourseName || '').slice(0, 160),
    linkedAssignmentTitle: (input.linkedAssignmentTitle || '').slice(0, 200),
    linkedAssignmentId: sanitizeFirestoreId(input.linkedAssignmentId || ''),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'teams', teamId), {
      ...teamData,
      linkedAssignmentId: input.linkedAssignmentId ? teamData.linkedAssignmentId : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'teams', teamId, 'members', user.uid), {
      uid: user.uid,
      displayName: (user.displayName || 'Estudiante').slice(0, 80),
      photoUrl: (user.photoUrl || '').slice(0, 500),
      role: 'owner',
      joinCode,
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'teamCodes', joinCode), {
      code: joinCode,
      teamId,
      teamName: teamData.name,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', user.uid, 'teamRefs', teamId), {
      teamId,
      uid: user.uid,
      joinedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: teamId,
      ...teamData,
      linkedAssignmentId: input.linkedAssignmentId ? teamData.linkedAssignmentId : '',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function joinTeamByCode(
  user: { uid: string; displayName: string; photoUrl: string },
  rawCode: string
): Promise<TeamRoom> {
  const code = normalizeJoinCode(rawCode);
  if (code.length < 6) {
    throw new Error('Ingresa un código de invitación válido de 6 caracteres.');
  }

  let teamId = '';
  try {
    const codeSnap = await getDoc(doc(db, 'teamCodes', code));
    if (!codeSnap.exists()) {
      throw new Error('No encontramos ningún grupo con ese código. Verifica con tu amigo.');
    }
    teamId = String(codeSnap.data().teamId);
  } catch (err) {
    if (err instanceof Error && err.message.includes('No encontramos')) throw err;
    handleFirestoreError(err, OperationType.GET, `teamCodes/${code}`);
  }

  try {
    const memberRef = doc(db, 'teams', teamId, 'members', user.uid);
    const existingMember = await getDoc(memberRef);
    if (!existingMember.exists()) {
      const batch = writeBatch(db);
      batch.set(memberRef, {
        uid: user.uid,
        displayName: (user.displayName || 'Estudiante').slice(0, 80),
        photoUrl: (user.photoUrl || '').slice(0, 500),
        role: 'member',
        joinCode: code,
        joinedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', user.uid, 'teamRefs', teamId), {
        teamId,
        uid: user.uid,
        joinedAt: serverTimestamp(),
      });
      await batch.commit();
    }

    const teamSnap = await getDoc(doc(db, 'teams', teamId));
    if (!teamSnap.exists()) {
      throw new Error('Este grupo ya no está disponible.');
    }
    const d = teamSnap.data();
    return {
      id: teamSnap.id,
      name: String(d.name ?? ''),
      description: String(d.description ?? ''),
      joinCode: String(d.joinCode ?? code),
      ownerId: String(d.ownerId ?? ''),
      linkedCourseName: String(d.linkedCourseName ?? ''),
      linkedAssignmentTitle: String(d.linkedAssignmentTitle ?? ''),
      linkedAssignmentId: String(d.linkedAssignmentId ?? ''),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `teams/${teamId}`);
  }
}

export async function renameTeamRoom(
  team: TeamRoom,
  newName: string,
  newDescription?: string,
  linkedAssignment?: { courseName: string; title: string; id: string }
): Promise<void> {
  const cleanName = newName.trim().slice(0, 100);
  if (!cleanName) throw new Error('Escribe un nombre para el grupo.');
  const path = `teams/${team.id}`;

  try {
    const batch = writeBatch(db);
    const updatePayload: Record<string, unknown> = {
      name: cleanName,
      updatedAt: serverTimestamp(),
    };
    if (typeof newDescription === 'string') {
      updatePayload.description = newDescription.trim().slice(0, 300);
    }
    if (linkedAssignment) {
      updatePayload.linkedCourseName = linkedAssignment.courseName.slice(0, 160);
      updatePayload.linkedAssignmentTitle = linkedAssignment.title.slice(0, 200);
      updatePayload.linkedAssignmentId = linkedAssignment.id
        ? sanitizeFirestoreId(linkedAssignment.id)
        : '';
    }
    batch.update(doc(db, 'teams', team.id), updatePayload);
    batch.update(doc(db, 'teamCodes', team.joinCode), {
      teamName: cleanName,
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeTeamMembers(
  teamId: string,
  onChange: (members: TeamMember[]) => void
) {
  const path = `teams/${teamId}/members`;
  const q = query(collection(db, 'teams', teamId, 'members'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const members = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid ?? d.id),
          displayName: String(data.displayName ?? 'Estudiante'),
          photoUrl: String(data.photoUrl ?? ''),
          role: (data.role === 'owner' ? 'owner' : 'member') as 'owner' | 'member',
          joinCode: String(data.joinCode ?? ''),
        };
      });
      onChange(members);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeTeamMessages(
  teamId: string,
  onChange: (messages: TeamMessage[]) => void
) {
  const path = `teams/${teamId}/messages`;
  const q = query(
    collection(db, 'teams', teamId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(120)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
        return {
          id: d.id,
          teamId,
          authorId: String(data.authorId ?? ''),
          authorName: String(data.authorName ?? 'Estudiante'),
          authorPhoto: String(data.authorPhoto ?? ''),
          text: String(data.text ?? ''),
          isAi: Boolean(data.isAi),
          createdAtMs: ts,
        };
      });
      onChange(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function sendTeamMessage(
  teamId: string,
  author: { uid: string; displayName: string; photoUrl: string },
  text: string,
  isAi: boolean = false,
  aiDisplayName?: string
): Promise<void> {
  const id = makeRandomId('msg');
  const path = `teams/${teamId}/messages/${id}`;
  try {
    await setDoc(doc(db, 'teams', teamId, 'messages', id), {
      teamId,
      authorId: author.uid,
      authorName: (isAi ? aiDisplayName || 'Asistente IA' : author.displayName || 'Estudiante').slice(0, 80),
      authorPhoto: (isAi ? '' : author.photoUrl || '').slice(0, 500),
      text: text.trim().slice(0, 2000),
      isAi,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeTeamSubtasks(
  teamId: string,
  onChange: (subtasks: TeamSubtask[]) => void
) {
  const path = `teams/${teamId}/subtasks`;
  const q = query(collection(db, 'teams', teamId, 'subtasks'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          teamId,
          title: String(data.title ?? ''),
          assigneeName: String(data.assigneeName ?? ''),
          status: (data.status === 'en_curso' || data.status === 'listo'
            ? data.status
            : 'pendiente') as TeamSubtask['status'],
          createdBy: String(data.createdBy ?? ''),
        };
      });
      onChange(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addTeamSubtask(
  teamId: string,
  uid: string,
  title: string,
  assigneeName: string
): Promise<void> {
  const id = makeRandomId('sub');
  const path = `teams/${teamId}/subtasks/${id}`;
  try {
    await setDoc(doc(db, 'teams', teamId, 'subtasks', id), {
      teamId,
      title: title.trim().slice(0, 180),
      assigneeName: assigneeName.trim().slice(0, 80),
      status: 'pendiente',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateTeamSubtaskStatus(
  teamId: string,
  subtaskId: string,
  status: TeamSubtask['status']
): Promise<void> {
  const path = `teams/${teamId}/subtasks/${subtaskId}`;
  try {
    await updateDoc(doc(db, 'teams', teamId, 'subtasks', subtaskId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTeamSubtask(teamId: string, subtaskId: string): Promise<void> {
  const path = `teams/${teamId}/subtasks/${subtaskId}`;
  try {
    await deleteDoc(doc(db, 'teams', teamId, 'subtasks', subtaskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeTeamPolls(
  teamId: string,
  onChange: (polls: TeamPoll[]) => void
) {
  const path = `teams/${teamId}/polls`;
  const q = query(collection(db, 'teams', teamId, 'polls'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          teamId,
          question: String(data.question ?? ''),
          options: Array.isArray(data.options) ? data.options.map(String) : [],
          createdBy: String(data.createdBy ?? ''),
        };
      });
      onChange(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createTeamPoll(
  teamId: string,
  uid: string,
  question: string,
  options: string[]
): Promise<void> {
  const cleanOpts = options.map((o) => o.trim().slice(0, 80)).filter(Boolean).slice(0, 6);
  if (cleanOpts.length < 2) throw new Error('Agrega al menos 2 opciones.');
  const id = makeRandomId('poll');
  const path = `teams/${teamId}/polls/${id}`;
  try {
    await setDoc(doc(db, 'teams', teamId, 'polls', id), {
      teamId,
      question: question.trim().slice(0, 180),
      options: cleanOpts,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribePollVotes(
  teamId: string,
  pollId: string,
  onChange: (votes: TeamPollVote[]) => void
) {
  const path = `teams/${teamId}/polls/${pollId}/votes`;
  const q = query(collection(db, 'teams', teamId, 'polls', pollId, 'votes'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data();
        return {
          voterId: String(data.voterId ?? d.id),
          voterName: String(data.voterName ?? 'Estudiante'),
          optionIndex: Number(data.optionIndex ?? 0),
        };
      });
      onChange(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function castPollVote(
  teamId: string,
  pollId: string,
  voter: { uid: string; displayName: string },
  optionIndex: number
): Promise<void> {
  const path = `teams/${teamId}/polls/${pollId}/votes/${voter.uid}`;
  try {
    await setDoc(doc(db, 'teams', teamId, 'polls', pollId, 'votes', voter.uid), {
      voterId: voter.uid,
      voterName: (voter.displayName || 'Estudiante').slice(0, 80),
      optionIndex,
      votedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeTeamNotes(
  teamId: string,
  onChange: (notes: TeamNote[]) => void
) {
  const path = `teams/${teamId}/notes`;
  const q = query(collection(db, 'teams', teamId, 'notes'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          teamId,
          title: String(data.title ?? ''),
          content: String(data.content ?? ''),
          linkUrl: String(data.linkUrl ?? ''),
          createdBy: String(data.createdBy ?? ''),
          authorName: String(data.authorName ?? 'Estudiante'),
        };
      });
      onChange(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createTeamNote(
  teamId: string,
  author: { uid: string; displayName: string },
  input: { title: string; content: string; linkUrl: string }
): Promise<void> {
  const id = makeRandomId('note');
  const path = `teams/${teamId}/notes/${id}`;
  try {
    await setDoc(doc(db, 'teams', teamId, 'notes', id), {
      teamId,
      title: input.title.trim().slice(0, 140),
      content: input.content.trim().slice(0, 2000),
      linkUrl: input.linkUrl.trim().slice(0, 400),
      createdBy: author.uid,
      authorName: (author.displayName || 'Estudiante').slice(0, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteTeamNote(teamId: string, noteId: string): Promise<void> {
  const path = `teams/${teamId}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'teams', teamId, 'notes', noteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
