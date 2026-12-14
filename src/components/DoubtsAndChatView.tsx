import {
  addDoc,
  collection,
  deleteDoc,
  doc,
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
  Check,
  CheckCircle2,
  ExternalLink,
  Globe,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AccountRole,
  CommunityMessage,
  DirectMessage,
  DoubtPost,
  DoubtReply,
  formatRoleLabel,
  formatTimestamp,
  LIMITS,
  MemberProfile,
  PeerConnection,
  sanitizeHttpsUrl,
} from '../types';

interface DoubtsAndChatViewProps {
  currentUid: string;
  currentName: string;
  currentRole: AccountRole;
  isAdmin: boolean;
  currentProfile: MemberProfile | null;
  initialSubTab?: 'doubts' | 'lounge' | 'direct';
  onRequireProfile: () => void;
}

function buildRealWorldSearchLinks(queryText: string) {
  const encoded = encodeURIComponent(queryText.trim());
  return [
    {
      label: 'StackOverflow',
      url: `https://stackoverflow.com/search?q=${encoded}`,
    },
    {
      label: 'MDN Docs',
      url: `https://developer.mozilla.org/en-US/search?q=${encoded}`,
    },
    {
      label: 'GeeksforGeeks',
      url: `https://www.geeksforgeeks.org/search/?q=${encoded}`,
    },
    {
      label: 'LinkedIn Learning',
      url: `https://www.linkedin.com/learning/search?keywords=${encoded}`,
    },
    {
      label: 'YouTube',
      url: `https://www.youtube.com/results?search_query=${encoded}`,
    },
  ];
}

