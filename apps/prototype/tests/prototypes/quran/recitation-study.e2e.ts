import { expect, test } from '@playwright/test'
import { buildBookPage } from '@prototype/hifz-revision-planner/test-utils/book-page'
import { mockGoogleSignIn } from './sign-in-fixture'
import type { Stored } from '@prototype/hifz-revision-planner/reading-drafts'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'

test.beforeEach(async ({ page, baseURL }) => {
  const scheduled_date = '2026-12-21'
  const id = crypto.randomUUID()
  const { completions, ...entry } = buildBookPage({
    completions: [
      {
        scheduled_date,
        completed_date: scheduled_date,
        mistakes: 1,
        marks: [{ ref: '2:2:6', kind: 'Mistake' }],
      },
      {
        scheduled_date: '2026-12-27',
        completed_date: '2026-12-27',
        mistakes: 1,
        marks: [{ ref: '2:2:6', kind: 'Peek' }],
      },
    ],
  })

  await page.clock.setFixedTime(new Date('2026-12-27T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'study-return',
  )
  const headers = {
    'Content-Range': '0-0/1',
    'Access-Control-Expose-Headers': 'Content-Range',
  }

  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers, json: [{ ...entry, completions }] }),
  )
  await page.route('**/rest/v1/prototype_hifz__drafts?**', (route) =>
    route.fulfill({
      headers,
      json: [
        {
          ...entry,
          scheduled_date,
          user_id: 'cde32903-8a24-4ade-9c2c-9c31cdee3a91',
          id,
          question_id: id,
          edits: null,
          ref: '2:2:6',
        } satisfies Stored,
      ],
    }),
  )
  await page.route(
    '**/rest/v1/prototype_quran_questions_recall__questions?**',
    (route) =>
      route.fulfill({
        json: [
          {
            id,
            question: 'ما الكلمة رقم 6 في الآية 2؟',
            answer: 'هدى',
            word: '2:2:6',
            edition: entry.edition,
            page: entry.page,
            surah: 2,
            aayah: 2,
            reading: [{ page: entry.page }],
          } satisfies StudyQuestion,
        ],
      }),
  )

  await page.goto('./hifz-revision-planner/')
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
})

test('fits the saved question link inside the draft dialog and restores keyboard focus to Today’s reading', async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 720 })

  await page.getByText('Study drafts', { exact: true }).click()
  const reading = page.getByRole('button', {
    name: /Page 2 · 27 Dec 2026.*1 draft/,
  })
  await reading.press('Enter')

  const dialog = page.getByRole('dialog', { name: 'Study questions' })
  await expect(
    dialog.getByRole('link', { name: /Try saved question.*2:2:6/ }),
  ).toBeVisible()
  expect(
    await dialog.evaluate((node) => node.scrollWidth - node.clientWidth),
  ).toBe(0)

  await page.keyboard.press('Escape')

  await expect(reading).toBeFocused()
})

test('returning from a reloaded Study question restores the earlier reading, link focus and book scroll position', async ({
  page,
}) => {
  await page.getByText('Reading results', { exact: true }).click()
  await page.getByText('Earlier readings', { exact: true }).click()
  const trigger = page.getByRole('button', { name: /Study questions.*1 saved/ })
  await trigger.scrollIntoViewIfNeeded()
  await page.evaluate(() => document.fonts.ready)
  await trigger.click()
  const link = page.getByRole('link', { name: /Open in Study.*2:2:6/ })
  await expect(link).toBeVisible()
  const questionUrl = await link.getAttribute('href')

  if (!questionUrl) throw new Error('Missing Study link')
  const position = () => page.evaluate(() => window.scrollY)
  const before = await position()

  await link.click()
  const back = page.getByRole('link', { name: 'Back to page 2 in Planner' })
  await expect(back).toBeVisible()
  await page.reload()
  await back.click()

  await expect(link).toBeFocused({ timeout: 5000 })
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect.poll(position).toBe(before)

  await page.getByText('Earlier readings', { exact: true }).click()
  await expect(trigger).toBeHidden()
  await page.goto(questionUrl)
  await back.click()

  await expect(link).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeInViewport()
})
