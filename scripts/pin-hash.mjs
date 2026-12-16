import { webcrypto } from 'node:crypto'

const pin = process.argv[2]

if (!pin || !/^\d{4,6}$/.test(pin)) {
  console.error('Usage: node scripts/pin-hash.mjs <4-6 digit PIN>')
  process.exit(1)
}

const saltBytes = new Uint8Array(16)
webcrypto.getRandomValues(saltBytes)
const salt = Buffer.from(saltBytes).toString('base64url')
const digest = await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pin}`))
const hash = Buffer.from(digest).toString('base64url')

console.log(`salt: ${salt}`)
console.log(`hash: ${hash}`)
console.log('')
console.log('-- Reset this profile PIN (replace <PROFILE_ID>), then clear its PIN rate limits:')
console.log(
  `UPDATE profiles SET pin_salt = '${salt}', pin_hash = '${hash}', pin_version = pin_version + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = '<PROFILE_ID>' AND removed_at IS NULL;`,
)
console.log(`DELETE FROM rate_limits WHERE key LIKE 'pin:<PROFILE_ID>:%';`)
