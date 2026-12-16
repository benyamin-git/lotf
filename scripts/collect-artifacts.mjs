import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const version = pkg.version
const platform = process.argv[2] ?? 'android'
const tagArg =
  process.argv[3] ??
  (process.env.GITHUB_REF_NAME?.startsWith('v') ? process.env.GITHUB_REF_NAME : '')

if (platform !== 'android') {
  console.error('Usage: node scripts/collect-artifacts.mjs android [v<version>]')
  process.exit(1)
}
if (tagArg && tagArg !== `v${version}`) {
  console.error(`collect-artifacts: tag ${tagArg} does not match package.json version v${version}`)
  process.exit(1)
}

function walk(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    return entry.isDirectory() ? walk(path) : [path]
  })
}

const apkRoot = join(root, 'src-tauri', 'gen', 'android', 'app', 'build', 'outputs', 'apk')
const apks = walk(apkRoot)
  .filter((path) => path.endsWith('.apk'))
  .sort()
if (apks.length === 0) {
  console.error('collect-artifacts: no APK found under', apkRoot)
  process.exit(1)
}

const preferred =
  apks.find((path) => /universal/i.test(path)) ??
  apks.find((path) => /release/i.test(path)) ??
  apks[0]

const outDir = join(root, 'release')
mkdirSync(outDir, { recursive: true })
const name = `Lotf-v${version}-android-universal.apk`
copyFileSync(preferred, join(outDir, name))
console.log(`collected release/${name} from ${preferred}`)
