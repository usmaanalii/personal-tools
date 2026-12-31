import { spawnSync } from 'node:child_process'
import { appendFileSync, globSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium, test, type TestInfo } from '@playwright/test'
import {
  formatDesignSummary,
  getHostedDesignPages,
  parseDesignFindings,
  reviewDesignFindings,
} from './design-scan'

async function attachDesignReport(testInfo: TestInfo) {
  const { baseURL, viewport } = testInfo.project.use

  if (!baseURL || !viewport) throw new Error('Missing preview URL or viewport')

  const size = `${viewport.width}x${viewport.height}`
  const hosted = testInfo.config.metadata['hosted'] === true
  const pages = hosted
    ? getHostedDesignPages(
        baseURL,
        process.env['VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE'] !== '',
      )
    : globSync('**/index.html', {
        cwd: resolve(__dirname, '../../dist'),
      }).map((path) => new URL('.', new URL(path, baseURL)).href)

  if (!pages.length) throw new Error('No built Prototype pages')

  const result = spawnSync(
    resolve(__dirname, '../../node_modules/.bin/impeccable'),
    ['detect', '--json', '--viewport', size, ...pages],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        PUPPETEER_EXECUTABLE_PATH: chromium.executablePath(),
      },
      timeout: 120_000,
    },
  )

  if (result.error) throw result.error

  const findings = reviewDesignFindings(
    parseDesignFindings(result),
    baseURL,
    size,
  )
  const summary = formatDesignSummary(size, pages.length, findings)
  const summaryPath = process.env['GITHUB_STEP_SUMMARY']
  const name = `impeccable-${size}.json`
  const path = testInfo.outputPath(name)

  writeFileSync(path, JSON.stringify({ viewport, pages, findings }, null, 2))
  await testInfo.attach(name, { contentType: 'application/json', path })
  console.log(summary)

  if (hosted && summaryPath) appendFileSync(summaryPath, `${summary}\n`)
}

test('reports Impeccable findings for rendered Prototype pages', async () => {
  try {
    await attachDesignReport(test.info())
  } catch (error) {
    if (process.env['REQUIRE_DESIGN_SCAN'] === '1') throw error

    const message = `Impeccable scan incomplete. ${String(error)}`
    console.warn(message)
    test.skip(true, message)
  }
})
