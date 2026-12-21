import { dirname } from 'node:path'
import { createStaticServer } from '../../apps/prototype/tests/infrastructure/static-server.mjs'
import { buildViewer } from './build-viewer.mjs'

const output = await buildViewer(process.argv.slice(2))
const server = createStaticServer(dirname(output), { gzip: true })

server.listen(0, '127.0.0.1', () => {
  console.log(
    `http://127.0.0.1:${server.address().port}/personal-tools/api-docs/`,
  )
})
