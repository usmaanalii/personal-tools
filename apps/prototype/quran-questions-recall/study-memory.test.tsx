import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import maryam from '../public/qul/p310.json'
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

it('reopens the right-to-left map with sections in the order they were added', async () => {
  const question = buildQuestion({ passages: [{ surah: 1, start: 6, end: 6 }] })
  const { user, unmount } = renderQuestion(question)
  const first = 'الدعاء'
  const second = 'الحمد'
  const cue = 'Closing cue'
  await user.click(await screen.findByText('Memorisation map'))

  await user.type(screen.getByLabelText('Theme'), first)
  await user.type(screen.getByLabelText('Aayah range'), '١:٦–٧')
  await user.type(screen.getByLabelText('Cue (optional)'), cue)
  await user.click(screen.getByRole('button', { name: 'Save section' }))
  await screen.findByText(first)
  await user.type(screen.getByLabelText('Theme'), second)
  await user.type(screen.getByLabelText('Aayah range'), '1:1–3')
  await user.click(screen.getByRole('button', { name: 'Save section' }))
  await screen.findByText(second)
  unmount()
  renderQuestion(question)
  await user.click(await screen.findByText('Memorisation map'))

  const map = screen.getByRole('list', { name: 'Map sections' })
  expect(map).toHaveAttribute('dir', 'rtl')
  const sections = within(map).getAllByRole('listitem')
  expect(sections).toHaveLength(2)
  expect(sections[0]).toHaveTextContent(`1:6–7 ${first} ${cue}`)
  expect(sections[1]).toHaveTextContent(`1:1–3 ${second}`)
  expect(map).not.toHaveTextContent(/QUL|Foundation|Page/)
})

