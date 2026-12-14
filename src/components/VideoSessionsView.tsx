import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  formatRoleLabel,
  LIMITS,
  MemberProfile,
  sanitizeHttpsUrl,
  SessionBooking,
  VideoSession,
} from '../types';
import { LiveVideoRoom } from './LiveVideoRoom';

interface VideoSessionsViewProps {
  currentUid: string;
  currentName: string;
  isAdmin: boolean;
  currentProfile: MemberProfile | null;
  highlightedSessionId: string | null;
  onRequireProfile: () => void;
  onShowQrForUrl: (title: string, subtitle: string, url: string) => void;
}

export function VideoSessionsView({
  currentUid,
  currentName,
  isAdmin,
  currentProfile,
  highlightedSessionId,
  onRequireProfile,
  onShowQrForUrl,
}: VideoSessionsViewProps) {
  const [sessions, setSessions] = useState<VideoSession[]>([]);
  const [myBookings, setMyBookings] = useState<Record<string, SessionBooking>>({});
  const [search, setSearch] = useState('');
  const [activeRoomSession, setActiveRoomSession] = useState<VideoSession | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [scheduledDate, setScheduledDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [startTime, setStartTime] = useState('18:00');
  const [durationMins, setDurationMins] = useState(45);
  const [maxSeats, setMaxSeats] = useState(15);
  const [roomMode, setRoomMode] = useState<'hybrid' | 'builtin' | 'external'>('hybrid');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const qSessions = query(
      collection(db, 'sessions'),
      where('visibility', '==', 'public'),
      limit(50),
    );
    const unsub = onSnapshot(
      qSessions,
      async (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<VideoSession, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setSessions(list);

        // Fetch current user's booking status per session cleanly
        const bookingEntries = await Promise.all(
          list.map(async (s) => {
            try {
              const bSnap = await getDoc(doc(db, 'sessions', s.id, 'bookings', currentUid));
              if (bSnap.exists()) {
                return [
                  s.id,
                  { id: bSnap.id, ...(bSnap.data() as Omit<SessionBooking, 'id'>) },
                ] as const;
              }
            } catch {
              // Ignore if unavailable
            }
            return null;
          }),
        );
        const nextMap: Record<string, SessionBooking> = {};
        for (const entry of bookingEntries) {
          if (entry) nextMap[entry[0]] = entry[1];
        }
        setMyBookings(nextMap);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'sessions'),
    );
    return () => unsub();
  }, [currentUid]);

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = !q
      ? sessions
      : sessions.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.topic.toLowerCase().includes(q) ||
            s.hostName.toLowerCase().includes(q),
        );
    if (highlightedSessionId) {
      return [...list].sort((a, b) =>
        a.id === highlightedSessionId ? -1 : b.id === highlightedSessionId ? 1 : 0,
      );
    }
    return list;
  }, [sessions, search, highlightedSessionId]);

  const generateInstantJitsi = () => {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    setMeetingUrl(`https://meet.jit.si/PeerVerse-${code}`);
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAdmin) return;
    if (!currentProfile) {
      onRequireProfile();
      return;
    }

    const cleanTitle = title.trim().slice(0, LIMITS.TITLE_MAX);
    const cleanTopic = topic.trim().slice(0, 80);
    if (cleanTitle.length < 3 || cleanTopic.length < 2) return;

    const autoMeetUrl =
      sanitizeHttpsUrl(meetingUrl) ||
      (roomMode !== 'builtin'
        ? `https://meet.jit.si/PeerVerse-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
        : '');

    setSubmitting(true);
    try {
      const { addDoc } = await import('firebase/firestore');
      await addDoc(collection(db, 'sessions'), {
        hostId: currentUid,
        hostName: currentProfile.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
        hostRole: currentProfile.academicRole,
        title: cleanTitle,
        topic: cleanTopic,
        scheduledDate,
        startTime,
        durationMins: Math.min(240, Math.max(10, Number(durationMins) || 45)),
        maxSeats: Math.min(100, Math.max(1, Number(maxSeats) || 15)),
        bookedCount: 0,
        meetingUrl: autoMeetUrl,
        roomMode,
        description: description.trim().slice(0, LIMITS.DESC_MAX),
        visibility: 'public',
        status: 'scheduled',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, 'sessions'));

      setTitle('');
      setTopic('');
      setMeetingUrl('');
      setDescription('');
      setShowCreateModal(false);
      setFeedback('Video mentorship session published! Share the QR code for friends to join.');
      setTimeout(() => setFeedback(''), 4000);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookSeat = async (s: VideoSession) => {
    if (s.bookedCount >= s.maxSeats || myBookings[s.id]) return;

    const batch = writeBatch(db);
    const bookingRef = doc(db, 'sessions', s.id, 'bookings', currentUid);
    const sessionRef = doc(db, 'sessions', s.id);
    const nextSlot = s.bookedCount + 1;

    batch.set(bookingRef, {
      sessionId: s.id,
      studentId: currentUid,
      studentName: (currentProfile?.displayName || currentName).slice(0, LIMITS.DISPLAY_NAME_MAX),
      slotNumber: nextSlot,
      createdAt: serverTimestamp(),
    });
    batch.update(sessionRef, {
      bookedCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    await batch
      .commit()
      .catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, `sessions/${s.id}/bookings/${currentUid}`),
      );

    setMyBookings((prev) => ({
      ...prev,
      [s.id]: {
        id: currentUid,
        sessionId: s.id,
        studentId: currentUid,
        studentName: currentProfile?.displayName || currentName,
        slotNumber: nextSlot,
      },
    }));
    setFeedback(`Seat #${nextSlot} confirmed for "${s.title}".`);
    setTimeout(() => setFeedback(''), 3500);
  };

  const handleMarkLive = async (s: VideoSession) => {
    await updateDoc(doc(db, 'sessions', s.id), {
      status: 'live',
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `sessions/${s.id}`));
    setActiveRoomSession({ ...s, status: 'live' });
  };

  const handleDeleteSession = async (sessionId: string) => {
    await deleteDoc(doc(db, 'sessions', sessionId)).catch((err) =>
      handleFirestoreError(err, OperationType.DELETE, `sessions/${sessionId}`),
    );
    if (activeRoomSession?.id === sessionId) setActiveRoomSession(null);
  };

  const buildSessionShareUrl = (sessionId: string) => {
    const base = typeof window !== 'undefined' ? window.location.origin : '';
    return `${base}/?session=${sessionId}`;
  };

  if (activeRoomSession) {
    return (
      <div className="space-y-4 pb-16">
        <LiveVideoRoom
          session={activeRoomSession}
          currentUid={currentUid}
          currentName={currentProfile?.displayName || currentName}
          onLeave={() => setActiveRoomSession(null)}
          onOpenQr={() =>
            onShowQrForUrl(
              `Join "${activeRoomSession.title}"`,
              'Friends can scan this QR code on their phone to open this live session.',
              buildSessionShareUrl(activeRoomSession.id),
            )
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Video Mentorship Sessions</h1>
          <p className="text-sm text-slate-600 mt-1">
            {isAdmin
              ? 'Oversee live video sessions and QR invites. Only members schedule and host new sessions.'
              : 'Book a seat, scan a QR code on your phone, or launch an instant PeerVerse / Jitsi / Google Meet room.'}
          </p>
        </div>

        {!isAdmin && (
          <button
            type="button"
            onClick={() => {
              if (!currentProfile) onRequireProfile();
              else setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Video Meeting
          </button>
        )}
      </div>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search sessions by title, topic, or host..."
          className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
        />
      </div>

      {filteredSessions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <p className="text-sm font-medium text-slate-800">No video sessions scheduled yet.</p>
          <p className="text-xs text-slate-500 mt-1">
            Members can host a live study room with built-in WebRTC video, Jitsi Meet, or Google Meet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredSessions.map((s) => {
            const isHost = s.hostId === currentUid;
            const myBooking = myBookings[s.id];
            const isHighlighted = s.id === highlightedSessionId;

            return (
              <article
                key={s.id}
                className={`bg-white rounded-2xl p-6 border flex flex-col justify-between ${
                  isHighlighted ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs text-slate-500">
                      <span className="font-medium text-indigo-700">{s.topic}</span>
                      {' · '}
                      <span>Hosted by {s.hostName}</span>
                      {' · '}
                      <span>{formatRoleLabel(s.hostRole)}</span>
                    </p>
                    <span className="text-xs font-mono font-medium text-slate-700 tabular-nums shrink-0">
                      {s.bookedCount}/{s.maxSeats} seats
                    </span>
                  </div>

                  <h2 className="text-lg font-semibold text-slate-900 mt-2">{s.title}</h2>
                  {s.description && (
                    <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{s.description}</p>
                  )}

                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs text-slate-600 font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {s.scheduledDate} · {s.startTime}
                    </span>
                    <span>Status: {s.status}</span>
                    {myBooking && (
                      <span className="font-sans font-semibold text-emerald-700">
                        Your Slot #{myBooking.slotNumber}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {s.roomMode !== 'external' && (
                      <button
                        type="button"
                        onClick={() =>
                          isHost && s.status === 'scheduled'
                            ? handleMarkLive(s)
                            : setActiveRoomSession(s)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" />
                        {isHost && s.status === 'scheduled' ? 'Start Live Video' : 'Join Video Room'}
                      </button>
                    )}

                    {s.meetingUrl && (
                      <a
                        href={s.meetingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Meet Link
                      </a>
                    )}

                    {!isHost && !myBooking && s.bookedCount < s.maxSeats && (
                      <button
                        type="button"
                        onClick={() => handleBookSeat(s)}
                        className="px-3 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer"
                      >
                        Book Seat
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onShowQrForUrl(
                          `Scan to Join "${s.title}"`,
                          'Open this link on any friend’s phone to view or join the meeting.',
                          buildSessionShareUrl(s.id),
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                      title="Show Phone QR Code"
                    >
                      <QrCode className="w-4 h-4" />
                      QR
                    </button>
                    {(isHost || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(s.id)}
                        className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="Delete session"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Member-Only Add Video Meeting Modal */}
      {showCreateModal && !isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateSession}
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Add a Video Mentorship Session</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Session Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={LIMITS.TITLE_MAX}
                placeholder="DSA Mock Interview & Linked Lists Doubt Clearing"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Topic / Skill</label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  maxLength={80}
                  placeholder="Java, React, DBMS"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Video Mode</label>
                <select
                  value={roomMode}
                  onChange={(e) =>
                    setRoomMode(e.target.value as 'hybrid' | 'builtin' | 'external')
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="hybrid">Built-in Video + External Link (Recommended)</option>
                  <option value="builtin">Built-in PeerVerse Video Room Only</option>
                  <option value="external">External Meet Link Only (Jitsi / Google Meet)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Time</label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Max Seats</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={maxSeats}
                  onChange={(e) => setMaxSeats(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">
                  Meeting Link (Google Meet or Jitsi)
                </label>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={generateInstantJitsi}
                    className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    Auto-create Jitsi Room
                  </button>
                  <a
                    href="https://meet.google.com/new"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-600 hover:underline"
                  >
                    New Google Meet
                  </a>
                </div>
              </div>
              <input
                type="text"
                value={meetingUrl}
                onChange={(e) => setMeetingUrl(e.target.value)}
                placeholder="https://meet.jit.si/PeerVerse-... or https://meet.google.com/..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Agenda / Notes (optional)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={LIMITS.DESC_MAX}
                placeholder="Share prerequisites or topics covered in this session."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 hidden">
              <input
                type="number"
                value={durationMins}
                onChange={(e) => setDurationMins(Number(e.target.value))}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                {submitting ? 'Scheduling...' : 'Publish Meeting'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
