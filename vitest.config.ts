import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'
import { coverageOptions } from './test/code-coverage/options.ts'

/**
 * Gives the full path of a file of the repository.
 * @param path Its path from the root.
 * @returns The full path.
 */
const file = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// The tests run without Nuxt: only the aliases the tested code imports.
export default defineConfig({
  // For the e-mails, which are Vue components (server/emails/).
  plugins: [vue()],
  resolve: {
    alias: {
      '#shared': file('./shared'),
      '#mail-content': file('./test/server/mailContent.ts'),
      '#resources': file('./test/server/resourceList.ts'),
      // What the server build would provide to the routes of the private area (test/server/areaRequests.ts).
      'nuxt/internal/server-runtime-config': file('./test/server/runtimeConfig.ts'),
      '#auth-server': file('./node_modules/nuxt-auth-utils/dist/runtime/server'),
    },
  },
  // Processed by Vitest, so that the alias above reaches them.
  test: {
    server: { deps: { inline: [/nuxt-auth-utils/, /nuxt-email-renderer/, /\/nuxt\/dist\/server/] } },
    // `--coverage` notes what ran, for the report that adds the browser's share (test/code-coverage/, Spec 18).
    coverage: {
      provider: 'custom',
      customProviderModule: 'vitest-monocart-coverage',
      // Vitest empties this folder, so it is not the one the other runs share.
      reportsDirectory: 'coverage/vitest-files',
      include: ['{app,server,shared,modules,config}/**/*.{ts,vue}'],
      // @ts-expect-error Read by the provider, unknown to Vitest's types.
      coverageReportOptions: { ...coverageOptions('vitest'), reports: 'raw' },
    },
  },
})
