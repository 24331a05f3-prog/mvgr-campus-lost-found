# Campus Lost & Found Portal — MVGR College of Engineering

A responsive, mobile-first web portal built exclusively for **MVGR College of Engineering** (`@mvgrce.edu.in`) where students and staff report lost and found items, receive automatic match alerts, verify ownership via hidden details, and collect items securely from Department Offices.

---

## Tech Stack
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router v6, Lucide Icons
- **Backend / Cloud**: Firebase Authentication (Google Sign-In & Email Link OTP), Cloud Firestore, Firebase Storage, Firebase Cloud Functions v2
- **Email Notifications**: Resend API + `/mail` queue (compatible with Firebase Trigger Email extension)
- **Local Demo Engine**: Built-in `VITE_DEMO_MODE=true` mode with seeded MVGR data & simulated Email Outbox inspector so you can demo the full end-to-end flow immediately without cloud keys.

---

## Quick Start (Instant Local Demo)

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   By default `VITE_DEMO_MODE="true"`, which loads realistic seeded MVGR accounts, posts, claims, return logs, and simulated email dispatches in your browser.

2. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```

3. Open `http://localhost:5173` in your browser (desktop or mobile viewport).

---

## Environment Variables

| Variable | Description | Default |
|---|---|---|
| `VITE_COLLEGE_NAME` | Institution display name | `MVGR College of Engineering` |
| `VITE_COLLEGE_EMAIL_DOMAIN` | Enforced email domain | `mvgrce.edu.in` |
| `VITE_POST_EXPIRY_DAYS` | Days before posts auto-expire | `30` |
| `VITE_EXPIRY_REMINDER_DAYS` | Reminder email days before expiry | `5` |
| `VITE_DAILY_POST_LIMIT` | Max posts per user per day | `10` |
| `VITE_MATCH_THRESHOLD` | Minimum match score (0–100) | `35` |
| `VITE_DEMO_MODE` | `"true"` for instant local demo, `"false"` for Firebase | `"true"` |
| `VITE_USE_FIREBASE_EMULATORS` | `"true"` to connect to local Firebase emulators | `"false"` |
| `VITE_FIREBASE_*` | Firebase Web SDK config keys | — |
| `RESEND_API_KEY` | Resend API key (Cloud Functions env) | — |
| `EMAIL_FROM` | Sender address for Resend | `noreply@mvgrce.edu.in` |
| `PORTAL_BASE_URL` | Portal URL included in notification emails | `http://localhost:5173` |

---

## Running with Firebase (Emulators or Live Project)

1. Install Cloud Functions dependencies:
   ```bash
   cd functions && npm install && cd ..
   ```
2. Start Firebase Local Emulator Suite:
   ```bash
   firebase emulators:start
   ```
3. Seed Firestore with realistic sample data:
   ```bash
   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_PROJECT_ID=mvgr-lost-found npm run seed
   ```
4. Set `VITE_DEMO_MODE="false"` and `VITE_USE_FIREBASE_EMULATORS="true"` in `.env`, then run `npm run dev`.
5. For production deployment, update the domain regex in `firestore.rules` and `storage.rules` if your `COLLEGE_EMAIL_DOMAIN` differs from `mvgrce.edu.in`, and deploy:
   ```bash
   firebase deploy
   ```

---

## Firestore Data Model & Security Rules Summary

- **`users/{uid}`**: Role (`student` | `staff` | `admin`), `officeId`, `dailyPostDate`, `dailyPostCount`. Readable only by the owner, staff, or admin (emails are never exposed publicly).
- **`staffWhitelist/{emailLower}`**: Admin-managed list assigning one Department Office per approved staff email.
- **`posts/{postId}`**: Public lost/found fields (status timeline `open -> matched -> handed_to_office -> returned -> expired`). Never stores `hiddenDetail` or `authorEmail`.
- **`posts/{postId}/secrets/hidden`**: Stores `hiddenDetail`. Enforced in `firestore.rules` to be readable **only** by the post owner, office staff, or admin.
- **`claims/{claimId}`** & **`claimAttempts/{postId}_{uid}`**: Stores claimant's hidden-detail answer, keyword similarity score, and enforces max 3 failed attempts per item.
- **`messageThreads/{threadId}/messages/{msgId}`**: Participant-only in-portal chat.
- **`returnLogs/{logId}`**: Permanent, append-only release ledger (`allow update, delete: if false;` in `firestore.rules`).
- **`moderationReports/{reportId}`**: User-submitted fake/spam/inappropriate post reports for Admin review.

---

## 5-Minute End-to-End Demo Script

1. **College-Only Login Gate**:
   - On `/login`, try signing in with `student@gmail.com`. Verify it rejects with `"Please sign in with your college email."`.
   - Click **Ananya Sharma (`24331a0501@mvgrce.edu.in`)** to sign in as a student.
2. **Student Reports Lost Item**:
   - Click **Report Lost**, enter `"Blue Boat Airdopes Case"`, category `Electronics & Chargers`, location `CSE & IT Block (Block A)`, leave `"Share my phone number"` unchecked, and submit.
3. **Another Student Reports Found Item + Automatic Match**:
   - Sign out and sign in as **Rohit Verma (`24331a0418@mvgrce.edu.in`)**.
   - Click **Report Found**, enter `"Boat Airdopes Charging Case"`, category `Electronics & Chargers`, location `CSE & IT Block (Block A)`, hidden detail `"Small red star sticker on the hinge"`, custody `"I handed it to a department office"` → **CSE Office**, and submit.
   - Click **Demo Emails** in the top navbar to view the automated `"A found item may be yours"` email sent to Ananya!
4. **Claim With Hidden Detail**:
   - Switch back to **Ananya Sharma**, open the Notification Bell (or the Lost post's **Possible Matches** section), open the Found item, and click **This is mine**.
   - Enter `"It has a small red star sticker near the hinge"` and submit.
5. **Department Office Confirms Receipt & Releases Item**:
   - Sign in as **Smt. Padma Priya (CSE Desk) (`cse.office@mvgrce.edu.in`)** and open **Office Desk** (`/office`).
   - Under **Incoming**, press **Confirm received** on the Boat Airdopes post (status updates to `Handed to Office`).
   - Under **Claims & Release**, inspect the similarity score alongside the hidden detail, press **Approve Claim & Send Pickup Info**, then press **Check College ID & Release Item**.
   - Enter Collector Name `Ananya Sharma`, Roll Number `24331A0501`, and save.
6. **Permanent Return Log & CSV Export**:
   - Switch to the **Return Log** tab in `/office`, search by roll number, and click **Export CSV**.
7. **Admin Console**:
   - Sign in as **Dr. M. Srinivas (`admin.portal@mvgrce.edu.in`)** and open **Admin** (`/admin`) to view department statistics, manage staff accounts/categories/locations, and moderate reported posts.

---

## Automated Tests
Run the unit & UI test suite with:
```bash
npm test
```
