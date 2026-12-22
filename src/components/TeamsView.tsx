import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  ListChecks,
  MessageSquare,
  Plus,
  Send,
  StickyNote,
  Trash2,
  UserPlus,
  Users,
  Vote,
  X,
} from 'lucide-react';
import type {
  ClassroomAssignment,
  TeamMember,
  TeamMessage,
  TeamNote,
  TeamPoll,
  TeamPollVote,
  TeamRoom,
  TeamSubtask,
} from '../types';
import {
  addTeamSubtask,
  castPollVote,
  createTeamNote,
  createTeamPoll,
  createTeamRoom,
  deleteTeamNote,
  deleteTeamSubtask,
  joinTeamByCode,
  renameTeamRoom,
  sendTeamMessage,
  subscribePollVotes,
  subscribeTeamMembers,
  subscribeTeamMessages,
  subscribeTeamNotes,
  subscribeTeamPolls,
  subscribeTeamSubtasks,
  updateTeamSubtaskStatus,
} from '../services/firestoreService';
import { chatWithCapi } from '../services/aiService';
import { usePersonalization } from '../context/PersonalizationContext';
import { MascotAvatar } from './MascotCard';

interface TeamsViewProps {
  user: { uid: string; displayName: string; photoUrl: string };
  teams: TeamRoom[];
  onTeamsChanged: () => Promise<void>;
  assignments: ClassroomAssignment[];
  pendingCreateAssignment: ClassroomAssignment | null;
  onConsumePendingCreate: () => void;
}

type TeamTab = 'chat' | 'subtareas' | 'acuerdos' | 'notas';