it('appends a section after one saved in another tab', async () => {
  const question = buildQuestion()
  const first = renderQuestion(question)
  const firstMap = within(first.container)
  const earlier = 'Beginning'
  const later = 'Ending'
  await first.user.click(await firstMap.findByText('Memorisation map'))
  await first.user.type(firstMap.getByLabelText('Theme'), earlier)
  await first.user.type(firstMap.getByLabelText('Aayah range'), '1:1')
  const second = renderQuestion(question)
  await second.user.click(
    await within(second.container).findByText('Memorisation map'),
  )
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
  ['Memorisation map', 'Aayah range', 'Save section', '1:8'],
  ['Practise transitions', 'Preceding aayah', 'Save transition', '1:7'],
])(
  'keeps Page menu focused when %s rejects a delayed reference',
  async (panel, label, action, value) => {
    const { user } = renderQuestion()
    const pending = deferChapterRequest()

    await user.click(await screen.findByText(panel))

    if (panel === 'Memorisation map')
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
  await user.click(await screen.findByText('Memorisation map'))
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
  expect(screen.getByLabelText('Theme')).toHaveFocus()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('hides and reveals the theme while leaving the cue visible', async () => {
  const { user } = renderQuestion()
  const theme = 'Opening'
  const cue = 'First line'
  await user.click(await screen.findByText('Memorisation map'))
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

  await user.click(await screen.findByText('Memorisation map'))
  const theme = screen.getByLabelText('Theme')
  const range = screen.getByLabelText('Aayah range')
  const cue = screen.getByLabelText('Cue (optional)')
  const menu = screen.getByRole('button', { name: 'Page menu' })
  await user.type(theme, submitted)
  await user.type(range, '1:1')

  await user.click(screen.getByRole('button', { name: 'Save section' }))

  try {
    menu.focus()
    expect(theme).toHaveAttribute('readonly')
    expect(range).toHaveAttribute('readonly')
    expect(cue).toHaveAttribute('readonly')
  } finally {
    pending.resolve(HttpResponse.json({ items: chapters }))
  }

  await screen.findByText(submitted)
  expect(menu).toHaveFocus()
  expect(screen.getByLabelText('Theme')).not.toHaveAttribute('readonly')
})

it('saves the same draft after a browser storage failure', async () => {
  const { user } = renderQuestion()
  const theme = 'Retry this section'
  await user.click(await screen.findByText('Memorisation map'))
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

it('shows the saved Maryam review result after returning to the explanation', async () => {
  const question = buildQuestion()
  server.use(
    http.get(getQulAssetUrl('p310.json'), () => HttpResponse.json(maryam)),
  )

  const { user, unmount } = renderQuestion(question)
  const opening = 'وَيَقُولُ ٱلۡإِنسَٰنُ أَءِذَا'
  await user.click(await screen.findByText('Practise transitions'))
  await user.type(screen.getByLabelText('Preceding aayah'), '19:65')
  await user.click(screen.getByRole('button', { name: 'Save transition' }))
  const range = await screen.findByRole('button', { name: 'Review 19:65–66' })

  expect(screen.getByText('Review')).toBeVisible()
  expect(range).toHaveTextContent(/^19:65–66$/)

  unmount()
  const review = renderQuestion(question)
  await review.user.click(await screen.findByText('Practise transitions'))

  await review.user.click(
    screen.getByRole('button', { name: 'Review 19:65–66' }),
  )

  expect(await screen.findByText(/هَلۡ تَعۡلَمُ لَهُۥ سَمِيّٗا/)).toBeVisible()
  expect(screen.queryByText(opening)).toBeNull()
  await review.user.click(
    screen.getByRole('button', { name: 'Reveal next opening' }),
  )

  expect(screen.getByText(opening)).toBeVisible()
  await review.user.click(screen.getByRole('button', { name: 'Recalled' }))
  await review.user.click(
    screen.getByRole('button', { name: 'Return to explanation' }),
  )

  expect(screen.getByRole('region', { name: 'Analysis' })).toHaveFocus()
  review.unmount()
  const reopened = renderQuestion(question)
  await reopened.user.click(await screen.findByText('Practise transitions'))

  expect(screen.getByText('Last result: Recalled')).toBeVisible()
})

it('locks the submitted aayah and keeps Page menu focused after saving a transition', async () => {
  const { user } = renderQuestion()
  const pending = deferChapterRequest()

  await user.click(await screen.findByText('Practise transitions'))
  const input = screen.getByLabelText('Preceding aayah')
  const menu = screen.getByRole('button', { name: 'Page menu' })
  await user.type(input, '1:2')

  await user.click(screen.getByRole('button', { name: 'Save transition' }))
  await user.type(input, '3')
  menu.focus()
  pending.resolve(HttpResponse.json({ items: chapters }))

  expect(
    await screen.findByRole('button', { name: 'Review 1:2–3' }),
  ).toBeVisible()
  expect(input).toHaveValue('1:2')
  expect(input).not.toHaveAttribute('readonly')
  expect(menu).toHaveFocus()
})

it('keeps the final aayah editable and explains why there is no next opening', async () => {
  const { user } = renderQuestion()
  await user.click(await screen.findByText('Practise transitions'))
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

  await user.click(await screen.findByText('Practise transitions'))
  await user.type(screen.getByLabelText('Preceding aayah'), '19:65')
  await user.click(screen.getByRole('button', { name: 'Save transition' }))
  const menu = screen.getByRole('button', { name: 'Page menu' })

  await user.click(
    await screen.findByRole('button', { name: 'Review 19:65–66' }),
  )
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

  await user.click(await screen.findByText('Practise transitions'))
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

  expect(
    screen.getByRole('button', { name: 'Return to explanation' }),
  ).toHaveFocus()
})

it('keeps focus on Try again when the rating cannot be saved', async () => {
  server.use(
    http.get(getQulAssetUrl('p310.json'), () => HttpResponse.json(maryam)),
  )

  const { user } = renderQuestion()
  await user.click(await screen.findByText('Practise transitions'))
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
  await first.user.click(await page.findByText('Practise transitions'))
  await first.user.type(page.getByLabelText('Preceding aayah'), '19:65')
  const { user, container } = renderQuestion(question)
  await user.click(await within(container).findByText('Practise transitions'))
  await first.user.click(page.getByRole('button', { name: 'Save transition' }))
  await first.user.click(
    await page.findByRole('button', { name: 'Review 19:65–66' }),
  )

  await first.user.click(
    await page.findByRole('button', { name: 'Reveal next opening' }),
  )

  await first.user.click(page.getByRole('button', { name: 'Try again' }))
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

  await user.click(await screen.findByText('Memorisation map'))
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