export function DoubtsAndChatView({
  currentUid,
  currentName,
  currentRole,
  isAdmin,
  currentProfile,
  initialSubTab = 'doubts',
  onRequireProfile,
}: DoubtsAndChatViewProps) {
  const [subTab, setSubTab] = useState<'doubts' | 'lounge' | 'direct'>(initialSubTab);

  // Doubts state
  const [doubts, setDoubts] = useState<DoubtPost[]>([]);
  const [selectedDoubtId, setSelectedDoubtId] = useState<string | null>(null);
  const [replies, setReplies] = useState<DoubtReply[]>([]);
  const [doubtSearch, setDoubtSearch] = useState('');
  const [showAskModal, setShowAskModal] = useState(false);

  const [subject, setSubject] = useState('');
  const [doubtTitle, setDoubtTitle] = useState('');
  const [doubtBody, setDoubtBody] = useState('');
  const [doubtRefUrl, setDoubtRefUrl] = useState('');
  const [doubtRefSource, setDoubtRefSource] = useState('LinkedIn / Docs');

  const [replyBody, setReplyBody] = useState('');
  const [replyRefUrl, setReplyRefUrl] = useState('');
  const [replyRefLabel, setReplyRefLabel] = useState('');

  // Global community lounge state
  const [loungeMessages, setLoungeMessages] = useState<CommunityMessage[]>([]);
  const [loungeInput, setLoungeInput] = useState('');
  const [loungeRefUrl, setLoungeRefUrl] = useState('');
  const loungeEndRef = useRef<HTMLDivElement | null>(null);

  // 1-on-1 connections & direct messages
  const [connections, setConnections] = useState<PeerConnection[]>([]);
  const [selectedConnId, setSelectedConnId] = useState<string | null>(null);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [dmInput, setDmInput] = useState('');

  const [sending, setSending] = useState(false);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Subscribe to Doubts, Lounge, and Connections
  useEffect(() => {
    const qDoubts = query(
      collection(db, 'doubts'),
      where('visibility', '==', 'public'),
      limit(60),
    );
    const unsubDoubts = onSnapshot(
      qDoubts,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DoubtPost, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setDoubts(list);
        if (!selectedDoubtId && list.length > 0) {
          setSelectedDoubtId(list[0].id);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'doubts'),
    );

    const qLounge = query(
      collection(db, 'communityMessages'),
      where('channel', '==', 'community'),
      limit(80),
    );
    const unsubLounge = onSnapshot(
      qLounge,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityMessage, 'id'>),
        }));
        list.sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
        setLoungeMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'communityMessages'),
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
        list.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
        setConnections(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'connections'),
    );

    return () => {
      unsubDoubts();
      unsubLounge();
      unsubConn();
    };
  }, [currentUid]);

  // Subscribe to replies for selected doubt
  useEffect(() => {
    if (!selectedDoubtId) {
      setReplies([]);
      return;
    }
    const qReplies = query(
      collection(db, 'doubts', selectedDoubtId, 'replies'),
      limit(60),
    );
    const unsub = onSnapshot(
      qReplies,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DoubtReply, 'id'>),
        }));
        list.sort((a, b) => {
          if (a.isAccepted !== b.isAccepted) return a.isAccepted ? -1 : 1;
          return (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0);
        });
        setReplies(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `doubts/${selectedDoubtId}/replies`),
    );
    return () => unsub();
  }, [selectedDoubtId]);

  // Subscribe to direct messages for selected connection
  useEffect(() => {
    if (!selectedConnId) {
      setDirectMessages([]);
      return;
    }
    const qDm = query(
      collection(db, 'connections', selectedConnId, 'messages'),
      limit(100),
    );
    const unsub = onSnapshot(
      qDm,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DirectMessage, 'id'>),
        }));
        list.sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
        setDirectMessages(list);
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `connections/${selectedConnId}/messages`),
    );
    return () => unsub();
  }, [selectedConnId]);

  useEffect(() => {
    if (subTab === 'lounge') {
      loungeEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [loungeMessages.length, subTab]);

  const filteredDoubts = useMemo(() => {
    const q = doubtSearch.trim().toLowerCase();
    if (!q) return doubts;
    return doubts.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.subject.toLowerCase().includes(q) ||
        d.body.toLowerCase().includes(q) ||
        d.authorName.toLowerCase().includes(q),
    );
  }, [doubts, doubtSearch]);

  const selectedDoubt = useMemo(
    () => doubts.find((d) => d.id === selectedDoubtId) || null,
    [doubts, selectedDoubtId],
  );

  const selectedConnection = useMemo(
    () => connections.find((c) => c.id === selectedConnId) || null,
    [connections, selectedConnId],
  );

  const senderDisplayName = (currentProfile?.displayName || currentName || 'Member').slice(
    0,
    LIMITS.DISPLAY_NAME_MAX,
  );

  const handleAskDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile && !isAdmin) {
      onRequireProfile();
      return;
    }
    const cleanSubj = subject.trim().slice(0, LIMITS.SUBJECT_MAX);
    const cleanTitle = doubtTitle.trim().slice(0, LIMITS.DOUBT_TITLE_MAX);
    const cleanBody = doubtBody.trim().slice(0, LIMITS.DOUBT_BODY_MAX);
    if (cleanSubj.length < 2 || cleanTitle.length < 4 || cleanBody.length < 5) return;

    setSending(true);
    try {
      const ref = await addDoc(collection(db, 'doubts'), {
        authorId: currentUid,
        authorName: senderDisplayName,
        authorRole: currentRole,
        subject: cleanSubj,
        title: cleanTitle,
        body: cleanBody,
        referenceUrl: sanitizeHttpsUrl(doubtRefUrl),
        referenceSource: doubtRefSource.trim().slice(0, 60),
        visibility: 'public',
        status: 'open',
        replyCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, 'doubts'));

      setSelectedDoubtId(ref.id);
      setSubject('');
      setDoubtTitle('');
      setDoubtBody('');
      setDoubtRefUrl('');
      setShowAskModal(false);
    } finally {
      setSending(false);
    }
  };

  const handlePostReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoubt) return;
    if (!currentProfile && !isAdmin) {
      onRequireProfile();
      return;
    }
    const cleanBody = replyBody.trim().slice(0, LIMITS.DOUBT_BODY_MAX);
    if (cleanBody.length < 2) return;

    setSending(true);
    try {
      const batch = writeBatch(db);
      const replyRef = doc(collection(db, 'doubts', selectedDoubt.id, 'replies'));
      const doubtRef = doc(db, 'doubts', selectedDoubt.id);

      batch.set(replyRef, {
        doubtId: selectedDoubt.id,
        authorId: currentUid,
        authorName: senderDisplayName,
        authorRole: currentRole,
        body: cleanBody,
        referenceUrl: sanitizeHttpsUrl(replyRefUrl),
        referenceLabel: replyRefLabel.trim().slice(0, 80) || 'External Reference',
        isAccepted: false,
        createdAt: serverTimestamp(),
      });
      batch.update(doubtRef, {
        replyCount: increment(1),
        updatedAt: serverTimestamp(),
      });

      await batch
        .commit()
        .catch((err) =>
          handleFirestoreError(err, OperationType.WRITE, `doubts/${selectedDoubt.id}/replies`),
        );

      setReplyBody('');
      setReplyRefUrl('');
      setReplyRefLabel('');
    } finally {
      setSending(false);
    }
  };

  const handleAcceptReply = async (reply: DoubtReply) => {
    if (!selectedDoubt) return;
    const batch = writeBatch(db);
    batch.update(doc(db, 'doubts', selectedDoubt.id, 'replies', reply.id), {
      isAccepted: true,
    });
    batch.update(doc(db, 'doubts', selectedDoubt.id), {
      status: 'resolved',
      updatedAt: serverTimestamp(),
    });
    await batch
      .commit()
      .catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `doubts/${selectedDoubt.id}`),
      );
  };

  const handleDeleteDoubt = async (doubtId: string) => {
    await deleteDoc(doc(db, 'doubts', doubtId)).catch((err) =>
      handleFirestoreError(err, OperationType.DELETE, `doubts/${doubtId}`),
    );
    if (selectedDoubtId === doubtId) setSelectedDoubtId(null);
  };

  const handleSendLoungeMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile && !isAdmin) {
      onRequireProfile();
      return;
    }
    const text = loungeInput.trim().slice(0, LIMITS.MSG_MAX);
    if (!text) return;

    setSending(true);
    try {
      await addDoc(collection(db, 'communityMessages'), {
        channel: 'community',
        senderId: currentUid,
        senderName: senderDisplayName,
        senderRole: currentRole,
        text,
        referenceUrl: sanitizeHttpsUrl(loungeRefUrl),
        createdAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, 'communityMessages'));

      setLoungeInput('');
      setLoungeRefUrl('');
    } finally {
      setSending(false);
    }
  };

  const handleRespondConnection = async (connId: string, status: 'accepted' | 'declined') => {
    await updateDoc(doc(db, 'connections', connId), {
      status,
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `connections/${connId}`));
    if (status === 'accepted') setSelectedConnId(connId);
  };

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConnection || selectedConnection.status !== 'accepted') return;
    const text = dmInput.trim().slice(0, LIMITS.MSG_MAX);
    if (!text) return;

    setSending(true);
    try {
      await addDoc(collection(db, 'connections', selectedConnection.id, 'messages'), {
        connectionId: selectedConnection.id,
        senderId: currentUid,
        senderName: senderDisplayName,
        text,
        createdAt: serverTimestamp(),
      }).catch((err) =>
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `connections/${selectedConnection.id}/messages`,
        ),
      );
      setDmInput('');
    } finally {
      setSending(false);
    }
  };

  const pendingIncomingCount = connections.filter(
    (c) => c.status === 'pending' && c.recipientId === currentUid,
  ).length;

  return (
    <div className="space-y-6 pb-16">
      {/* Header & Sub-Navigation */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Doubts Q&A & Live Conversations
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Ask doubts with LinkedIn, StackOverflow, or MDN links, or chat live across every connected device.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSubTab('doubts')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'doubts'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Doubts Q&A ({doubts.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('lounge')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'lounge'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All-Members Chat
            </button>
            <button
              type="button"
              onClick={() => setSubTab('direct')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'direct'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1-on-1 Chats{pendingIncomingCount > 0 ? ` (${pendingIncomingCount} new)` : ''}
            </button>
          </div>

          {subTab === 'doubts' && (
            <button
              type="button"
              onClick={() => setShowAskModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Ask a Doubt
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: DOUBTS Q&A WITH REAL-WORLD LINKS */}
      {subTab === 'doubts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Doubt List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={doubtSearch}
                onChange={(e) => setDoubtSearch(e.target.value)}
                placeholder="Search doubts by subject or keyword..."
                className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            {filteredDoubts.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
                <p className="text-sm font-medium text-slate-800">No doubts posted yet.</p>
                <p className="text-xs text-slate-500 mt-1">
                  Post a question to clarify any course or coding concept with peers.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
                {filteredDoubts.map((d) => {
                  const active = d.id === selectedDoubtId;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSelectedDoubtId(d.id)}
                      className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? 'bg-indigo-50/60 border-indigo-300'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-medium text-indigo-700 truncate">{d.subject}</span>
                        <span className="font-mono shrink-0">
                          {d.status === 'resolved' ? 'Resolved' : 'Open'} · {d.replyCount} replies
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 mt-1.5 line-clamp-2">
                        {d.title}
                      </h3>
                      <p className="text-xs text-slate-500 mt-2 truncate">
                        Asked by {d.authorName} · {formatRoleLabel(d.authorRole)}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Selected Doubt Thread + Real-World Lookup */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
            {!selectedDoubt ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Select a doubt from the list or ask a new question.
              </div>
            ) : (
              <div className="space-y-6">
                <div className="pb-5 border-b border-slate-100">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        <span className="font-medium text-indigo-700">{selectedDoubt.subject}</span>
                        {' · '}
                        <span>{selectedDoubt.authorName}</span>
                        {' · '}
                        <span>{formatRoleLabel(selectedDoubt.authorRole)}</span>
                        {' · '}
                        <span className="font-mono">{formatTimestamp(selectedDoubt.createdAt)}</span>
                      </p>
                      <h2 className="text-xl font-bold text-slate-900 mt-1.5">
                        {selectedDoubt.title}
                      </h2>
                    </div>
                    {(selectedDoubt.authorId === currentUid || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteDoubt(selectedDoubt.id)}
                        className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer shrink-0"
                        title="Delete doubt"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <p className="mt-3 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {selectedDoubt.body}
                  </p>

                  {selectedDoubt.referenceUrl && (
                    <a
                      href={selectedDoubt.referenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Attached Reference ({selectedDoubt.referenceSource || 'External Link'})
                    </a>
                  )}

                  {/* Real-World Knowledge Cross-Check Links */}
                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <p className="text-xs font-medium text-slate-500 mb-2 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-slate-500" />
                      Clarify this topic across real-world platforms:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {buildRealWorldSearchLinks(
                        `${selectedDoubt.subject} ${selectedDoubt.title}`,
                      ).map((link) => (
                        <a
                          key={link.label}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                        >
                          {link.label}
                          <ExternalLink className="w-3 h-3 text-slate-500" />
                        </a>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Replies Thread */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Clarifications & Answers ({replies.length})
                  </h3>

                  {replies.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">
                      No replies yet. Be the first to share an explanation or documentation link.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {replies.map((rep) => (
                        <div
                          key={rep.id}
                          className={`p-4 rounded-xl border ${
                            rep.isAccepted
                              ? 'bg-emerald-50/50 border-emerald-200'
                              : 'bg-slate-50/70 border-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span>
                              <strong className="text-slate-800">{rep.authorName}</strong> ·{' '}
                              {formatRoleLabel(rep.authorRole)} ·{' '}
                              <span className="font-mono">{formatTimestamp(rep.createdAt)}</span>
                            </span>
                            {rep.isAccepted ? (
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Verified Solution
                              </span>
                            ) : (
                              (selectedDoubt.authorId === currentUid || isAdmin) && (
                                <button
                                  type="button"
                                  onClick={() => handleAcceptReply(rep)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Mark Verified
                                </button>
                              )
                            )}
                          </div>
                          <p className="mt-2 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                            {rep.body}
                          </p>
                          {rep.referenceUrl && (
                            <a
                              href={rep.referenceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              {rep.referenceLabel || 'Open Reference Resource'}
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Reply Composer */}
                <form onSubmit={handlePostReply} className="pt-4 border-t border-slate-100 space-y-3">
                  <textarea
                    required
                    rows={3}
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    maxLength={LIMITS.DOUBT_BODY_MAX}
                    placeholder="Write a clear explanation or step-by-step answer..."
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={replyRefUrl}
                      onChange={(e) => setReplyRefUrl(e.target.value)}
                      placeholder="Helpful URL (StackOverflow, LinkedIn, MDN...)"
                      className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={replyRefLabel}
                      onChange={(e) => setReplyRefLabel(e.target.value)}
                      maxLength={80}
                      placeholder="Link label (e.g., Official Java Docs)"
                      className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {sending ? 'Posting...' : 'Post Answer'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ALL-MEMBERS REAL-TIME CONVERSATION LOUNGE */}
      {subTab === 'lounge' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col h-[620px]">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                All-Members Live Conversation
              </h2>
              <p className="text-xs text-slate-500">
                Real-time group discussion synced across laptops and phones
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {loungeMessages.length} messages
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-slate-50/50">
            {loungeMessages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Start the conversation! Say hello or drop a study question.
              </div>
            ) : (
              loungeMessages.map((msg) => {
                const mine = msg.senderId === currentUid;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                  >
                    <p className="text-[11px] text-slate-500 mb-1 px-1">
                      {msg.senderName} · {formatRoleLabel(msg.senderRole)} ·{' '}
                      <span className="font-mono">{formatTimestamp(msg.createdAt)}</span>
                    </p>
                    <div
                      className={`max-w-lg rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        mine
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-800'
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      {msg.referenceUrl && (
                        <a
                          href={msg.referenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`mt-2 inline-flex items-center gap-1 text-xs underline ${
                            mine ? 'text-indigo-100' : 'text-indigo-700'
                          }`}
                        >
                          <ExternalLink className="w-3 h-3" />
                          Open Shared Link
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={loungeEndRef} />
          </div>

          <form
            onSubmit={handleSendLoungeMessage}
            className="p-4 border-t border-slate-200 bg-white space-y-2"
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={loungeInput}
                onChange={(e) => setLoungeInput(e.target.value)}
                maxLength={LIMITS.MSG_MAX}
                placeholder="Type a message to all PeerVerse members..."
                className="flex-1 px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <input
                type="text"
                value={loungeRefUrl}
                onChange={(e) => setLoungeRefUrl(e.target.value)}
                placeholder="Optional link (LinkedIn / GitHub / Docs)"
                className="sm:w-64 px-3 py-2.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: 1-ON-1 MENTORSHIP REQUESTS & DIRECT CHATS */}
      {subTab === 'direct' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <h2 className="text-sm font-semibold text-slate-900 px-2 pb-2 border-b border-slate-100">
              Peer Connections ({connections.length})
            </h2>
            {connections.length === 0 ? (
              <p className="text-xs text-slate-500 p-4 text-center">
                No direct peer connections yet. Connect with someone in Skill Exchange to start a
                1-on-1 chat.
              </p>
            ) : (
              connections.map((conn) => {
                const otherName =
                  conn.requesterId === currentUid ? conn.recipientName : conn.requesterName;
                const isRecipient = conn.recipientId === currentUid;
                const active = conn.id === selectedConnId;

                return (
                  <div
                    key={conn.id}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      active ? 'bg-indigo-50/70 border-indigo-300' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedConnId(conn.id)}
                      className="w-full text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {otherName}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500 shrink-0">
                          {conn.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 truncate">{conn.topic}</p>
                    </button>

                    {conn.status === 'pending' && isRecipient && (
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRespondConnection(conn.id, 'accepted')}
                          className="flex-1 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespondConnection(conn.id, 'declined')}
                          className="flex-1 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl flex flex-col h-[540px] overflow-hidden">
            {!selectedConnection ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <MessageSquare className="w-8 h-8 text-slate-300 mb-3" />
                <p className="text-sm font-medium text-slate-700">Select a peer connection</p>
                <p className="text-xs text-slate-500 mt-1">
                  Accepted connections unlock live 1-on-1 messaging.
                </p>
              </div>
            ) : (
              <>
                <div className="px-6 py-4 border-b border-slate-100">
                  <h3 className="text-base font-semibold text-slate-900">
                    {selectedConnection.requesterId === currentUid
                      ? selectedConnection.recipientName
                      : selectedConnection.requesterName}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Topic: {selectedConnection.topic} · Status: {selectedConnection.status}
                  </p>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-slate-50/50">
                  {selectedConnection.status !== 'accepted' ? (
                    <div className="h-full flex items-center justify-center text-sm text-slate-500">
                      Waiting for connection acceptance before messages can be sent.
                    </div>
                  ) : directMessages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-slate-500">
                      Connection accepted! Say hello to start collaborating.
                    </div>
                  ) : (
                    directMessages.map((m) => {
                      const mine = m.senderId === currentUid;
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                        >
                          <span className="text-[11px] text-slate-500 mb-1">
                            {m.senderName} · <span className="font-mono">{formatTimestamp(m.createdAt)}</span>
                          </span>
                          <div
                            className={`max-w-md px-4 py-2.5 rounded-2xl text-sm ${
                              mine
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white border border-slate-200 text-slate-800'
                            }`}
                          >
                            {m.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {selectedConnection.status === 'accepted' && (
                  <form
                    onSubmit={handleSendDirectMessage}
                    className="p-4 border-t border-slate-200 bg-white flex gap-2"
                  >
                    <input
                      type="text"
                      required
                      value={dmInput}
                      onChange={(e) => setDmInput(e.target.value)}
                      maxLength={LIMITS.MSG_MAX}
                      placeholder="Write a direct message..."
                      className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      Send
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Ask a Doubt Modal */}
      {showAskModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAskDoubt}
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Ask a Community Doubt</h2>
              <button
                type="button"
                onClick={() => setShowAskModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subject / Language
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  maxLength={LIMITS.SUBJECT_MAX}
                  placeholder="Java, React, DBMS, Algorithms"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reference Source (optional)
                </label>
                <select
                  value={doubtRefSource}
                  onChange={(e) => setDoubtRefSource(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="LinkedIn Learning">LinkedIn Learning</option>
                  <option value="StackOverflow">StackOverflow</option>
                  <option value="MDN Web Docs">MDN Web Docs</option>
                  <option value="GeeksforGeeks">GeeksforGeeks</option>
                  <option value="GitHub Repo">GitHub Repo</option>
                  <option value="Official Docs">Official Docs</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Question Title</label>
              <input
                type="text"
                required
                value={doubtTitle}
                onChange={(e) => setDoubtTitle(e.target.value)}
                maxLength={LIMITS.DOUBT_TITLE_MAX}
                placeholder="How does HashMap handle hash collisions in Java 17?"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Detailed Question
              </label>
              <textarea
                required
                rows={4}
                value={doubtBody}
                onChange={(e) => setDoubtBody(e.target.value)}
                maxLength={LIMITS.DOUBT_BODY_MAX}
                placeholder="Share what you tried and where you are stuck..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reference Link (optional)
              </label>
              <input
                type="text"
                value={doubtRefUrl}
                onChange={(e) => setDoubtRefUrl(e.target.value)}
                placeholder="https://stackoverflow.com/... or https://linkedin.com/..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAskModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending}
                className="px-5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                {sending ? 'Posting...' : 'Post Doubt'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
