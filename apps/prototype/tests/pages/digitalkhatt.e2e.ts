import { expect, test } from '@playwright/test'
import { expectNextOnLeft } from '../reading-navigation'

test('dragging the page narrower shrinks the print and reflows Adaptive at the same zoom', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Compare' }).click()

  const print = page.getByRole('region', { name: 'Page 3' })
  const lines = page.getByRole('region', { name: 'Adaptive' }).locator('canvas')
  await expect(lines.first()).toBeVisible()
  const originalLines = await lines.count()
  const originalWidth = await print.evaluate((sheet) => sheet.clientWidth)
  const slider = page.getByRole('slider', { name: 'Page width' })
  await expect(slider).toBeVisible()
  const track = await slider.evaluate((input) => {
    const { left, right, top, height } = input.getBoundingClientRect()

    return { left, right, middle: top + height / 2 }
  })

  await page.mouse.move(track.right - 8, track.middle)
  await page.mouse.down()
  await page.mouse.move(track.left + 12, track.middle, { steps: 8 })
  await page.mouse.up()

  expect(await print.evaluate((sheet) => sheet.clientWidth)).toBeLessThan(
    originalWidth,
  )
  await expect.poll(() => lines.count()).toBeGreaterThan(originalLines)
  await expect(page.getByText('Adaptive 100%')).toBeVisible()
})

test('the width slider scales a height-limited desktop sheet to 60% with Home', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./digitalkhatt/?page=3')
  const print = page.getByRole('region', { name: 'Page 3' })
  const original = await print.evaluate(
    (sheet) => sheet.getBoundingClientRect().width,
  )

  await page.getByRole('slider', { name: 'Page width' }).press('Home')

  await expect(page.getByText('Page width 60%')).toBeVisible()
  expect(
    await print.evaluate((sheet) => sheet.getBoundingClientRect().width),
  ).toBeCloseTo(original * 0.6, 0)
})

test('places the printed sheet at least 280px wide to the left of adaptive text in landscape', async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Compare' }).click()

  const printed = page.getByRole('region', { name: 'Page 3' })
  const adaptive = page.getByRole('region', { name: 'Adaptive' })
  await expect(adaptive.locator('canvas').first()).toBeVisible()

  const sheet = await printed.boundingBox()
  const pane = await adaptive.boundingBox()
  expect(sheet?.width).toBeGreaterThanOrEqual(280)
  expect(sheet?.x).toBeLessThan(pane?.x ?? 0)
})

test('shows printed page 3 and adaptive text in the embedded catalogue', async ({
  page,
}) => {
  await page.goto(
    './storybook/iframe.html?id=prototypes-digitalkhatt--compare&viewMode=story',
  )

  await expect(page.getByRole('region', { name: 'Page 3' })).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Adaptive' }).locator('canvas').first(),
  ).toBeVisible()
})

test('offers the printed page when DigitalKhatt cannot load its font data', async ({
  page,
}) => {
  await page.route('**/*dkayahwasm*.data*', (route) => route.abort())
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Adaptive' }).click()

  await expect(page.getByRole('alert')).toContainText(
    'Adaptive text is unavailable',
  )
  await page.getByRole('button', { name: 'Strict Mushaf' }).click()

  await expect(page.getByRole('region', { name: 'Page 3' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

for (const viewport of [
  { width: 390, height: 780 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`fits the complete printed page after refresh and reflows the comparison at ${viewport.width} × ${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await page.goto('./digitalkhatt/?page=3')
    await expect(page.getByRole('region', { name: 'Page 3' })).toBeVisible()
    await page.reload()

    const strict = page.getByRole('region', { name: 'Strict Mushaf' })
    await expect(strict.getByRole('region', { name: 'Page 3' })).toBeVisible()
    expect(
      await strict.evaluate((node) => node.scrollHeight - node.clientHeight),
    ).toBeLessThanOrEqual(1)
    const originalWidth = await strict
      .getByRole('region', { name: 'Page 3' })
      .evaluate((node) => node.clientWidth)

    const next = page.getByRole('button', { name: 'Next page' })
    const previous = page.getByRole('button', { name: 'Previous page' })
    await expectNextOnLeft(next, previous)
    await next.click()
    await expect(page.getByRole('region', { name: 'Page 4' })).toBeVisible()
    await previous.click()
    await page.getByRole('button', { name: 'Compare' }).click()

    const pane = page.getByRole('region', { name: 'Adaptive' })
    const renderedLines = pane.locator('canvas')
    await expect(renderedLines.first()).toBeVisible()
    const before = await renderedLines.count()
    const printed = await strict
      .getByRole('region', { name: 'Page 3' })
      .boundingBox()
    expect(printed?.width).toBeCloseTo(originalWidth, 0)
    expect(await pane.evaluate((node) => node.clientHeight)).toBeGreaterThan(
      (await strict.evaluate((node) => node.clientHeight)) * 1.4,
    )

    await page.getByRole('button', { name: 'Zoom in' }).click()
    await page.getByRole('button', { name: 'Zoom in' }).click()

    await expect.poll(() => renderedLines.count()).toBeGreaterThan(before)
    expect(
      await strict.getByRole('region', { name: 'Page 3' }).boundingBox(),
    ).toEqual(printed)
    expect(
      await pane.evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBe(0)
  })
}
