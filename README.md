# PeerVerse — Collaborative Peer Learning & Live Mentorship

PeerVerse is a live web platform for peer skill exchange, real-time doubt clarification with LinkedIn/GitHub/MDN/StackOverflow references, live group & 1-on-1 chat, and multi-device video sessions with scannable QR invites.

## Roles
- **1 Administrator** (`likhithgowdacr2007@gmail.com`): Views all registered members, private contact details, LinkedIn/GitHub profiles, and oversees all submissions.
- **Members** (`Junior Student`, `Senior Peer`, `Lecturer`): Create skill requests (`LEARN` / `TEACH`), schedule & join video meetings, ask doubts, and chat in real time.

## Running on GitHub Pages
1. Export or upload all project files to a GitHub repository on the `main` branch.
2. In your GitHub repository, open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Wait ~1 minute for the included `.github/workflows/deploy.yml` workflow to finish, then open the `github.io` URL shown under **Settings → Pages**.
4. In the Firebase Console (**Authentication → Settings → Authorized domains**), add `<your-github-username>.github.io` so Google Sign-In works on your GitHub Pages domain.
