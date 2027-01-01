import { defineConfig } from '@playwright/test'
import preview, { designProjects } from './playwright.config'

const frontend = [preview.webServer]
  .flat()
  .find((server) => server?.url === preview.use?.baseURL)

if (!frontend) throw new Error('Missing Prototype preview server')

export default defineConfig({
  ...preview,
  projects: designProjects,
  webServer: { ...frontend, timeout: 180_000 },
  reporter: 'list',
})
