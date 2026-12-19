# Lotf

**Lotf** (لطف) is a trust-based IOU ledger for a small friend group. Record who paid for whom in whole **T** units (1 T = 1,000 toman), see every balance and transaction, and keep the record straight with linked full reversals instead of settlement flows.

It ships as an installable PWA and a signed Android APK, backed by a free Cloudflare Worker + D1 + R2 deployment that each friend group can host for itself. The app is phone-only, OLED-dark, blue-accented, glass-surfaced by default with a Settings → Appearance Glass effects toggle, and fully bilingual (English + Persian RTL with Persian digits and Jalali dates).

## Features

- **One group ledger per deployment**: friends unlock a deployment once with a shared group code, then create profiles protected by a 4–6 digit PIN.
- **Integer T ledger**: debtor → creditor entries; balances are always whole T, negative means you owe, positive means you are owed.
- **Balances and relations**: overall balance per profile plus one-word pairwise tags (`Owes` / `بدهی`, `Owed` / `طلب`, `Settled` / `تسویه`) relative to the profile owner or viewer.
- **Transfers, requests and confirmations**: transfers from your own profile are immediate; third-party proposals wait for the sending profile to confirm or decline; requests are accepted or declined by the target; pending items are private to involved parties and disappear from the app when declined or cancelled.
- **Linked reversals**: full opposite-direction entries with an optional note; one active/confirmed reversal per original, reversal entries cannot be reversed, and a declined/cancelled reversal reopens the original.
- **Profiles**: unique display name, optional bank card (16 digits, visible to members with copy), optional avatar downscaled in the browser to ≤256 px and stored in R2 when configured or in D1 otherwise.
- **History feed**: all confirmed transactions with notes, times and linked reversal chips; transaction detail opens in a bottom sheet.
- **English + Persian from day 1**: language is asked first in the onboarding wizard, Persian uses Vazirmatn, RTL, Persian digits and Jalali dates; App font (JetBrains Mono + Vazirmatn) or System font is persisted before first paint.
- **Freshness and offline reading**: polls every 10 seconds only while the tab is visible, refetches on focus and pull-to-refresh, and falls back to cached read-only last-seen data with an offline banner.
- **Out-of-band moderation**: no admin UI in the app; the owner moderates their deployment from their machine with the documented commands in [`docs/runbook.md`](docs/runbook.md).

## Screenshots

### Phone (PWA and Android)

Current app screenshots (390 × 844, dark OLED theme, sample data) live in [`docs/screenshots/`](docs/screenshots/):

| Home                                                                                                                                        | People                                                                                                                      | Profile                                                                                                                          | History                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| <img src="docs/screenshots/08-home.png" alt="Home screen in dark glass theme showing Sara's balance and pending confirmations" width="220"> | <img src="docs/screenshots/11-people.png" alt="People screen listing Kian and Nima with relative balance tags" width="220"> | <img src="docs/screenshots/12-profile-nima.png" alt="Profile screen for Nima showing balance and relative balances" width="220"> | <img src="docs/screenshots/14-history.png" alt="History feed of confirmed and reversed transactions with routes, amounts and times" width="220"> |

| Language step                                                                                                          | Onboarding PIN                                                                                          | Reversal sheet (Persian)                                                                                                                                                  | Settings                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <img src="docs/screenshots/01-language.png" alt="Onboarding language step with English and Persian cards" width="220"> | <img src="docs/screenshots/05-pin.png" alt="Onboarding PIN keypad step for Sara's profile" width="220"> | <img src="docs/screenshots/16-reverse-sheet-fa.png" alt="Persian right-to-left reverse-transaction sheet with original transaction details and reason field" width="220"> | <img src="docs/screenshots/20-settings.png" alt="Settings screen with profile, appearance controls including the Glass effects toggle, and security options" width="220"> |

## Install

Once a deployment is published:

- **PWA**: open the GitHub Pages URL (for example `https://<owner>.github.io/lotf/`) and use **Add to Home Screen** / **Install app**.
- **Android APK**: download `Lotf-v<version>-android-universal.apk` from the repository's Releases (for example `Lotf-v0.2.0-android-universal.apk`) and install it.

