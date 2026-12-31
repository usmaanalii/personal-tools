import { defineConfig, devices } from '@playwright/test'

const desktop = { width: 1440, height: 900 }
const designScan = {
  testDir: './tests/infrastructure',
  testMatch: 'design.scan.ts',
  timeout: 150_000,
}

export const designProjects = [
  { ...designScan, name: 'design-desktop', use: { viewport: desktop } },
  {
    ...designScan,
    name: 'design-mobile',
    use: { viewport: { width: 390, height: 844 } },
  },
]

export default defineConfig({
  testDir: './tests/prototypes',
  testMatch: '**/*.e2e.ts',
  testIgnore: '**/*-deployment.e2e.ts',
  fullyParallel: true,
  forbidOnly: true,
  workers: 2,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: 'http://127.0.0.1:5173/personal-tools/',
    trace: 'retain-on-failure',
  },
  projects: [
    ...designProjects,
    {
      name: 'desktop',
      dependencies: ['design-desktop'],
      use: {
        ...devices['Desktop Chrome'],
        viewport: desktop,
      },
    },
    {
      name: 'mobile',
      dependencies: ['design-mobile'],
      use: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' },
    },
  ],
  webServer: [
    {
      command:
        'pnpm lane:data && pnpm mufradat:data && pnpm quran:backend --preview && pnpm --filter edge-functions coverage:data && deno run --frozen --config ../../supabase/functions/quran-reader/deno.json --allow-env=QF_CLIENT_ID,QF_CLIENT_SECRET,QF_PRELIVE_CLIENT_ID,QF_PRELIVE_CLIENT_SECRET,QF_PRODUCTION_CLIENT_ID,QF_PRODUCTION_CLIENT_SECRET,QF_ENV,QF_ALLOWED_ORIGINS,DENO_DEPLOYMENT_ID,NODE_ENV --allow-read=../../supabase/functions/quran-reader --allow-net=0.0.0.0:8000 tests/infrastructure/serve-reader.mjs',
      env: {
        DENO_DEPLOYMENT_ID: '',
        QF_CLIENT_ID: '',
        QF_CLIENT_SECRET: '',
        QF_PRELIVE_CLIENT_ID: 'fixture',
        QF_PRELIVE_CLIENT_SECRET: 'fixture',
        QF_PRODUCTION_CLIENT_ID: '',
        QF_PRODUCTION_CLIENT_SECRET: '',
        QF_ENV: 'prelive',
        QF_ALLOWED_ORIGINS: 'http://127.0.0.1:5173',
      },
      url: 'http://127.0.0.1:8000/',
      reuseExistingServer: false,
    },
    {
      command: 'pnpm build:preview && pnpm serve:dist',
      env: {
        VITE_BASE_PATH: '/personal-tools/',
        VITE_SUPABASE_URL: 'http://127.0.0.1:8000',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
        VITE_ACCOUNT_DELETION_ENABLED: 'true',
        VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE: '2026-12-09',
        PROTOTYPE_POLICY_CONTACT: JSON.stringify({
          operator: 'Example & Co',
          email: 'test@example.org',
          address: 'Example Postal Address',
        }),
        VITE_QURAN_VOCABULARY_LEARNING: 'true',
      },
      url: 'http://127.0.0.1:5173/personal-tools/',
      reuseExistingServer: false,
    },
  ],
})
