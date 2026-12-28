import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { expectNextOnLeft } from '../../reading-navigation'
import { mockQuranContent } from './content-fixture'

test('shows Next to the left of Previous for verses and chapters', async ({
  page,
}) => {
  await mockQuranContent(page)

  await page.goto('quran-translation-grammar/')

  await expectNextOnLeft(
    page.getByRole('button', { name: 'Next verses' }),
    page.getByRole('button', { name: 'Previous verses' }),
  )
  await expectNextOnLeft(
    page.getByRole('button', { name: /^NEXT/ }),
    page.getByRole('button', { name: /^PREVIOUS/ }),
  )
})

test('gives Read and Chapters equal space on a narrow phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await mockQuranContent(page)

  await page.goto('quran-translation-grammar/')

  const read = await page
    .getByRole('button', { name: 'Read', pressed: true })
    .boundingBox()
  const chapters = await page
    .getByRole('button', { name: 'Chapters' })
    .boundingBox()

  if (!read || !chapters) throw new Error('Expected both reader destinations')

  expect(read.width).toBeCloseTo(chapters.width, 0)
  expect(read.y).toBe(chapters.y)
})

test('passes the contrast check halfway through the switch to Chapters', async ({
  page,
}) => {
  await mockQuranContent(page)
  await page.goto('quran-translation-grammar/')
  await page.addStyleTag({ content: ':root { --theme-motion-fast: 10s; }' })
  await page.getByRole('button', { name: 'Chapters' }).click()
  await page
    .getByRole('navigation', { name: 'Reader controls' })
    .evaluate((element) => {
      element.getAnimations({ subtree: true }).forEach((animation) => {
        animation.pause()
        animation.currentTime = 5000
      })
    })
  const accessibility = await new AxeBuilder({ page })
    .include('[aria-label="Reader controls"]')
    .withRules(['color-contrast'])
    .analyze()
  expect(accessibility.violations).toEqual([])
})

test('passes the contrast check when the pointer rests on Read', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Hover contrast requires a mouse-capable browser.')
  // Browser risk: generated utility specificity can override the pressed colour on hover.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockQuranContent(page)
  await page.goto('quran-translation-grammar/')
  const selected = page.getByRole('button', { name: 'Read', pressed: true })
  await selected.hover()
  const accessibility = await new AxeBuilder({ page })
    .include('[aria-label="Reader controls"]')
    .withRules(['color-contrast'])
    .analyze()
  expect(accessibility.violations).toEqual([])
})