First launch asks for language, then the server URL and group code your group shares, then your profile (or a new one) and its PIN. The app has no baked-in server URL, so the same PWA/APK build works with any deployment. After onboarding, the active profile is remembered on the device; the PIN is only needed to switch profiles or after **Forget this device** / **Change server**.

## Local development

Requirements: Node **22.12+**, npm, and (for icons/E2E) Playwright Chromium. Cloudflare Wrangler is installed as a dev dependency.

```bash
npm install
cp .dev.vars.example .dev.vars   # then set a local GROUP_CODE
npm run db:migrate:local         # create local D1 tables
npm run dev:worker               # Worker on http://127.0.0.1:7415
npm run dev                      # PWA on http://0.0.0.0:7414 (Vite proxies /api -> 7415)
```

Open `http://127.0.0.1:7414` on a phone-sized viewport, use `http://127.0.0.1:7414` as the server URL (or `http://localhost:7414`), and enter the `GROUP_CODE` from `.dev.vars`. The web dev server is registered in the home dashboard config as `lotf: 7414`; the loopback-only Worker port `7415` is tracked in `/srv/stacks/ports.yaml`, not the dashboard bookmark list.

### Checks and tests

```bash
npm run format:check
npm run lint
npm run typecheck
npm test              # shared/client unit tests + Worker/D1 integration tests
npm run build
npm run test:e2e      # Playwright smoke flows + axe checks (starts isolated local Worker/Vite)
```

- Shared ledger math, validation and zod schemas: `shared/`.
- Worker routes, D1 schema and integration tests: `worker/` (`worker/migrations/0001_init.sql`).
- Frontend: `src/` (React 19, Vite, Tailwind v4 utilities plus the glass design system in `src/styles/`).
- Playwright E2E uses an isolated `.wrangler/e2e-state` directory and `GROUP_CODE=e2e-group-code`; see `scripts/e2e-server.sh`.
- Regenerating icons: `npm run icons` (from `public/logo.svg`) and `npm run icons:native` (Tauri icon set).

## Self-hosting

Each deployment is one group ledger. A fork or copy of this repository is enough; all workflows use free public-repo GitHub Actions minutes and Cloudflare's free plan.

### 1. Cloudflare Worker, D1 and R2

All of these commands mutate your Cloudflare account. Run them yourself when you are ready:

```bash
npx wrangler login
npx wrangler d1 create lotf-db
npx wrangler r2 bucket create lotf-avatars
npx wrangler secret put GROUP_CODE    # use at least 24 random characters
```

1. Paste the `database_id` printed by `wrangler d1 create lotf-db` into `wrangler.jsonc` (replace the `00000000-0000-0000-0000-000000000000` placeholder).
2. Apply the schema: `npx wrangler d1 migrations apply lotf-db --remote`.
3. Deploy the Worker: `npx wrangler deploy` (or let the Worker workflow do it after secrets are set). Note the Worker URL (for example `https://lotf-api.<subdomain>.workers.dev`).

`GROUP_CODE` is the single shared secret; rotating it with `wrangler secret put GROUP_CODE` invalidates every device and profile token immediately.

If R2 is not available on your Cloudflare account, you can deploy without the `r2_buckets` binding: profile photos then fall back to the D1 `avatars` table (applied by migration `0002_avatars.sql`) and chunked uploads stage in `avatar_chunks` (`0003_avatar_chunks.sql`); everything else works the same. When R2 is configured, photos are stored under `avatars/<profileId>` in `lotf-avatars` and the D1 fallback row is cleared.

### 2. GitHub Pages (PWA)

1. Push the repository to GitHub as a public repo (the default Pages workflow computes the base path from the repository name, so forks work without edits).
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Run the **Pages** workflow (manually or by pushing a release tag with a green CI run). It checks, builds with `VITE_BASE=/<repo>/`, and deploys `dist/`.

### 3. GitHub Actions secrets and Android signing

For the **Worker** workflow (tag pushes `v*` or manual dispatch), add repository secrets:

- `CLOUDFLARE_API_TOKEN` (Workers + D1 + R2 edit permissions for the account)
- `CLOUDFLARE_ACCOUNT_ID`

For **Release** (signed Android APK), create the release keystore and set the four signing secrets from the owner's machine:

```bash
./scripts/android-signing.sh --setup   # creates ~/lotf-signing/lotf-release.keystore and sets GitHub secrets
```

This sets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` after confirmation and without echoing the password. Back up the keystore and password offline: losing them means installed apps can no longer be updated and will need uninstall/reinstall.

### 4. Releasing

Version starts at `0.1.0`; tags use `vX.Y.Z`. Keep `package.json`, the tag, and the APK filename in agreement:

```bash
# after bumping package.json version
git tag v0.2.0
git push origin v0.2.0
```

- **CI** checks format, lint, typecheck, unit + Worker tests, and the production build on every branch push and PR.
- **Pages** deploys the PWA for the repository name base path.
- **Worker** applies D1 migrations remotely and deploys the Worker.
- **Release** verifies the tag matches `package.json`, builds the signed APK, collects it as `Lotf-v<version>-android-universal.apk`, and creates a draft GitHub Release with that versioned artifact for review. Published releases are normal releases (`prerelease: false`), including `v0.x` tags.

Every downloadable artifact published by the workflows carries the exact release version in its filename.

### Using the deployment

Share the Pages URL (or APK), the Worker URL, and the group code with your friends. On each device: open the app → choose language → enter the Worker URL and group code once → pick/create a profile → set a PIN. Server URLs must use HTTPS (HTTP is accepted only for `localhost` / `127.0.0.1` during local development).

## Moderation and operations

There is deliberately no in-app admin role. Moderation is out-of-band from the owner's machine; see [`docs/runbook.md`](docs/runbook.md) for inspecting the database, rotating the group code, removing/restoring profiles while keeping history under a neutral "Removed member" label, clearing cards/avatars, resetting PINs with `scripts/pin-hash.mjs`, clearing rate limits, backups, and rollback. Commands marked `--remote` change production data and need explicit owner approval.

## Security and known limits

- **Trust-based, not banking verification**: Lotf is an IOU record for friends. Balances are not verified payments.
- **Shared group code**: anyone with the code can unlock the server; the code can be reshared. Rotating `GROUP_CODE` revokes all tokens.
- **Casual PIN lock**: PINs are 4–6 digits and hashed with salted SHA-256 plus D1-backed rate limits (10 unlock failures / 10 min / IP; 5 PIN failures / 5 min / profile + IP). This deters casual access but a weak PIN can be brute-forced if the database leaks; there is no self-service PIN recovery.
- **Append-only history**: confirmed transactions cannot be edited or deleted. Corrections are full linked reversals (one active/confirmed reversal per original; reversal entries cannot be reversed). Declined/cancelled items disappear from the app while internal audit rows stay in D1.
- **Removed profiles**: hidden from the picker and People, no longer usable; history keeps their transactions under a neutral localized "Removed member" label and balances are unchanged. The runbook clears card/avatar data when removing.
- **Tokens in localStorage**: device/profile tokens are Bearer tokens in `localStorage`; notes and names are rendered as text (no `dangerouslySetInnerHTML`). Avatars are only served through authenticated Worker endpoints.
- **No push notifications**: notifications are in-app (Home pending section); no web push in v1.
- **Cloudflare Free plan limits**: Worker requests (100k/day), D1 daily reads/writes and R2 storage/operations are finite. Polling pauses while the tab is hidden; if a group outgrows the free tier, upgrade Cloudflare or reduce polling.
- **Public bundle holds no secrets**: the client is generic; the server URL and group code are entered on first launch.

## Tech stack

React 19 · Vite · TypeScript · Tailwind CSS v4 · React Router · zod · lucide-react · vite-plugin-pwa · Hono (Cloudflare Worker) · D1 + R2 · Tauri v2 (Android) · Vitest + Testing Library · Playwright + axe.

## License

[MIT](LICENSE) © 2026 benyamin-git
