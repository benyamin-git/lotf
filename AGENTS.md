# Lotf — Agent Notes

Trust-based IOU ledger for a small friend group: installable PWA (`src/`) + Android Tauri v2 wrapper (`src-tauri/`) backed by a Cloudflare Worker (`worker/`) with D1 + R2. Public MIT repo `benyamin-git/lotf`; version starts at `0.1.0`, tags are `vX.Y.Z`.

## Design record

Approved mockups (2026-12-16): `docs/mockups/mockups.html`, shots in `docs/mockups/shots/`, decisions in `docs/mockups/decisions.md`.

- Hybrid house style: Focused palette (OLED black only, blue accent `--primary #7daeec`) with Full's App/System font setting; glass is on by default with the glass skill's **Glass effects** toggle in Settings → Appearance (no theme or accent controls).
- Glass recipe copied from ClyTrade v0.13.3: OLED quiet-field backdrop (cool pool `.09/.032`, circular vignette, static grain), 22 pinned glass/backdrop tokens, one 9px/115% blur tier; floating `glass-panel glass-chrome` top bar stack (shared fill, one lift, no last-bar border in glass-on) and chrome-material floating bottom pill; `glass-panel` cards/sheets, `glass-menu` menus/select popovers, `glass-sub` rows/groups/feed cards, `glass-tint`/`glass-field`/`glass-track` controls with `control-outline`; complete off/fallback/reduced-transparency/forced-colors contract (off restores opaque rungs and maps control borders to the theme outline). Hero balance panels use the opaque `primary-surface` accent feature panel with `primary-line`; negative balances use loss color plus explicit text.
- `Glass effects` persists pre-paint under `lotf.glass` (`on`/`off`, default/unknown `on`); off hides the backdrop, removes blur/sheen/lift, maps panels/sheets/menus/fields to opaque rungs, and restores the chrome hairline.
- Floating bottom pill: Home / People / History / Settings. Profile detail keeps the pill with People active.
- Font: App font = JetBrains Mono + Vazirmatn (`@fontsource-variable`), default; System font is a Settings option persisted on `<html data-font>` before first paint.
- English LTR (Latin digits, Gregorian dates) + Persian RTL (Vazirmatn, Persian digits, Jalali dates). Language is wizard step 1, asked in English with English / فارسی cards only.
- Relative balance tags are one word relative to the profile owner: `Owes` / `بدهی`, `Owed` / `طلب`, `Settled` / `تسویه`; People rows are relative to the viewer.
- Ledger direction is debtor → creditor (`from` decreases, `to` increases); integer `T` only (1 T = 1,000 toman).
- Profile photos are downscaled to ≤256 px WebP in the browser and uploaded as small retried base64 chunks (`POST /api/me/avatar/chunk` + `/api/me/avatar/complete`; shared constants in `shared/avatar.ts`); small images use `POST /api/me/avatar`. Storage uses R2 `lotf-avatars` when the `AVATARS` binding is configured; without R2 they fall back to the D1 `avatars` table (`0002_avatars.sql`), with staged upload rows in `avatar_chunks` (`0003_avatar_chunks.sql`).
- Reversals are full opposite-direction entries with an optional note; one active/confirmed reversal per original; reversal entries cannot be reversed; declined/cancelled items disappear from the app while D1 audit rows stay.
- Brand mark is two stacked opposite white arrows (⇄) on pure black (`#000` / `#fff`), source `public/logo.svg`; rendered in the app header as the white arrow mark, not the old placeholder "L" tile.
- Android wrapper is `dev.benyamin.lotf` with a dark edge-to-edge Material3 theme, black adaptive icon background, and the ClyTrade-style release keystore/signing flow.
- Glass: on — app-wide quiet-field backdrop (one centered cool pool, a circular vignette, a static grain tile); floating `glass-chrome` top bar stack (shared smoked fill and blur, one 1px divider rule with no last-bar border in glass-on, one shared lift) and chrome-material floating bottom pill; `glass-panel` on page cards, summary panels, sheets and drawer; `glass-menu` on menus and select popovers; `glass-sub` on feed cards, rows and grouped panels; `glass-tint` / `glass-field` / `glass-track` on chips, tonal buttons, badges, inputs and segmented tracks (`control-outline` for control borders); recipe `glass` copied from ClyTrade v0.13.3; Settings → Appearance Glass effects toggle, default on, persisted pre-paint; approved 2026-12-18
- Departures: Ban 2 (glass surfaces) — approved; Focused OLED/blue palette plus Full's App/System font setting (hybrid); phone-only 390px shell; floating bottom pill nav instead of top section tabs/drawer; opaque `primary-surface` accent-feature hero panels for the primary object on Home/Profile; the 2026-12-16 mockup decisions for always-on glass with no toggle, 18px/40% chrome, and glass hero panels are superseded by the 2026-12-18 UI pass.

## Commands and ports

- Web dev server: `npm run dev` → `http://0.0.0.0:7414` (dashboard bookmark `lotf: 7414` in `/srv/stacks/dashboard/html/config.yaml`).
- Local Worker: `npm run dev:worker` → `http://127.0.0.1:7415` (loopback-only API, tracked in `/srv/stacks/ports.yaml`, not a dashboard bookmark; Vite proxies `/api`). Use `http://127.0.0.1:7414` as the wizard server URL during local dev.
- Checks: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`.
- Local D1: `npm run db:migrate:local`; local Worker tests use `npm run test:worker` (Cloudflare `@cloudflare/vitest-plugin` with an isolated D1 state).
- Icons: `npm run icons` (PWA icons from `public/logo.svg` plus the safe-zone `scripts/icon-foreground.png` for Android); `npm run icons:native` (`tauri icon` via `scripts/icon-manifest.json`, updating `src-tauri/icons/` and the Android mipmaps in `src-tauri/gen/android/app/src/main/res`). Mirror the Android set into `src-tauri/icons/android` after regenerating.
- Android builds are offloaded to GitHub Actions; do not run Gradle/APK builds locally. `npm run tauri info` is the local Tauri check.
- UI screenshot harness: `node scripts/ui-screenshots.mjs [outDir]` (Playwright; starts/stops isolated Worker `:7415` + Vite `:7414`, captures 36 review shots; default output `docs/ui-review/` is git-ignored; `docs/screenshots/` holds the README set).
- Never deploy, push, create a release, or mutate GitHub/Cloudflare secrets without the owner's explicit approval for that action.

## Conventions

- UI copy lives in `src/i18n/en.ts` and `src/i18n/fa.ts` with identical keys; no hardcoded copy in components. Keep new keys in both dictionaries (parity is tested).
- Design tokens live in `src/styles/tokens.css` (semantic roles only); components use tokens/utilities, not raw hex.
- Shared ledger math/validation is in `shared/`; it is imported by both the Worker and the client. Validation at the API boundary uses `shared/schemas.ts`.
- Every downloadable release artifact carries the exact release tag version in its filename (e.g. `Lotf-v0.2.0-android-universal.apk`); `scripts/collect-artifacts.mjs` refuses a mismatched tag.
- Release workflow drafts publish as normal GitHub releases (`prerelease: false`), including `v0.x` tags; publishing remains an owner-approved manual step.
- Moderation is out-of-band: see `docs/runbook.md` (code rotation, remove/restore profile, clear card/avatar, PIN reset via `scripts/pin-hash.mjs`, backups, rollback).
- Local dev secrets live in git-ignored `.dev.vars`; never commit `.dev.vars`, keystores, or tokens.
- Update `.ai-state` to a one-line status before finishing work.
