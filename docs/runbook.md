# Lotf moderation & operations runbook

Lotf has **no in-app admin role**. The deployment owner moderates and operates the group from their own machine with Wrangler and SQL against the Cloudflare resources (`lotf-api` Worker, `lotf-db` D1 database, `lotf-avatars` R2 bucket).

> **Owner approval required:** every command below that touches Cloudflare (`--remote`, `wrangler secret put`, `wrangler deploy`, `wrangler rollback`, `wrangler r2 object delete`, `wrangler d1 export --remote`) changes production data or secrets. Run them only with the owner's explicit approval for that action. Take a backup before destructive or schema changes. Local `--local` smoke checks are safe.

## Resource reference

| Resource      | Name / binding                                                                    | Notes                                                                     |
| ------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Worker        | `lotf-api`                                                                        | `wrangler.jsonc`, entry `worker/index.ts`                                 |
| D1 database   | `lotf-db` (`DB`)                                                                  | migrations in `worker/migrations/`                                        |
| R2 bucket     | `lotf-avatars` (`AVATARS`)                                                        | optional; avatars use `avatars/<profileId>`, otherwise D1 `avatars` table |
| Worker secret | `GROUP_CODE`                                                                      | shared group code; rotate to revoke all tokens                            |
| Tables        | `profiles`, `transactions`, `requests`, `rate_limits`, `avatars`, `avatar_chunks` | audit rows stay in D1 even when hidden from the app                       |

Useful wrappers (all accept `--remote` when run against production):

```bash
npx wrangler d1 execute lotf-db --remote --command "SELECT ..."
npx wrangler d1 execute lotf-db --remote --file path/to/file.sql
npm run db:migrate:local      # local only
npm run db:migrate:remote     # production (owner approval)
```

## Backup before changes

Export D1 before migrations, bulk fixes or removals. R2 objects (avatars) are not part of D1 exports.

```bash
# Owner approval required for --remote
npx wrangler d1 export lotf-db --remote --output "backup-lotf-$(date +%Y%m%d-%H%M%S).sql"
```

Keep backups private; they contain PIN hashes and bank card numbers. To restore, import into a new/restored D1 database and point `wrangler.jsonc` at it. D1 migrations are forward-only; prefer restoring the export over hand-editing schema.

## Inspecting state

```bash
# Profiles (active and removed)
npx wrangler d1 execute lotf-db --remote \
  --command "SELECT id, display_name, card_number IS NOT NULL AS has_card, avatar_key IS NOT NULL AS has_avatar, pin_version, removed_at, created_at FROM profiles ORDER BY created_at"

# Recent transactions (including declined/cancelled audit rows)
npx wrangler d1 execute lotf-db --remote \
  --command "SELECT id, from_profile_id, to_profile_id, amount, note, status, created_by_profile_id, confirmed_by_profile_id, reverses_transaction_id, request_id, created_at, resolved_at FROM transactions ORDER BY created_at DESC LIMIT 50"

# Pending requests and rate-limit windows
npx wrangler d1 execute lotf-db --remote \
  --command "SELECT id, requester_profile_id, from_profile_id, amount, note, status, created_at FROM requests ORDER BY created_at DESC LIMIT 50"
npx wrangler d1 execute lotf-db --remote --command "SELECT key, window_start, count FROM rate_limits"
```

`declined` / `cancelled` transactions and requests are internal audit rows; the API never returns them.

## Rotate the group code (revoke every device)

Use this when the shared code leaks or access must be reset. It invalidates **all** device tokens and profile tokens immediately.

```bash
# Owner approval required
npx wrangler secret put GROUP_CODE
# Enter a new high-entropy value (≥24 random characters), then share it with members.
```

Notes:

- Every device must enter the new group code in the wizard again; profiles and history are untouched.
- Profile tokens also use `GROUP_CODE`, so everyone must unlock again with their PIN after re-entering the code.

## Remove a profile (keep history, clear private data)

Removing a profile sets `removed_at`, hides it from the profile picker and People, blocks PIN unlock and its profile tokens, clears its card and avatar, and leaves every confirmed transaction and everyone else's balance unchanged. History and relations show it as the neutral localized **“Removed member” / “عضو حذف‌شده”** label. The display name can be reused by a new profile afterwards.

Replace `<PROFILE_ID>` with the profile's UUID (`crypto.randomUUID()` string).

```sql
-- Optionally resolve pending items involving the removed profile first
UPDATE requests
SET status = 'declined', resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE status = 'pending' AND (requester_profile_id = '<PROFILE_ID>' OR from_profile_id = '<PROFILE_ID>');

UPDATE transactions
SET status = 'declined', resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE status = 'pending'
  AND (from_profile_id = '<PROFILE_ID>' OR to_profile_id = '<PROFILE_ID>' OR created_by_profile_id = '<PROFILE_ID>');

-- Hide the profile and clear card/PIN/avatar metadata
DELETE FROM avatar_chunks WHERE profile_id = '<PROFILE_ID>';
DELETE FROM avatars WHERE profile_id = '<PROFILE_ID>';

UPDATE profiles
SET removed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
    card_number = NULL,
    avatar_key = NULL,
    avatar_updated_at = NULL,
    pin_salt = '',
    pin_hash = '',
    pin_version = pin_version + 1,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = '<PROFILE_ID>' AND removed_at IS NULL;
```

