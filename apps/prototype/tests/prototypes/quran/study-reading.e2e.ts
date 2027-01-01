import { expect, test, type Page } from '@playwright/test'
import type { StudyQuestion } from '../../../src/features/study/study-question-client'
import {
  buildReadingExample,
  buildExplanationExample,
} from '../../../quran-questions-recall/test-utils/saved-comparison'
import variants from '../../../quran-questions-recall/test-utils/al-isra-alternatives.json'
import { mockGoogleSignIn } from './sign-in-fixture'
import { buildSequenceExample } from '../../../quran-questions-recall/test-utils/saved-sequence'

async function openReadingSettings(page: Page) {
  const settings = page.getByRole('button', { name: 'Reading settings' })
  await expect(settings).toHaveCount(0)

  await page.getByRole('button', { name: 'Page menu' }).click()
  await settings.click()
}

async function signInToReader(
  page: Page,
  baseURL: string | undefined,
  number: number,
  questions: readonly Partial<StudyQuestion>[],
) {
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'reading-fixture',
  )

  const records = questions.map((question) => ({
    id: crypto.randomUUID(),
    page: null,
    edition: null,
    surah: null,
    aayah: null,
    word: null,
    ...question,
  }))

  await page.route(
    '**/rest/v1/prototype_quran_questions_recall__questions**',
    (route) => {
      if (route.request().method() === 'POST')
        records.push(route.request().postDataJSON())
      return route.fulfill({ json: records })
    },
  )

  await page.goto(`./quran-questions-recall/?page=${number}`)
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  await page.getByRole('region', { name: `Page ${number}` }).waitFor()
}

async function openAdaptive(
  page: Page,
  baseURL: string | undefined,
  number: number,
  questions: readonly Partial<StudyQuestion>[],
) {
  await signInToReader(page, baseURL, number, questions)
  await openReadingSettings(page)
  await page.getByRole('button', { name: 'Adaptive' }).click()
  await expect(page.getByRole('button', { name: 'Done' })).toBeInViewport({
    ratio: 1,
  })
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(
    page
      .getByRole('region', { name: `Page ${number}` })
      .locator('canvas')
      .first(),
  ).toBeVisible()
}

test('Library keeps search in view and returns to the same question at the same scroll position', async ({
  page,
  baseURL,
}) => {
  const questions = Array.from(
    { length: 16 },
    (_, index): Partial<StudyQuestion> => ({
      question: `Opening exercise ${index + 1}`,
      answer: null,
      edition: 'qul-1405h',
      page: 1,
      surah: 1,
      aayah: 1,
    }),
  )

  await signInToReader(page, baseURL, 1, questions)
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Library' }).click()
  const search = page.getByRole('searchbox', { name: 'Search questions' })
  await search.fill('opening')
  await page
    .getByText(/بِسۡمِ ٱللَّهِ/)
    .first()
    .waitFor()

  const row = page.getByRole('link', { name: 'Opening exercise 12' })
  await row.focus()
  const position = await page.evaluate(() => window.scrollY)

  expect(position).toBeGreaterThan(0)
  await expect(search).toBeInViewport({ ratio: 1 })

  await row.press('Enter')
  await page.getByRole('button', { name: 'Close question' }).press('Enter')

  await expect(row).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(position)
})

