import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import maryam from '../public/qul-1405h/p310.json'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import type { Chapter } from '../src/features/quran/quran-api'
import {
  accountId,
  deferChapterRequest,
  questions,
  openQuestionTools,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'
import { buildQuestion } from './test-utils/study-recall-testing'

function renderQuestion(question = buildQuestion()) {
  onTestFinished(() => localStorage.clear())
  mockPageFontAndGetRegistry()
  server.use(
    http.get(
      getQulAssetUrl('p320.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
    http.get(questions, () => HttpResponse.json([question])),
    http.get(
      new URL('/functions/v1/quran-reader/v3/chapters', questions).href,
      () =>
        HttpResponse.json({
          items: [
            ...chapters,
            {
              id: 19,
              name: 'Maryam',
              arabic: 'مريم',
              meaning: 'Mary',
              verses: 98,
              place: 'Meccan',
            } satisfies Chapter,
          ],
        }),
    ),
  )

  return renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${question.id}`,
  )
}

async function openMapEditor(
  user: ReturnType<typeof renderQuestion>['user'],
  action: 'Add section' | 'Add transition',
  view: Pick<typeof screen, 'findByText' | 'findByRole' | 'getByRole'> = screen,
) {
  await openQuestionTools(user, view)
  const tool =
    action === 'Add section' ? 'Memorisation map' : 'Practise transitions'
  await user.click(await view.findByText(tool))
  await user.click(view.getByRole('button', { name: action }))
}

it('opens only the section fields from an empty map', async () => {
  const { user } = renderQuestion()
  await openQuestionTools(user)
  await user.click(await screen.findByText('Memorisation map'))

  expect(screen.queryByRole('textbox', { name: 'Theme' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Add section' }))

  expect(screen.getByLabelText('Theme')).toHaveFocus()
  expect(screen.getByLabelText('Aayah range')).toBeVisible()
  expect(screen.getByLabelText('Cue (optional)')).toBeVisible()
  expect(screen.queryByRole('textbox', { name: 'Preceding aayah' })).toBeNull()
})

it('reopens the map under its surah in the order sections were added', async () => {
  const question = buildQuestion({ passages: [{ surah: 1, start: 6, end: 6 }] })
  const { user, unmount } = renderQuestion(question)
  const first = 'الدعاء'
  const second = 'الحمد'
  const cue = 'Closing cue'
  await openMapEditor(user, 'Add section')

  await user.type(screen.getByLabelText('Theme'), first)
  await user.type(screen.getByLabelText('Aayah range'), '١:٦–٧')
  await user.type(screen.getByLabelText('Cue (optional)'), cue)
  await user.click(screen.getByRole('button', { name: 'Save section' }))
  await screen.findByText(first)
  await user.click(screen.getByRole('button', { name: 'Add section' }))
  await user.type(screen.getByLabelText('Theme'), second)
  await user.type(screen.getByLabelText('Aayah range'), '1:1–3')
  await user.click(screen.getByRole('button', { name: 'Save section' }))
  await screen.findByText(second)
  unmount()
  renderQuestion(question)
  await openQuestionTools(user)
  await user.click(await screen.findByText('Memorisation map'))

  const map = screen.getByRole('list', { name: 'Map sections' })
  expect(screen.getByRole('heading', { name: 'Al-Fatihah' })).toBeVisible()
  expect(map).toHaveAttribute('dir', 'rtl')
  const sections = within(map).getAllByRole('listitem')
  expect(sections).toHaveLength(2)
  expect(sections[0]).toHaveTextContent(`1:6–7 ${first} ${cue}`)
  expect(sections[1]).toHaveTextContent(`1:1–3 ${second}`)
  expect(map).not.toHaveTextContent(/QUL|Foundation|Page/)

  await user.click(screen.getByRole('button', { name: 'Hide themes' }))

  expect(map).toHaveTextContent(/1:6–7.*1:1–3/)
  expect(map).not.toHaveTextContent(first)
  expect(map).not.toHaveTextContent(second)

  await user.click(screen.getByRole('button', { name: 'Reveal themes' }))

  const restored = within(map).getAllByRole('listitem')

  expect(restored[0]).toHaveTextContent(`1:6–7 ${first} ${cue}`)
  expect(restored[1]).toHaveTextContent(`1:1–3 ${second}`)
})

it('appends a section after one saved in another tab', async () => {
  const question = buildQuestion()
  const first = renderQuestion(question)
  const firstMap = within(first.container)
  const earlier = 'Beginning'
  const later = 'Ending'
  await openMapEditor(first.user, 'Add section', firstMap)
  await first.user.type(firstMap.getByLabelText('Theme'), earlier)
  await first.user.type(firstMap.getByLabelText('Aayah range'), '1:1')
  const second = renderQuestion(question)
  await openMapEditor(second.user, 'Add section', within(second.container))

  await first.user.click(firstMap.getByRole('button', { name: 'Save section' }))
  await firstMap.findByText(earlier)
  first.unmount()

  await second.user.type(screen.getByLabelText('Theme'), later)
  await second.user.type(screen.getByLabelText('Aayah range'), '1:7')
  await second.user.click(screen.getByRole('button', { name: 'Save section' }))
  await screen.findByText(later)

  const sections = screen.getAllByRole('listitem')
  expect(sections[0]).toHaveTextContent(earlier)
  expect(sections[1]).toHaveTextContent(later)
})

it.each([
  ['Add section', 'Aayah range', 'Save section', '1:8'],
  ['Add transition', 'Preceding aayah', 'Save transition', '1:7'],
] as const)(
  'keeps Page menu focused when %s rejects a delayed reference',
  async (panel, label, action, value) => {
    const { user } = renderQuestion()
    const pending = deferChapterRequest()

    await openMapEditor(user, panel)

    if (panel === 'Add section')
      await user.type(screen.getByLabelText('Theme'), 'Closing')

    const input = screen.getByLabelText(label)
    const menu = screen.getByRole('button', { name: 'Page menu' })
    await user.type(input, value)

    await user.click(screen.getByRole('button', { name: action }))
    menu.focus()
    pending.resolve(HttpResponse.json({ items: chapters }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/aayah/)
    expect(menu).toHaveFocus()
    expect(input).toHaveValue(value)
  },
)

it('keeps the draft editable when the range exceeds the final aayah', async () => {
  const { user } = renderQuestion()
  const theme = 'Closing'
  await openMapEditor(user, 'Add section')
  const range = screen.getByLabelText('Aayah range')
  await user.type(screen.getByLabelText('Theme'), theme)
  await user.type(range, '1:6–8')

  await user.click(screen.getByRole('button', { name: 'Save section' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/valid aayah/)
  expect(range).toHaveFocus()
  expect(screen.getByLabelText('Theme')).toHaveValue(theme)
  await user.keyboard('{End}{Backspace}7')
  await user.click(screen.getByRole('button', { name: 'Save section' }))

  expect(await screen.findByText(theme)).toBeVisible()
  expect(screen.getByRole('button', { name: 'Add section' })).toHaveFocus()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('hides and reveals the theme while leaving the cue visible', async () => {
  const { user } = renderQuestion()
  const theme = 'Opening'
  const cue = 'First line'
  await openMapEditor(user, 'Add section')
  await user.type(screen.getByLabelText('Theme'), theme)
  await user.type(screen.getByLabelText('Aayah range'), '1:1')
  await user.type(screen.getByLabelText('Cue (optional)'), cue)
  await user.click(screen.getByRole('button', { name: 'Save section' }))
  await screen.findByText(theme)

  await user.click(screen.getByRole('button', { name: 'Hide themes' }))

  expect(screen.queryByText(theme)).toBeNull()
  expect(screen.getByText(cue)).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Reveal themes' }))

  expect(screen.getByText(theme)).toBeVisible()
})

it('keeps the question visible when its map cannot be read', async () => {
  const question = buildQuestion()
  localStorage.setItem(`study-map:${accountId}:${question.id}`, 'invalid')
  const { user } = renderQuestion(question)

  await openQuestionTools(user)
  await user.click(await screen.findByText('Memorisation map'))

  expect(
    screen.getByText('Could not read this map in this browser.'),
  ).toBeVisible()
  expect(screen.getByText(question.question)).toBeVisible()
})

it('locks submitted map fields and preserves Page menu focus when the section saves', async () => {
  const { user } = renderQuestion()
  const pending = deferChapterRequest()
  const submitted = 'Beginning'

  await openMapEditor(user, 'Add section')
  const theme = screen.getByLabelText('Theme')
  const range = screen.getByLabelText('Aayah range')
  const cue = screen.getByLabelText('Cue (optional)')
  const menu = screen.getByRole('button', { name: 'Page menu' })
  await user.type(theme, submitted)
  await user.type(range, '1:1')

  await user.click(screen.getByRole('button', { name: 'Save section' }))

  try {
    menu.focus()
    expect(screen.getByRole('button', { name: 'Save section' })).toBeDisabled()
    expect(theme).toHaveAttribute('readonly')
    expect(range).toHaveAttribute('readonly')
    expect(cue).toHaveAttribute('readonly')
  } finally {
    pending.resolve(HttpResponse.json({ items: chapters }))
  }

  await screen.findByText(submitted)
  expect(menu).toHaveFocus()
  expect(screen.queryByLabelText('Theme')).toBeNull()
})

it('saves the same draft after a browser storage failure', async () => {
  const { user } = renderQuestion()
  const theme = 'Retry this section'
  await openMapEditor(user, 'Add section')
  await user.type(screen.getByLabelText('Theme'), theme)
  await user.type(screen.getByLabelText('Aayah range'), '1:2')
  const save = screen.getByRole('button', { name: 'Save section' })
  const storage = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementationOnce(() => {
      throw new DOMException('Full', 'QuotaExceededError')
    })

  onTestFinished(() => {
    storage.mockRestore()
  })

  await user.click(save)

  expect(await screen.findByRole('alert')).toHaveTextContent(/browser storage/)
  await user.click(save)

  expect(await screen.findByText(theme)).toBeVisible()
})

it('covers the next opening and rating choices during a saved Maryam review', async () => {
  const question = buildQuestion()
  server.use(
    http.get(getQulAssetUrl('p310.json'), () => HttpResponse.json(maryam)),
  )

  const { user, unmount } = renderQuestion(question)
  const opening = 'وَيَقُولُ ٱلۡإِنسَٰنُ أَءِذَا'
  await openMapEditor(user, 'Add transition')
  await user.type(screen.getByLabelText('Preceding aayah'), '19:65')
  await user.click(screen.getByRole('button', { name: 'Save transition' }))
  const range = await screen.findByRole('button', { name: 'Review 19:65–66' })

  expect(range).toHaveTextContent('Review 19:65–66')

  unmount()
  const review = renderQuestion(question)
  await openQuestionTools(review.user)
  await review.user.click(await screen.findByText('Practise transitions'))

  await review.user.click(
    screen.getByRole('button', { name: 'Review 19:65–66' }),
  )

  expect(await screen.findByText('هَلۡ تَعۡلَمُ لَهُۥ سَمِيّٗا')).toBeVisible()
  expect(screen.getByText('Maryam · 19:65–66')).toBeVisible()
  expect(
    screen.getByText('Recite the opening of the next aayah.'),
  ).toBeVisible()
  expect(screen.queryByText(opening)).toBeNull()
  expect(
    screen.queryByRole('button', {
      name: /Recalled|Try again|Add section|Edit question/,
    }),
  ).toBeNull()

  await review.user.click(
    screen.getByRole('button', { name: 'Reveal next opening' }),
  )

  expect(screen.getByText(opening)).toBeVisible()
  await review.user.click(screen.getByRole('button', { name: 'Recalled' }))
  await review.user.click(screen.getByRole('button', { name: 'Back' }))

  expect(screen.getByRole('button', { name: 'Review 19:65–66' })).toHaveFocus()
  review.unmount()
  const reopened = renderQuestion(question)
  await openQuestionTools(reopened.user)
  await reopened.user.click(await screen.findByText('Practise transitions'))

  expect(screen.getByText('Last result: Recalled')).toBeVisible()
})

it('returns to the rated transition in its original position', async () => {
  server.use(
    http.get(getQulAssetUrl('p310.json'), () => HttpResponse.json(maryam)),
  )

  const { user } = renderQuestion()
  await openQuestionTools(user)
  await user.click(await screen.findByText('Practise transitions'))

  for (const reference of ['19:65', '19:66']) {
    await user.click(screen.getByRole('button', { name: 'Add transition' }))
    await user.type(screen.getByLabelText('Preceding aayah'), reference)
    await user.click(screen.getByRole('button', { name: 'Save transition' }))
  }

  await user.click(screen.getByRole('button', { name: 'Review 19:65–66' }))
  await user.click(
    await screen.findByRole('button', { name: 'Reveal next opening' }),
  )
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await user.click(screen.getByRole('button', { name: 'Back' }))

  const saved = screen.getByRole('list', { name: 'Saved transitions' })
  const [first, second] = within(saved).getAllByRole('listitem')

  expect(screen.getByText('Review')).toBeVisible()
  expect(first).toHaveTextContent(/^19:66–67$/)
  expect(screen.getByRole('button', { name: 'Review 19:66–67' })).toBeVisible()
  expect(second).toHaveTextContent('Last result: Try again')
  expect(screen.getByRole('button', { name: 'Review 19:65–66' })).toHaveFocus()
})

it('lists the verified transition under Saved transitions while Page menu keeps focus', async () => {
  const { user } = renderQuestion()
  const pending = deferChapterRequest()

  await openMapEditor(user, 'Add transition')
  const input = screen.getByLabelText('Preceding aayah')
  expect(input).toHaveFocus()
  expect(screen.queryByLabelText('Theme')).toBeNull()
  const menu = screen.getByRole('button', { name: 'Page menu' })
  await user.type(input, '1:2')

  await user.click(screen.getByRole('button', { name: 'Save transition' }))
  await user.type(input, '3')
  expect(input).toHaveValue('1:2')
  expect(screen.getByRole('button', { name: 'Save transition' })).toBeDisabled()
  menu.focus()
  pending.resolve(HttpResponse.json({ items: chapters }))

  const saved = await screen.findByRole('list', { name: 'Saved transitions' })
  expect(
    within(saved).getByRole('button', { name: 'Review 1:2–3' }),
  ).toBeVisible()
  expect(screen.queryByLabelText('Preceding aayah')).toBeNull()
  expect(menu).toHaveFocus()
})

it('keeps the final aayah editable and explains why there is no next opening', async () => {
  const { user } = renderQuestion()
  await openMapEditor(user, 'Add transition')
  const start = screen.getByLabelText('Preceding aayah')
  await user.type(start, '١:٧')

  await user.click(screen.getByRole('button', { name: 'Save transition' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/final aayah/)
  expect(start).toHaveFocus()
  expect(start).toHaveValue('١:٧')
  expect(screen.queryByRole('button', { name: /Review 1:7/ })).toBeNull()
})

it('preserves Page menu focus when a delayed transition cue appears', async () => {
  const { user } = renderQuestion()
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(HttpResponse.error()))

  server.use(http.get(getQulAssetUrl('p310.json'), () => pending.promise))

  await openMapEditor(user, 'Add transition')
  await user.type(screen.getByLabelText('Preceding aayah'), '19:65')
  await user.click(screen.getByRole('button', { name: 'Save transition' }))
  const menu = screen.getByRole('button', { name: 'Page menu' })

  await user.click(
    await screen.findByRole('button', { name: 'Review 19:65–66' }),
  )

  expect(screen.getByRole('status')).toHaveTextContent('Loading transition')
  expect(screen.queryByText(/وَيَقُولُ/)).toBeNull()

  menu.focus()
  pending.resolve(HttpResponse.json(maryam))

  expect(
    await screen.findByRole('button', { name: 'Reveal next opening' }),
  ).toBeVisible()
  expect(menu).toHaveFocus()
})

it('restores keyboard focus through the review after the transition text loads on retry', async () => {
  const { user } = renderQuestion()
  server.use(
    http.get(
      getQulAssetUrl('p310.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
  )

  await openMapEditor(user, 'Add transition')
  await user.type(screen.getByLabelText('Preceding aayah'), '19:65')
  await user.click(screen.getByRole('button', { name: 'Save transition' }))
  const review = await screen.findByRole('button', { name: 'Review 19:65–66' })

  await user.click(review)

  expect(await screen.findByRole('alert')).toHaveTextContent(/text unavailable/)
  expect(
    screen.queryByRole('button', { name: 'Reveal next opening' }),
  ).toBeNull()
  server.use(
    http.get(getQulAssetUrl('p310.json'), () => HttpResponse.json(maryam)),
  )

  await user.click(review)

  expect(
    await screen.findByRole('button', { name: 'Reveal next opening' }),
  ).toHaveFocus()
  await user.keyboard('{Enter}')

  expect(screen.getByRole('button', { name: 'Recalled' })).toHaveFocus()
  await user.keyboard('{Enter}')

  expect(screen.getByRole('button', { name: 'Back' })).toHaveFocus()
})

it('keeps focus on Try again when the rating cannot be saved', async () => {
  server.use(
    http.get(getQulAssetUrl('p310.json'), () => HttpResponse.json(maryam)),
  )

  const { user } = renderQuestion()
  await openMapEditor(user, 'Add transition')
  await user.type(screen.getByLabelText('Preceding aayah'), '19:65')
  await user.click(screen.getByRole('button', { name: 'Save transition' }))
  await user.click(
    await screen.findByRole('button', { name: 'Review 19:65–66' }),
  )

  await user.click(
    await screen.findByRole('button', { name: 'Reveal next opening' }),
  )

  const retry = screen.getByRole('button', { name: 'Try again' })
  const storage = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementationOnce(() => {
      throw new DOMException('Full', 'QuotaExceededError')
    })

  onTestFinished(() => {
    storage.mockRestore()
  })

  await user.click(retry)

  expect(await screen.findByRole('alert')).toHaveTextContent(/browser storage/)
  expect(retry).toHaveFocus()
})

it('keeps the rating when another tab saves the same transition again', async () => {
  server.use(
    http.get(getQulAssetUrl('p310.json'), () => HttpResponse.json(maryam)),
  )

  const question = buildQuestion()
  const first = renderQuestion(question)
  const page = within(first.container)
  await openMapEditor(first.user, 'Add transition', page)
  await first.user.type(page.getByLabelText('Preceding aayah'), '19:65')
  const { user, container } = renderQuestion(question)
  await openMapEditor(user, 'Add transition', within(container))
  await first.user.click(page.getByRole('button', { name: 'Save transition' }))
  await first.user.click(
    await page.findByRole('button', { name: 'Review 19:65–66' }),
  )

  await first.user.click(
    await screen.findByRole('button', { name: 'Reveal next opening' }),
  )

  await first.user.click(screen.getByRole('button', { name: 'Try again' }))
  first.unmount()

  await user.type(screen.getByLabelText('Preceding aayah'), '١٩:٦٥')
  await user.click(screen.getByRole('button', { name: 'Save transition' }))

  expect(
    await screen.findByRole('status', { name: 'Transition saved' }),
  ).toHaveTextContent('Already saved')
  expect(screen.getByText('Last result: Try again')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Review 19:65–66' })).toHaveFocus()
})

it('offers a retry with the draft intact when the Surah catalogue is offline', async () => {
  const { user } = renderQuestion()
  const theme = 'Opening lines'
  server.use(
    http.get(
      new URL('/functions/v1/quran-reader/v3/chapters', questions).href,
      () => new HttpResponse(null, { status: 503 }),
      { once: true },
    ),
  )

  await openMapEditor(user, 'Add section')
  await user.type(screen.getByLabelText('Theme'), theme)
  await user.type(screen.getByLabelText('Aayah range'), '1:2')
  const save = screen.getByRole('button', { name: 'Save section' })
  await user.click(save)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not check the Surah',
  )
  await user.click(save)

  expect(await screen.findByText(theme)).toBeVisible()
})
