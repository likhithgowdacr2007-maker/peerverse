import { Timestamp } from 'firebase/firestore';

export type AcademicRole = 'junior' | 'senior' | 'lecturer';
export type AccountRole = AcademicRole | 'admin';

export const LIMITS = {
  DISPLAY_NAME_MAX: 80,
  BRANCH_MAX: 80,
  YEAR_MAX: 40,
  BIO_MAX: 500,
  SKILL_MAX: 60,
  SKILLS_ARRAY_MAX: 12,
  URL_MAX: 400,
  TITLE_MAX: 140,
  DOUBT_TITLE_MAX: 160,
  DESC_MAX: 800,
  DOUBT_BODY_MAX: 2000,
  SUBJECT_MAX: 60,
  MSG_MAX: 1200,
  TOPIC_MAX: 140,
} as const;

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  academicRole: AccountRole;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemberProfile {
  uid: string;
  displayName: string;
  academicRole: AcademicRole;
  branch?: string;
  yearLabel?: string;
  bio?: string;
  skillsTeach: string[];
  skillsLearn: string[];
  linkedinUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
  photoURL?: string;
  isPublic: boolean;
  isVerifiedMentor?: boolean;
  updatedAt?: Timestamp;
}

export interface SkillRequest {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: AcademicRole;
  requestType: 'LEARN' | 'TEACH';
  skill: string;
  title: string;
  description: string;
  resourceUrl?: string;
  status: 'open' | 'matched' | 'closed';
  matchedWithId?: string;
  matchedWithName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface VideoSession {
  id: string;
  hostId: string;
  hostName: string;
  hostRole: AcademicRole;
  title: string;
  topic: string;
  scheduledDate: string;
  startTime: string;
  durationMins?: number;
  maxSeats: number;
  bookedCount: number;
  meetingUrl?: string;
  roomMode: 'builtin' | 'external' | 'hybrid';
  description?: string;
  visibility: 'public';
  status: 'scheduled' | 'live' | 'ended';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SessionBooking {
  id: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  slotNumber: number;
  createdAt?: Timestamp;
}

export interface DoubtPost {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: AccountRole;
  subject: string;
  title: string;
  body: string;
  referenceUrl?: string;
  referenceSource?: string;
  visibility: 'public';
  status: 'open' | 'resolved';
  replyCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DoubtReply {
  id: string;
  doubtId: string;
  authorId: string;
  authorName: string;
  authorRole: AccountRole;
  body: string;
  referenceUrl?: string;
  referenceLabel?: string;
  isAccepted: boolean;
  createdAt?: Timestamp;
}

export interface CommunityMessage {
  id: string;
  channel: 'community';
  senderId: string;
  senderName: string;
  senderRole: AccountRole;
  text: string;
  referenceUrl?: string;
  createdAt?: Timestamp;
}

export interface PeerConnection {
  id: string;
  participantIds: string[];
  requesterId: string;
  requesterName: string;
  recipientId: string;
  recipientName: string;
  topic: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DirectMessage {
  id: string;
  connectionId: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt?: Timestamp;
}

export function sanitizeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://')) {
    return trimmed.slice(0, LIMITS.URL_MAX);
  }
  if (trimmed.startsWith('http://')) {
    return ('https://' + trimmed.slice(7)).slice(0, LIMITS.URL_MAX);
  }
  return ('https://' + trimmed).slice(0, LIMITS.URL_MAX);
}

export function formatRoleLabel(role: AccountRole): string {
  switch (role) {
    case 'admin':
      return 'Administrator';
    case 'lecturer':
      return 'Lecturer';
    case 'senior':
      return 'Senior Peer';
    case 'junior':
    default:
      return 'Junior Student';
  }
}

export function formatTimestamp(ts?: Timestamp): string {
  if (!ts) return 'Just now';
  try {
    return ts.toDate().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}
