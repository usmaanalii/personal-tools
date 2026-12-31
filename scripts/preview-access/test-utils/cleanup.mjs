import assert from 'node:assert/strict'
import { hash } from 'node:crypto'
import { cleanPreviews } from '../cleanup.mjs'
import { preview, pull } from './fixtures.mjs'

const project = 'prj_aCJvnluktZnEVpvyR2g4BF7IpeqQ'
const team = 'teamId=team_MZ10t1hz7YShThLCkaopqpe6'
export const inventory = `https://api.vercel.com/v10/projects/${project}/env?${team}`
export const secrets =
  'https://api.supabase.com/v1/projects/bponobzvbmaxxawybiac/secrets'
export const name = 'QURAN_VOCABULARY_ORIGINS'
export const approved = 'https://qa.example.org'

export function deletion(id) {
  return `https://api.vercel.com/v9/projects/${project}/env/${id}?${team}`
}

export function registration(number, overrides = {}) {
  const pr = pull(number)
  const origin = `https://personal-tools-preview-git-test-${number}-usyyys-projects.vercel.app`
  const gitBranch = `feat/test-${number}`

  return {
    origin,
    pr: {
      ...pr,
      base: { ref: 'main' },
      head: { ...pr.head, ref: gitBranch },
      state: 'closed',
      merged: true,
      created_at: '2026-01-01T00:00:00Z',
      closed_at: '2026-01-03T00:00:00Z',
      ...overrides,
    },
    flag: {
      key: 'VITE_QURAN_VOCABULARY_LEARNING',
      id: `env_${number}`,
      gitBranch,
      target: ['preview'],
      customEnvironmentIds: [],
      comment: `qa-vocabulary #${number} ${origin}`,
      createdAt: Date.parse('2026-01-02T00:00:00Z'),
      updatedAt: Date.parse('2026-01-02T00:00:00Z'),
    },
  }
}

export function openRegistration(number) {
  return registration(number, { state: 'open', merged: false, closed_at: null })
}

export function providers(t, entries, options = {}) {
  const { baseline = approved, failOnce, reviseFlags } = options
  const pages = new Map(
    entries.flatMap(({ pr, origin }) => [
      [`pulls/${pr.number}`, pr],
      [`git/matching-refs/heads/${pr.head.ref}`, []],
      [`issues/${pr.number}/comments?per_page=100&page=1`, [preview(origin)]],
    ]),
  )

  const flags = entries.map(({ flag }) => flag).concat(options.extra ?? [])
  const initial =
    options.value ??
    [baseline, ...entries.map((entry) => entry.origin)].join(',')

  pages.set(
    'pulls?state=open&per_page=100&page=1',
    entries.map(({ pr }) => pr).filter((pr) => pr.state === 'open'),
  )

  const github = async (path) => {
    assert.ok(pages.has(path), path)

    return pages.get(path)
  }

  const request = t.mock.fn(async (url, { method, headers, redirect }) => {
    assert.equal(redirect, 'error')
    assert.equal(
      headers.Authorization,
      url === secrets ? 'Bearer qa' : 'Bearer vercel',
    )

    if (method === failOnce && !writes().some(([verb]) => verb === method))
      return new Response('private', { status: 403 })

    if (url === options.malformed) return new Response('private')

    const previousRead = request.mock.calls.some(
      ({ arguments: [path] }) => path === url,
    )

    if (method === 'GET' && url === inventory) {
      const deleted = successfulWrites('DELETE')
      const envs = flags.filter(
        (flag) => !deleted.some(([, path]) => path === deletion(flag.id)),
      )

      const posted = successfulWrites('POST').length > 0

      return Response.json({
        pagination: options.pagination,
        envs: previousRead && reviseFlags ? reviseFlags(envs, posted) : envs,
      })
    }

    if (method === 'GET' && url === secrets) {
      const saved = successfulWrites('POST').map(([, , [secret]]) => secret)
      const latest = previousRead ? (options.revisedValue ?? initial) : initial
      const unchanged = Array.from({ length: options.count ?? 1 }, () => ({
        name,
        value: hash('sha256', latest),
      })).concat(options.otherSecrets ?? [])

      return Response.json(
        unchanged.map((secret) => {
          const update = saved.findLast((item) => item.name === secret.name)

          if (!update || options.stale) return secret

          return { name: secret.name, value: hash('sha256', update.value) }
        }),
      )
    }

    if (method === 'POST' && url === secrets) return Response.json({})
    if (method === 'DELETE' && flags.some(({ id }) => url === deletion(id)))
      return Response.json([])

    assert.fail(`${method} ${url}`)
  })

  const run = () =>
    cleanPreviews(
      github,
      {
        SUPABASE_QA_ACCESS_TOKEN: 'qa',
        VERCEL_PREVIEW_TOKEN: 'vercel',
        QA_VOCABULARY_CLEANUP: 'true',
        QA_VOCABULARY_PERMANENT_ORIGINS: baseline || 'none',
        ...options.settings,
      },
      request,
      options.features,
    )
  const writes = () =>
    request.mock.calls
      .map(({ arguments: [url, { method, body }] }) => [
        method,
        url,
        body && JSON.parse(body),
      ])
      .filter(([method]) => method !== 'GET')

  const successfulWrites = (method) =>
    writes()
      .filter(([verb]) => verb === method)
      .slice(failOnce === method ? 1 : 0)

  return { run, writes, pages }
}
