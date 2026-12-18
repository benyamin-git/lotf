# Lotf phone mockups — decisions

**Updated 2026-12-18 (UI overhaul pass):** The live implementation now follows the latest `design` + `glass` skills and ClyTrade v0.13.3 parity, superseding the older mockup details below where they conflict:

- Settings → Appearance includes a **Glass effects** toggle (default on, persisted pre-paint as `lotf.glass`); off maps to opaque OLED rungs with restored hairlines and control-outline borders. Theme and accent controls still do not ship.
- Glass recipe copied from ClyTrade v0.13.3: OLED quiet-field pool `.09/.032`, 22 pinned glass/backdrop tokens, one 9px/115% blur tier; floating `glass-panel glass-chrome` top bar stack with one shared lift and no last-bar border in glass-on; the floating bottom pill uses the same chrome material (nav layout unchanged); sheets use `glass-panel glass-sheet`; menus/select popovers use `glass-menu`.
- Hero balance panels use the opaque `primary-surface` accent feature panel with a `primary-line` border and primary/loss key value, not a blurred glass panel.
- Brand mark renders the approved white ⇄ arrows on black (`public/logo.svg`) instead of the placeholder "L" tile; the app header uses it, and the Home profile strip drops the duplicate avatar tile while the top-bar avatar remains the `Your profile` switcher.
- The app follows the current glass focus/fallback contract (single focus ring, 9px blur tier, reduced-transparency/blur-unsupported/forced-colors rules) and the updated design details in `AGENTS.md`; the notes below remain the historical 2026-12-16 mockup approval record.

**Approved:** 2026-12-16
**Style direction:** Hybrid house style — Focused palette (OLED only, blue accent) with glass always on (no Settings toggle) and Full's App/System font setting; JetBrains Mono + Vazirmatn with System font option; Persian digits + Jalali dates in fa, Latin digits + Gregorian dates in en
**Coverage:** OLED only · one cohesive direction · phone web frame 390×844 (21 screens) · English LTR + Persian RTL screens · Android safe-area notes · no desktop viewports
**Visual direction:** One cohesive direction — quiet-field OLED backdrop (centered cool pool, vignette, static grain); floating glass top bar and floating glass bottom pill with Home / People / History / Settings; glass panels and bottom sheets; one-word relative-balance tags
**Screens:**

- 01 Language — first wizard step asked in English; English / فارسی cards only, no LTR/RTL sublabels.
- 02 Server URL — connects the app to the group's Worker; value persisted locally.
- 03 Group code — error state for a wrong code; code entered once per device.
- 04 Profile picker — existing profiles plus the dashed New profile add row; any unlocked member can add a profile.
- 05 PIN — numeric keypad, 5-dot entered state and wrong-PIN error.
- 06 New profile fa — Persian RTL create-profile step: unique display name + 4–6 digit PIN, Persian digits.
- 07 Photo and card — optional avatar picker and optional 16-digit bank card field, Skip for now.
- 08 Home — profile strip, balance hero (+50 T), Transfer / Request, Needs your attention with 3 pending cards (incoming request, third-party confirmation, outgoing request), Home pill active.
- 09 Home quiet fa — Persian RTL quiet Home, empty pending state, Persian digits.
- 10 Home offline — Offline banner, cached state, disabled actions and all 3 pending cards disabled.
- 11 People — relative-to-you tags (Owes / Owed) with overall balances, New profile add row and visibility note.
- 12 Profile Nima — profile hero with 16-digit card, copy button, negative balance (−200 T) and one-word relative balances (Owes 200 T, Settled 0 T) plus History feed.
- 13 Profile Nima fa — Persian RTL lower state: بدهی ۲۰۰ T, تسویه ۰ T, history cards including a linked reversal with Jalali dates.
- 14 History — all-member feed cards with full notes, amounts, timestamps, reversal links and Reversed/Reversal chips.
- 15 Transaction detail — bottom sheet with confirmed transfer summary, recorded-by/date/confirmed-by rows and Reverse this transaction.
- 16 Reverse sheet fa — Persian RTL reverse sheet, prefilled opposite entry, linked original, **optional** note with 0/140 counter (no validation error) and confirmation hint.
- 17 Transfer sheet — From (Sara), To (Nima), amount 50 T, optional note with 5/140 counter, Send transfer.
- 18 Transfer third-party — From Nima, To Sara, notice that Nima must confirm and Propose transfer button.
- 19 Request sheet — Request from Kian, To You (Sara), amount 100 T, optional note and notice that Kian accepts or declines.
- 20 Settings — Profile edit row; Appearance (Language cards, App/System font cards); Security (Change PIN); Server (URL, Change server, Forget this device); Lotf v0.1.0. No theme, accent or glass controls.
- 21 Edit profile — sheet with Change photo, unique Display name and 16-digit Bank card, Save changes.

