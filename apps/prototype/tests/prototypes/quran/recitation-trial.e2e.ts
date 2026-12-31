import { readFile } from 'node:fs/promises'
import { devices, expect, test } from '@playwright/test'

test.describe('iPhone import', () => {
  test.use({ userAgent: devices['iPhone 13'].userAgent })

  test('shows Choose M4A and a Voice Memos drag hint without a paste field', async ({
    page,
  }) => {
    await page.goto('./recitation-trial/')

    await expect(page.getByRole('button', { name: 'Choose M4A' })).toBeEnabled()
    await expect(page.getByText(/In Voice Memos, drag/)).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Paste M4A' })).toHaveCount(
      0,
    )
  })

  test('plays a recording dropped on the empty trial and restores the hint on close', async ({
    page,
  }) => {
    await page.goto('./recitation-trial/')
    const hint = page.getByText(/In Voice Memos, drag/)
    const audio = page.getByLabel('Original audio')

    await hint.drop({ files: 'tests/prototypes/quran/rumble.m4a' })
    await audio.evaluate((player: HTMLAudioElement) => player.play())

    await expect(audio).toHaveJSProperty('paused', false)
    await expect(hint).toBeHidden()

    await page.getByRole('button', { name: 'Close memo' }).click()

    await expect(hint).toBeVisible()
  })
})

test('shows one Al-Ikhlas suggestion and plays the original after an offline reload', async ({
  page,
  context,
  baseURL,
  browserName,
}) => {
  // The graph repeats 112:1–2 in padding. Only a single input padding frame
  // and decoding up to out_lengths give one suggestion.
  const files = new Map([
    [
      'onnx/model_int8.onnx',
      await readFile('tests/prototypes/quran/synthetic-ctc.onnx'),
    ],
    ['onnx/fb.bin', Buffer.alloc(80 * 257 * 4)],
    ['vocab.json', Buffer.from(JSON.stringify([...'قل هواحدصم']))],
  ])

  const requests: string[] = []

  // WebKit adds cookies after route interception. Chromium exposes them here.
  if (browserName === 'chromium') {
    const preview = {
      name: 'preview',
      value: 'allowed',
      url: new URL('/', baseURL).href,
    }

    await context.addCookies([preview])
    await page.route(
      /\/(sizes\.json|recognition\.worker-[^/]+\.js|ort-wasm-[^/]+\.wasm)$/,
      async (route) => {
        const cookie = await route.request().headerValue('cookie')

        return cookie === `${preview.name}=${preview.value}`
          ? route.continue()
          : route.fulfill({ status: 401 })
      },
    )
  }

  page.on('request', (request) => {
    if (request.url().startsWith('https://huggingface.co/'))
      requests.push(request.url())
  })

  await page.route('https://huggingface.co/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const headers = { 'access-control-allow-origin': '*' }

    if (path.startsWith('/api/'))
      return route.fulfill({
        headers,
        json: {
          sha: path.split('/').at(-1),
          cardData: { license: 'cc-by-4.0' },
          siblings: Array.from(files, ([rfilename, body]) => ({
            rfilename,
            size: body.length,
          })),
        },
      })

    const file = path.split('/resolve/')[1]?.split('/').slice(1).join('/')
    const body = files.get(file ?? '')

    return body ? route.fulfill({ body, headers }) : route.abort()
  })

  await page.goto('./recitation-trial/')
  const button = (name: string | RegExp) => page.getByRole('button', { name })

  await button('Check download size').click()

  await expect(button(/Download .*MB/)).toBeVisible()
  expect(requests).toHaveLength(1)

  await button(/Download .*MB/).click()

  await expect(page.getByText('Ready offline')).toBeVisible({ timeout: 15000 })

  await context.setOffline(true)
  await page.reload()
  await page
    .getByLabel('Choose M4A')
    .setInputFiles('tests/prototypes/quran/rumble.m4a')
  await button('Analyse memo').click()

  await expect(page.getByText('Al-Ikhlas 112:1–2')).toBeVisible({
    timeout: 15000,
  })

  await button('Hear start').click()

  await expect(page.getByLabel('Original audio')).toHaveJSProperty(
    'paused',
    false,
  )
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
  expect(requests).toHaveLength(4)

  await button('Remove model').click()

  await expect(page.getByText('Model removed.')).toBeVisible()

  await page.reload()

  await expect(button('Check download size')).toBeVisible()
})

test('reopens the manual sheet offline after a first visit without downloading recognition', async ({
  page,
  context,
}) => {
  await page.goto('./recitation-trial/')
  await expect(
    page.getByRole('button', { name: 'Check download size' }),
  ).toBeVisible()
  await page.waitForFunction(
    async () => !!(await navigator.serviceWorker.ready).active,
    undefined,
    { timeout: 6000 },
  )
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'Enter manually' }).click()
  await expect(page.getByRole('combobox', { name: 'Surah' })).toBeVisible()
})
