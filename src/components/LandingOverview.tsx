import {
  ArrowRight,
  ExternalLink,
  MessageSquare,
  QrCode,
  ShieldCheck,
  Users,
  Video,
} from 'lucide-react';
import { AppSection } from './Navbar';
import heroCampusImg from '../assets/images/hero_peerverse_campus_1797259963051.jpg';
import doubtsStudyImg from '../assets/images/community_doubts_study_1797259965510.jpg';
import sessionMentorshipImg from '../assets/images/session_video_mentorship_1797259965501.jpg';

interface LandingOverviewProps {
  isSignedIn: boolean;
  isAdmin: boolean;
  stats: {
    membersCount: number;
    openRequestsCount: number;
    sessionsCount: number;
    doubtsCount: number;
  };
  onSignIn: () => void;
  onNavigate: (section: AppSection) => void;
  onOpenShareQr: () => void;
}

export function LandingOverview({
  isSignedIn,
  isAdmin,
  stats,
  onSignIn,
  onNavigate,
  onOpenShareQr,
}: LandingOverviewProps) {
  return (
    <div className="space-y-12 pb-16">
      {/* Hero Split Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-indigo-700 mb-3">
              Collaborative Peer Learning · Live Across Devices
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.15]">
              Learn Together. Clarify Doubts. Meet Live from Any Device.
            </h1>
            <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-xl">
              Exchange coding and course skills with juniors, seniors, and lecturers. Ask technical
              doubts backed by real-world LinkedIn, MDN, and StackOverflow references, chat in real
              time, and launch live video mentorship rooms from any laptop or phone.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center gap-3">
            {!isSignedIn ? (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer"
              >
                Sign in with Google to Join
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate(isAdmin ? 'admin' : 'skills')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer"
              >
                {isAdmin ? 'Open Admin Member Directory' : 'Explore Skill Exchange'}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenShareQr}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-slate-600" />
              Share Live Phone Link
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 min-h-[280px]">
          <img
            src={heroCampusImg}
            alt="Students collaborating with laptops and notebooks in a bright study hall"
            referrerPolicy="no-referrer"
            className="w-full h-full lg:h-full object-cover"
          />
        </div>
      </section>

      {/* Full-Width 4-Column Live Platform Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Registered Members</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {isSignedIn ? stats.membersCount : 'Live'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Juniors · Seniors · Lecturers</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Skill Requests</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {isSignedIn ? stats.openRequestsCount : 'Active'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Peer LEARN & TEACH board</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Doubts Clarified</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {isSignedIn ? stats.doubtsCount : 'Q&A'}
          </p>
          <p className="mt-1 text-xs text-slate-500">With verified external links</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Video Sessions</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {isSignedIn ? stats.sessionsCount : 'WebRTC'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Built-in video · Google Meet · QR</p>
        </div>
      </section>

      {/* Three Core Collaboration Workflows */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="h-44 bg-slate-100 overflow-hidden">
            <img
              src={doubtsStudyImg}
              alt="Open engineering notebook and laptop for resolving doubts"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 flex-1 flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Real-Time Doubts & Reference Links
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Post coding or subject doubts to all members, attach StackOverflow, MDN, GeeksforGeeks,
                or LinkedIn Learning resources, and chat live in the all-members lounge.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('doubts')}
              className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-800 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              Open Doubts & Live Chat
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="h-44 bg-slate-100 overflow-hidden">
            <img
              src={sessionMentorshipImg}
              alt="Senior mentor guiding a student during a live session"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 flex-1 flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Live Video Meetings & Phone QR
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Members schedule video sessions with seat reservations, built-in peer video rooms,
                instant Jitsi/Google Meet links, and scannable QR codes that work on every phone.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('sessions')}
              className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-800 cursor-pointer"
            >
              <Video className="w-4 h-4" />
              Browse Video Sessions
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center mb-4">
              {isAdmin ? <ShieldCheck className="w-5 h-5" /> : <Users className="w-5 h-5" />}
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              {isAdmin ? 'Admin Oversight & All Members' : 'Skill Exchange & LinkedIn Profiles'}
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {isAdmin
                ? 'View every registered member with full contact details, verify peer mentors, and oversee all skill requests, sessions, and community doubts.'
                : 'Find juniors, seniors, and lecturers who teach the exact skills you need, inspect their LinkedIn and GitHub profiles, and connect 1-on-1.'}
            </p>
            <div className="mt-5 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span>1 Administrator</span>
                <span className="font-medium text-slate-800">Full Member Directory</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Members (Junior / Senior / Lecturer)</span>
                <span className="font-medium text-slate-800">Create Requests & Meetings</span>
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate(isAdmin ? 'admin' : 'skills')}
              className="inline-flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-800 cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
              {isAdmin ? 'View All Members' : 'Find Peer Mentors'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
