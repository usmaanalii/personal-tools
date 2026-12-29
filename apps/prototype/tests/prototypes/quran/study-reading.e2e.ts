import { expect, test, type Page } from '@playwright/test'
import type { StudyQuestion } from '../../../src/features/study/study-question-client'
import {
  buildReadingExample,
  buildExplanationExample,
} from '../../../quran-questions-recall/test-utils/saved-comparison'
import { mockGoogleSignIn } from './sign-in-fixture'

async function openAdaptive(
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
    '**/rest/v1/prototype_quran_questions_recall__questions?**',
    (route) => route.fulfill({ json: records }),
  )

  await page.goto(`./quran-questions-recall/?page=${number}`)
  await page
    .getByRole('link', { name: 'Sign in to save private questions' })
    .click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  const settings = page.getByRole('button', { name: 'Reading settings' })
  await page.getByRole('button', { name: 'Log mistakes' }).waitFor()
  await settings.click()
  await page.getByRole('button', { name: 'Adaptive' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(
    page
      .getByRole('region', { name: `Page ${number}` })
      .locator('canvas')
      .first(),
  ).toBeVisible()

  return settings
}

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

  const settings = await openAdaptive(page, baseURL, 1, [question])
  const passage = page.getByRole('region', { name: 'Page 1' })
  await expect(
    passage.getByRole('button', { name: question.answer }),
  ).toBeVisible()

  await page.getByRole('link', { name: 'Recall', exact: true }).click()
  await page.getByRole('button', { name: 'Start missing-word recall' }).click()

  await expect(passage.locator('canvas').first()).toBeVisible()
  await expect(passage.getByText('Missing word')).toHaveCount(1)
  expect(await passage.ariaSnapshot()).not.toContain(question.answer)

  await settings.click()
  await page.getByRole('button', { name: 'Increase text size' }).click()
  await page.getByRole('button', { name: 'Done' }).click()

  await expect(passage.getByText('Missing word')).toHaveCount(1)
  expect(await passage.ariaSnapshot()).not.toContain(question.answer)

  await page.getByRole('button', { name: 'Reveal answer' }).click()

  await expect(passage.getByText('Missing word')).toHaveCount(0)
  expect(await passage.ariaSnapshot()).toContain(question.answer)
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

test('guests can reflow the study page without adding inactive word buttons', async ({
  page,
}) => {
  await page.goto('./quran-questions-recall/?page=1')
  await page
    .getByRole('link', { name: 'Sign in to save private questions' })
    .waitFor()

  await page.getByRole('button', { name: 'Reading settings' }).click()
  await page.getByRole('button', { name: 'Adaptive' }).click()
  await page.getByRole('button', { name: 'Done' }).click()

  const passage = page.getByRole('region', { name: 'Page 1' })
  await expect(passage.locator('canvas').first()).toBeVisible()
  await expect(passage.getByRole('button', { name: 'بِسۡمِ' })).toHaveCount(0)
  expect(await passage.ariaSnapshot()).toContain('بِسۡمِ')
})
