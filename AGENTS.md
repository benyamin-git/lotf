# Lotf — Agent Notes

Trust-based IOU ledger for a small friend group: installable PWA (`src/`) + Android Tauri v2 wrapper (`src-tauri/`) backed by a Cloudflare Worker (`worker/`) with D1 + R2.

## Design record

Approved mockups (2026-12-16): `docs/mockups/mockups.html`, shots in `docs/mockups/shots/`, decisions in `docs/mockups/decisions.md`. Spec: `docs/superpowers/specs/2026-12-16-lotf-design.md`.

- Hybrid house style: OLED black only, blue accent (`--primary #7daeec`), glass always on with no Settings toggle.
- Top bar and floating bottom pill use glassy chrome (~40% dark fill, 18px blur, saturate 160%, sheen + inset edge). Hero balance panels are `glass-panel` with `primary-line`.
- Floating bottom pill: Home / People / History / Settings. Profile detail keeps the pill with People active.
- Font: App font = JetBrains Mono + Vazirmatn (`@fontsource-variable`), default; System font is a Settings option persisted on `<html data-font>`.
- English LTR (Latin digits, Gregorian dates) + Persian RTL (Vazirmatn, Persian digits, Jalali dates). Language is wizard step 1, asked in English with English / فارسی cards only.
- Relative balance tags are one word relative to the profile owner: `Owes` / `بدهی`, `Owed` / `طلب`, `Settled` / `تسویه`; People rows are relative to the viewer.
- Ledger direction is debtor → creditor (`from` decreases, `to` increases); integer `T` only (1 T = 1,000 toman).
- Brand mark is the `L` / `ل` monogram tile placeholder.

## Commands and ports

- Web dev server: `npm run dev` → `http://0.0.0.0:7414` (registered as `lotf: 7414` in `/srv/stacks/dashboard/html/config.yaml`).
- Local Worker: `npm run dev:worker` → `http://127.0.0.1:7415` (registered as `lotf-api: 7415`; Vite proxies `/api`).
- Checks: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`.
- Local D1: `npm run db:migrate:local`. Worker tests use `npm run test:worker`.
- Android builds are offloaded to GitHub Actions; do not run Gradle/APK builds locally.
- Never deploy, push, create a release, or mutate secrets without the owner's explicit approval for that action.

## Conventions

- UI copy lives in `src/i18n/en.ts` and `src/i18n/fa.ts` with identical keys; no hardcoded copy in components.
- Design tokens live in `src/styles/tokens.css` (semantic roles only); components use tokens/utilities, not raw hex.
- Generated icons: `npm run icons` (from `public/logo.svg`); native icons: `npm run icons:native`.
- Every downloadable release artifact carries the exact release tag version in its filename (e.g. `Lotf-v0.1.0-android-universal.apk`).
- Moderation is out-of-band: see `docs/runbook.md`.
- Shared ledger math/validation is in `shared/`; it is imported by both the Worker and the client.
