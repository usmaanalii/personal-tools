import { defineConfig, devices } from '@playwright/test'

// Verify the already-built, complete Pages artifact; never rebuild between test and upload.
export default defineConfig({
  testDir: './tests/pages',
  testMatch: '**/*.e2e.ts',
  outputDir: 'pages-test-results',
  forbidOnly: true,
  workers: process.env['CI'] ? 3 : 2,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL:
      process.env['PLAYWRIGHT_BASE_URL'] ??
      'http://127.0.0.1:5173/personal-tools/',
    trace: process.env['CI'] ? 'off' : 'retain-on-failure',
  },
  ...(process.env['PLAYWRIGHT_BASE_URL']
    ? {}
    : {
        webServer: {
          command: 'pnpm serve:dist',
          url: 'http://127.0.0.1:5173/personal-tools/',
          reuseExistingServer: false,
        },
      }),
})