test('Ask attaches the word tapped after a pinch and keeps the question in view as lines resize', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openAdaptive(page, baseURL, 3, [])
  const word = page.getByRole('button', { name: 'سَوَآءٌ', exact: true })
  await word.waitFor()
  const passage = page.getByRole('region', { name: 'Page 3' })
  const firstLine = await passage.locator('canvas').first().boundingBox()

  if (!firstLine) throw new Error('Missing first line')

  const device = await page.context().newCDPSession(page)
  await device.send('Emulation.setTouchEmulationEnabled', { enabled: true })

  for (let step = 0; step <= 10; step++) {
    await device.send('Input.dispatchTouchEvent', {
      type: step ? 'touchMove' : 'touchStart',
      touchPoints: [
        { x: 145 - step * 5, y: 400 },
        { x: 245 + step * 5, y: 400 },
      ],
    })

    const offset = await word.evaluate((button) => {
      const line = button.parentElement
        ?.querySelector('dk-text')
        ?.shadowRoot?.querySelector('canvas')

      if (!line) throw new Error('Missing adaptive line')

      return (
        button.getBoundingClientRect().height -
        line.getBoundingClientRect().height
      )
    })

    expect(Math.abs(offset)).toBeLessThan(1)
  }

  await device.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })

  await device.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: firstLine.x + firstLine.width - 12, y: firstLine.y + 20 },
    ],
  })

  await device.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })

  await page.getByRole('button', { name: 'Ask' }).click()
  await expect(page.getByRole('radio', { name: /Word.*إِنَّ/ })).toBeChecked()
  const question = page.getByRole('textbox', { name: 'Question', exact: true })
  await expect(question).toBeFocused()
  const lineCount = () => passage.locator('canvas').count()
  const before = await lineCount()

  await page.setViewportSize({ width: 320, height: 844 })

  await expect.poll(lineCount).toBeGreaterThan(before)
  await expect(question).toBeInViewport({ ratio: 1 })
})

test('the selected mistake stays in view when Adaptive wraps onto more lines', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openAdaptive(page, baseURL, 3, [])
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('button', { name: 'Mistake history' }).click()
  await page.getByRole('button', { name: 'Log mistakes' }).click()
  await page.getByRole('button', { name: 'سَوَآءٌ', exact: true }).click()
  const heading = page.getByRole('heading', { name: 'Log mistake' })
  await expect(page.getByRole('dialog').getByText('2:6:4')).toBeVisible()
  await expect(heading).toBeFocused()
  const passage = page.getByRole('region', {
    name: 'Page 3',
    includeHidden: true,
  })
  const lineCount = () => passage.locator('canvas').count()
  const before = await lineCount()

  await page.setViewportSize({ width: 320, height: 844 })

  await expect.poll(lineCount).toBeGreaterThan(before)
  await expect(heading).toBeInViewport({ ratio: 1 })

  const selected = passage.getByRole('button', {
    pressed: true,
    includeHidden: true,
  })
  const sheet = page.getByRole('dialog')

  await expect(selected).toBeInViewport({ ratio: 1 })
  await expect
    .poll(async () => {
      const [word, panel] = await Promise.all([
        selected.boundingBox(),
        sheet.boundingBox(),
      ])

      if (!word || !panel)
        throw new Error('Expected the selected word and its sheet')

      return word.y + word.height <= panel.y || word.y >= panel.y + panel.height
    })
    .toBe(true)
})

test('Adaptive carries from the reader to missing-word recall and conceals the answer until reveal', async ({
  page,
  baseURL,
}) => {
  const question = {
    question: 'Which word opens the first aayah?',
    answer: 'بِسۡمِ',
    page: 1,
    edition: 'qul-1405h',
    surah: 1,
    aayah: 1,
    word: '1:1:1',
  } satisfies Partial<StudyQuestion>

  await openAdaptive(page, baseURL, 1, [question])
  const passage = page.getByRole('region', { name: 'Page 1' })
  await expect(
    passage.getByRole('button', { name: question.answer }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Recall', exact: true }).click()
  await page.getByRole('radio', { name: 'Missing word' }).check()
  await page.getByRole('button', { name: 'Start recall' }).click()

  await expect(passage.locator('canvas').first()).toBeVisible()
  await expect(passage.getByText('Missing word')).toHaveCount(1)
  expect(await passage.ariaSnapshot()).not.toContain(question.answer)

  await openReadingSettings(page)
  await page.getByRole('button', { name: 'Increase text size' }).click()
  await page.getByRole('button', { name: 'Done' }).click()

  await expect(passage.getByText('Missing word')).toHaveCount(1)
  expect(await passage.ariaSnapshot()).not.toContain(question.answer)

  await page.getByRole('button', { name: 'Reveal answer' }).click()

  await expect(passage.getByText('Missing word')).toHaveCount(0)
  expect(await passage.ariaSnapshot()).toContain(question.answer)
})

async function openPagePractice(page: Page) {
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('button', { name: 'Compare and recall' }).click()
}

test('both sequence references fit on one recall line at 320px', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 844 })

  await openAdaptive(page, baseURL, 310, [buildSequenceExample()])
  await openPagePractice(page)

  const first = page.getByRole('button', { name: 'Recall 19:65' })
  const second = page.getByRole('button', { name: 'Recall 19:66' })
  const start = await first.boundingBox()
  const end = await second.boundingBox()

  if (!start || !end) throw new Error('Missing sequence references')

  expect(end.y).toBe(start.y)
  expect(end.x).toBeGreaterThanOrEqual(start.x + start.width)
  expect(end.x + end.width).toBeLessThanOrEqual(320)
  await expect(first).toHaveText('19:65')
  await expect(second).toHaveText('19:66')
})

