import { defineConfig } from '@playwright/test'
import { designProjects } from './playwright.config'
import { baseURL } from './tests/infrastructure/deployment-url'

export default defineConfig({
  projects: designProjects,
  metadata: { hosted: true },
  use: { baseURL },
  outputDir: 'test-results/hosted-design',
  reporter: 'list',
  workers: 2,
  forbidOnly: true,
})