const PollCard: React.FC<{
  teamId: string;
  poll: TeamPoll;
  user: { uid: string; displayName: string };
}> = ({ teamId, poll, user }) => {
  const [votes, setVotes] = useState<TeamPollVote[]>([]);

  useEffect(() => {
    return subscribePollVotes(teamId, poll.id, setVotes);
  }, [teamId, poll.id]);

  const myVote = votes.find((v) => v.voterId === user.uid);
  const total = votes.length;

  return (
    <article className="bg-canvas border border-hairline rounded-xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-display font-semibold text-ink text-sm">{poll.question}</h3>
        <span className="text-xs text-muted font-mono tabular-nums whitespace-nowrap">
          {total} {total === 1 ? 'voto' : 'votos'}
        </span>
      </div>
      <div className="space-y-2">
        {poll.options.map((opt, idx) => {
          const count = votes.filter((v) => v.optionIndex === idx).length;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const chosen = myVote?.optionIndex === idx;
          return (
            <button
              key={`${poll.id}-${idx}`}
              type="button"
              onClick={() => void castPollVote(teamId, poll.id, user, idx)}
              className={`w-full text-left rounded-lg border px-3 py-2 transition-colors ${
                chosen
                  ? 'border-brand bg-brand-soft'
                  : 'border-hairline bg-surface hover:border-brand/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                <span className={`font-medium ${chosen ? 'text-brand font-semibold' : 'text-ink'}`}>
                  {opt}
                </span>
                <span className="font-mono tabular-nums text-muted">
                  {count} ({pct}%)
                </span>
              </div>
              <div className="h-1.5 w-full bg-hairline rounded-full overflow-hidden">
                <div
                  className="h-full bg-brand rounded-full transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </article>
  );
};

export const TeamsView: React.FC<TeamsViewProps> = ({
  user,
  teams,
  onTeamsChanged,
  assignments,
  pendingCreateAssignment,
  onConsumePendingCreate,
}) => {
  const { pet } = usePersonalization();
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(teams[0]?.id || null);
  const [activeSubTab, setActiveSubTab] = useState<TeamTab>('chat');

  // Create / join modals
  const [showCreate, setShowCreate] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamDesc, setNewTeamDesc] = useState('');
  const [newLinkedKey, setNewLinkedKey] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [teamActionError, setTeamActionError] = useState<string | null>(null);
  const [busyCreate, setBusyCreate] = useState(false);

  // Rename state
  const [editingName, setEditingName] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [renameDesc, setRenameDesc] = useState('');
  const [renameLinkedKey, setRenameLinkedKey] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Real-time room data
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [messages, setMessages] = useState<TeamMessage[]>([]);
  const [subtasks, setSubtasks] = useState<TeamSubtask[]>([]);
  const [polls, setPolls] = useState<TeamPoll[]>([]);
  const [notes, setNotes] = useState<TeamNote[]>([]);

  // Forms inside room
  const [msgInput, setMsgInput] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [subtaskAssignee, setSubtaskAssignee] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteLink, setNoteLink] = useState('');

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeTeam = teams.find((t) => t.id === selectedTeamId) || teams[0] || null;

  useEffect(() => {
    if (!selectedTeamId && teams.length > 0) {
      setSelectedTeamId(teams[0].id);
    }
  }, [teams, selectedTeamId]);

  useEffect(() => {
    if (pendingCreateAssignment) {
      setShowCreate(true);
      setNewTeamName(`Equipo · ${pendingCreateAssignment.title.slice(0, 40)}`);
      setNewTeamDesc(`Grupo de trabajo para ${pendingCreateAssignment.courseName}`);
      setNewLinkedKey(pendingCreateAssignment.assignmentKey);
      onConsumePendingCreate();
    }
  }, [pendingCreateAssignment, onConsumePendingCreate]);

  useEffect(() => {
    if (!activeTeam) {
      setMembers([]);
      setMessages([]);
      setSubtasks([]);
      setPolls([]);
      setNotes([]);
      return;
    }
    const unsubMembers = subscribeTeamMembers(activeTeam.id, setMembers);
    const unsubMsgs = subscribeTeamMessages(activeTeam.id, setMessages);
    const unsubSubs = subscribeTeamSubtasks(activeTeam.id, setSubtasks);
    const unsubPolls = subscribeTeamPolls(activeTeam.id, setPolls);
    const unsubNotes = subscribeTeamNotes(activeTeam.id, setNotes);
    return () => {
      unsubMembers();
      unsubMsgs();
      unsubSubs();
      unsubPolls();
      unsubNotes();
    };
  }, [activeTeam?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeSubTab]);

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) {
      setTeamActionError('Ponle un nombre chido a tu grupo.');
      return;
    }
    setBusyCreate(true);
    setTeamActionError(null);
    try {
      const linked = assignments.find((a) => a.assignmentKey === newLinkedKey);
      const created = await createTeamRoom(user, {
        name: newTeamName,
        description: newTeamDesc,
        linkedCourseName: linked?.courseName || '',
        linkedAssignmentTitle: linked?.title || '',
        linkedAssignmentId: linked?.assignmentKey || '',
      });
      await onTeamsChanged();
      setSelectedTeamId(created.id);
      setShowCreate(false);
      setNewTeamName('');
      setNewTeamDesc('');
      setNewLinkedKey('');
    } catch (err) {
      setTeamActionError(err instanceof Error ? err.message : 'No se pudo crear el grupo.');
    } finally {
      setBusyCreate(false);
    }
  };

  const handleJoinTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    setBusyCreate(true);
    setTeamActionError(null);
    try {
      const joined = await joinTeamByCode(user, joinCodeInput);
      await onTeamsChanged();
      setSelectedTeamId(joined.id);
      setJoinCodeInput('');
    } catch (err) {
      setTeamActionError(err instanceof Error ? err.message : 'No se pudo unir al grupo.');
    } finally {
      setBusyCreate(false);
    }
  };

  const startRename = () => {
    if (!activeTeam) return;
    setRenameValue(activeTeam.name);
    setRenameDesc(activeTeam.description);
    setRenameLinkedKey(activeTeam.linkedAssignmentId);
    setEditingName(true);
  };

  const handleSaveRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam || !renameValue.trim()) return;
    setTeamActionError(null);
    try {
      const linked = assignments.find((a) => a.assignmentKey === renameLinkedKey);
      await renameTeamRoom(
        activeTeam,
        renameValue,
        renameDesc,
        linked
          ? { courseName: linked.courseName, title: linked.title, id: linked.assignmentKey }
          : { courseName: '', title: '', id: '' }
      );
      await onTeamsChanged();
      setEditingName(false);
    } catch (err) {
      setTeamActionError(err instanceof Error ? err.message : 'No se pudo renombrar el grupo.');
    }
  };

  const handleCopyCode = () => {
    if (!activeTeam) return;
    void navigator.clipboard?.writeText(activeTeam.joinCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam || !msgInput.trim() || sendingMsg) return;
    const text = msgInput.trim();
    setMsgInput('');
    setSendingMsg(true);
    setTeamActionError(null);
    try {
      await sendTeamMessage(activeTeam.id, user, text, false);

      const mentionTag = `@${pet.name.toLowerCase()}`;
      const lowerText = text.toLowerCase();
      // Summon the customizable cat IA if someone mentions @<petName> or legacy @capi
      if (lowerText.includes(mentionTag) || lowerText.includes('@capi')) {
        const recentHistory = messages.slice(-6).map((m) => ({
          role: m.isAi ? ('assistant' as const) : ('user' as const),
          text: `${m.authorName}: ${m.text}`,
        }));
        const context = [
          `Grupo de estudio: ${activeTeam.name}`,
          activeTeam.linkedCourseName ? `Materia: ${activeTeam.linkedCourseName}` : '',
          activeTeam.linkedAssignmentTitle ? `Tarea actual: ${activeTeam.linkedAssignmentTitle}` : '',
          `Integrantes: ${members.map((m) => m.displayName).join(', ')}`,
        ]
          .filter(Boolean)
          .join('\n');
        const cleaned = text
          .replace(new RegExp(`@${pet.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'gi'), '')
          .replace(/@capi/gi, '')
          .trim();
        const reply = await chatWithCapi(cleaned || text, context, recentHistory, pet.name);
        await sendTeamMessage(activeTeam.id, user, reply, true, `${pet.name} IA`);
      }
    } catch (err) {
      setTeamActionError(err instanceof Error ? err.message : 'Error al enviar mensaje.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam || !subtaskTitle.trim()) return;
    try {
      await addTeamSubtask(activeTeam.id, user.uid, subtaskTitle, subtaskAssignee);
      setSubtaskTitle('');
      setSubtaskAssignee('');
    } catch (err) {
      setTeamActionError(err instanceof Error ? err.message : 'Error al agregar subtarea.');
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam || !pollQuestion.trim()) return;
    const opts = pollOptionsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (opts.length < 2) {
      setTeamActionError('Escribe al menos 2 opciones (una por línea).');
      return;
    }
    try {
      await createTeamPoll(activeTeam.id, user.uid, pollQuestion, opts);
      setPollQuestion('');
      setPollOptionsText('');
      setTeamActionError(null);
    } catch (err) {
      setTeamActionError(err instanceof Error ? err.message : 'Error al crear encuesta.');
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam || !noteTitle.trim()) return;
    try {
      await createTeamNote(activeTeam.id, user, {
        title: noteTitle,
        content: noteContent,
        linkUrl: noteLink,
      });
      setNoteTitle('');
      setNoteContent('');
      setNoteLink('');
    } catch (err) {
      setTeamActionError(err instanceof Error ? err.message : 'Error al guardar nota.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink tracking-tight">
            Equipos y chat grupal
          </h1>
          <p className="text-sm text-muted mt-1">
            Coordina tareas en equipo sin llenar tu WhatsApp. Cambia el nombre del grupo cuando pasen a un nuevo proyecto.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand text-white text-sm font-semibold rounded-lg hover:bg-brand-hover transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Nuevo grupo
        </button>
      </div>

      {teamActionError && (
        <div
          role="alert"
          className="text-sm text-danger bg-danger-soft border border-danger/20 rounded-xl px-4 py-3 flex items-center justify-between gap-3"
        >
          <span>{teamActionError}</span>
          <button
            type="button"
            onClick={() => setTeamActionError(null)}
            aria-label="Cerrar aviso"
            className="text-danger"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Create group modal inline card */}
      {showCreate && (
        <form
          onSubmit={handleCreateTeam}
          className="bg-surface border border-hairline rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-ink">Crear sala de equipo</h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              aria-label="Cancelar"
              className="p-1 text-muted hover:text-ink"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="team-name" className="block text-xs font-semibold text-muted mb-1">
                Nombre del grupo
              </label>
              <input
                id="team-name"
                type="text"
                required
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="Ej: Los del Fondo — Ética"
                className="w-full px-3.5 py-2 text-sm bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand"
              />
            </div>
            <div>
              <label htmlFor="team-task" className="block text-xs font-semibold text-muted mb-1">
                Vincular a tarea (opcional)
              </label>
              <select
                id="team-task"
                value={newLinkedKey}
                onChange={(e) => setNewLinkedKey(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand"
              >
                <option value="">Grupo libre de amigos</option>
                {assignments.map((a) => (
                  <option key={a.assignmentKey} value={a.assignmentKey}>
                    {a.courseName} — {a.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="team-desc" className="block text-xs font-semibold text-muted mb-1">
              Descripción breve
            </label>
            <input
              id="team-desc"
              type="text"
              value={newTeamDesc}
              onChange={(e) => setNewTeamDesc(e.target.value)}
              placeholder="Ej: Exposición del viernes, repartimos diapositivas aquí"
              className="w-full px-3.5 py-2 text-sm bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-sm font-medium text-muted hover:text-ink"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busyCreate}
              className="px-5 py-2 bg-brand text-white text-sm font-semibold rounded-lg hover:bg-brand-hover disabled:opacity-60"
            >
              {busyCreate ? 'Creando...' : 'Crear grupo'}
            </button>
          </div>
        </form>
      )}

      {/* Main split layout: Team list + Active Room */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 space-y-4">
          {/* Join by code */}
          <form
            onSubmit={handleJoinTeam}
            className="bg-surface border border-hairline rounded-2xl p-4 space-y-2.5"
          >
            <label htmlFor="join-code-input" className="text-xs font-semibold text-muted flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-brand" />
              Unirse con código de amigo
            </label>
            <div className="flex items-center gap-2">
              <input
                id="join-code-input"
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="Ej: AB4K9P"
                maxLength={10}
                className="flex-1 min-w-0 px-3 py-2 text-sm font-mono uppercase bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand"
              />
              <button
                type="submit"
                disabled={busyCreate || joinCodeInput.trim().length < 6}
                className="px-3.5 py-2 text-xs font-semibold bg-ink text-white rounded-lg hover:bg-ink/90 disabled:opacity-50 whitespace-nowrap"
              >
                Entrar
              </button>
            </div>
          </form>

          {/* List of groups */}
          <div className="bg-surface border border-hairline rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-hairline text-xs font-semibold text-muted">
              Tus grupos ({teams.length})
            </div>
            {teams.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted">
                Aún no estás en ningún grupo. Crea uno arriba o entra con un código.
              </div>
            ) : (
              <ul className="divide-y divide-hairline">
                {teams.map((t) => {
                  const active = activeTeam?.id === t.id;
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTeamId(t.id);
                          setEditingName(false);
                        }}
                        className={`w-full text-left px-4 py-3.5 transition-colors ${
                          active ? 'bg-brand-soft' : 'hover:bg-canvas'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-sm font-semibold truncate ${active ? 'text-brand' : 'text-ink'}`}>
                            {t.name}
                          </span>
                          <span className="text-[11px] font-mono text-muted shrink-0">
                            {t.joinCode}
                          </span>
                        </div>
                        {t.linkedAssignmentTitle && (
                          <p className="text-xs text-muted truncate mt-0.5">
                            {t.linkedAssignmentTitle}
                          </p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Active Room Panel */}
        <section className="lg:col-span-8 bg-surface border border-hairline rounded-2xl overflow-hidden min-h-[540px] flex flex-col">
          {!activeTeam ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
              <MascotAvatar mood="wave" size="lg" className="mb-4" />
              <h2 className="font-display text-xl font-bold text-ink mb-1">
                Arma tu primer equipo aquí
              </h2>
              <p className="text-sm text-muted max-w-sm">
                Crea un grupo reutilizable, comparte el código con tus amigos y usen chat con @{pet.name.toLowerCase()}, subtareas, encuestas y notas sin salir de la app.
              </p>
            </div>
          ) : (
            <>
              {/* Room header with rename & code copy */}
              <div className="px-6 py-4 border-b border-hairline space-y-3">
                {editingName ? (
                  <form onSubmit={handleSaveRename} className="space-y-3">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        aria-label="Nuevo nombre del grupo"
                        className="px-3 py-1.5 text-sm bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand"
                      />
                      <select
                        value={renameLinkedKey}
                        onChange={(e) => setRenameLinkedKey(e.target.value)}
                        aria-label="Cambiar tarea vinculada"
                        className="px-3 py-1.5 text-sm bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand"
                      >
                        <option value="">Sin tarea vinculada</option>
                        {assignments.map((a) => (
                          <option key={a.assignmentKey} value={a.assignmentKey}>
                            {a.courseName} — {a.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={renameDesc}
                      onChange={(e) => setRenameDesc(e.target.value)}
                      placeholder="Descripción del grupo..."
                      aria-label="Descripción del grupo"
                      className="w-full px-3 py-1.5 text-sm bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 bg-brand text-white text-xs font-semibold rounded-lg"
                      >
                        Guardar cambios
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingName(false)}
                        className="px-3 py-1.5 text-xs text-muted hover:text-ink"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="font-display text-xl font-bold text-ink truncate">
                          {activeTeam.name}
                        </h2>
                        <button
                          type="button"
                          onClick={startRename}
                          aria-label="Renombrar grupo o cambiar tarea"
                          title="Renombrar grupo o cambiar tarea"
                          className="p-1.5 text-muted hover:text-brand rounded-lg hover:bg-canvas transition-colors shrink-0"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {members.length} {members.length === 1 ? 'integrante' : 'integrantes'}
                        </span>
                        {activeTeam.linkedAssignmentTitle && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{activeTeam.linkedAssignmentTitle}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold bg-canvas border border-hairline rounded-lg hover:bg-surface whitespace-nowrap shrink-0"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-done" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-muted" />
                          Código: {activeTeam.joinCode}
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Collaboration sub-tabs */}
                <div className="flex flex-wrap items-center gap-1 pt-1">
                  {(
                    [
                      { id: 'chat', label: 'Chat', icon: MessageSquare },
                      { id: 'subtareas', label: 'Subtareas', icon: ListChecks },
                      { id: 'acuerdos', label: 'Acuerdos', icon: Vote },
                      { id: 'notas', label: 'Notas y links', icon: StickyNote },
                    ] as { id: TeamTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
                  ).map((t) => {
                    const Icon = t.icon;
                    const active = activeSubTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveSubTab(t.id)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-brand text-white'
                            : 'text-muted hover:text-ink hover:bg-canvas'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tab bodies */}
              {activeSubTab === 'chat' && (
                <>
                  <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[380px] min-h-[260px]">
                    {messages.length === 0 && (
                      <div className="text-sm text-muted bg-canvas border border-hairline rounded-xl p-4">
                        Saluda al equipo o escribe <strong className="text-brand">@{pet.name.toLowerCase()}</strong> seguido de una duda para que tu gato IA les responda directo aquí.
                      </div>
                    )}
                    {messages.map((m) => {
                      const mine = !m.isAi && m.authorId === user.uid;
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                        >
                          <div className="flex items-center gap-1.5 text-[11px] text-muted mb-1 px-1">
                            <span className={m.isAi ? 'font-semibold text-brand' : 'font-medium'}>
                              {m.isAi ? `${pet.name} IA` : mine ? 'Tú' : m.authorName}
                            </span>
                          </div>
                          <div
                            className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                              mine
                                ? 'bg-brand text-white'
                                : m.isAi
                                ? 'bg-brand-soft border border-brand/20 text-ink'
                                : 'bg-canvas border border-hairline text-ink'
                            }`}
                          >
                            {m.text}
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>
                  <form
                    onSubmit={handleSendMessage}
                    className="p-3.5 border-t border-hairline flex items-center gap-2"
                  >
                    <label htmlFor="team-msg-input" className="sr-only">
                      Mensaje para el grupo
                    </label>
                    <input
                      id="team-msg-input"
                      type="text"
                      value={msgInput}
                      onChange={(e) => setMsgInput(e.target.value)}
                      placeholder={`Escribe un mensaje o menciona @${pet.name.toLowerCase()}...`}
                      className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink focus:outline-none focus:border-brand"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !msgInput.trim()}
                      aria-label="Enviar mensaje"
                      className="p-2.5 bg-brand text-white rounded-lg hover:bg-brand-hover disabled:opacity-50 shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              )}

              {activeSubTab === 'subtareas' && (
                <div className="p-6 space-y-5 flex-1">
                  <form onSubmit={handleAddSubtask} className="grid sm:grid-cols-12 gap-2.5">
                    <input
                      type="text"
                      required
                      value={subtaskTitle}
                      onChange={(e) => setSubtaskTitle(e.target.value)}
                      placeholder="Ej: Armar diapositivas 1 a 4"
                      aria-label="Nueva subtarea"
                      className="sm:col-span-6 px-3.5 py-2 text-sm bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand"
                    />
                    <input
                      type="text"
                      value={subtaskAssignee}
                      onChange={(e) => setSubtaskAssignee(e.target.value)}
                      placeholder="Responsable (opcional)"
                      aria-label="Responsable de la subtarea"
                      className="sm:col-span-4 px-3.5 py-2 text-sm bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand"
                    />
                    <button
                      type="submit"
                      className="sm:col-span-2 px-4 py-2 bg-brand text-white text-sm font-semibold rounded-lg hover:bg-brand-hover whitespace-nowrap"
                    >
                      Agregar
                    </button>
                  </form>

                  {subtasks.length === 0 ? (
                    <p className="text-sm text-muted text-center py-8">
                      Todavía no han dividido el trabajo. Agreguen quién hace qué parte aquí.
                    </p>
                  ) : (
                    <ul className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
                      {subtasks.map((s) => (
                        <li
                          key={s.id}
                          className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-surface"
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium ${
                                s.status === 'listo' ? 'line-through text-muted' : 'text-ink'
                              }`}
                            >
                              {s.title}
                            </p>
                            {s.assigneeName && (
                              <p className="text-xs text-muted">Responsable: {s.assigneeName}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              value={s.status}
                              aria-label={`Estado de ${s.title}`}
                              onChange={(e) =>
                                void updateTeamSubtaskStatus(
                                  activeTeam.id,
                                  s.id,
                                  e.target.value as TeamSubtask['status']
                                )
                              }
                              className="text-xs px-2.5 py-1.5 bg-canvas border border-hairline rounded-lg"
                            >
                              <option value="pendiente">Pendiente</option>
                              <option value="en_curso">En curso</option>
                              <option value="listo">Listo</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => void deleteTeamSubtask(activeTeam.id, s.id)}
                              aria-label={`Eliminar ${s.title}`}
                              className="p-1.5 text-muted hover:text-danger"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {activeSubTab === 'acuerdos' && (
                <div className="p-6 space-y-5 flex-1">
                  <form
                    onSubmit={handleCreatePoll}
                    className="bg-canvas border border-hairline rounded-xl p-4 space-y-3"
                  >
                    <input
                      type="text"
                      required
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      placeholder="Pregunta rápida (ej: ¿A qué hora nos conectamos?)"
                      aria-label="Pregunta de la encuesta"
                      className="w-full px-3.5 py-2 text-sm bg-surface border border-hairline rounded-lg focus:outline-none focus:border-brand"
                    />
                    <textarea
                      rows={3}
                      required
                      value={pollOptionsText}
                      onChange={(e) => setPollOptionsText(e.target.value)}
                      placeholder={'Una opción por línea, ej:\nHoy 7:00 pm\nMañana 5:00 pm\nEl sábado en la mañana'}
                      aria-label="Opciones de la encuesta"
                      className="w-full px-3.5 py-2 text-sm bg-surface border border-hairline rounded-lg focus:outline-none focus:border-brand resize-y"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-brand text-white text-xs font-semibold rounded-lg hover:bg-brand-hover"
                    >
                      Publicar votación
                    </button>
                  </form>

                  {polls.length === 0 ? (
                    <p className="text-sm text-muted text-center py-6">
                      Sin votaciones aún. Crea una para ponerse de acuerdo rápido sin perderse en mensajes.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {polls.map((poll) => (
                        <PollCard key={poll.id} teamId={activeTeam.id} poll={poll} user={user} />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeSubTab === 'notas' && (
                <div className="p-6 space-y-5 flex-1">
                  <form
                    onSubmit={handleCreateNote}
                    className="bg-canvas border border-hairline rounded-xl p-4 space-y-3"
                  >
                    <div className="grid sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={noteTitle}
                        onChange={(e) => setNoteTitle(e.target.value)}
                        placeholder="Título (ej: Documento de Canva)"
                        aria-label="Título de la nota"
                        className="px-3.5 py-2 text-sm bg-surface border border-hairline rounded-lg focus:outline-none focus:border-brand"
                      />
                      <input
                        type="url"
                        value={noteLink}
                        onChange={(e) => setNoteLink(e.target.value)}
                        placeholder="https://... (opcional)"
                        aria-label="Enlace de la nota"
                        className="px-3.5 py-2 text-sm bg-surface border border-hairline rounded-lg focus:outline-none focus:border-brand"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={noteContent}
                      onChange={(e) => setNoteContent(e.target.value)}
                      placeholder="Notas, bibliografía, instrucciones del profe..."
                      aria-label="Contenido de la nota"
                      className="w-full px-3.5 py-2 text-sm bg-surface border border-hairline rounded-lg focus:outline-none focus:border-brand resize-y"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-brand text-white text-xs font-semibold rounded-lg hover:bg-brand-hover"
                    >
                      Guardar nota
                    </button>
                  </form>

                  {notes.length === 0 ? (
                    <p className="text-sm text-muted text-center py-6">
                      Guarden aquí links a Docs, Canva, fuentes o acuerdos finales.
                    </p>
                  ) : (
                    <div className="grid sm:grid-cols-2 gap-3">
                      {notes.map((n) => (
                        <article
                          key={n.id}
                          className="bg-canvas border border-hairline rounded-xl p-4 flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <h3 className="text-sm font-semibold text-ink">{n.title}</h3>
                              <button
                                type="button"
                                onClick={() => void deleteTeamNote(activeTeam.id, n.id)}
                                aria-label={`Eliminar nota ${n.title}`}
                                className="text-muted hover:text-danger shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {n.content && (
                              <p className="text-xs text-muted whitespace-pre-wrap leading-relaxed">
                                {n.content}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-2 text-[11px] text-muted">
                            <span>Por {n.authorName}</span>
                            {n.linkUrl && (
                              <a
                                href={n.linkUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-brand font-semibold hover:underline"
                              >
                                Abrir link
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
