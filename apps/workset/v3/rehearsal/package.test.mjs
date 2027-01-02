import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

test('the Site and preview serve the same synthetic client and the preview API fails closed without bindings', async (t) => {
  const out = await mkdtemp(join(tmpdir(), 'workset-qa-'))
  t.after(() => rm(out, { recursive: true, force: true }))

  execFileSync(process.execPath, ['v3/rehearsal/package.mjs', out])

  const site = await import(pathToFileURL(join(out, 'site/worker/index.js')))
  const api = await import(
    pathToFileURL(join(out, 'preview/api/rehearsal.mjs'))
  )
  const origin = 'https://workset.example'
  const page = await readFile(join(out, 'preview/workset/index.html'), 'utf8')
  const script = page.match(/src="(\/workset\/assets\/[^"]+\.js)"/)[1]
  const client = await readFile(join(out, 'preview', script), 'utf8')
  const request = new Request(origin + script, {
    headers: { 'oai-authenticated-user-id': 'test' },
  })

  const response = await site.default.fetch(request, {
    WORKSET_QA_OWNER:
      '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
  })
  const denied = await api.default.fetch(new Request(origin + '/api/rehearsal'))

  assert.equal(denied.status, 404)
  assert.equal(await response.text(), client)
  assert.match(client, /\/api\/rehearsal/)
  assert.doesNotMatch(
    client,
    /WORKSET_QA_|x-workset-validator|prototype_workset__/i,
  )
})
