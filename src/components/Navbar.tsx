import { User } from 'firebase/auth';
import { LogOut, QrCode, User as UserIcon } from 'lucide-react';
import { useState } from 'react';
import { AccountRole, formatRoleLabel } from '../types';

export type AppSection = 'overview' | 'skills' | 'doubts' | 'sessions' | 'admin';

interface NavbarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  user: User | null;
  isAdmin: boolean;
  userRole: AccountRole | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenProfile: () => void;
  onOpenShareQr: () => void;
  signingIn: boolean;
}

export function Navbar({
  activeSection,
  onNavigate,
  user,
  isAdmin,
  userRole,
  onSignIn,
  onSignOut,
  onOpenProfile,
  onOpenShareQr,
  signingIn,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems: { id: AppSection; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'skills', label: 'Skill Exchange' },
    { id: 'doubts', label: 'Doubts & Chat' },
    { id: 'sessions', label: 'Video Sessions' },
  ];

  if (isAdmin) {
    navItems.push({ id: 'admin', label: 'All Members' });
  }

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
          >
            PeerVerse
          </button>

          {/* Zone 2: 4-5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            {navItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:text-slate-900 ${
                    active
                      ? 'border-indigo-600 text-slate-900 font-semibold'
                      : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="relative flex items-center shrink-0">
            {!user ? (
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {signingIn ? 'Signing in...' : 'Sign in with Google'}
              </button>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-2.5 px-3 py-1.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-md bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </span>
                  <span className="max-w-[130px] truncate">{user.displayName || 'Account'}</span>
                </button>

                {menuOpen && (
                  <div
                    className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-2 z-50"
                    onMouseLeave={() => setMenuOpen(false)}
                  >
                    <div className="px-4 py-2.5 border-b border-slate-100">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {user.displayName || 'Member'}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {formatRoleLabel(userRole || (isAdmin ? 'admin' : 'junior'))}
                      </p>
                    </div>
                    {!isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenProfile();
                        }}
                        className="w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <UserIcon className="w-4 h-4 text-slate-500" />
                        Edit Profile & Links
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenShareQr();
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <QrCode className="w-4 h-4 text-slate-500" />
                      Share App QR & Link
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom bar strictly under 15% viewport height */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-sm border-t border-slate-200 px-2 py-1.5 flex items-center justify-around">
        {navItems.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`px-2 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                active ? 'text-indigo-700 bg-indigo-50 font-semibold' : 'text-slate-600'
              }`}
            >
              {item.id === 'skills'
                ? 'Skills'
                : item.id === 'doubts'
                  ? 'Doubts'
                  : item.id === 'sessions'
                    ? 'Video'
                    : item.id === 'admin'
                      ? 'Members'
                      : 'Home'}
            </button>
          );
        })}
      </nav>
    </>
  );
}
