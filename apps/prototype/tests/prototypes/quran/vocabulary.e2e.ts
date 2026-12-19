import { expect, test } from '@playwright/test'

test('opens and refreshes the vocabulary reader directly', async ({ page }) => {
  await page.goto('quran-vocabulary/?page=1')

  await expect(
    page.getByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()

  await page.reload()

  await expect(
    page.getByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'بِسۡمِ' }).click()

  await expect(page.getByText('In (the) name', { exact: true })).toBeVisible()
})

test.describe('touch navigation', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })

  test('turns a page by touch and still opens a word by tapping', async ({
    page,
  }) => {
    await page.goto('quran-vocabulary/?page=1')
    const firstPage = page.getByRole('region', { name: 'Mushaf page 1' })

    await expect(firstPage).toBeVisible()

    const bounds = await firstPage.boundingBox()

    if (!bounds) throw new Error('The Mushaf page has no bounds')

    const y = bounds.y + bounds.height / 2
    const touch = await page.context().newCDPSession(page)

    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 100, y }],
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 250, y }],
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })

    const secondPage = page.getByRole('region', { name: 'Mushaf page 2' })
    await expect(secondPage).toBeVisible()

    await secondPage.getByRole('button').first().tap()

    await expect(
      page.getByRole('dialog', { name: 'Word details' }),
    ).toBeVisible()
  })
})
