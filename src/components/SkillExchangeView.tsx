import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  ExternalLink,
  Github,
  Globe,
  Linkedin,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  formatRoleLabel,
  formatTimestamp,
  LIMITS,
  MemberProfile,
  PeerConnection,
  sanitizeHttpsUrl,
  SkillRequest,
} from '../types';

interface SkillExchangeViewProps {
  currentUid: string;
  currentProfile: MemberProfile | null;
  isAdmin: boolean;
  onRequireProfile: () => void;
  onOpenDirectChat: () => void;
}

export function SkillExchangeView({
  currentUid,
  currentProfile,
  isAdmin,
  onRequireProfile,
  onOpenDirectChat,
}: SkillExchangeViewProps) {
  const [tab, setTab] = useState<'peers' | 'requests'>('peers');
  const [reqFilter, setReqFilter] = useState<'all' | 'LEARN' | 'TEACH' | 'mine'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [profiles, setProfiles] = useState<MemberProfile[]>([]);
  const [openRequests, setOpenRequests] = useState<SkillRequest[]>([]);
  const [myRequests, setMyRequests] = useState<SkillRequest[]>([]);
  const [connections, setConnections] = useState<PeerConnection[]>([]);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [reqType, setReqType] = useState<'LEARN' | 'TEACH'>('LEARN');
  const [skill, setSkill] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [connectTarget, setConnectTarget] = useState<MemberProfile | null>(null);
  const [connectTopic, setConnectTopic] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const qProfiles = query(
      collection(db, 'profiles'),
      where('isPublic', '==', true),
      limit(60),
    );
    const unsubProfiles = onSnapshot(
      qProfiles,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as MemberProfile);
        setProfiles(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'profiles'),
    );

    const qOpenReq = isAdmin
      ? query(collection(db, 'skillRequests'), limit(80))
      : query(collection(db, 'skillRequests'), where('status', '==', 'open'), limit(60));
    const unsubOpenReq = onSnapshot(
      qOpenReq,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SkillRequest, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setOpenRequests(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'skillRequests'),
    );

    const qMyReq = query(
      collection(db, 'skillRequests'),
      where('authorId', '==', currentUid),
      limit(40),
    );
    const unsubMyReq = onSnapshot(
      qMyReq,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SkillRequest, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setMyRequests(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'skillRequests'),
    );

    const qConn = query(
      collection(db, 'connections'),
      where('participantIds', 'array-contains', currentUid),
      limit(50),
    );
    const unsubConn = onSnapshot(
      qConn,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PeerConnection, 'id'>),
        }));
        setConnections(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'connections'),
    );

    return () => {
      unsubProfiles();
      unsubOpenReq();
      unsubMyReq();
      unsubConn();
    };
  }, [currentUid, isAdmin]);

  const myWantedSkills = useMemo(
    () => (currentProfile?.skillsLearn || []).map((s) => s.toLowerCase()),
    [currentProfile],
  );

  const filteredPeers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles
      .filter((p) => p.uid !== currentUid)
      .filter((p) => {
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          (p.branch || '').toLowerCase().includes(q) ||
          p.skillsTeach.some((s) => s.toLowerCase().includes(q)) ||
          p.skillsLearn.some((s) => s.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const aMatch = a.skillsTeach.some((s) => myWantedSkills.includes(s.toLowerCase())) ? 1 : 0;
        const bMatch = b.skillsTeach.some((s) => myWantedSkills.includes(s.toLowerCase())) ? 1 : 0;
        return bMatch - aMatch;
      });
  }, [profiles, currentUid, searchQuery, myWantedSkills]);

  const displayedRequests = useMemo(() => {
    const base = reqFilter === 'mine' ? myRequests : openRequests;
    const q = searchQuery.trim().toLowerCase();
    return base
      .filter((r) => {
        if (reqFilter === 'LEARN' || reqFilter === 'TEACH') {
          return r.requestType === reqFilter;
        }
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        return (
          r.title.toLowerCase().includes(q) ||
          r.skill.toLowerCase().includes(q) ||
          r.authorName.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q)
        );
      });
  }, [reqFilter, openRequests, myRequests, searchQuery]);

  const getConnectionWith = (otherUid: string) =>
    connections.find((c) => c.participantIds.includes(otherUid));

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAdmin) return;
    if (!currentProfile) {
      onRequireProfile();
      return;
    }

    const cleanSkill = skill.trim().slice(0, LIMITS.SKILL_MAX);
    const cleanTitle = title.trim().slice(0, LIMITS.TITLE_MAX);
    const cleanDesc = description.trim().slice(0, LIMITS.DESC_MAX);
    if (cleanSkill.length < 1 || cleanTitle.length < 3 || cleanDesc.length < 5) return;

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'skillRequests'), {
        authorId: currentUid,
        authorName: currentProfile.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
        authorRole: currentProfile.academicRole,
        requestType: reqType,
        skill: cleanSkill,
        title: cleanTitle,
        description: cleanDesc,
        resourceUrl: sanitizeHttpsUrl(resourceUrl),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, 'skillRequests'));

      setSkill('');
      setTitle('');
      setDescription('');
      setResourceUrl('');
      setShowCreateForm(false);
      setTab('requests');
      setFeedback('Skill exchange request published.');
      setTimeout(() => setFeedback(''), 3000);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptRequest = async (req: SkillRequest) => {
    if (isAdmin || !currentProfile) {
      if (!isAdmin) onRequireProfile();
      return;
    }
    try {
      await updateDoc(doc(db, 'skillRequests', req.id), {
        status: 'matched',
        matchedWithId: currentUid,
        matchedWithName: currentProfile.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `skillRequests/${req.id}`));

      // Also open a 1-on-1 peer connection automatically if none exists
      const existingConn = getConnectionWith(req.authorId);
      if (!existingConn) {
        await addDoc(collection(db, 'connections'), {
          participantIds: [currentUid, req.authorId],
          requesterId: currentUid,
          requesterName: currentProfile.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
          recipientId: req.authorId,
          recipientName: req.authorName.slice(0, LIMITS.DISPLAY_NAME_MAX),
          topic: `${req.requestType}: ${req.skill}`.slice(0, LIMITS.TOPIC_MAX),
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.CREATE, 'connections'));
      }
      setFeedback(`Accepted "${req.title}" and sent a peer connection.`);
      setTimeout(() => setFeedback(''), 3500);
    } catch {
      // Handled via handleFirestoreError
    }
  };

  const handleCloseRequest = async (reqId: string) => {
    await updateDoc(doc(db, 'skillRequests', reqId), {
      status: 'closed',
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `skillRequests/${reqId}`));
  };

  const handleDeleteRequest = async (reqId: string) => {
    await deleteDoc(doc(db, 'skillRequests', reqId)).catch((err) =>
      handleFirestoreError(err, OperationType.DELETE, `skillRequests/${reqId}`),
    );
  };

  const handleSendConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectTarget) return;
    if (!currentProfile && !isAdmin) {
      onRequireProfile();
      return;
    }
    const senderName = currentProfile?.displayName || 'Administrator';
    const topic = (connectTopic.trim() || 'Skill exchange & mentorship').slice(0, LIMITS.TOPIC_MAX);

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'connections'), {
        participantIds: [currentUid, connectTarget.uid],
        requesterId: currentUid,
        requesterName: senderName.slice(0, LIMITS.DISPLAY_NAME_MAX),
        recipientId: connectTarget.uid,
        recipientName: connectTarget.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
        topic,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, 'connections'));

      setConnectTarget(null);
      setConnectTopic('');
      setFeedback(`Connection request sent to ${connectTarget.displayName}.`);
      setTimeout(() => setFeedback(''), 3500);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header & Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Skill Exchange & Peer Directory</h1>
          <p className="text-sm text-slate-600 mt-1">
            {isAdmin
              ? 'Oversee member requests and inspect public peer profiles. Only members create new skill requests.'
              : 'Find peers who teach what you want to learn, check their LinkedIn or GitHub, and post LEARN / TEACH requests.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('peers')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'peers'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Peer Mentors ({filteredPeers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'requests'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Skill Requests ({openRequests.length})
            </button>
          </div>

          {!isAdmin && (
            <button
              type="button"
              onClick={() => {
                if (!currentProfile) {
                  onRequireProfile();
                } else {
                  setShowCreateForm((prev) => !prev);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Request
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Member-Only Create Skill Request Drawer */}
      {showCreateForm && !isAdmin && (
        <form
          onSubmit={handleCreateRequest}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Publish Skill Exchange Request
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Request Type</label>
              <select
                value={reqType}
                onChange={(e) => setReqType(e.target.value as 'LEARN' | 'TEACH')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="LEARN">LEARN — Looking for a mentor</option>
                <option value="TEACH">TEACH — Offering to teach</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Primary Skill</label>
              <input
                type="text"
                required
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                maxLength={LIMITS.SKILL_MAX}
                placeholder="Java, Python, React, DBMS"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reference URL (optional)
              </label>
              <input
                type="text"
                value={resourceUrl}
                onChange={(e) => setResourceUrl(e.target.value)}
                placeholder="https://github.com/... or docs"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={LIMITS.TITLE_MAX}
              placeholder="Need help mastering Java Collections & JDBC before Friday lab"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Details</label>
            <textarea
              required
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={LIMITS.DESC_MAX}
              placeholder="Explain what topic you want to cover or teach and your preferred timing."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish Request'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Request Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              tab === 'peers'
                ? 'Filter peers by name, skill, or branch...'
                : 'Search skill requests by topic or keyword...'
            }
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          />
        </div>

        {tab === 'requests' && (
          <div className="inline-flex p-1 bg-slate-100 rounded-lg self-start">
            {(['all', 'LEARN', 'TEACH', 'mine'] as const).map((mode) => {
              if (mode === 'mine' && isAdmin) return null;
              const labels = {
                all: 'All Open',
                LEARN: 'Need Mentor',
                TEACH: 'Offering Help',
                mine: 'My Requests',
              };
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setReqFilter(mode)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    reqFilter === mode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {labels[mode]}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* View 1: Public Peer Directory */}
      {tab === 'peers' ? (
        filteredPeers.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
            <p className="text-sm font-medium text-slate-800">No matching peer profiles found yet.</p>
            <p className="text-xs text-slate-500 mt-1">
              Share the PeerVerse QR link with classmates so they can join and list their skills.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredPeers.map((peer) => {
              const isSkillMatch = peer.skillsTeach.some((s) =>
                myWantedSkills.includes(s.toLowerCase()),
              );
              const conn = getConnectionWith(peer.uid);

              return (
                <article
                  key={peer.uid}
                  className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-slate-900 truncate">
                          {peer.displayName}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {formatRoleLabel(peer.academicRole)}
                          {peer.branch ? ` · ${peer.branch}` : ''}
                          {peer.yearLabel ? ` · ${peer.yearLabel}` : ''}
                        </p>
                      </div>
                      {peer.isVerifiedMentor && (
                        <span className="text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
                          Verified Mentor
                        </span>
                      )}
                    </div>

                    {isSkillMatch && (
                      <p className="mt-2 text-xs font-medium text-indigo-700">
                        Matches a skill you want to learn
                      </p>
                    )}

                    {peer.bio && (
                      <p className="mt-3 text-sm text-slate-600 line-clamp-2 leading-relaxed">
                        {peer.bio}
                      </p>
                    )}

                    <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs">
                      <div>
                        <span className="font-medium text-slate-700">Teaches: </span>
                        <span className="text-slate-600">
                          {peer.skillsTeach.length > 0 ? peer.skillsTeach.join(' · ') : 'Open to help'}
                        </span>
                      </div>
                      <div>
                        <span className="font-medium text-slate-700">Learning: </span>
                        <span className="text-slate-600">
                          {peer.skillsLearn.length > 0 ? peer.skillsLearn.join(' · ') : 'Exploring topics'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {peer.linkedinUrl && (
                        <a
                          href={peer.linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-sky-800 bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors"
                          title="Open LinkedIn Profile"
                        >
                          <Linkedin className="w-3.5 h-3.5" />
                          LinkedIn
                        </a>
                      )}
                      {peer.githubUrl && (
                        <a
                          href={peer.githubUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                          title="Open GitHub Profile"
                        >
                          <Github className="w-3.5 h-3.5" />
                          GitHub
                        </a>
                      )}
                      {peer.portfolioUrl && (
                        <a
                          href={peer.portfolioUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center p-1.5 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
                          title="Open Website"
                        >
                          <Globe className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    {conn ? (
                      conn.status === 'accepted' ? (
                        <button
                          type="button"
                          onClick={onOpenDirectChat}
                          className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Message
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
                          {conn.status === 'pending' ? 'Request Sent' : 'Declined'}
                        </span>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConnectTarget(peer)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Connect
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : /* View 2: Skill Exchange Requests Board */ displayedRequests.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <p className="text-sm font-medium text-slate-800">No skill requests in this view yet.</p>
          {!isAdmin && (
            <button
              type="button"
              onClick={() => {
                if (!currentProfile) onRequireProfile();
                else setShowCreateForm(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create First Request
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {displayedRequests.map((req) => {
            const isMine = req.authorId === currentUid;
            return (
              <div
                key={req.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">
                    <span className="font-semibold text-indigo-700">{req.requestType}</span>
                    {' · '}
                    <span className="font-medium text-slate-700">{req.skill}</span>
                    {' · '}
                    <span>{req.authorName}</span>
                    {' · '}
                    <span>{formatRoleLabel(req.authorRole)}</span>
                    {' · '}
                    <span className="font-mono">{formatTimestamp(req.createdAt)}</span>
                  </p>
                  <h3 className="text-base font-semibold text-slate-900 mt-1">{req.title}</h3>
                  <p className="text-sm text-slate-600 mt-1">{req.description}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-xs">
                    <span className="text-slate-500">
                      Status:{' '}
                      <strong className="text-slate-800">
                        {req.status === 'matched' && req.matchedWithName
                          ? `Matched with ${req.matchedWithName}`
                          : req.status}
                      </strong>
                    </span>
                    {req.resourceUrl && (
                      <a
                        href={req.resourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-indigo-700 hover:underline font-medium"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Reference Link
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isMine && !isAdmin && req.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => handleAcceptRequest(req)}
                      className="px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Accept & Connect
                    </button>
                  )}
                  {isMine && req.status !== 'closed' && (
                    <button
                      type="button"
                      onClick={() => handleCloseRequest(req.id)}
                      className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      Close
                    </button>
                  )}
                  {(isMine || isAdmin) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRequest(req.id)}
                      aria-label="Delete request"
                      className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Connect Modal */}
      {connectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSendConnection}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <h3 className="text-lg font-semibold text-slate-900">
              Connect with {connectTarget.displayName}
            </h3>
            <p className="text-xs text-slate-600">
              Send a 1-on-1 mentorship or skill-exchange request. Once accepted, you can chat live.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Topic / Doubt You Want to Discuss
              </label>
              <input
                type="text"
                required
                value={connectTopic}
                onChange={(e) => setConnectTopic(e.target.value)}
                maxLength={LIMITS.TOPIC_MAX}
                placeholder="Java Spring Boot project guidance"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConnectTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Send Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
