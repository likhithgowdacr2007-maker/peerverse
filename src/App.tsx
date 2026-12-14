import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { AdminConsoleView } from './components/AdminConsoleView';
import { DoubtsAndChatView } from './components/DoubtsAndChatView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingOverview } from './components/LandingOverview';
import { AppSection, Navbar } from './components/Navbar';
import { ProfileSetupModal } from './components/ProfileSetupModal';
import { QrCodeModal } from './components/QrCodeModal';
import { SkillExchangeView } from './components/SkillExchangeView';
import { VideoSessionsView } from './components/VideoSessionsView';
import {
  auth,
  db,
  handleFirestoreError,
  isUserAdmin,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import { AccountRole, LIMITS, MemberProfile } from './types';

function PeerVerseApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<AccountRole | null>(null);
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);

  const [activeSection, setActiveSection] = useState<AppSection>('overview');
  const [doubtsSubTab, setDoubtsSubTab] = useState<'doubts' | 'lounge' | 'direct'>('doubts');
  const [highlightedSessionId, setHighlightedSessionId] = useState<string | null>(null);

  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [qrModal, setQrModal] = useState<{ title: string; subtitle: string; url: string } | null>(
    null,
  );
  const [stats, setStats] = useState({
    membersCount: 0,
    openRequestsCount: 0,
    sessionsCount: 0,
    doubtsCount: 0,
  });

  const isAdmin = isUserAdmin(user);

  // Detect ?session=ID deep links when scanned via QR on a phone
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sid = params.get('session');
    if (sid) {
      setHighlightedSessionId(sid);
      setActiveSection('sessions');
    }
  }, []);

  // Auth listener & profile hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setUserRole(null);
        setProfile(null);
        setAuthReady(true);
        return;
      }

      const adminAccount = isUserAdmin(currentUser);
      const uid = currentUser.uid;
      try {
        const userDocRef = doc(db, 'users', uid);
        const userSnap = await getDoc(userDocRef).catch((err) =>
          handleFirestoreError(err, OperationType.GET, `users/${uid}`),
        );

        if (!userSnap.exists()) {
          const initialRole: AccountRole = adminAccount ? 'admin' : 'junior';
          await setDoc(userDocRef, {
            uid,
            email: currentUser.email || '',
            displayName: (currentUser.displayName || 'PeerVerse Member').slice(
              0,
              LIMITS.DISPLAY_NAME_MAX,
            ),
            academicRole: initialRole,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `users/${uid}`));
          setUserRole(initialRole);
        } else {
          const data = userSnap.data();
          setUserRole((data?.academicRole as AccountRole) || (adminAccount ? 'admin' : 'junior'));
        }

        if (!adminAccount) {
          const profSnap = await getDoc(doc(db, 'profiles', uid)).catch((err) =>
            handleFirestoreError(err, OperationType.GET, `profiles/${uid}`),
          );
          if (profSnap.exists()) {
            setProfile(profSnap.data() as MemberProfile);
          } else {
            setProfile(null);
            setShowProfileModal(true);
          }
        } else {
          setProfile(null);
        }
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Load lightweight aggregate counts using getCountFromServer
  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;

    async function fetchCounts() {
      try {
        const [membersSnap, reqSnap, sessSnap, doubtsSnap] = await Promise.all([
          getCountFromServer(query(collection(db, 'profiles'), where('isPublic', '==', true))),
          getCountFromServer(query(collection(db, 'skillRequests'), where('status', '==', 'open'))),
          getCountFromServer(query(collection(db, 'sessions'), where('visibility', '==', 'public'))),
          getCountFromServer(query(collection(db, 'doubts'), where('visibility', '==', 'public'))),
        ]);
        if (active) {
          setStats({
            membersCount: membersSnap.data().count,
            openRequestsCount: reqSnap.data().count,
            sessionsCount: sessSnap.data().count,
            doubtsCount: doubtsSnap.data().count,
          });
        }
      } catch {
        // Ignore count errors before profile setup
      }
    }
    void fetchCounts();
    return () => {
      active = false;
    };
  }, [authReady, user, activeSection]);

  const handleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in popup was closed or blocked. Please allow popups and try again.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setActiveSection('overview');
  };

  const refreshProfile = async () => {
    if (!user || isAdmin) return;
    const snap = await getDoc(doc(db, 'profiles', user.uid));
    if (snap.exists()) {
      const data = snap.data() as MemberProfile;
      setProfile(data);
      setUserRole(data.academicRole);
    }
  };

  const requireAuthPrompt = (sectionLabel: string) => (
    <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-xl mx-auto my-8">
      <h2 className="text-xl font-bold text-slate-900">Sign in to access {sectionLabel}</h2>
      <p className="text-sm text-slate-600 mt-2 leading-relaxed">
        Sign in with your Google account so your messages, skill requests, and live video sessions
        sync across your laptop and your friends’ phones.
      </p>
      <button
        type="button"
        onClick={handleSignIn}
        disabled={signingIn}
        className="mt-6 px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
      >
        {signingIn ? 'Signing in...' : 'Continue with Google'}
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Navbar
        activeSection={activeSection}
        onNavigate={(sec) => {
          setActiveSection(sec);
          if (sec === 'doubts') setDoubtsSubTab('doubts');
        }}
        user={user}
        isAdmin={isAdmin}
        userRole={userRole}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onOpenProfile={() => setShowProfileModal(true)}
        onOpenShareQr={() =>
          setQrModal({
            title: 'Share PeerVerse Live Link',
            subtitle:
              'Friends can scan this QR code on any phone to open PeerVerse without installing anything.',
            url: window.location.origin,
          })
        }
        signingIn={signingIn}
      />

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 pt-8 pb-20 md:pb-12">
        {authError && (
          <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-center justify-between gap-4">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError('')}
              className="text-xs font-medium underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {!authReady ? (
          <div className="py-24 text-center text-sm text-slate-500">Loading PeerVerse...</div>
        ) : activeSection === 'overview' ? (
          <LandingOverview
            isSignedIn={Boolean(user)}
            isAdmin={isAdmin}
            stats={stats}
            onSignIn={handleSignIn}
            onNavigate={setActiveSection}
            onOpenShareQr={() =>
              setQrModal({
                title: 'Share PeerVerse Live Link',
                subtitle:
                  'Scan with any phone camera to open PeerVerse live on Wi-Fi or mobile data.',
                url: window.location.origin,
              })
            }
          />
        ) : !user ? (
          requireAuthPrompt(
            activeSection === 'skills'
              ? 'Skill Exchange'
              : activeSection === 'doubts'
                ? 'Doubts & Live Chat'
                : activeSection === 'sessions'
                  ? 'Video Sessions'
                  : 'Admin Members',
          )
        ) : activeSection === 'skills' ? (
          <SkillExchangeView
            currentUid={user.uid}
            currentProfile={profile}
            isAdmin={isAdmin}
            onRequireProfile={() => setShowProfileModal(true)}
            onOpenDirectChat={() => {
              setDoubtsSubTab('direct');
              setActiveSection('doubts');
            }}
          />
        ) : activeSection === 'doubts' ? (
          <DoubtsAndChatView
            currentUid={user.uid}
            currentName={user.displayName || 'Member'}
            currentRole={userRole || (isAdmin ? 'admin' : 'junior')}
            isAdmin={isAdmin}
            currentProfile={profile}
            initialSubTab={doubtsSubTab}
            onRequireProfile={() => setShowProfileModal(true)}
          />
        ) : activeSection === 'sessions' ? (
          <VideoSessionsView
            currentUid={user.uid}
            currentName={user.displayName || 'Member'}
            isAdmin={isAdmin}
            currentProfile={profile}
            highlightedSessionId={highlightedSessionId}
            onRequireProfile={() => setShowProfileModal(true)}
            onShowQrForUrl={(title, subtitle, url) => setQrModal({ title, subtitle, url })}
          />
        ) : activeSection === 'admin' && isAdmin ? (
          <AdminConsoleView />
        ) : (
          <LandingOverview
            isSignedIn={Boolean(user)}
            isAdmin={isAdmin}
            stats={stats}
            onSignIn={handleSignIn}
            onNavigate={setActiveSection}
            onOpenShareQr={() =>
              setQrModal({
                title: 'Share PeerVerse Live Link',
                subtitle:
                  'Scan with any phone camera to open PeerVerse live on Wi-Fi or mobile data.',
                url: window.location.origin,
              })
            }
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-slate-200 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-4 flex items-center justify-between text-xs text-slate-500">
          <span>PeerVerse · Collaborative Peer Learning & Live Mentorship</span>
          <span>Works across Chrome, Edge, Safari, and mobile browsers</span>
        </div>
      </footer>

      {showProfileModal && user && !isAdmin && (
        <ProfileSetupModal
          uid={user.uid}
          email={user.email || ''}
          defaultName={user.displayName || ''}
          defaultPhoto={user.photoURL || ''}
          existingProfile={profile}
          onClose={() => setShowProfileModal(false)}
          onSaved={refreshProfile}
        />
      )}

      {qrModal && (
        <QrCodeModal
          title={qrModal.title}
          subtitle={qrModal.subtitle}
          url={qrModal.url}
          onClose={() => setQrModal(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PeerVerseApp />
    </ErrorBoundary>
  );
}
