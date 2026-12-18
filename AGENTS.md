# Lotf — Agent Notes

Trust-based IOU ledger for a small friend group: installable PWA (`src/`) + Android Tauri v2 wrapper (`src-tauri/`) backed by a Cloudflare Worker (`worker/`) with D1 + R2. Public MIT repo `benyamin-git/lotf`; version starts at `0.1.0`, tags are `vX.Y.Z`.

## Design record

Approved mockups (2026-12-16): `docs/mockups/mockups.html`, shots in `docs/mockups/shots/`, decisions in `docs/mockups/decisions.md`.

- Hybrid house style: OLED black only, blue accent (`--primary #7daeec`), glass always on with no Settings theme/accent/glass toggle.
- Top bar and floating bottom pill use glassy chrome (~40% dark fill, 18px blur, saturate 160%, sheen + inset edge). Hero balance panels are `glass-panel` with `primary-line`.
- Floating bottom pill: Home / People / History / Settings. Profile detail keeps the pill with People active.
- Font: App font = JetBrains Mono + Vazirmatn (`@fontsource-variable`), default; System font is a Settings option persisted on `<html data-font>` before first paint.
- English LTR (Latin digits, Gregorian dates) + Persian RTL (Vazirmatn, Persian digits, Jalali dates). Language is wizard step 1, asked in English with English / فارسی cards only.
- Relative balance tags are one word relative to the profile owner: `Owes` / `بدهی`, `Owed` / `طلب`, `Settled` / `تسویه`; People rows are relative to the viewer.
- Ledger direction is debtor → creditor (`from` decreases, `to` increases); integer `T` only (1 T = 1,000 toman).
- Profile photos are downscaled to ≤256 px WebP in the browser and uploaded as small retried base64 chunks (`POST /api/me/avatar/chunk` + `/api/me/avatar/complete`; shared constants in `shared/avatar.ts`); small images use `POST /api/me/avatar`. Storage uses R2 `lotf-avatars` when the `AVATARS` binding is configured; without R2 they fall back to the D1 `avatars` table (`0002_avatars.sql`), with staged upload rows in `avatar_chunks` (`0003_avatar_chunks.sql`).
- Reversals are full opposite-direction entries with an optional note; one active/confirmed reversal per original; reversal entries cannot be reversed; declined/cancelled items disappear from the app while D1 audit rows stay.
- Brand mark is two stacked opposite white arrows (⇄) on pure black (`#000` / `#fff`), source `public/logo.svg`.
- Android wrapper is `dev.benyamin.lotf` with a dark edge-to-edge Material3 theme, black adaptive icon background, and the ClyTrade-style release keystore/signing flow.

## Commands and ports

- Web dev server: `npm run dev` → `http://0.0.0.0:7414` (registered as `lotf: 7414` in `/srv/stacks/dashboard/html/config.yaml`).
- Local Worker: `npm run dev:worker` → `http://127.0.0.1:7415` (registered as `lotf-api: 7415`; Vite proxies `/api`). Use `http://127.0.0.1:7414` as the wizard server URL during local dev.
- Checks: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`.
- Local D1: `npm run db:migrate:local`; local Worker tests use `npm run test:worker` (Cloudflare `@cloudflare/vitest-plugin` with an isolated D1 state).
- Icons: `npm run icons` (PWA icons from `public/logo.svg` plus the safe-zone `scripts/icon-foreground.png` for Android); `npm run icons:native` (`tauri icon` via `scripts/icon-manifest.json`, updating `src-tauri/icons/` and the Android mipmaps in `src-tauri/gen/android/app/src/main/res`). Mirror the Android set into `src-tauri/icons/android` after regenerating.
- Android builds are offloaded to GitHub Actions; do not run Gradle/APK builds locally. `npm run tauri info` is the local Tauri check.
- Never deploy, push, create a release, or mutate GitHub/Cloudflare secrets without the owner's explicit approval for that action.

## Conventions

- UI copy lives in `src/i18n/en.ts` and `src/i18n/fa.ts` with identical keys; no hardcoded copy in components. Keep new keys in both dictionaries (parity is tested).
- Design tokens live in `src/styles/tokens.css` (semantic roles only); components use tokens/utilities, not raw hex.
- Shared ledger math/validation is in `shared/`; it is imported by both the Worker and the client. Validation at the API boundary uses `shared/schemas.ts`.
- Every downloadable release artifact carries the exact release tag version in its filename (e.g. `Lotf-v0.1.0-android-universal.apk`); `scripts/collect-artifacts.mjs` refuses a mismatched tag.
- Moderation is out-of-band: see `docs/runbook.md` (code rotation, remove/restore profile, clear card/avatar, PIN reset via `scripts/pin-hash.mjs`, backups, rollback).
- Local dev secrets live in git-ignored `.dev.vars`; never commit `.dev.vars`, keystores, or tokens.
- Update `.ai-state` to a one-line status before finishing work.
