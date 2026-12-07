// Run from Playground after preparing all five samples and building the app.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { gzipSync } from 'node:zlib'
import { chromium } from '@playwright/test'
import { createStaticServer } from '../../tests/infrastructure/static-server.mjs'

const samples = [1, 2, 3, 302, 604]
const runs = 5
const output = resolve(process.argv[2] ?? 'test-results/mushaf-benchmark')
const dist = resolve('dist')
const server = createStaticServer(dist, { gzip: true })

function summarize(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const at = (fraction) =>
    Math.round(sorted[Math.ceil(values.length * fraction) - 1])

  return {
    median: at(0.5),
    p95: at(0.95),
    worst: at(1),
    values: values.map(Math.round),
  }
}

async function painted(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      }),
  )
}

async function ready(page, number) {
  await page
    .getByRole('region', { name: `Mushaf page ${number}`, exact: true })
    .waitFor()
  await painted(page)
}

async function cdpThrottle(context, page) {
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 500_000,
    uploadThroughput: 125_000,
  })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
}

async function assetSizes(page, base) {
  const entries = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map(({ name, transferSize, encodedBodySize }) => ({
        name,
        transferSize,
        encodedBodySize,
      })),
  )

  return Promise.all(
    entries.map(async ({ name, transferSize, encodedBodySize }) => {
      if (!name.startsWith(base)) {
        const external = new URL(name)
        return {
          path: external.origin + external.pathname,
          transferBytes: transferSize,
          bodyBytes: encodedBodySize,
          gzipBytes: null,
        }
      }

      const relative = name.slice(base.length)
      const bytes = await readFile(resolve(dist, relative))

      return {
        path: relative,
        transferBytes: transferSize,
        bodyBytes: encodedBodySize,
        gzipBytes: relative.endsWith('.woff2')
          ? bytes.length
          : gzipSync(bytes).length,
      }
    }),
  )
}

async function measureRun(browser, base, number, trace) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  })

  try {
    await context.addInitScript(() => {
      window.mushafLayoutShift = 0
      if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) window.mushafLayoutShift += entry.value
          }
        }).observe({ type: 'layout-shift', buffered: true })
      }
    })
    const page = await context.newPage()
    await cdpThrottle(context, page)
    if (trace)
      await context.tracing.start({ screenshots: true, snapshots: true })

    const start = performance.now()
    await page.goto(`${base}mushaf/?page=${number}`, {
      waitUntil: 'domcontentloaded',
    })
    await ready(page, number)
    const cold = performance.now() - start
    const cls = await page.evaluate(() => window.mushafLayoutShift)
    const assets = await assetSizes(page, base)
    const words = page
      .getByRole('region', { name: `Mushaf page ${number}`, exact: true })
      .getByRole('button')
    const count = await words.count()
    const taps = []

    for (const index of [0, 1, Math.floor(count / 2), count - 1]) {
      const word = words.nth(index)
      await word.scrollIntoViewIfNeeded()
      await word.evaluate((button) => {
        window.mushafTap = new Promise((resolve) => {
          button.addEventListener(
            'pointerdown',
            () => {
              const tapStart = performance.now()
              const observer = new MutationObserver(() => {
                if (button.getAttribute('aria-pressed') !== 'true') return

                observer.disconnect()
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => {
                    resolve(performance.now() - tapStart)
                  }),
                )
              })
              observer.observe(button, {
                attributes: true,
                attributeFilter: ['aria-pressed'],
              })
            },
            { once: true },
          )
        })
      })
      await word.tap()
      await page.getByRole('region', { name: 'Selected word' }).waitFor()
      taps.push(await page.evaluate(() => window.mushafTap))
      await page.getByRole('button', { name: 'Close word details' }).click()
    }

    const chooser = page.getByRole('spinbutton', { name: 'Page number' })
    const other = number === 1 ? 302 : 1
    await chooser.fill(String(other))
    await chooser.press('Enter')
    await ready(page, other)
    const warmStart = performance.now()
    await chooser.fill(String(number))
    await chooser.press('Enter')
    await ready(page, number)
    const warm = performance.now() - warmStart
    if (trace)
      await context.tracing.stop({
        path: resolve(output, `page-${number}.zip`),
      })

    return { cold, warm, taps, cls, assets }
  } finally {
    await context.close()
  }
}

await mkdir(output, { recursive: true })
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = `http://127.0.0.1:${server.address().port}/personal-tools/`
let browser

try {
  browser = await chromium.launch({
    executablePath: process.env.QUL_CHROMIUM_PATH,
  })
  const timings = []

  for (const number of samples) {
    const results = []

    for (let run = 0; run < runs; run++) {
      results.push(await measureRun(browser, base, number, run === 0))
    }

    const result = {
      page: number,
      coldMs: summarize(results.map(({ cold }) => cold)),
      warmMs: summarize(results.map(({ warm }) => warm)),
      tapMs: summarize(results.flatMap(({ taps }) => taps)),
      maxCls: Math.max(...results.map(({ cls }) => cls)),
      initialRequests: results[0].assets,
    }
    timings.push(result)
    console.log(
      number,
      result.coldMs.median,
      result.warmMs.median,
      result.tapMs.p95,
      result.maxCls,
    )
  }

  await writeFile(
    resolve(output, 'results.json'),
    JSON.stringify(
      {
        browser: browser.version(),
        conditions: {
          viewportWidth: 390,
          cpuRate: 4,
          downloadMbps: 4,
          uploadMbps: 1,
          latencyMs: 150,
        },
        build: {
          commit: execFileSync('git', ['rev-parse', 'HEAD'], {
            encoding: 'utf8',
          }).trim(),
          entrySha256: createHash('sha256')
            .update(await readFile(resolve(dist, 'mushaf/index.html')))
            .digest('hex'),
        },
        method:
          'Fresh Chromium context per cold run. Warm returns after visiting another sample in the same context. Cold and warm include Playwright automation through two animation frames after readiness. Touch measures pointerdown through two animation frames after the highlight changes. The local server sends gzip-compressed text and original WOFF2 fonts. Transfer bytes include headers.',
        timings,
      },
      null,
      2,
    ),
  )
} finally {
  await browser?.close()
  server.close()
}
