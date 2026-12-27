import { resolve } from 'node:path'
import { servePlaywrightBuild } from './static-server.mjs'

servePlaywrightBuild(
  resolve(import.meta.dirname, '../../apps/prototype/dist'),
  5173,
)
