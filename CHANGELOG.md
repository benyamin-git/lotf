# Changelog

All notable changes to Lotf are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-18

### Added

- Settings → Appearance **Glass effects** toggle (default on), persisted before
  first paint under `lotf.glass`; turning it off restores flat opaque OLED
  surfaces, hairline chrome borders, and control outlines.
- Full fallback contract for glass surfaces: opaque off state, blur-unsupported
  and reduced-transparency handling, and forced-colors support.
- Token/contrast, CSS contract, bidi, toggle and People/Profile tests, plus a
  repeatable Playwright screenshot harness (`scripts/ui-screenshots.mjs`).

### Changed

- UI overhaul to ClyTrade v0.13.3 glass parity: 22 pinned OLED glass/backdrop
  tokens, cool quiet-field pool with circular vignette and static grain, one
  9px/115% blur tier, shared-lift chrome top-bar stack, chrome-material floating
  bottom pill, and `glass-panel` / `glass-menu` / `glass-sub` / `glass-tint` /
  `glass-field` / `glass-track` tiers with `control-outline` borders.
- Hero balance panels now use the opaque `primary-surface` accent feature panel
  with explicit primary/loss values; the header renders the white ⇄ brand mark.
- Refined selection cards, sheets (20/600 titles, uniform 0.92 scrim, unified
  neutral callouts, primary-text Close), focus ring, field/button/chip states,
  feed-card cadence, settings font specimen cards, onboarding step context, and
  compact keypad geometry.
- Improved English/Persian copy and RTL layout: bidi-isolated numerals, inline-
  start block amount alignment, consistent self-label (`Name (you)`), People
  count subtitle matching the listed rows, and unified helper punctuation.
- Home attention cards use a compact meta row for outgoing cancellations with
  improved clearance above the floating bottom pill.

### Fixed

- Collapsed Profile hero panel and broken PIN keypad geometry.
- Duplicate `Reversed` chip on reversed history entries.
- Selected combobox option avatar contrast and stale self-label wording.
- Profile relative-balance amount colors now match People tone coloring.
- Home third card title wrapping and empty action footer.

## [0.1.1] - 2026-12-18

### Changed

- Redesigned the app icon as two stacked opposite white arrows (⇄) on pure
  black, replacing the placeholder L tile; regenerated the PWA, Tauri
  desktop/iOS and Android adaptive icons with a transparent safe-zone Android
  foreground.

## [0.1.0] - 2026-12-17

### Added

- Trust-based group IOU ledger in integer T units (1 T = 1,000 toman) with
  confirmed balances, pairwise relative-balance tags (`Owes` / `Owed` /
  `Settled`), and full linked reversals with optional notes.
- Immediate own-profile transfers, third-party transfer proposals awaiting
  confirmation, requests with accept/decline, cancel flows, and private pending
  inboxes that disappear when declined or cancelled.
- Profiles with unique display names, optional 16-digit bank cards with copy,
  optional browser-downscaled avatars (≤256 px) stored in R2 when configured or
  in D1 otherwise, and 4–6 digit PINs with rate limiting.
- English and Persian (RTL, Vazirmatn, Persian digits, Jalali dates) UI with
  the glass OLED design, floating bottom pill navigation, App/System font
  setting applied before first paint, and offline cached read-only fallback.
- Installable PWA (GitHub Pages workflow with dynamic repository base path) and
  Tauri v2 Android wrapper built and signed through GitHub Actions.
- Cloudflare Worker + D1 + optional R2 API with D1 migrations (including the D1
  `avatars` fallback and `avatar_chunks` upload staging table), HMAC-signed
  device and profile tokens, salted SHA-256 PIN hashing, and out-of-band
  moderation runbook (`docs/runbook.md`) plus `scripts/pin-hash.mjs` helper.
- Unit, Worker/D1 integration, Playwright smoke and axe accessibility tests,
  CI workflow, and signed Android release workflow producing
  `Lotf-v<version>-android-universal.apk`.

### Fixed

- Profile photo uploads send small base64 chunks with automatic retries, so
  avatars complete over mobile networks where a single larger POST stalled; the
  Android APK and PWA share the same chunked upload flow.

[Unreleased]: https://github.com/benyamin-git/lotf/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/benyamin-git/lotf/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/benyamin-git/lotf/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/benyamin-git/lotf/releases/tag/v0.1.0
