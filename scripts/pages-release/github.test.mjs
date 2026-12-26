import assert from 'node:assert/strict'
import test from 'node:test'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { githubRepository } from '../release-shared/github.mjs'
import { isCurrentMain, latestAttempt, verifyCurrentMain } from './github.mjs'

const sha = 'a'.repeat(40)

test('reads the latest deployment status even when the attempt previously looked successful', async () => {
  const replies = new Map([
    [
      'deployments?environment=supabase-production&per_page=1',
      [{ id: 2, sha }],
    ],
    ['deployments/1/statuses?per_page=1', [{ state: 'success' }]],
    [
      'deployments/2/statuses?per_page=1',
      [{ state: 'failure' }, { state: 'success' }],
    ],
  ])
  const github = async (path) => {
    assert.ok(replies.has(path), `Unexpected GitHub request ${path}`)
    return replies.get(path)
  }
  assert.deepEqual(await latestAttempt('supabase-production', github), {
    sha,
    state: 'failure',
  })
})

test('rejects stale commits and excludes reruns and PRs before reading main', async (t) => {
  const github = t.mock.fn(async () => ({ object: { sha } }))
  const active = { ref: 'refs/heads/main', attempt: '1', sha, event: 'push' }

  await verifyCurrentMain(active, github)
  await assert.rejects(
    verifyCurrentMain({ ...active, attempt: '2' }, github),
    /fresh run/,
  )
  await assert.rejects(
    verifyCurrentMain({ ...active, sha: 'b'.repeat(40) }, github),
    /main has advanced/,
  )
  await assert.rejects(
    verifyCurrentMain({ ...active, event: 'pull_request' }, github),
    /fresh run/,
  )

  assert.deepEqual(
    github.mock.calls.map(({ arguments: args }) => args),
    [['git/ref/heads/main'], ['git/ref/heads/main']],
  )
})

test('rejects an unreadable main revision during release selection', async () => {
  const revision = { ref: 'refs/heads/main', attempt: '1', sha, event: 'push' }

  const selection = isCurrentMain(revision, async () => ({ object: {} }))

  await assert.rejects(selection, /Invalid main revision/)
})

test('sends the GitHub token only to the requested repository endpoint', async (t) => {
  const requests = []
  const endpoint =
    'https://api.github.com/repos/example/site/git/ref/heads/main'
  const server = setupServer(
    http.get(endpoint, ({ request }) => {
      requests.push([request.url, request.headers.get('authorization')])
      return HttpResponse.json({ object: { sha } })
    }),
  )
  server.listen({ onUnhandledFrame: 'error' })
  t.after(() => server.close())
  const github = githubRepository('example/site', 'fixture-github-token')

  const head = await github('git/ref/heads/main')
  await assert.rejects(
    github('../other/deployments'),
    /Unexpected GitHub repository API path/,
  )

  assert.deepEqual(head, { object: { sha } })
  assert.deepEqual(requests, [[endpoint, 'Bearer fixture-github-token']])
})

test('rejects a GitHub API redirect before requesting its destination', async (t) => {
  const origin = 'https://api.github.com'
  const redirected = t.mock.fn(() => HttpResponse.json({}))
  const server = setupServer(
    http.get(
      `${origin}/repos/example/site/deployments`,
      () =>
        new HttpResponse(null, {
          status: 302,
          headers: { Location: `${origin}/redirected` },
        }),
    ),
    http.get(`${origin}/redirected`, redirected),
  )
  server.listen({ onUnhandledFrame: 'error' })
  t.after(() => server.close())
  const github = githubRepository('example/site', 'fixture-github-token')

  await assert.rejects(github('deployments'), TypeError)

  assert.equal(redirected.mock.callCount(), 0)
})
