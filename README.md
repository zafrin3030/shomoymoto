# Shomoymoto (সময়মতো)

A responsive, multi-user productivity, academic, career, and deadline planning web application built with **React + TypeScript + Vite** and **Firebase Spark (Free) plan only**.

> **Owner Cost Constraint — Free Tier Only (No Blaze / No Paid Services)**
> Shomoymoto is strictly constrained to the **Firebase Spark (free) plan**:
> - **Frontend hosting**: **Netlify (free tier)** — configured via `netlify.toml` (`npm run build` → `dist/`, with SPA fallback `/* → /index.html 200`).
> - **Firebase backend only (Spark free tier)**: **Firebase Authentication** and **Cloud Firestore** (free tier). Firebase Hosting is **not** used for deployment.
> - **No Blaze plan required**: Cloud Functions scheduled background jobs, paid third-party APIs, and paid storage upgrades are **not** used or required.
> - **Reminders (Free Design)**: Baseline reminders use deterministic client-side calculation (`src/lib/reminders.ts`) + in-app notification views whenever the user opens the app, following the exact SRS §4.18 cadence (`48h` → `6h` → deadline-day `3h`, never after deadline, idempotent, stop on complete/delete, respecting timezone & quiet hours). Optional browser alerts use the free permission-based **Web Notification API** while the tab is open. **Closed-tab background push (Cloud Functions + FCM scheduler) is explicitly marked unavailable on the Spark free plan.**
> - **Documents, PDFs, Photos & Signatures (Free Design — User's Own Google Drive)**: No Supabase and no paid Firebase Storage dependency. Files upload privately into a `"Shomoymoto"` folder inside the signed-in user's own **Google Drive** using the least-privilege scope `https://www.googleapis.com/auth/drive.file` (app only accesses files it creates/opens). Firestore stores **metadata only** (`name`, `mimeType`, `sizeBytes`, `driveFileId`, `webViewLink`, `category`, `notes`, timestamps) under `users/{uid}/documents` — never raw blobs or base64 data.
> - **Job Circulars (Free Design — No Unrestricted Scraping)**: Admin manual entry, free authorized RSS feeds, and curated Bangladesh government job sources only (see Phase 3 plan below). No paid search APIs and no unrestricted scraping.

## Color Theme & Design System
Follows the approved blue–cyan palette:
- **Primary Gradient**: `#1E88E5` → `#29B6F6`
- **Light Background / Surface**: `#F4F7FA` / `#FFFFFF`
- **Dark Canvas / Surface**: `#050D1A` / `#0C1B2E`
- Dark & light modes, strict English & বাংলা (Bengali) modes, `Asia/Dhaka` default timezone, and `prefers-reduced-motion` support.

## Phase Status & Adjusted Spark-Free Roadmap
- **Phase 0 (Complete)**: Inspected SRS v1.0, repo files, folder structure, Firebase provisioning, blueprint, security spec, and recorded Spark free-only constraint.
- **Phase 1 (Implemented — Spark Free)**:
  - Public Landing Page (`/`) with live approved job circulars query
  - Email/Password + Google Sign-In, registration, password reset, email verification gate with resend cooldown, protected routes, and first-login profile setup
  - Top-horizontal Dashboard Shell with light/dark toggle, English/বাংলা toggle, Global Search (`Ctrl+K`), mobile drawer
  - Real Firestore Dashboard KPIs, weekly workload bars, upcoming deadlines, today's agenda, and activity log
  - Full Tasks CRUD with pagination, search, filters, sorting, derived overdue status, and Recycle Bin soft-delete
  - Multi-view Calendar (Month / Week / Day) uniting real events and task deadlines in the user's chosen timezone
  - Public Job Circulars discovery + authenticated bookmarks + admin-gated manual entry
  - Notifications & Reminder schedule view (SRS §4.18 deterministic schedule computed client-side — Spark free)
  - Settings: profile/PII editing (split collection), theme/language/timezone, quiet hours, safe Google account linking, Recycle Bin restore/permanent delete, JSON export, account deletion
  - Private **Documents Vault** (`/app/documents`) + **Profile Photo & Signature** stored in the user's own Google Drive (`Shomoymoto` folder, `drive.file` scope) with Firestore metadata-only under `users/{uid}/documents`
  - Hardened `firestore.rules` (deployed & ESLint-clean), `storage.rules` (reference only, unused), `firestore.indexes.json`, `firebase-blueprint.json`, `security_spec.md`, `firestore.rules.test.ts`, `firebase.json` (Firestore backend only), `netlify.toml` (Netlify free SPA deploy), `.env.example`, and `README.md`
- **Phase 2 (Adjusted for Spark Free — Remaining Modules Not Started Yet)**:
  - **Fully possible free**: Academic planner (courses, schedules, assignments, exams), career/job application tracker, expense tracker & summaries, private notes (structured text in Firestore), personal information (excluding unencrypted sensitive IDs), in-app reminder engine on app open + optional Web Notification API (open tab), reports/charts, and global search.
- **Phase 3 (Job Circular Plan & Advanced — Spark Free, Not Started Yet)**:
  - **Job Circular Sources (No Unrestricted Scraping)**:
    1. **Admin manual entry** (always usable baseline).
    2. **Free authorized RSS feeds** and public feeds whose terms permit collection.
    3. **Curated Bangladesh government job source list** (e.g., BPSC, Bangladesh Bank, NTRCA, DPE, Teletalk AllJobs, official ministry/division notice boards) reviewed and verified manually or via authorized feeds.
  - **Search & Filters**: In-app search/filter by keyword, organization, deadline, job type, and category (no paid search API dependency).
  - **Required Metadata & Verification**: Every circular stores `sourceName`, `sourceUrl`, `collectedAt`, `lastCheckedAt`, `deadlineAt`, `dedupeHash` (duplicate detection), and `status` (`pending` | `approved` | `rejected` | `expired` | `archived`).
  - **Moderation Workflow**: Admins can approve, reject, edit, expire, and archive entries. **Only `approved` records are displayed publicly as verified.**
  - **Optional Free Scheduled RSS Check (Only If Owner Later Approves)**: Can be added later via a **GitHub Actions cron workflow** writing to Firestore using a service account stored **strictly in GitHub Secrets** (never in frontend bundles or committed to the repo). Until approved, RSS checks remain manual/on-demand import only.
  - **Other Phase 3 Free Items**: Recycle bin, activity history, JSON export/backup, and optional installable PWA.
  - **Unavailable on Spark free plan (clearly marked, never faked)**: 24/7 closed-tab background push via Cloud Functions + FCM (replaced by optional Google Calendar popup/email reminders) and server-side Auth deletion triggers (client-side Firestore purge + Auth `deleteUser` used instead).

## Deployment: Netlify (Free Tier)
Shomoymoto is deployed as a static Vite SPA (`dist/`) on **Netlify (free)**, while **Firebase Spark (free)** provides backend Authentication and Cloud Firestore only.

### Netlify Build Configuration (`netlify.toml`)
- **Build command**: `npm run build`
- **Publish directory**: `dist`
- **SPA redirect rule**: `/*` → `/index.html` (`200`) so React Router routes (`/dashboard`, `/tasks`, `/calendar`, `/settings`, etc.) work on browser refresh and direct links.
- **Headers**: Includes `Cross-Origin-Opener-Policy: same-origin-allow-popups` so Firebase Auth and Google Calendar OAuth popups function properly.

### Netlify Environment Variables
Set these in **Netlify → Site configuration → Environment variables** before deploying (no secrets or service account JSON in the repo):
| Variable | Purpose |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | Public Firebase Web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | `<project-id>.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID (`shomoymoto-94e09`) |
| `VITE_FIREBASE_STORAGE_BUCKET` | `shomoymoto-94e09.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `404061866834` |
| `VITE_FIREBASE_APP_ID` | `1:404061866834:web:c3a476c8105fdba845488b` |
| `GEMINI_API_KEY` *(optional, server-only)* | Gemini API key read strictly by `netlify/functions/shohopathi.ts` for open-ended সহপাঠী replies. Never prefix with `VITE_`. When unset or unreachable, সহপাঠী honestly shows an unavailable notice while local features (today's plan, deadlines, alarms, task creation, offline FAQ) continue working. |
| `VITE_GOOGLE_OAUTH_CLIENT_ID` *(optional)* | Public Web OAuth Client ID reference only if configuring a separate OAuth flow; never put OAuth **client secrets** in frontend env vars. |

> Note: `VITE_FIREBASE_*` values are public web configuration identifiers protected by Firebase Security Rules, not private secrets. `GEMINI_API_KEY` is a **private server-only secret** and must only be set in Netlify Environment Variables (or local `.env` when running `netlify dev`). Do **not** commit `.env.local`, service account JSON, or private keys.

## One-Time Owner Setup (Firebase Project: `shomoymoto-94e09`)
1. **Default Firestore Database**: Ensure Cloud Firestore is created using the **(default)** database in project `shomoymoto-94e09`.
2. **Deploy Security Rules (`firestore.rules`)**: Run `firebase deploy --only firestore:rules` (or copy the contents of `firestore.rules` into **Firebase Console → Firestore Database → Rules → Publish**).
3. **Authentication providers**: Open **Firebase Console → Authentication → Sign-in method** and enable both **Email/Password** and **Google**.
4. **Authorized domains**: Open **Firebase Console → Authentication → Settings → Authorized domains** and add your preview domain(s) (e.g., `ais-dev-*.run.app`, `ais-pre-*.run.app`) plus your Netlify/custom production domain.
5. **Admin Role (Real Auth Only)**: Grant admin access to a trusted verified UID using **any** of the following (never via hardcoded credentials):
   - Set custom claim `admin: true` or `role: 'admin'` via Firebase Admin SDK, **or**
   - Create `/admins/{uid}` from Firebase Console / trusted tooling with `{ "uid": "<uid>", "role": "admin" }`, **or**
   - Set `role: "admin"` on `/users/{uid}` strictly from Firebase Console / trusted tooling (clients cannot set or change `role`).
6. **Per-User Data Model**: Private records live under `users/{uid}` (`private/profile`, `tasks`, `events`, `expenses`, `exams`, `alarms`, `notes`, `jobApplications`, `savedJobs`, `documents`, `notifications`, `activityLogs`, `bookmarks`, `sourceBookmarks`) — strictly owner-only with zero admin read access. Public collections (`jobSources`, `jobCirculars`, `announcements`) are admin-write only.
7. **No Blaze Upgrade Needed**: Do **not** upgrade to Blaze or deploy `/functions/`.

## Environment Variables
See `.env.example` for local `.env.local` overrides. Never commit service account JSON, private keys, or admin credentials.

## Deployment: Vercel (Recommended Full-Stack Deploy)
Shomoymoto includes a complete Vercel deployment configuration (`vercel.json` + serverless functions under `api/`) while keeping **Firebase Authentication** and **Cloud Firestore** as the backend.

### 1. Deploy Steps
1. Push this repository to GitHub (or GitLab / Bitbucket).
2. In [Vercel](https://vercel.com/new), import the repository.
3. Verify the auto-detected settings (already defined in `vercel.json`):
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Add the environment variables listed below under **Vercel → Project Settings → Environment Variables**.
5. Click **Deploy**. Client-side routes (`/login`, `/app/*`, `/app/admin`) rewrite cleanly to `/index.html`, while `/api/*` functions and static assets are never rewritten.

### 2. Required Vercel Environment Variables
Never commit real secrets and **never** prefix server secrets with `VITE_`.

#### Server-only variables (Vercel serverless functions in `api/`)
| Variable | Required | Default / Example | Purpose |
| --- | --- | --- | --- |
| `FIREBASE_PROJECT_ID` | Recommended | `shomoymoto-94e09` | Project ID used by `api/_lib/firebaseAuth.ts` to verify Firebase Bearer ID tokens cryptographically via Google's official JWKS endpoint (no Firebase Admin private key JSON required). |
| `GEMINI_API_KEY` | Optional (for AI chat) | *(server secret)* | Read strictly by `api/shohopathi.ts`. If unset, সহপাঠী shows an honest unavailable notice while all local features (today's plan, deadlines, alarms, task creation, FAQ) continue working. |
| `TIGRIS_ACCESS_KEY_ID` | Optional (for remote photos) | *(server secret)* | Private Tigris access key used strictly by `api/photo-presign.ts`. |
| `TIGRIS_SECRET_ACCESS_KEY` | Optional (for remote photos) | *(server secret)* | Private Tigris secret key used strictly by `api/photo-presign.ts`. |
| `TIGRIS_BUCKET` | Optional | `shomoymoto-photos` | Private Tigris bucket name (photos only — PDFs/documents stay in user's Google Drive). |
| `TIGRIS_ENDPOINT` | Optional | `https://t3.storage.dev` | S3-compatible Tigris endpoint URL. |
| `TIGRIS_REGION` | Optional | `auto` | Tigris region setting. |
| `ALLOWED_ORIGINS` | Optional | *(empty)* | Extra comma-separated origins allowed for API CORS. Same-origin requests work automatically without setting this. |

#### Public frontend variables (safe for browser bundle)
| Variable | Example | Purpose |
| --- | --- | --- |
| `VITE_FIREBASE_API_KEY` | *(public Firebase web key)* | Firebase Web SDK config |
| `VITE_FIREBASE_AUTH_DOMAIN` | `shomoymoto-94e09.firebaseapp.com` | Firebase Auth domain |
| `VITE_FIREBASE_PROJECT_ID` | `shomoymoto-94e09` | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | `shomoymoto-94e09.firebasestorage.app` | Firebase Storage identifier |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `404061866834` | Firebase sender ID |
| `VITE_FIREBASE_APP_ID` | `1:404061866834:web:c3a476c8105fdba845488b` | Firebase web app ID |

### 3. Firebase Authorized Domains & Rules Reminder
- **Authorized domains**: Open **Firebase Console → Authentication → Settings → Authorized domains** and add your Vercel production domain (e.g., `your-app.vercel.app`) plus any custom domain.
- **Google OAuth JavaScript origins**: In **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client IDs**, add your Vercel origin so Google Calendar and Google Drive popups succeed.
- **Deploy updated `firestore.rules`**: Because `users/{uid}` now allows optional `profilePhotoObjectKey` and `signatureObjectKey` metadata fields (owner-only), deploy rules before testing remote photo saves:
  ```bash
  firebase deploy --only firestore:rules
  ```

### 4. Tigris Private Bucket CORS Setup (Browser Direct `PUT` / `GET`)
Keep the `shomoymoto-photos` bucket **private** (do **not** enable public reads). Configure CORS on the bucket so browser presigned uploads and signed previews work from your app origin:
```json
[
  {
    "AllowedOrigins": ["https://YOUR-APP.vercel.app", "http://localhost:3000"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```
> If `TIGRIS_ACCESS_KEY_ID` / `TIGRIS_SECRET_ACCESS_KEY` are not yet set, `/api/photo-presign` returns `503` and the frontend falls back seamlessly to local device persistence for photos without blocking the user. **PDFs and documents never use Tigris or local fallback** — they strictly require Google Drive connected (and show a bilingual storage-full warning dialog if Drive quota is full).

## Scripts & Verification
```bash
npm install                   # Clean install
npm run lint                  # Frontend TypeScript check (tsc --noEmit)
npm run lint:api              # Vercel API functions TypeScript check (tsconfig.api.json)
npx eslint firestore.rules    # Security rules static analysis
npm run build                 # Production Vite build
```

### Security Rules Unit Tests (Local Emulator)
```bash
npm install -D @firebase/rules-unit-testing vitest
firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
```

## Google Workspace Integration: Calendar & Drive (Free Spark-Compatible)
To stay 100% free (no Firebase Blaze, no Supabase, no paid Firebase Storage, no Cloud Functions), Shomoymoto uses two least-privilege Google Workspace APIs directly from the browser using a single shared in-memory OAuth token (`src/lib/googleAuth.ts`):
- **Google Calendar API v3** (`https://www.googleapis.com/auth/calendar.events.owned`): Delivers popup + email reminders even when the browser is closed (max 5 reminders/event).
- **Google Drive API v3** (`https://www.googleapis.com/auth/drive.file`): Stores user PDFs, images, documents, profile photo, and signature privately inside a `"Shomoymoto"` folder in the user's own Google Drive. Firestore stores metadata only under `users/{uid}/documents`.

### Required Owner Setup Steps (Google Cloud Console)
1. **Enable APIs**: Open [Google Cloud Console](https://console.cloud.google.com/) for your project (`shomoymoto-94e09`) → **APIs & Services → Library**:
   - Search and **Enable Google Calendar API**.
   - Search and **Enable Google Drive API**.
2. **Configure OAuth Consent Screen**: Go to **APIs & Services → OAuth consent screen**:
   - Choose **External** (for personal/public Gmail users) or **Internal** (if Google Workspace org only).
   - Add app name (`Shomoymoto`), support email, and developer contact email.
   - Add **both** scopes:
     - `https://www.googleapis.com/auth/calendar.events.owned`
     - `https://www.googleapis.com/auth/drive.file`
   - While in **Testing** status, add your own Google email (and tester emails) under **Test users** so OAuth popups succeed. To allow any Google user, submit for Google verification or accept the unverified-app warning during personal testing.
3. **Authorized JavaScript Origins**: Under **APIs & Services → Credentials → OAuth 2.0 Client IDs**, add:
   - Your Netlify production domain (e.g., `https://shomoymoto.netlify.app`) and any custom domain
   - Local development origin(s) (e.g., `http://localhost:3000`, `http://localhost:5173`)
   (Also confirm the Netlify domain and any custom domain appear in Firebase Console → Authentication → Settings → **Authorized domains**.)

### Scope Justification (Least Privilege)
- `https://www.googleapis.com/auth/calendar.events.owned`: Create, update, and delete events only on calendars owned by the signed-in user.
- `https://www.googleapis.com/auth/drive.file`: Create, read, download, and delete **only** the `"Shomoymoto"` folder and files created or opened by Shomoymoto — does **not** grant access to the rest of the user's Google Drive.

### Google Drive Privacy & Upload Rules
- **Private by default**: Uploaded files never receive public (`anyone`) sharing permissions automatically.
- **Metadata-only in Firestore**: `users/{uid}/documents` stores `ownerId`, `name`, `mimeType`, `sizeBytes`, `driveFileId`, `webViewLink`, `category`, `notes`, `createdAt`, `updatedAt`. Raw files never touch Firestore.
- **Validation**: Documents allow PDF, JPG, PNG, WEBP, GIF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV up to **10 MB**. Profile photo & signature allow JPG, PNG, WEBP up to **5 MB**.
- **Delete behavior**: Deleting a document removes Firestore metadata immediately; deleting the underlying file in Google Drive is **opt-in** via a checkbox inside the confirmation modal.
- **Disconnect behavior**: Disconnecting Drive or Calendar in **Settings → Security** clears the in-memory token and stops future calls without deleting existing Drive files or Calendar events.

### Reminder Cadence Mapping & Google Calendar Limit
Google Calendar strictly allows a **maximum of 5 reminder overrides per event** (`reminders.overrides`). Shomoymoto maps the SRS §4.18 reminder cadence into those 5 slots (filtering strictly to future timestamps before the deadline):
1. **48 hours before** (`2880m`) — Popup
2. **48 hours before** (`2880m`) — Email
3. **6 hours before** (`360m`) — Popup
4. **3 hours before** (`180m`) — Popup (deadline-day alert)
5. **30 minutes before** (`30m`) — Popup (final alert)

If a deadline is under 30 minutes away, one prompt popup reminder (`diffMinutes - 1`, minimum `1m`) is scheduled. Completing a task prefixes `[Done] ` and clears reminder overrides (`[]`).

### Token Security Policy & Limitations (Spark Free Plan)
- **No stored tokens**: OAuth access tokens are cached **strictly in memory** and cleared automatically on sign-out or Disconnect. Neither access tokens nor refresh tokens are ever written to `localStorage`, `sessionStorage`, or Firestore.
- **Only non-secret metadata persisted**: Firestore `users/{uid}` stores only connection flags/timestamps, Drive folder ID, and Drive file IDs/names for profile photo & signature.
- **Re-authorization on reload/expiry**: Because Spark free plan has no server-side backend holding encrypted refresh tokens, refreshing the browser page or waiting past Google's ~1 hour access token lifetime clears the in-memory token. The next Calendar/Drive operation honestly prompts a one-click re-authorization modal — silent background refresh is not faked.
- **Permission declined**: If a user declines permission, tasks/events still save with in-app reminders only, and uploads are aborted honestly with zero fake success.
- **Closed-browser delivery**: Reminders for synced items are delivered by the **Google Calendar app and email** even when Shomoymoto is closed.
- **Unlinked/stale items**: If a Calendar event or Drive file was deleted manually inside Google, the app handles `404`/`410` honestly.

## Security & Known Limitations (Spark Free Plan)
- **Closed-browser reminders**: Cloud Functions + FCM background push require Blaze and remain unavailable on Spark free tier. Closed-browser delivery relies on optional **Google Calendar** popup/email reminders (max 5/event) as documented above; otherwise reminders run in-app when the app opens.
- **Google Calendar session token lifetime**: Short-lived access tokens stay in memory only (~55 min buffer); page reload or revocation triggers a quick re-auth popup.
- **No forced Cloud Storage dependency**: Binary file uploads are disabled/unavailable unless a free Storage bucket is already available on the project; never stores base64 blobs in Firestore.
- **Manual/free-RSS job circulars only**: No paid job APIs, no scheduled cron scraping, and no unrestricted scraping.
- **Client-side account cleanup**: Deleting an account purges accessible UID-scoped Firestore docs client-side and deletes the Auth user (no server-side `onDelete` Cloud Function on Spark).
- **Auth & Rules**: Unverified email/password accounts are blocked in both the router and `firestore.rules`. Admins have **zero** access to private user subcollections (`/users/{uid}/private`, `/tasks`, `/events`, `/notifications`, `/activityLogs`, `/bookmarks`).
- Please review and audit `firestore.rules` before launching broadly in production.
