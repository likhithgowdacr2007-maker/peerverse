import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  BadgeCheck,
  Github,
  Globe,
  Linkedin,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DoubtPost,
  formatRoleLabel,
  formatTimestamp,
  MemberProfile,
  SkillRequest,
  UserAccount,
  VideoSession,
} from '../types';

export function AdminConsoleView() {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [profiles, setProfiles] = useState<Record<string, MemberProfile>>({});
  const [requests, setRequests] = useState<SkillRequest[]>([]);
  const [sessions, setSessions] = useState<VideoSession[]>([]);
  const [doubts, setDoubts] = useState<DoubtPost[]>([]);
  const [tab, setTab] = useState<'members' | 'requests' | 'sessions' | 'doubts'>('members');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(150)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserAccount);
        list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setUsers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users'),
    );

    const unsubProfiles = onSnapshot(
      query(collection(db, 'profiles'), limit(150)),
      (snap) => {
        const map: Record<string, MemberProfile> = {};
        snap.docs.forEach((d) => {
          map[d.id] = d.data() as MemberProfile;
        });
        setProfiles(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'profiles'),
    );

    const unsubReq = onSnapshot(
      query(collection(db, 'skillRequests'), limit(100)),
      (snap) => {
        setRequests(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SkillRequest, 'id'>) })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'skillRequests'),
    );

    const unsubSess = onSnapshot(
      query(collection(db, 'sessions'), limit(100)),
      (snap) => {
        setSessions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoSession, 'id'>) })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'sessions'),
    );

    const unsubDoubts = onSnapshot(
      query(collection(db, 'doubts'), limit(100)),
      (snap) => {
        setDoubts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DoubtPost, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'doubts'),
    );

    return () => {
      unsubUsers();
      unsubProfiles();
      unsubReq();
      unsubSess();
      unsubDoubts();
    };
  }, []);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const p = profiles[u.uid];
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.academicRole.toLowerCase().includes(q) ||
        (p?.branch || '').toLowerCase().includes(q) ||
        (p?.skillsTeach || []).some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [users, profiles, search]);

  const handleToggleVerify = async (uid: string, currentVal?: boolean) => {
    await updateDoc(doc(db, 'profiles', uid), {
      isVerifiedMentor: !currentVal,
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`));
  };

  const handleDeleteDoc = async (colName: string, docId: string) => {
    await deleteDoc(doc(db, colName, docId)).catch((err) =>
      handleFirestoreError(err, OperationType.DELETE, `${colName}/${docId}`),
    );
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Administrator Directory & Oversight
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Single-admin control center showing all registered members, private emails, LinkedIn
              links, and platform submissions.
            </p>
          </div>
        </div>

        <div className="inline-flex p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              ['members', `Members (${users.length})`],
              ['requests', `Requests (${requests.length})`],
              ['sessions', `Meetings (${sessions.length})`],
              ['doubts', `Doubts (${doubts.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'members' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search all members by name, email, role, or skill..."
                className="w-full pl-10 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              Showing {filteredUsers.length} of {users.length} accounts
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role & Branch</th>
                  <th className="py-3 px-4">Skills</th>
                  <th className="py-3 px-4">Links</th>
                  <th className="py-3 px-4 text-right">Mentor Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredUsers.map((u) => {
                  const p = profiles[u.uid];
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-4 font-medium text-slate-900">
                        <div>{u.displayName}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          Joined {formatTimestamp(u.createdAt)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono text-slate-700">{u.email}</td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">
                        <div className="font-medium text-slate-900">
                          {formatRoleLabel(u.academicRole)}
                        </div>
                        {p?.branch && <div className="text-slate-500">{p.branch}</div>}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                        {p ? (
                          <>
                            <div className="truncate">
                              <strong>Teaches:</strong>{' '}
                              {p.skillsTeach.length ? p.skillsTeach.join(', ') : '—'}
                            </div>
                            <div className="truncate">
                              <strong>Learns:</strong>{' '}
                              {p.skillsLearn.length ? p.skillsLearn.join(', ') : '—'}
                            </div>
                          </>
                        ) : (
                          <span className="text-slate-400">Profile pending</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          {p?.linkedinUrl && (
                            <a
                              href={p.linkedinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-md"
                              title="LinkedIn"
                            >
                              <Linkedin className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {p?.githubUrl && (
                            <a
                              href={p.githubUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                              title="GitHub"
                            >
                              <Github className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {p?.portfolioUrl && (
                            <a
                              href={p.portfolioUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md"
                              title="Portfolio"
                            >
                              <Globe className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {!p?.linkedinUrl && !p?.githubUrl && !p?.portfolioUrl && (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {u.academicRole !== 'admin' && p ? (
                          <button
                            type="button"
                            onClick={() => handleToggleVerify(u.uid, p.isVerifiedMentor)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                              p.isVerifiedMentor
                                ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            <BadgeCheck className="w-3.5 h-3.5" />
                            {p.isVerifiedMentor ? 'Verified' : 'Verify Mentor'}
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-indigo-700">Admin</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'requests' && (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {requests.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">No skill requests yet.</p>
          ) : (
            requests.map((r) => (
              <div key={r.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {r.requestType} · {r.skill} · {r.authorName} · {r.status}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{r.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteDoc('skillRequests', r.id)}
                  className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'sessions' && (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {sessions.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">No video meetings yet.</p>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 font-mono">
                    {s.scheduledDate} {s.startTime} · {s.bookedCount}/{s.maxSeats} seats · Hosted by{' '}
                    {s.hostName}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{s.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteDoc('sessions', s.id)}
                  className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'doubts' && (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {doubts.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">No community doubts yet.</p>
          ) : (
            doubts.map((d) => (
              <div key={d.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {d.subject} · Asked by {d.authorName} · {d.replyCount} replies · {d.status}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{d.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteDoc('doubts', d.id)}
                  className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
