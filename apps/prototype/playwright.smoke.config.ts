import { defineConfig, devices } from '@playwright/test'
import { baseURL } from './tests/infrastructure/deployment-url'

export default defineConfig({
  testDir: './tests/prototypes',
  testMatch: '**/*-deployment.e2e.ts',
  outputDir: 'smoke-test-results',
  forbidOnly: true,
  retries: 0,
  timeout: 30_000,
  reporter: 'list',
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' },
    },
  ],
})
