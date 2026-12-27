import { resolve } from 'node:path'
import { servePlaywrightBuild } from './static-server.mjs'

servePlaywrightBuild(
  resolve(import.meta.dirname, '../../packages/ui/storybook-static'),
  5174,
)
