# Lotf — Design Spec

**Status:** Final
**Date:** 2026-12-16

## Objective / why

Lotf is a trust-based IOU ledger for a small friend group. Friends record who paid for whom in integer T units (1 T = 1,000 toman), see every balance and transaction in the group, and keep the record straight with linked reversals instead of debt settlement. It ships as a public MIT-licensed repo: one installable PWA on GitHub Pages, one Android APK built with Tauri v2, and a free Cloudflare Worker + D1 + R2 backend that each friend group can deploy for itself.

## Success criteria / definition of done

1. Repository is ready to be public under the MIT license with a README covering install, development and self-hosting; no secrets are committed.
2. First-run wizard on a fresh install: language is asked first in English with English / فارسی cards only; then server URL → group code (with inline wrong-code error) → profile picker/create (inline errors) → 4–6 digit PIN → optional photo and 16-digit card; finishing lands on Home.
3. Group-code exchange issues a device token; every API route except health and unlock rejects a missing/invalid token; rotating `GROUP_CODE` invalidates every device and profile token.
4. A returning device resumes the remembered active profile without asking PIN; choosing another profile requires the correct 4–6 digit PIN and a wrong PIN shows an inline error; Forget this device and Change server clear the local session as defined in A4.
5. Members can create and edit profiles: unique display name (case-insensitive, 1–32 chars), optional 16-digit bank card formatted in groups of four and visible to all signed-in members with copy, optional photo uploaded to R2 after browser downscaling (max 512 px, JPEG/PNG/WebP input ≤ 1 MB) and fetched only through the authenticated Worker.
6. Transfers: sender-initiated transfers (From = active profile) are confirmed immediately; third-party transfers (creator ≠ From) are pending until the From profile confirms or declines (or the creator cancels). Pending balances never move; pending items are visible only to involved parties; declined/cancelled items disappear from all app lists while internal audit rows remain in D1.
7. Requests: any unlocked member can request an amount from a target to their own balance; only the target can accept or decline (requester can cancel); accepting atomically creates the confirmed transaction; declining/cancelling leaves balances untouched and disappears from the app.
8. Balances: each profile’s balance equals confirmed incoming − confirmed outgoing in integer T; negative means owes and is shown on the profile; balances sum to zero including removed profiles.
9. Relative balances: for every pair, the direct pairwise net of confirmed transactions between them; profile rows show the one-word tag relative to the profile owner (`Owes` / `بدهی`, `Owed` / `طلب`, `Settled` / `تسویه`) with the absolute amount; People rows use the same tags relative to the viewer.
10. History: all confirmed transactions across the group are visible to every signed-in member as full feed cards (route, amount, full note, localized time, status/reversal links); both sides of a reversal link to each other.
11. Reversals: full only (opposite direction, same amount, linked original), proposable by any unlocked member under normal confirmation rules, optional note (no forced note), one active/confirmed reversal per original, a confirmed reversal locks both entries, a reversal entry cannot itself be reversed, and a declined/cancelled reversal makes the original reversible again.
12. Validation rejects zero/negative/fractional/oversized amounts, self transfers/requests, notes over 140 chars, non-16-digit cards, duplicate names, invalid PIN lengths, and reversal rule violations.
13. Freshness and offline: polling every 10 s while the tab is visible, refetch on focus/open and pull-to-refresh; hidden tabs do not poll; cached read-only last-seen data shows offline with an offline banner and disabled write actions.
14. i18n and formatting: English and Persian dictionaries have identical keys; Persian UI is RTL with Vazirmatn, Persian digits and Jalali dates; English is LTR with JetBrains Mono, Latin digits and Gregorian dates; T values are bidi-isolated; App/System font setting persists before first paint; no theme, accent or glass controls exist.
15. UI matches the approved 21 phone mockups (OLED only, blue accent, glass always on, floating bottom pill, phone width, sheets) and keeps 48 px touch targets, visible focus rings and keyboard-operable sheets/comboboxes.
16. Verification: shared ledger unit tests, Worker/D1 integration tests, Playwright smoke flows and axe accessibility checks pass; CI (format check, lint, typecheck, tests, build) is green; the Android release workflow builds a signed `Lotf-v0.1.0-android-universal.apk` when secrets are configured; the Pages workflow uses the repository name dynamically for the base path.
17. No in-app admin role exists; moderation is run out-of-band from the owner’s machine with documented commands to rotate the group code, remove/deactivate a profile (keeps history under a neutral label, clears card/avatar, leaves others’ balances unchanged), reset a PIN, and clear an avatar.
18. Actual Cloudflare deployment, GitHub repository creation/pushing, secrets mutation and release publishing are not performed without the owner’s explicit approval for that action.

## Scope

### In scope

