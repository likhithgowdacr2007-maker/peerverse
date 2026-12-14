# PeerVerse Security Specification

## 1. Data Invariants
1. **PII Isolation**: Private user account records (`/users/{userId}`) storing `email` are readable only by the account owner or the single designated Administrator (`likhithgowdacr2007@gmail.com` with `email_verified == true`). Public matching uses `/profiles/{userId}` without email/phone fields.
2. **Role Integrity**: No user may self-assign `academicRole: 'admin'` in `/users/{userId}` or `/profiles/{userId}`. Admin status is verified strictly against the verified email claim (`likhithgowdacr2007@gmail.com` + `email_verified == true`).
3. **Member-Only Creation of Requests & Meetings**: Only verified non-admin members (`junior`, `senior`, `lecturer`) may create `/skillRequests/{requestId}` and `/sessions/{sessionId}`. Admin oversees, views all members, and moderates/deletes.
4. **Master Gate on Subcollections**: `/sessions/{sessionId}/bookings/{bookingId}`, `/doubts/{doubtId}/replies/{replyId}`, `/sessions/{sessionId}/calls/{callId}`, and `/connections/{connectionId}/messages/{messageId}` all verify parent document existence and authorization via `get()` / `exists()`.
5. **Temporal Integrity & Immutability**: `createdAt == request.time` on creation, `updatedAt == request.time` on update, and `authorId`/`hostId`/`senderId`/`uid`/`createdAt` remain immutable on update.
6. **Terminal State Locking**: Once a `SkillRequest` is `'closed'`, a `VideoSession` is `'ended'`, or a `PeerConnection` is `'declined'`, non-admin users cannot reopen or modify it.
7. **Strict Key & Size Boundaries**: Every write enforces `keys().hasAll(...) && keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, `isValidId()` on document IDs, and explicit `.size()` bounds on every string and bounded array.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Self-Admin Escalation**: Creating `/users/attacker` with `academicRole: "admin"`.
2. **Shadow Field Injection on Profile**: Updating `/profiles/uid1` with an extra key `isVerifiedMentor: true`.
3. **Unverified Admin Email Spoof**: Accessing `/users` with `email: "likhithgowdacr2007@gmail.com"` when `email_verified: false`.
4. **PII Blanket Read**: Non-admin user calling `get` or `list` on `/users/{otherUid}`.
5. **ID Poisoning**: Creating `/skillRequests/` with a 200-char ID or invalid characters (`../admin`).
6. **Impersonated Skill Request**: Creating `/skillRequests/req1` with `authorId: "someoneElse"`.
7. **Admin Creating Member Request**: Admin attempting to create `/skillRequests/req2` or `/sessions/sess2`.
8. **Closed Request Mutation**: Updating `/skillRequests/closedReq` from `status: "closed"` back to `"open"`.
9. **Unauthorized Direct Message**: Sending a message to `/connections/c1/messages/m1` when not in `c1.participantIds` or while `c1.status == "pending"`.
10. **Host Hijacking on Session**: Non-host updating `meetingUrl` or `hostId` on `/sessions/s1`.
11. **Timestamp Forgery**: Creating a `/doubts/d1` with a backdated `createdAt` instead of server `request.time`.
12. **Unbounded Array / Payload DoS**: Creating `/profiles/u1` with 25 items in `skillsTeach` or a 5,000-character `bio`.