**Shots:**

- `docs/mockups/shots/01-language.png`
- `docs/mockups/shots/02-server-url.png`
- `docs/mockups/shots/03-group-code.png`
- `docs/mockups/shots/04-profile-picker.png`
- `docs/mockups/shots/05-pin.png`
- `docs/mockups/shots/06-new-profile-fa.png`
- `docs/mockups/shots/07-photo-card.png`
- `docs/mockups/shots/08-home.png`
- `docs/mockups/shots/09-home-quiet-fa.png`
- `docs/mockups/shots/10-home-offline.png`
- `docs/mockups/shots/11-people.png`
- `docs/mockups/shots/12-profile-nima.png`
- `docs/mockups/shots/13-profile-nima-fa.png`
- `docs/mockups/shots/14-history.png`
- `docs/mockups/shots/15-transaction-detail.png`
- `docs/mockups/shots/16-reverse-sheet-fa.png`
- `docs/mockups/shots/17-transfer-sheet.png`
- `docs/mockups/shots/18-transfer-thirdparty.png`
- `docs/mockups/shots/19-request-sheet.png`
- `docs/mockups/shots/20-settings.png`
- `docs/mockups/shots/21-edit-profile.png`

**Approved UI decisions:**

- Language is step 1 of the first-run wizard, asked in English; cards are just English and فارسی with no LTR/RTL descriptions. After choosing, the wizard continues in that language (fa switches to RTL, Persian digits and Jalali dates).
- First-run wizard order: language → server URL → group code → profile picker/create → PIN → optional photo and card. The app is a generic build with no baked-in server URL.
- Navigation is a floating bottom glass pill with Home / People / History / Settings. Transfer, Request, Reverse, Transaction detail and Edit profile use bottom sheets; profile detail keeps the pill with People active.
- Home is profile strip + balance hero + Transfer / Request + “Needs your attention” pending cards. There are no recent transactions on Home — everything is in History. Offline shows a saved-data banner and disabled actions; quiet Home shows the empty state.
- Relative balances on profiles are one-word tags relative to the profile owner: `Owes` / `بدهی` when the profile owner owes the other person, `Owed` / `طلب` when the other person owes the profile owner, and `Settled` / `تسویه` at net zero, each with the pairwise amount. The People list uses the same tags relative to you.
- Feed cards are full feed cards: route, amount, full note, timestamp, status/reversal chips and linked-reversal references. Transaction detail opens a bottom sheet with recorded-by, date, confirmed-by and the Reverse action.
- Reversals are full opposite-direction transactions with a linked original; the reversal note is optional (planning rule updated too).
- Profile fields: unique display name, optional picture (upload, downscaled in browser), optional 16-digit bank card visible to all signed-in members with copy.
- Settings shows Profile edit, Language, App font / System font, Change PIN, Server URL, Change server, Forget this device, and version. No theme, accent, or glass toggle.
- Chrome top bar and floating pill use the more glassy material: translucent dark fill, 18px blur with 160% saturation, top sheen, bright inset edge and border.
- Hero balance panels are glass panels with a `primary-line` border and primary key value; negative balances use the loss color plus explicit text.
- Mockup copy is draft EN/FA copy; sample data is fake (Sara, Nima, Kian; fake 16-digit cards; coherent sample ledger). Persian UI uses Vazirmatn, Persian digits and Jalali dates.

**Departures:**

- Glass is always on with no Settings toggle (explicit user choice).
- Floating bottom pill navigation instead of top section tabs (explicit user choice).
- Chrome top bar and pill use ~40% dark fill and 18px blur instead of the 68% fill / 9px blur reference, for the requested more-glassy material; text contrast checked.
- Hero balance panel uses `glass-panel` + `primary-line` border instead of an opaque `primary-surface` accent panel, because glass is always on.
- Hybrid direction: OLED-only + blue-only palette (Focused) plus an App/System font setting (from Full).
- Persian UI uses Persian digits and Jalali dates; English uses Latin digits and Gregorian dates.
- Relative-balance rows use one-word tags instead of natural-language sentences.
- Placeholders: brand mark is an “L” / “ل” tile pending the real logo; icons are inline SVG placeholders; card numbers and people are demo data.
