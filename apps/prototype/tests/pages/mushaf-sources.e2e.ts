import { expect, test } from '@playwright/test'
import { getMushafWords } from '../reading-navigation'

test('requests both neighbouring QUL pages in advance and reuses page 20 on the next turn', async ({
  page,
}) => {
  const downloads: string[] = []
  page.on('requestfinished', (request) => {
    const path = new URL(request.url()).pathname
    const asset = path.match(/\/qul-1405h\/(p(?:18|20)\.(?:json|woff2))$/)?.[1]

    if (asset) downloads.push(asset)
  })

  const neighbours = ['p18.json', 'p18.woff2', 'p20.json', 'p20.woff2']

  await page.goto('./mushaf-reader/?page=19')

  await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()
  await expect.poll(() => downloads.toSorted()).toEqual(neighbours)

  await page.keyboard.press('ArrowLeft')

  await expect(page.getByRole('region', { name: 'Page 20' })).toBeVisible()
  expect(downloads.toSorted()).toEqual(neighbours)
})

test('records font processing time after the QUL page font downloads', async ({
  page,
}) => {
  await page.goto('./mushaf-reader/?page=19')
  await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()

  const timings = await page.evaluate(() => {
    const font = performance
      .getEntriesByType('resource')
      .find((entry) => entry.name.endsWith('/qul-1405h/p19.woff2'))
    const [processing] = performance.getEntriesByName(
      'Mushaf font QulPage19',
      'measure',
    )

    if (!font || !processing) throw new Error('Missing font timing')

    return {
      downloaded: font.startTime + font.duration,
      started: processing.startTime,
    }
  })

  expect(timings.started).toBeGreaterThanOrEqual(timings.downloaded)
})

test('keeps the first word beside its reference on a phone and restores focus after closing its aayah sources', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./mushaf-reader/?page=19')
  const sheet = page.getByRole('region', { name: 'Page 19' })
  const word = getMushafWords(sheet).first()
  const strip = page.getByRole('region', { name: 'Selected word' })
  const action = strip.getByRole('button', { name: 'Translation and tafsir' })

  await word.press('Enter')

  const reference = strip.getByText('2:120:1')
  const arabic = strip.getByText('وَلَن')
  const [wordBottom, referenceTop] = await Promise.all([
    arabic.evaluate((node) => node.getBoundingClientRect().bottom),
    reference.evaluate((node) => node.getBoundingClientRect().top),
  ])

  expect(referenceTop).toBeLessThan(wordBottom)

  await action.press('Enter')

  const panel = page.getByRole('dialog', { name: 'Translation and tafsir' })
  await expect(panel).toContainText('Aayah 2:120')
  await expect(
    panel.getByRole('button', { name: 'Close translation and tafsir' }),
  ).toBeFocused()

  await page.keyboard.press('Escape')

  await expect(action).toBeFocused()
  await expect(word).toHaveAttribute('aria-pressed', 'true')
})
