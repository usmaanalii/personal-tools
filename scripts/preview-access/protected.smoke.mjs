import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readCloudStatus } from './inspect.mjs'
import { authenticatePreview, getBrowserOptions } from './browser.mjs'

const requirePrototype = createRequire(
  new URL('../../apps/prototype/package.json', import.meta.url),
)
const { chromium } = requirePrototype('@playwright/test')
const [
  ,
  ,
  number,
  sha,
  reviewedDashboard,
  deploymentId,
  reviewedHost,
  path,
  heading,
  ...extra
] = process.argv
assert.ok(
  reviewedHost && !extra.length,
  'Expected PR, SHA, reviewed dashboard, GitHub deployment ID, Visit hostname, path and heading',
)
const revision = {
  number: Number(number),
  sha,
  reviewedHost,
  reviewedDashboard,
  reviewedDeploymentId: Number(deploymentId),
  environmentId: process.env.CODEX_ENVIRONMENT_ID,
  cloud: readCloudStatus(),
}

assert.match(path, /^\/[a-z0-9-]+\/$/)
assert.ok(heading)
assert.ok(!process.env.DEBUG && !process.env.PWDEBUG && !process.env.NODE_DEBUG)

const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
const browser = await chromium.launch(getBrowserOptions(process.env))

try {
  const context = await browser.newContext()
  const origin = await authenticatePreview(context, revision, bypass)
  const url = origin + path
  const anonymous = await fetch(url, { redirect: 'manual' })
  const location = new URL(anonymous.headers.get('location'), origin)

  assert.equal(anonymous.status, 302)
  assert.ok(
    location.origin === 'https://vercel.com' &&
      location.pathname === '/sso-api',
  )

  console.log('Anonymous request redirected to Vercel SSO (302)')

  const page = await context.newPage()
  await page.goto(origin)
  assert.ok(page.url() === `${origin}/`)
  await page.getByRole('link', { name: heading }).first().waitFor()

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1366, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto(url)
    const title = page.getByRole('heading', { name: heading, exact: true })
    await title.waitFor()
    assert.ok(page.url() === url)
    await page.reload()
    await title.waitFor()
    assert.ok(page.url() === url)
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    console.log(
      `${url} ${viewport.width}×${viewport.height} direct load and refresh passed`,
    )
  }
} finally {
  await browser.close()
}
