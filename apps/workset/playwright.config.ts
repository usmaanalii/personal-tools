import { defineConfig } from '@playwright/test'

export default defineConfig({
  testMatch: 'v3/*.e2e.ts',
  updateSnapshots: 'none',
  expect: {
    toHaveScreenshot: {
      pathTemplate: '{testDir}/design-history/{arg}{ext}',
    },
  },
  use: {
    baseURL: 'http://127.0.0.1:48176/workset/',
    viewport: { width: 320, height: 640 },
  },
  webServer: {
    command:
      'pnpm preview --base / --outDir ../prototype/dist --host 127.0.0.1 --port 48176 --strictPort',
    port: 48176,
  },
})