test('adaptive practice reveals only the selected answer and keeps the other covered in Strict', async ({
  page,
  baseURL,
}) => {
  await openAdaptive(page, baseURL, 9, [
    buildReadingExample(),
    buildExplanationExample(),
  ])
  const reader = page.getByRole('region', { name: 'Page 9' })
  await expect(reader.getByText('Missing word')).toHaveCount(7)

  await openPagePractice(page)
  await page.getByRole('button', { name: 'Recall 2:58' }).click()

  const panel = page.getByRole('dialog')
  const passage = panel.getByRole('region', { name: 'Page 9' })
  await expect(passage.locator('canvas').first()).toBeVisible()
  await expect(passage.getByText('Missing word')).toHaveCount(7)
  expect(await passage.ariaSnapshot()).not.toContain('حِطَّةٞ')

  await panel.getByRole('button', { name: 'Reveal answer' }).click()

  await expect(passage.getByText('Missing word')).toHaveCount(1)
  expect(await passage.ariaSnapshot()).toContain('حِطَّةٞ')
  expect(await passage.ariaSnapshot()).not.toContain('فَكُلُواْ')

  await panel.getByRole('button', { name: 'Reading settings' }).click()
  await page.getByRole('button', { name: 'Strict Mushaf', exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()

  await expect(passage.locator('canvas')).toHaveCount(0)
  await expect(passage.getByText('Missing word')).toHaveCount(1)
  expect(await passage.ariaSnapshot()).not.toContain('فَكُلُواْ')
})

test('adaptive comparison brings the covered words into view on both pages', async ({
  page,
  baseURL,
}) => {
  await openAdaptive(page, baseURL, 9, [buildReadingExample()])
  await openPagePractice(page)
  await page.getByRole('button', { name: 'Recall 2:58' }).click()
  const panel = page.getByRole('dialog')
  const passage = panel.getByRole('region')

  await expect(passage.locator('canvas').first()).toBeVisible()
  await expect(passage.getByText('Missing word')).toHaveCount(6)
  const firstCover = passage.getByText('Missing word').first().locator('..')
  await expect(firstCover).toBeInViewport()

  await panel.getByRole('button', { name: 'Reading settings' }).click()
  await page.getByRole('button', { name: 'Increase text size' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await panel.getByRole('button', { name: '7:161' }).click()

  await expect(passage).toHaveAccessibleName('Page 171')
  await expect(passage.getByText('Missing word')).toHaveCount(3)
  await expect(firstCover).toBeInViewport()
  expect(await passage.ariaSnapshot()).not.toContain('حِطَّةٞ')
})

test('guest actions share the reader colour and restore focus at the same Adaptive word position', async ({
  page,
}) => {
  await page.goto('./quran-questions-recall/?page=1')
  await page.getByRole('region', { name: 'Page 1' }).waitFor()

  await openReadingSettings(page)
  await page.getByRole('button', { name: 'Adaptive' }).click()
  await page.getByRole('button', { name: 'Done' }).click()

  await expect(page.getByRole('button', { name: 'Page menu' })).toBeFocused()
  const passage = page.getByRole('region', { name: 'Page 1' })
  await expect(passage.locator('canvas').first()).toBeVisible()
  const word = passage.getByRole('button', { name: 'بِسۡمِ' })
  const position = await word.boundingBox()

  await word.press('Enter')

  const ask = page.getByRole('link', { name: 'Ask, sign in' })
  const find = page.getByRole('button', { name: 'Find similar' })
  await expect(ask).toBeVisible()
  await expect(ask).toHaveCSS(
    'color',
    await find.evaluate((element) => getComputedStyle(element).color),
  )
  expect(await word.boundingBox()).toEqual(position)

  await page.getByRole('button', { name: 'Close selection' }).press('Enter')

  await expect(word).toBeFocused()
  expect(await word.boundingBox()).toEqual(position)
})

test('returns from the second match in 12:25 to the same result position and original line', async ({
  page,
}) => {
  await page.setViewportSize({
    height: 560,
    width: page.viewportSize()?.width ?? 390,
  })
  await page.goto('./quran-questions-recall/?page=9')
  const word = page.getByRole('button', { name: 'ٱلۡبَابَ', exact: true })
  await expect(word).toBeVisible()
  const line = await word.boundingBox()

  await word.press('Enter')
  await page.getByRole('button', { name: 'Find similar' }).press('Enter')
  await page.getByRole('button', { name: 'All matches' }).press('Enter')
  const result = page.getByRole('button', { name: '12:25 · Word 10' })
  await result.click()
  const compare = page.getByRole('button', { name: 'Compare', exact: true })

  await expect(compare).toBeInViewport({ ratio: 1 })

  await compare.focus()
  const position = await result.boundingBox()

  await compare.press('Enter')
  await page.getByRole('button', { name: 'Open in Mushaf' }).press('Enter')

  const passage = page.getByRole('region', { name: 'Page 238' })
  await expect(
    passage.getByRole('button', { name: 'ٱلۡبَابِۚ', pressed: true }),
  ).toBeFocused()

  await page.getByRole('button', { name: 'Back to results' }).press('Enter')

  await expect(result).toBeFocused()
  expect(await result.boundingBox()).toEqual(position)

  await page.getByRole('button', { name: 'Close search' }).press('Enter')

  await expect(word).toBeFocused()
  expect(await word.boundingBox()).toEqual(line)
})

test('covers both forms on the first printed frame after opening an imported match', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await signInToReader(page, baseURL, 3, [])
  await page.goto('./quran-questions-recall/?view=library')
  await page.getByRole('button', { name: 'Paste a ChatGPT answer' }).click()
  await page
    .getByRole('textbox', { name: 'Capture JSON' })
    .fill(JSON.stringify(variants))
  await page.getByRole('button', { name: 'Preview answer' }).click()
  await page.getByRole('button', { name: 'Save imported answer' }).click()
  await page.getByRole('link', { name: variants.question }).click()

  const firstFrame = page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        function sample() {
          const sheet = document.querySelector('[aria-label="Page 289"]')
          if (sheet?.getBoundingClientRect().height && sheet.textContent)
            resolve(sheet.textContent.split('Missing word').length - 1)
          else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      }),
  )
  await page.getByRole('button', { name: /Open passage 17:68/ }).click()
  await expect(page.getByRole('button', { name: 'Recall 17:68' })).toBeVisible()
  expect(await firstFrame).toBe(9)
  await page.getByRole('button', { name: 'Recall 17:75' }).click()
  const dialog = page.getByRole('dialog')
  const passage = dialog.getByRole('region', { name: 'Page 289' })
  await expect(passage.getByText('Missing word')).toHaveCount(9)
  expect(await dialog.ariaSnapshot()).not.toContain('تَجِدُ')
  await dialog.getByRole('button', { name: 'Reveal answer' }).click()
  await expect(passage.getByText('Missing word')).toHaveCount(0)
  expect(await passage.ariaSnapshot()).toContain('تَجِدُواْ')
})