Then delete the avatar object from R2 if it exists (the DB no longer points to it, but clean up storage):

```bash
# Owner approval required
npx wrangler r2 object delete lotf-avatars/avatars/<PROFILE_ID>
```

Verify:

```bash
npx wrangler d1 execute lotf-db --remote \
  --command "SELECT id, display_name, card_number, avatar_key, removed_at FROM profiles WHERE id = '<PROFILE_ID>'"
npx wrangler d1 execute lotf-db --remote \
  --command "SELECT COUNT(*) AS transactions_kept FROM transactions WHERE from_profile_id = '<PROFILE_ID>' OR to_profile_id = '<PROFILE_ID>'"
```

Apply the SQL locally first if desired:

```bash
npx wrangler d1 execute lotf-db --local --file scripts/remove-profile.sql   # if you saved the block as a file
```

To **restore** a removed profile, set `removed_at = NULL` (and a new PIN using the reset procedure below). If its old display name was reused by another active profile, the partial unique index will reject the restore; rename the other profile first or keep the removed profile hidden.

## Reset a profile PIN

Generate a new salted SHA-256 PIN hash with the repository helper (4–6 digit PIN; salt is 16 random bytes):

```bash
node scripts/pin-hash.mjs 1234
```

It prints the `salt`, `hash` and ready-to-run SQL. Run the SQL against D1:

```bash
# Owner approval required for --remote
npx wrangler d1 execute lotf-db --remote --command "
UPDATE profiles
SET pin_salt = '<SALT>',
    pin_hash = '<HASH>',
    pin_version = pin_version + 1,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = '<PROFILE_ID>' AND removed_at IS NULL;
DELETE FROM rate_limits WHERE key LIKE 'pin:<PROFILE_ID>:%';
"
```

The `pin_version` bump invalidates existing profile tokens for that profile, and clearing `pin:*` rate-limit rows lets the member try the new PIN right away. Share the new PIN out-of-band.

## Clear rate limits / avatars

```bash
# Clear all rate limits (unlock + PIN windows)
# Owner approval required
npx wrangler d1 execute lotf-db --remote --command "DELETE FROM rate_limits"

# Clear only PIN rate limits for one profile
npx wrangler d1 execute lotf-db --remote --command "DELETE FROM rate_limits WHERE key LIKE 'pin:<PROFILE_ID>:%'"

# Delete one R2 avatar object (D1 fallback row may also exist)
npx wrangler r2 object delete lotf-avatars/avatars/<PROFILE_ID>
# Clear the avatar (staged chunks + D1 fallback row + profile pointer) without removing the profile:
npx wrangler d1 execute lotf-db --remote --command "DELETE FROM avatar_chunks WHERE profile_id = '<PROFILE_ID>'; DELETE FROM avatars WHERE profile_id = '<PROFILE_ID>'; UPDATE profiles SET avatar_key = NULL, avatar_updated_at = NULL WHERE id = '<PROFILE_ID>';"
```

Deleting an avatar object while `avatar_key` still points to it makes the avatar endpoint return 404 and the client falls back to initials; clearing the pointer keeps the profile summary accurate (`hasAvatar: false`).

## Deploy, rollback and recovery

```bash
# Owner approval required for remote actions
npm run db:migrate:remote     # apply new D1 migrations (take an export first)
npm run worker:deploy         # or: npx wrangler deploy
npx wrangler tail lotf-api    # observability logs
npx wrangler rollback         # roll back Worker to the previous deployed version
```

- **PWA**: re-run the Pages workflow from the previous good tag/commit on GitHub Actions.
- **Worker**: use `wrangler rollback` or redeploy the previous tag; D1 migrations are forward-only, so restore from the export if a migration must be undone.
- **Android**: previous signed APKs remain installable over older releases as long as the signing key is unchanged; the draft release workflow attaches the exact versioned artifact (`Lotf-v<version>-android-universal.apk`).
- **Leaked code**: rotate `GROUP_CODE` (above) — all devices re-enter the code and PINs.

## Local runbook smoke check

Safe local verification with an isolated D1 directory:

```bash
npx wrangler d1 migrations apply lotf-db --local --persist-to .wrangler/runbook-smoke
npx wrangler d1 execute lotf-db --local --persist-to .wrangler/runbook-smoke --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
rm -rf .wrangler/runbook-smoke
```

Production checks live in `worker/__tests__/`: the removed-profile API test confirms hidden profiles, neutral history labels, unchanged peer balances and revoked access, and PIN hashing tests confirm the `salt:pin` SHA-256 format used by `scripts/pin-hash.mjs`.
