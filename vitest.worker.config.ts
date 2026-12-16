import path from 'node:path'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    cloudflareTest(async () => {
      const migrations = await readD1Migrations(path.join(import.meta.dirname, 'worker/migrations'))
      return {
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          bindings: {
            GROUP_CODE: 'test-group-code',
            TEST_MIGRATIONS: migrations,
          },
          r2Buckets: {
            AVATARS: 'lotf-avatars',
          },
        },
      }
    }),
  ],
  test: {
    setupFiles: ['./worker/test-setup.ts'],
    include: ['worker/__tests__/**/*.test.ts'],
  },
})