- Trust-based single-ledger IOU tracker for one friend group per deployment.
- Profiles: unique display name, optional photo, optional 16-digit bank card, 4–6 digit PIN.
- Transfers, third-party transfer proposals with sender confirmation, requests with accept/decline/cancel, pending-home inbox, private pending rules.
- Full linked reversals with optional note, one-reversal rule.
- Public-to-members profile balances, direct pairwise relations with one-word tags, all-member history feed with full notes and reversal links.
- Out-of-band moderation runbook (code rotation, profile removal, PIN reset, avatar cleanup).
- PWA on GitHub Pages + Android APK via Tauri v2.
- Cloudflare Worker (Hono) + D1 + R2 on the Free plan using free GitHub Actions on a public repo.
- English + Persian from day one, Persian digits + Jalali dates, App/System font setting.
- Polling freshness and read-only offline cache.
- Unit tests, Worker/D1 integration tests, Playwright smoke + axe checks, CI/Pages/Worker/release workflows.

### Non-goals

- Old video extras: split bill, trips/group ledgers, per-expense exceptions, per-friend trust toggle, home-screen widget; debt simplification/rerouting (#16) and one-way trust (#17).
- Debt settlement flows, settlement markers, or treating entries as debts.
- Push notifications, email/SMS OAuth, password reset self-service, admin screens/roles.
- Multiple friend groups per deployment, invite requests, discovery/search, blocking.
- Decimals, currencies other than T, floating-point balance math.
- Desktop layouts, native Windows wrapper, native iOS wrapper/App Store distribution.
- WebSockets/Durable Objects realtime, offline write queue, background sync.
- Editing or deleting confirmed transactions, partial reversals, reversing reversals, multiple active reversals.
- Self-host installation automation (one-click deploy); docs cover manual Cloudflare setup.

## Decision log

| # | Decision | Rationale | Status | Source |
| --- | --- | --- | --- | --- |
| D1 | Product is a trust-based IOU tracker of transactions only; no settle/debt features; drop old video extras and #16/#17. | User’s new model replaces the video’s debt app. | decided | user |
| D2 | One deployment = one invite-only friend-group ledger; every signed-in member sees all profiles, balances, cards and history; any unlocked member can add profiles. | Simple trust-based group; self-hosters deploy their own copy. | decided | user |
| D3 | Backend is Cloudflare Worker + D1 + R2 on the Free plan; client is a generic static PWA. | Free, reliable, fits friends with VPN access and self-hosting. | decided | user |
| D4 | No in-app admin role; moderation and ops are run out-of-band from the owner’s machine via wrangler/D1/Cloudflare. | User moderates together from the server, not inside the app. | decided | user |
| D5 | Access gate is one shared high-entropy group code entered once per device, exchanged for an HMAC-signed device token; rotating the code invalidates all tokens. | Public PWA source can’t hide a code; gate protects the Worker. | decided | user |
| D6 | Each profile has a 4–6 digit PIN; salted SHA-256 (fast on Workers Free) + D1-backed failed-attempt throttling; owner can reset via runbook. | Bare-minimum lock for non-techy friends; avoids PBKDF2 cost on Free. | decided | user |
| D7 | Device remembers the active profile on reopen; PIN is asked only when choosing another profile or after Forget device/Change server. | Seamless for one-phone-per-friend use. | decided | user |
| D8 | Ledger direction is debtor → creditor: `from` balance decreases, `to` balance increases; negative = owes, positive = is owed; payback is the opposite entry. | Matches the user-approved example (Mani → Benyamin for Ben paying for Mani’s coffee). | decided | user |
| D9 | Relative balances are direct pairwise nets; one-word tags relative to the profile owner: Owes/بدهی, Owed/طلب, Settled/تسویه + absolute amount; People list uses tags relative to the viewer. | User asked for simple one-word descriptions. | decided | user |
| D10 | Transfers with From = active profile are immediate; third-party transfers (creator ≠ From) are pending until From confirms or declines; receiver never confirms. | Matches “anyone can transfer” plus “third party needs the transferring person’s confirmation”. | decided | user |
| D11 | Request = requester asks target to transfer amount to requester’s balance; target accepts (creates confirmed target → requester transfer) or declines; requester can cancel; pending items are full-control, private to involved parties, no expiry, balances unchanged until resolved. | User-approved pending rules. | decided | user |
| D12 | Declined/cancelled requests and transfers disappear from all app lists; no public history entry; server retains internal audit rows. | User chose disappearance. | decided | user |
| D13 | Reversals are full opposite-direction transfers with same amount, linked to original; any unlocked member can propose under normal confirmation rules; note is optional; one active/confirmed reversal per original; confirmed reversal locks both; reversal entries cannot be reversed; declined/cancelled reversal reopens original. | User-approved reversal rules updated with optional note and one-reversal edge. | decided | user |
| D14 | Amounts are integers in T, min 1, no product max (technical cap ≤ `Number.MAX_SAFE_INTEGER`); notes optional up to 140 chars; no self transactions/requests; unique display name (case-insensitive, 1–32 chars); bank card exactly 16 digits; PIN 4–6 digits. | User-approved limits plus technical caps. | decided | user |
| D15 | Currency symbol is capital `T` = 1,000 toman; balances are always integers, no floats. | User requirement. | decided | user |
| D16 | Profiles have display name, optional picture (R2 upload, browser downscale ≤512 px, JPEG/PNG/WebP ≤1 MB input), optional 16-digit card visible to all signed-in members with copy. | User want + approved mockups. | decided | user |
| D17 | Removing a profile deactivates/hides it from picker/People; past transactions and relations remain under a neutral “Removed member” / “عضو حذف‌شده” label; others’ balances stay unchanged; card/avatar are cleared. | User chose keep-history-neutralize. | decided | user |
| D18 | English and Persian from day 1; language is wizard step 1 asked in English with English / فارسی cards only (no LTR/RTL sublabels); choice persists and is editable in Settings. | User request + mockup change. | decided | user |
| D19 | Persian UI is RTL with Vazirmatn, Persian digits and Jalali dates; English is LTR with JetBrains Mono, Latin digits and Gregorian dates; amounts are bidi-isolated. App font defaults to JetBrains Mono + Vazirmatn; System font is an option. | User choices + mockup approval. | decided | user |
| D20 | UI is phone-only (390 base, no desktop), OLED only, blue accent, glass always on with no Settings toggle; floating bottom glass pill Home / People / History / Settings; profile detail keeps pill with People active; forms use bottom sheets. | User choices + mockup approval. | decided | user |
| D21 | Top bar and bottom pill use the more glassy material: ~40% dark fill, 18px blur/saturation 160%, top sheen, bright inset edge/border; hero balance panels are `glass-panel` with `primary-line` border. | User asked for more glassy chrome; approved in mockups. | decided | user |
| D22 | Home = profile strip + balance hero + Transfer / Request + “Needs your attention” pending cards (no recent transactions); History tab separate; profile = hero (card + balance) + relative balances + history feed; approved copy/layout in `docs/mockups/decisions.md` (2026-12-16). | Approved mockups. | decided | user |
| D23 | Notifications are in-app only for v1 (Home pending section + count); no web push. | User choice. | decided | user |
| D24 | Freshness = poll every 10 s while tab visible + on focus/open + pull-to-refresh; no Durable Objects/WebSockets. | User choice; simple and within Workers Free. | decided | user |
| D25 | Online-first with cached read-only last-seen data offline; all writes require connectivity; offline banner + disabled actions. | User choice. | decided | user |
| D26 | v1 client = installable PWA on GitHub Pages + Android APK via Tauri v2; no Windows/native iOS wrapper. | User choice. | decided | user |
| D27 | Generic client build: server URL + group code entered on first launch; Settings has Change server / Forget this device; no baked server URL. | User choice. | decided | user |
| D28 | Stack: React 19 + Vite + TS + Tailwind v4 + vite-plugin-pwa + React Router + zod + lucide-react (no Dexie/TanStack); Worker TS + Hono + zod + D1 + R2 + wrangler; Tauri v2 Android; Vitest + Testing Library + Playwright + axe. | User chose house stack. | decided | user |
| D29 | Tests: pure ledger units, Worker/D1 integration tests, Playwright smoke E2E + axe checks. | User choice. | decided | user |
| D30 | Public repo named Lotf (slug `lotf`), MIT license, Android application ID `dev.benyamin.lotf`, start version `0.1.0` with `vX.Y.Z` tags; signed APK release workflow follows ClyTrade setup (new keystore, four GitHub secrets, artifact filename includes exact version e.g. `Lotf-v0.1.0-android-universal.apk`); done = core flows + CI + installable; actual deploy/release only after explicit approval. | User choices. | decided | user |
| A1 | GitHub owner is `benyamin-git`, repo `benyamin-git/lotf`; Pages base path uses `/${{ github.event.repository.name }}/` so forks work. | Consistent with ClyTrade; repo not created yet. | assumed | recommendation |
| A2 | Cloudflare resources: Worker `lotf-api`, D1 `lotf-db`, R2 `lotf-avatars`; `database_id` placeholder in `wrangler.jsonc` is filled after `wrangler d1 create`. | Conventional naming; account-specific ID cannot be known now. | assumed | recommendation |
| A3 | Dev ports: web Vite 7414 (registered in `/srv/stacks/dashboard/html/config.yaml`); local Worker 7415 bound to `127.0.0.1` with Vite `/api` proxy, registered as `lotf-api` when Worker scaffold lands. | Follows 7400–7499 policy and next free ports. | assumed | recommendation |
| A4 | Header avatar opens a profile switcher sheet (select another profile → PIN, or New profile); Forget this device clears tokens + cache and shows the wizard with server URL prefilled, language retained; Change server clears tokens and shows the server URL step. | Natural affordance for D7 multi-profile/multi-server behavior. | assumed | recommendation |
| A5 | Security/ops details: group code ≥24 random chars recommended; D1 fixed-window rate limits (unlock: 10 failures/10 min/IP; PIN: 5 failures/5 min/profile+IP) returning 429; device token HMAC-SHA256 keyed from `GROUP_CODE`; profile token includes `profileId` + `pinVersion`; avatars served only through authenticated Worker endpoints; Bearer tokens in localStorage; removed label localized client-side. | Completes D5/D6/D7/D16/D17 safely on Free plan. | assumed | recommendation |
| A6 | Technical amount ceiling is `Number.MAX_SAFE_INTEGER` (no product max), stored as SQLite INTEGER. | Implements “no max” without precision loss. | assumed | recommendation |
| A7 | Brand logo/icons use the `L` / `ل` monogram tile placeholder from the mockups until a real logo is supplied. | Mockup used text placeholder; avoids inventing brand art. | assumed | recommendation |

## Architecture

### System shape

- **Client (`src/`)**: React 19 + Vite + TypeScript + Tailwind v4 SPA/PWA, phone-width only; calls the Worker API over HTTPS with Bearer tokens. React Router routes the app shell (`/home`, `/people`, `/people/:id`, `/history`, `/settings`); boot gate and sheets are rendered by the app shell.
- **Worker API (`worker/`)**: Hono + zod TypeScript Worker named `lotf-api`, binding D1 (`DB`), R2 (`AVATARS`) and secret `GROUP_CODE`. All endpoints live under `/api/*`; static assets are not served by the Worker (PWA is on GitHub Pages; self-hosters can attach a custom domain to Pages or host `dist/` anywhere).
- **Database**: D1 SQLite (`lotf-db`) with migrations in `worker/migrations/`; **storage**: R2 bucket `lotf-avatars` for profile photos.
- **Android wrapper (`src-tauri/`)**: Tauri v2 shell around the same built PWA (`dev.benyamin.lotf`), built/signed in GitHub Actions and released as a versioned universal APK.
- **Distribution/CI**: GitHub Actions (`ci.yml`, `pages.yml`, `worker.yml`, `release.yml`) on a public repo.

### Domain model and ledger math

- **Transaction direction (D8)**: an entry `from → to` of `amount` T means `from` balance **decreases** by `amount` and `to` balance **increases** by `amount`.
  - Example: Benyamin pays 200 T for Mani’s coffee → record `Mani → Benyamin 200`. Balances: Mani `−200` (owes), Benyamin `+200` (is owed). Payback is `Benyamin → Mani 200`, returning both to 0.
  - Profile balance = Σ confirmed incoming − Σ confirmed outgoing over all confirmed transactions; balances sum to 0 including removed profiles. Negative = owes, positive = is owed.
- **Relative balance (D9)**: for pair `(owner, other)`, `netFromOwner = Σ(owner → other) − Σ(other → owner)` over confirmed transactions directly between them.
  - `netFromOwner > 0` → owner owes other → tag `Owes` / `بدهی`; `netFromOwner < 0` → other owes owner → tag `Owed` / `طلب`; `0` → `Settled` / `تسویه`. Amount displayed = `abs(netFromOwner)`.
  - Profile detail relations are relative to the profile owner; People list rows use the tag relative to the listed member (i.e. `netFromListedMember` to the viewer).
- **Transfer proposal**: request body specifies `fromProfileId`, `toProfileId`, `amount`, optional `note`, optional `reversesTransactionId`.
  - If active profile is `fromProfileId` → status `confirmed` immediately (confirmedBy = active profile).
  - If active profile is not `fromProfileId` (third party) → status `pending`; only `fromProfileId` can confirm/decline; creator can cancel until resolved.
- **Request**: requester is active profile; body selects target `fromProfileId`; amount/note. Target can accept (creates `from → requester` confirmed transaction atomically with request acceptance), decline; requester can cancel. Pending requests only visible to requester and target.
- **Pending visibility**: pending transfers visible only to creator, from and to; pending requests visible only to requester and target. Home’s “Needs your attention” shows actionable/own items: request received (accept/decline), request sent (cancel), transfer awaiting my confirmation (confirm/decline), transfer waiting on another (cancel). Receiver of a third-party transfer has no confirmation action.
- **Reversal rules (D13)**:
  - Reversal only via `reversesTransactionId` on `POST /api/transactions`; server forces `from = original.to`, `to = original.from`, `amount = original.amount` and rejects anything else.
  - Original must be `confirmed`, `reversesTransactionId` null (cannot reverse a reversal), and must not have an existing `pending` or `confirmed` reversal.
  - Reversal note optional (empty allowed, max 140 chars like normal notes).
  - Effective status follows normal proposal rules: if active profile equals reversal `from` (original `to`) it is confirmed immediately; otherwise pending until reversal `from` confirms or declines (creator can cancel).
  - A confirmed reversal locks the original and the reversal (neither reversible); `reversible` is true only for confirmed non-reversal entries with no pending/confirmed reversal.
- **Removed profiles (D17)**: `removed_at` set by runbook SQL; API hides them from profile picker and People; history/relations include them with `displayName: null, removed: true` so the client shows localized neutral label; their transactions remain confirmed and affect balances; their card and avatar are cleared by the runbook.

### Data model (D1 SQLite)

```sql
CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  display_name_norm TEXT NOT NULL,
  card_number TEXT,
  avatar_key TEXT,
  avatar_updated_at TEXT,
  pin_salt TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  pin_version INTEGER NOT NULL DEFAULT 1,
  removed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX profiles_name_unique ON profiles(display_name_norm) WHERE removed_at IS NULL;

CREATE TABLE transactions (
  id TEXT PRIMARY KEY,
  from_profile_id TEXT NOT NULL REFERENCES profiles(id),
  to_profile_id TEXT NOT NULL REFERENCES profiles(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 140),
  status TEXT NOT NULL CHECK (status IN ('pending','confirmed','declined','cancelled')),
  created_by_profile_id TEXT NOT NULL REFERENCES profiles(id),
  confirmed_by_profile_id TEXT REFERENCES profiles(id),
  reverses_transaction_id TEXT REFERENCES transactions(id),
  request_id TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  CHECK (from_profile_id <> to_profile_id)
);
CREATE UNIQUE INDEX transactions_active_reversal_unique
  ON transactions(reverses_transaction_id)
  WHERE reverses_transaction_id IS NOT NULL AND status IN ('pending','confirmed');
CREATE INDEX transactions_from_idx ON transactions(from_profile_id);
CREATE INDEX transactions_to_idx ON transactions(to_profile_id);
CREATE INDEX transactions_status_idx ON transactions(status);

CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  requester_profile_id TEXT NOT NULL REFERENCES profiles(id),
  from_profile_id TEXT NOT NULL REFERENCES profiles(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 140),
  status TEXT NOT NULL CHECK (status IN ('pending','accepted','declined','cancelled')),
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  CHECK (requester_profile_id <> from_profile_id)
);

CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
```

- All timestamps are ISO-8601 UTC strings from the Worker.
- Pending/resolved rows stay in D1 for audit; only `confirmed` transactions feed balances, relations and public history; `pending` only feeds Home; `declined`/`cancelled` are never returned by the API.
- Requests that are accepted create one `confirmed` transaction in the same D1 `batch()` and store `request_id`.
- Foreign keys are always enforced in D1; IDs are `crypto.randomUUID()` strings.

### Auth, sessions and moderation

- **Secrets/bindings**: Worker secret `GROUP_CODE` (recommended ≥24 random characters), D1 binding `DB`, R2 binding `AVATARS`. `.dev.vars` is gitignored; `.dev.vars.example` documents local values.
- **Tokens (A5/D5/D7)**:
  - `deviceToken` = base64url JSON payload `{ t:'d', iat, rnd }` + `HMAC-SHA256(GROUP_CODE, payload)`; issued by `POST /api/auth/unlock` when the shared code matches (constant-time compare). Stateless; rotating `GROUP_CODE` invalidates all devices.
  - `profileToken` = payload `{ t:'p', sub: profileId, pv: pinVersion, iat, rnd }` + `HMAC-SHA256(GROUP_CODE + ':profile', payload)`; issued after PIN verification (or new-profile creation). Every profile-authenticated request loads the profile from D1 and requires `removed_at IS NULL` and `pin_version === pv`.
  - Tokens are sent as `Authorization: Bearer <token>`. Only device auth is accepted on picker/profile-creation endpoints; only profile auth on member data/ledger endpoints; avatar GET accepts either. `GET /api/health` and `POST /api/auth/unlock` are public.
- **PIN security (D6/A5)**: 16-byte random salt per profile; hash = SHA-256(salt + ':' + pin) stored base64url; constant-time compare; per-profile PIN change increments `pin_version` and returns a fresh profile token. D1-backed fixed-window rate limit: unlock 10 failures / 10 min / IP; PIN verify (profile unlock and PIN change) 5 failures / 5 min / (profile + IP); over limit returns 429. Known limitation documented: PIN is a casual lock, not a banking credential.
- **Boot/session behavior (D7/A4)**: localStorage keys under `lotf.*`: language, font, server URL, device token, profile token, active profile ID, cached snapshots. On reopen with active profile token, call Home directly; on 401 clear profile token and show profile picker/PIN (using device token); if device token fails clear session and show wizard with server URL prefilled. Header avatar opens profile switcher sheet (select other active profile → PIN sheet → replace profile token; New profile reuses profile creation). Forget this device clears tokens + cache and returns to wizard (server URL prefilled, language retained); Change server clears tokens and shows server URL step.
- **Moderation (D4)**: no admin API/UI. Out-of-band runbook (`docs/runbook.md`) documents `wrangler secret put GROUP_CODE` (revokes all tokens), SQL to remove/restore a profile (`removed_at`, clear card/pin/avatar key), delete R2 avatar, reset PIN via `scripts/pin-hash.mjs` helper + D1 command, and `wrangler d1 export` backups.

### API contract

All responses JSON; errors `{ error: { code: string, message: string } }` with appropriate 4xx/5xx. CORS allows any origin with `Authorization, Content-Type, Accept` because auth is Bearer tokens, not cookies.

- `GET /api/health` → `{ ok: true }`.
- `POST /api/auth/unlock` `{ code }` → `{ deviceToken }`.
- `GET /api/profiles` (device auth) → `{ profiles: { id, displayName, hasAvatar }[] }` active only.
- `POST /api/profiles` (device auth) `{ displayName, pin, cardNumber? }` → `201 { profile, profileToken }`; 409 `NAME_TAKEN`.
- `POST /api/profiles/:id/pin` (device auth) `{ pin }` → `{ profile, profileToken }`.
- `GET /api/profiles/:id/avatar` (device or profile auth) → image bytes + content-type; 404 if none/removed.
- `GET /api/home` (profile auth) → `{ profile: { id, displayName, cardNumber, hasAvatar }, balance, pending: PendingItem[] }`.
- `GET /api/people` (profile auth) → `{ memberCount, members: { profile: ProfileRef, balance, viewerRelation: { direction, amount } | null }[] }` active profiles; self has `viewerRelation: null`.
- `GET /api/profiles/:id` (profile auth) → `{ profile: { ...ProfileRef, cardNumber, balance }, relations: Relation[], history: TransactionDTO[] }` for active profile; removed → 404.
- `GET /api/history` (profile auth) → `{ transactions: TransactionDTO[] }` all confirmed newest first, including removed label refs.
- `POST /api/transactions` (profile auth) `{ fromProfileId, toProfileId, amount, note?, reversesTransactionId? }` → `201 { transaction: TransactionDTO }` confirmed or pending per rules.
- `POST /api/transactions/:id/confirm` (profile auth; must be pending From) → `{ transaction }`; `decline` (From) / `cancel` (creator) → `{ ok: true }`; conditional updates prevent double resolution.
- `POST /api/requests` (profile auth) `{ fromProfileId, amount, note? }` → `201 { request }`; requester = active profile.
- `POST /api/requests/:id/accept` (profile auth; must be target/From) → `{ request, transaction }` atomic; `decline` (target) / `cancel` (requester) → `{ ok: true }`.
- `PATCH /api/me` (profile auth) `{ displayName?, cardNumber? }` → updated profile; 409 `NAME_TAKEN`.
- `POST /api/me/pin` (profile auth) `{ currentPin, newPin }` → `{ profileToken }`.
- `PUT /api/me/avatar` (profile auth; raw image body ≤1,000,000 bytes; content-type JPEG/PNG/WebP) → `{ hasAvatar: true, updatedAt }`; 413/415 errors.

`ProfileRef = { id, displayName: string | null, removed: boolean, hasAvatar: boolean }`. `TransactionDTO = { id, from: ProfileRef, to: ProfileRef, amount, note, createdAt, confirmedAt, reversesTransactionId, reversedByTransactionId, reversible }`. `PendingItem` is a discriminated union: `request_received`, `request_sent`, `transfer_confirm`, `transfer_sent` with amount, note, createdAt, counterparties and reversal id where applicable.

### Sync, polling and offline

- `usePollingResource(key, fetcher, profileId)` polls every 10 s only while `document.visibilityState === 'visible'`; refetches on window focus and visibilitychange; exposes `refetch()` for pull-to-refresh. Hidden tabs do not poll.
- Every successful screen response is saved to localStorage under the active profile cache; when a fetch fails or `navigator.onLine === false`, the screen renders cached data with an offline banner and write actions disabled (mockup 10). No offline write queue. Mutations show inline errors on failure and refetch on success.
- Pull-to-refresh: touch gesture on app content (`touchstart/touchmove/touchend` threshold) calls `refetch()`; also available when PWA is standalone.

### Localization, formatting and UI system

- `src/i18n/en.ts` and `fa.ts` share one typed key set; `src/i18n/dictionaries.test.ts` enforces parity. No hardcoded UI copy in components.
- Formatting helpers (`src/lib/format.ts`): `formatT(amount, lang, { sign })` outputs localized digits + ` T` (UI wraps `<bdi dir="ltr" class="num">` for RTL isolation); `formatDateTime`/`formatFeedTime` use Gregorian English formatting and Jalali (`fa-IR-u-ca-persian`) Persian formatting with Persian digits; `toLatinDigits` normalizes Persian/Arabic input digits before parsing numbers/PIN/card.
- Language step first, asked in English; after choosing, root sets `lang`/`dir` (`fa` → `rtl`) and wizard continues in that language. Settings changes language/font live and persists.
- Font setting App/System applied via `data-font` on root before first paint by an injected head script; App = JetBrains Mono + Vazirmatn (self-hosted `@fontsource-variable`), System = system UI stack per house-style reference; fixed sizes/weights/tabular numerals; Persian no tracking/uppercase.
- Design tokens/styles (OLED only, glass always on): page `#000`, glass panel/sheet `.14`, sub `.10`, menu `.68`, chrome fill `rgba(22,25,32,.40)` with `18px` blur + `saturate(160%)`, chrome sheen/edge/border tokens, panel/sub sheen/edge/lift tokens from approved mockups; `primary #7daeec`, `on-primary #00284a`, `primary-surface #0a1019`, `primary-line #25384f`, `profit #6dd58c`, `loss #ffb4ab`, `warning #ffdf9e`, text/outline neutral tokens. `prefers-reduced-transparency` falls back to opaque rung surfaces; `prefers-reduced-motion` freezes transitions/backdrop. Focus visible 2px primary ring offset 2px; touch targets ≥48 px; sheet radius 16px with handle, scrim and Close action.
- Components: Button (primary/tonal/text/text-loss), Chip, FeedCard, Sheet (role dialog, focus trap, Escape, scrim, header Close), custom portal-rendered `SelectField` combobox/listbox with Arrow/Home/End/Enter/Escape/Tab and solid primary selected option + check, `PinPad`, `ProfileAvatar` (authenticated fetch → object URL cache with initial fallback), `BottomPill`, `AppHeader`, `ConfirmSheet`, `EmptyState`, field/input/helper/error primitives.
- Router: `/home`, `/people`, `/people/:id`, `/history`, `/settings` inside app shell; unauthenticated states render wizard or profile picker/PIN; sheets are rendered as overlays from screen actions.

### Packaging, self-hosting, CI

- `package.json` scripts: `dev` (Vite host 0.0.0.0 port 7414 strict), `dev:worker` (`wrangler dev --port 7415 --ip 127.0.0.1`), `build`, `preview`, `typecheck`, `lint`, `format`, `format:check`, `test`, `test:unit`, `test:worker`, `test:e2e`, `icons`, `icons:native`, `tauri`, `android:apk`, `android:apk:debug`, `db:migrate:local`, `db:migrate:remote`, `worker:deploy`.
- Vite config: React + Tailwind v4 + `vite-plugin-pwa` (`registerType: 'autoUpdate'`, manifest name `Lotf`, short_name `Lotf`, theme/background `#000000`, display `standalone`, icons 192/512/maskable-512/apple-touch from `public/icons/`); base from `VITE_BASE ?? '/'`; dev proxy `/api` → `http://127.0.0.1:7415`; app-init script injection.
- `scripts/generate-icons.mjs` renders `public/logo.svg` via Playwright Chromium to `public/icons/icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png`; placeholder monogram `L`/`ل` (A7).
- Tauri v2 config: `productName: "Lotf"`, identifier `dev.benyamin.lotf`, version from `package.json`, Android generated project committed under `src-tauri/gen/android/`, status/navigation bar dark tokens; release APK script and `scripts/android-signing.sh` (keystore default `~/lotf-signing/lotf-release.keystore`, alias `lotf`, GitHub secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`); `scripts/collect-artifacts.mjs` copies the APK to `release/Lotf-v<version>-android-universal.apk`.
- Workflows:
  - `ci.yml`: push branches + PR + workflow_call; format check, lint, typecheck, tests, build on Node 22.
  - `pages.yml`: `workflow_dispatch` + push tags `v*`; runs checks, builds with `VITE_BASE=/${{ github.event.repository.name }}/`, uploads `dist`, deploys GitHub Pages.
  - `worker.yml`: `workflow_dispatch` + push tags `v*`; applies D1 migrations remote then `wrangler deploy`; secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
  - `release.yml`: `workflow_dispatch` + push tags `v*`; preflight verifies tag `v<package.json version>`; checks; Android job builds signed APK (signed config when signing env present, debug fallback locally), collects versioned artifact, attaches/creates GitHub Release on tag.
- Self-host steps in README: fork/clone → `npm install`; Cloudflare `wrangler login`, `wrangler d1 create lotf-db` (paste database id), `wrangler r2 bucket create lotf-avatars`, `wrangler secret put GROUP_CODE`, `wrangler d1 migrations apply lotf-db --remote`, `wrangler deploy`; set GitHub secrets; enable Pages GitHub Actions; trigger Pages/Worker workflows (or deploy locally); share Pages URL, Worker URL and group code. Forks use their own repository name dynamically in Pages base.
- Versioning: start `0.1.0`; release tags `vX.Y.Z`; package.json, Tauri config version, and APK filename must agree per global release rule.

### Observability and security notes

- Workers observability logs enabled in `wrangler.jsonc`; use `wrangler tail` during operations. No third-party analytics.
- Public PWA bundle contains no secrets; server URL/code entered at runtime; `Authorization` Bearer tokens in localStorage (XSS mitigated by React text rendering; no `dangerouslySetInnerHTML`); notes/names rendered as text; avatar bytes validated by content type and size before R2 write.
- All ledger writes validate active profiles, ownership rules and status transitions server-side; D1 `batch()` for atomic accept/confirm writes; unique partial index enforces one active reversal; conditional `UPDATE ... WHERE status='pending'` prevents double resolution.
- Cloudflare Free plan constraints: Workers 100k requests/day, 10 ms CPU/invocation; D1 daily reads/writes; R2 10 GB/1M Class A/10M Class B per month. Friend-group scale with visible-tab-only polling fits; monitor usage in Cloudflare dashboard.
- Known limits documented in README/runbook: trust-based (no banking verification), shared code can be reshared, weak PIN protects casual access only, no self-service PIN recovery, history is append-only (reversals only), no push notifications.

## Risks + rollback

- **Free-tier/account limits** — 100k Worker requests/day and D1 daily read/write caps; polling only visible + 10 s interval + focus/pull; if exceeded, upgrade Cloudflare plan or reduce polling; D1 data is exportable.
- **Leaked group code** — anyone with code can unlock; mitigation: rotate `GROUP_CODE` (invalidates all device/profile tokens), remove offending profiles out-of-band, clear cards/avatars. Documented in runbook.
- **Weak PIN** — 4–6 digits can be brute-forced offline if D1 leaks; salted SHA-256 + rate limits protect online attempts; accepted for trust-based friend use; no sensitive banking credentials in app.
- **Bad/irreversible entries** — confirmed entries are immutable; corrections are full linked reversals (one per original); mistakes remain visible by design; D1 backups before migrations.
- **Android signing key loss** — keep keystore/password backed up; losing it requires users to uninstall/reinstall; debug fallback only for local builds.
- **PWA/iOS quirks** — installable via Add to Home Screen; hidden tabs pause polling; offline is read-only cached snapshot; no push notifications.
- **Cloudflare deploy/config drift** — `wrangler.jsonc` database_id/bucket names documented; rollback Worker with `wrangler rollback`, Pages to previous release tag, D1 migrations forward-only with export backups.
- **Rollback plan** — git revert/previous tag redeploy for PWA/Worker; D1 export restore for data; code rotation for auth revocation; Android previous signed APK remains installable over older release.

## Dependencies / ordering

- External: Cloudflare account (free plan) for deploy; GitHub public repo + Actions + Pages (free); Android release keystore/secrets; Node 22.12+; Playwright Chromium for icons/E2E. None are created/mutated without explicit approval.
- Internal ordering: workspace scaffold → shared ledger/validation → Worker schema/config → Worker auth → Worker API (profiles/avatars, ledger/transfers, requests/reversals) → frontend i18n/format/app-init → UI kit/shell/PWA → onboarding/session → Home/sheets/sync/offline → People/Profile/History screens → Settings/edit/PIN → E2E + axe → Android wrapper/signing/release workflow → CI/Pages/Worker workflows → docs/runbook/final verification.
- Local dev ports: web 7414, local Worker 7415; dashboard has `lotf: 7414`; add `lotf-api: 7415` with Worker scaffold.

## Approved mockups

- `docs/mockups/decisions.md` approved 2026-12-16; 21 screens in `docs/mockups/shots/` and `docs/mockups/mockups.html`.
- Style: phone-only 390×844, OLED, glass always on, blue accent, hybrid App/System font setting, one-word relation tags, more glassy top bar/pill, optional reversal note.

## Open questions

None.
