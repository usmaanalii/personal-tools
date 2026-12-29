import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('refreshes offline, runs the WASM worker and plays the original without sending the memo', async ({
  page,
  context,
}) => {
  // A Constant graph accepts NeMo inputs and emits fixed CTC scores for 112:1–2.
  const files = new Map([
    [
      'onnx/model_int8.onnx',
      await readFile('tests/prototypes/quran/synthetic-ctc.onnx'),
    ],
    ['onnx/fb.bin', Buffer.alloc(80 * 257 * 4)],
    ['vocab.json', Buffer.from(JSON.stringify([...'قل هواحدصم']))],
  ])
  const requests: string[] = []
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
