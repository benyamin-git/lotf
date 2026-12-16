# Changelog

All notable changes to Lotf are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.2] - 2026-12-16

### Fixed

- Avatar uploads now split the image into small base64 chunks with automatic
  retries (`avatar_chunks`, `0003_avatar_chunks.sql`), so uploads finish on
  mobile networks where a single larger POST stalled. Profile photos are also
  downscaled to 256 px before upload.

## [0.1.1] - 2026-12-16

### Fixed

- Android APK profile photo uploads now send a JSON base64 POST instead of a
  streaming PUT (which Android WebView rejected before sending), and avatars
  fall back to the D1 `avatars` table (`0002_avatars.sql`) when Cloudflare R2
  is not configured.

## [0.1.0] - 2026-12-16

### Added

- Trust-based group IOU ledger in integer T units (1 T = 1,000 toman) with
  confirmed balances, pairwise relative-balance tags (`Owes` / `Owed` /
  `Settled`), and full linked reversals with optional notes.
- Immediate own-profile transfers, third-party transfer proposals awaiting
  confirmation, requests with accept/decline, cancel flows, and private pending
  inboxes that disappear when declined or cancelled.
- Profiles with unique display names, optional 16-digit bank cards with copy,
  optional browser-downscaled avatars stored in R2, and 4–6 digit PINs with
  rate limiting.
- English and Persian (RTL, Vazirmatn, Persian digits, Jalali dates) UI with
  the glass OLED design, floating bottom pill navigation, App/System font
  setting applied before first paint, and offline cached read-only fallback.
- Installable PWA (GitHub Pages workflow with dynamic repository base path) and
  Tauri v2 Android wrapper built and signed through GitHub Actions.
- Cloudflare Worker + D1 + R2 API with D1 migrations, HMAC-signed device and
  profile tokens, salted SHA-256 PIN hashing, and out-of-band moderation
  runbook (`docs/runbook.md`) plus `scripts/pin-hash.mjs` helper.
- Unit, Worker/D1 integration, Playwright smoke and axe accessibility tests,
  CI workflow, and signed Android release workflow producing
  `Lotf-v<version>-android-universal.apk`.

[Unreleased]: https://github.com/benyamin-git/lotf/compare/v0.1.2...HEAD
[0.1.2]: https://github.com/benyamin-git/lotf/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/benyamin-git/lotf/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/benyamin-git/lotf/releases/tag/v0.1.0
