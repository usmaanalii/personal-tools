import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import pageTwo from '../public/qul/p2.json'
import pageThree from '../public/qul/p3.json'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import { completion } from './enrolment'
import type { CurrentMark } from './practice'
import {
  backend,
  bookResponse,
  endpoint,
  openBook,
  setToday,
  setupPreviewFonts,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'

async function openStudyDrafts(
  first: CurrentMark['ref'] = '2:2:6',
  today = '2026-12-21',
) {
  setupPreviewFonts()
  const completed = '2026-12-21'
  const page = buildBookPage({
    last_aayah: [2, 10],
    completions: [
      {
        scheduled_date: completed,
        completed_date: completed,
        mistakes: 2,
        marks: [
          { ref: first, kind: 'Mistake' },
          { ref: '2:3:2', kind: 'Peek' },
        ],
      },
    ],
  })

  setToday(today)
  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook('qul-1405h')
  server.use(
    http.get(getQulAssetUrl('p2.json', 'qul'), () =>
      HttpResponse.json({ ...pageTwo, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p2.woff2', 'qul'), buildFontResponse),
    http.get(getQulAssetUrl('p3.json', 'qul'), () =>
      HttpResponse.json({ ...pageThree, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p3.woff2', 'qul'), buildFontResponse),
  )

  await user.click(await screen.findByText('Reading results'))

  if (today !== completed)
    await user.click(screen.getByText('Earlier readings'))

  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )

  return user
}

it('retains a private note when Earlier readings is closed and reopened', async () => {
  const user = await openStudyDrafts('2:2:6', '2026-12-27')
  await user.click(screen.getByRole('button', { name: 'Edit 2:2:6' }))
  await user.type(await screen.findByLabelText('Personal note'), 'My cue')
  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))
  await user.click(screen.getByRole('button', { name: 'Review later' }))

  await user.click(screen.getByText('Earlier readings'))
  expect(screen.queryByRole('button', { name: /Study questions/ })).toBeNull()

  await user.click(screen.getByText('Earlier readings'))
  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )
  await user.click(screen.getByRole('button', { name: 'Edit 2:2:6' }))

  expect(await screen.findByLabelText('Personal note')).toHaveValue('My cue')
})

it('protects a newly marked answer and keeps private edits on the same word when its mark changes', async () => {
  const user = await openStudyDrafts()
  server.use(
    http.patch(
      `${backend}/rest/v1/prototype_hifz_completions`,
      async ({ request }) => {
        const changes = completion.partial().parse(await request.json())

        return HttpResponse.json([
          {
            scheduled_date: '2026-12-21',
            completed_date: '2026-12-21',
            ...changes,
          },
        ])
      },
    ),
  )

  await user.click(screen.getByRole('button', { name: 'Edit 2:2:6' }))
  await user.type(await screen.findByLabelText('Question'), ' بالغيب')
  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))
  await user.click(screen.getByRole('button', { name: 'Edit 2:3:2' }))
  await user.type(
    await screen.findByLabelText('Personal note'),
    'Still relevant',
  )
  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))
  await user.click(screen.getByRole('button', { name: 'Review later' }))

  await user.click(screen.getByText('Edit reading'))
  await user.click(screen.getByText('Edit mark 2:3:2'))
  await user.selectOptions(screen.getByLabelText('Mark 2:3:2'), 'Mistake')
  await user.click(screen.getByText('Add a word manually'))
  await user.type(screen.getByLabelText('Word reference'), '2:3:3')
  await user.click(screen.getByRole('button', { name: 'Add mark' }))
  await user.click(screen.getByText('Save changes'))
  await user.click(
    await screen.findByRole('button', { name: /Study questions, 3 drafts/ }),
  )

  expect(screen.getByRole('dialog')).not.toHaveTextContent('بالغيب')
  expect(screen.getByText('2:3:2 · Mistake')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Edit 2:3:2' }))

  expect(await screen.findByLabelText('Personal note')).toHaveValue(
    'Still relevant',
  )
})

it('keeps both occurrences covered and explains why a shared answer cannot be revealed', async () => {
  const user = await openStudyDrafts('2:4:2')
  await user.click(screen.getByRole('button', { name: 'Preview 2:3:2' }))
  const sheet = await screen.findByRole('region', { name: 'Page 2' })

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByRole('dialog')).toHaveTextContent(
    'This answer would reveal another question.',
  )
  expect(screen.getByRole('dialog')).not.toHaveTextContent('يُؤۡمِنُونَ')
  expect(within(sheet).getAllByText('Missing word')).toHaveLength(2)
})

it('shows only the word location on a failed lookup and retries the covered preview from the same list', async () => {
  const user = await openStudyDrafts('2:6:3')
  await user.click(screen.getByRole('button', { name: 'Review later' }))
  server.use(
    http.get(getQulAssetUrl('p3.json', 'qul'), () => HttpResponse.error(), {
      once: true,
    }),
  )

  await user.click(screen.getByRole('button', { name: /Study questions/ }))

  const location = await screen.findByText('Word 3 · Aayah 6')
  expect(location).toHaveAttribute('lang', 'en')
  const start = screen.getByRole('button', { name: 'Preview 2:6:3' })
  await user.click(start)

  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t verify')

  await user.click(screen.getByRole('button', { name: 'Back to drafts' }))
  await user.click(start)

  const sheet = await screen.findByRole('region', { name: 'Page 3' })
  expect(sheet).not.toHaveTextContent('كَفَرُواْ')
})

it('covers every occurrence of both answers when previewing the second draft in the saved edition', async () => {
  const user = await openStudyDrafts()

  await user.click(screen.getByRole('button', { name: 'Preview 2:3:2' }))

  const preview = within(
    await screen.findByRole('dialog', { name: 'Preview question' }),
  )
  const sheet = await preview.findByRole('region', { name: 'Page 2' })

  expect(preview.getByText(/QUL 1421H/)).toBeVisible()
  expect(preview.getByText('ما الكلمة رقم 2 في الآية 3؟')).toBeVisible()
  expect(sheet).toHaveAttribute('dir', 'rtl')
  expect(sheet).toHaveTextContent('بِٱلۡغَيۡبِ')
  expect(sheet).not.toHaveTextContent(/هُدٗى|يُؤۡمِنُونَ/)
  expect(within(sheet).getAllByText('Missing word')).toHaveLength(4)
})

it('reveals only the selected word and starts the next preview covered after returning to drafts', async () => {
  const user = await openStudyDrafts()
  const first = screen.getByRole('button', { name: 'Preview 2:2:6' })
  await user.click(first)
  const preview = within(
    await screen.findByRole('dialog', { name: 'Preview question' }),
  )
  await preview.findByRole('region', { name: 'Page 2' })

  await user.click(preview.getByRole('button', { name: 'Reveal answer' }))

  const answer = within(screen.getByRole('dialog', { name: 'Answer' }))
  const sheet = answer.getByRole('region', { name: 'Page 2' })
  expect(sheet).toHaveTextContent('هُدٗى')
  expect(sheet).not.toHaveTextContent('يُؤۡمِنُونَ')
  expect(within(sheet).getAllByText('Missing word')).toHaveLength(3)
  expect(answer.getByText('Original word · 2:2:6')).toBeVisible()

  await user.click(answer.getByRole('button', { name: 'Back to drafts' }))

  expect(first).toHaveFocus()
  await user.click(screen.getByRole('button', { name: 'Preview 2:3:2' }))

  const next = within(screen.getByRole('dialog', { name: 'Preview question' }))
  expect(
    await next.findByRole('region', { name: 'Page 2' }),
  ).not.toHaveTextContent(/هُدٗى|يُؤۡمِنُونَ/)

  await user.click(next.getByRole('button', { name: 'Reveal answer' }))

  expect(next.getByRole('region', { name: 'Page 2' })).toHaveTextContent(
    'يُؤۡمِنُونَ',
  )
  expect(next.getByRole('region', { name: 'Page 2' })).not.toHaveTextContent(
    'هُدٗى',
  )
})

it('covers a marked preposition even in the generated question list and preview', async () => {
  const user = await openStudyDrafts('2:10:1')
  const review = screen.getByRole('dialog')

  expect(review).not.toHaveTextContent(' في ')
  expect(await within(review).findByText(/ما الكلمة رقم 1/)).toBeVisible()
  expect(review).not.toHaveTextContent(' في ')

  await user.click(screen.getByRole('button', { name: 'Preview 2:10:1' }))

  await screen.findByRole('region', { name: 'Page 3' })
  expect(screen.getByRole('dialog')).not.toHaveTextContent(/ في |فِي /)
})

it('previews the marked continuation on page 3 with the repeated page 2 answer still covered', async () => {
  const user = await openStudyDrafts('2:6:3')

  await user.click(screen.getByRole('button', { name: 'Preview 2:6:3' }))

  const sheet = await screen.findByRole('region', { name: 'Page 3' })
  expect(sheet).toHaveTextContent('سَوَآءٌ')
  expect(sheet).not.toHaveTextContent(/كَفَرُواْ|يُؤۡمِنُونَ/)

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(sheet).toHaveTextContent('كَفَرُواْ')
  expect(sheet).not.toHaveTextContent('يُؤۡمِنُونَ')
})

it('withholds the page and reveal when another draft cannot be located and returns to the selected draft', async () => {
  const user = await openStudyDrafts('2:2:99')
  const start = screen.getByRole('button', { name: 'Preview 2:3:2' })

  await user.click(start)

  const preview = within(
    screen.getByRole('dialog', { name: 'Preview question' }),
  )
  expect(await preview.findByRole('alert')).toHaveTextContent(
    'Couldn’t verify every marked word',
  )
  expect(preview.queryByRole('region')).not.toBeInTheDocument()
  expect(
    preview.queryByRole('button', { name: 'Reveal answer' }),
  ).not.toBeInTheDocument()

  await user.click(preview.getByRole('button', { name: 'Back to drafts' }))

  expect(start).toHaveFocus()
})

it('previews unsaved edits with the note only after reveal, then cancels back to the original prompt', async () => {
  const user = await openStudyDrafts()
  const edit = screen.getByRole('button', { name: 'Edit 2:2:6' })
  await user.click(edit)
  const editor = within(
    await screen.findByRole('dialog', { name: 'Edit question' }),
  )
  const question = await editor.findByLabelText('Question')
  const answer = editor.getByLabelText('Answer')
  expect(answer).toHaveValue('هُدٗى')
  await user.clear(question)
  await user.type(question, 'Which ending?')
  await user.clear(answer)
  await user.type(answer, 'Guidance')
  await user.type(editor.getByLabelText('Personal note'), 'My reminder')

  await user.click(editor.getByRole('button', { name: 'Preview changes' }))

  const preview = screen.getByRole('dialog', { name: 'Preview question' })
  expect(preview).toHaveTextContent('Which ending?')
  expect(preview).not.toHaveTextContent(/Guidance|My reminder|هُدٗى/)
  await within(preview).findByRole('region', { name: 'Page 2' })

  await user.click(
    within(preview).getByRole('button', { name: 'Reveal answer' }),
  )

  expect(preview).toHaveTextContent('Guidance')
  expect(preview).toHaveTextContent('My reminder')
  expect(preview).toHaveTextContent('Original word · 2:2:6')
  expect(preview).toHaveTextContent('هُدٗى')

  await user.click(
    within(preview).getByRole('button', { name: 'Back to edit' }),
  )

  expect(question).toHaveValue('Which ending?')

  await user.click(editor.getByRole('button', { name: 'Cancel' }))

  expect(edit).toHaveFocus()
  expect(screen.getByRole('dialog')).toHaveTextContent(
    'ما الكلمة رقم 6 في الآية 2؟',
  )
  expect(screen.getByRole('dialog')).not.toHaveTextContent('Which ending?')
})

it('keeps an edited draft from preview across Review later with its original word and private note', async () => {
  const user = await openStudyDrafts()
  const start = screen.getByRole('button', { name: 'Preview 2:3:2' })
  await user.click(start)
  await user.click(await screen.findByRole('button', { name: 'Edit' }))
  const question = await screen.findByLabelText('Question')
  await user.clear(question)
  await user.type(question, 'Which verb?')
  await user.type(screen.getByLabelText('Answer'), ' (believe)')
  await user.type(screen.getByLabelText('Personal note'), 'Private reminder')

  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))

  await waitFor(() => expect(start).toHaveFocus())

  await user.click(screen.getByRole('button', { name: 'Review later' }))
  await user.click(
    screen.getByRole('button', { name: /Study questions, 2 drafts/ }),
  )

  expect(screen.getByText('Which verb?')).toBeVisible()
  expect(screen.getByText('ما الكلمة رقم 6 في الآية 2؟')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Preview 2:3:2' }))

  const preview = screen.getByRole('dialog')
  expect(preview).not.toHaveTextContent(/believe|Private reminder/)

  await user.click(await screen.findByRole('button', { name: 'Reveal answer' }))

  expect(preview).toHaveTextContent('يُؤۡمِنُونَ (believe)')
  expect(preview).toHaveTextContent('Original word · 2:3:2')
  expect(preview).toHaveTextContent('Private reminder')

  await user.click(screen.getByRole('button', { name: 'Back to drafts' }))
  await user.click(screen.getByRole('button', { name: 'Edit 2:3:2' }))

  expect(await screen.findByLabelText('Personal note')).toHaveValue(
    'Private reminder',
  )
})

it('covers unvowelled quotations in a changed prompt and keeps the other answer out of reveals and notes', async () => {
  const user = await openStudyDrafts()
  await user.click(screen.getByRole('button', { name: 'Edit 2:2:6' }))
  const question = await screen.findByLabelText('Question')
  await user.clear(question)
  await user.type(question, 'هل هي «هدى» أم يؤمنون؟')
  await user.type(screen.getByLabelText('Answer'), ' ثم يُؤْمِنُونَ')
  await user.type(screen.getByLabelText('Personal note'), 'تذكر يؤمنون')

  await user.click(screen.getByRole('button', { name: 'Preview changes' }))

  const preview = screen.getByRole('dialog')
  await within(preview).findByRole('region', { name: 'Page 2' })
  expect(preview).not.toHaveTextContent(/هدى|هُدٗى|يؤمنون|يُؤْمِنُونَ/)
  expect(preview).toHaveTextContent('هل هي')

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(preview).toHaveTextContent('هُدٗى')
  expect(preview).toHaveTextContent('تذكر')
  expect(preview).not.toHaveTextContent(/يؤمنون|يُؤْمِنُونَ|يُؤۡمِنُونَ/)
})

it('keeps the unselected prompt covered on reopening and focuses Review later after the last dismissal', async () => {
  const user = await openStudyDrafts()
  const dismiss = screen.getByRole('button', { name: 'Dismiss selected' })
  expect(dismiss).toBeDisabled()
  await user.click(screen.getByRole('checkbox', { name: /2:2:6/ }))

  await user.click(dismiss)
  await user.click(screen.getByRole('button', { name: 'Review later' }))
  await user.click(
    screen.getByRole('button', { name: /Study questions, 1 draft,/ }),
  )

  expect(screen.queryByText('2:2:6 · Mistake')).not.toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: /2:3:2/ })).not.toBeChecked()

  await user.click(screen.getByRole('button', { name: 'Preview 2:3:2' }))

  const sheet = await screen.findByRole('region', { name: 'Page 2' })
  expect(sheet).toHaveTextContent('هُدٗى')
  expect(sheet).not.toHaveTextContent('يُؤۡمِنُونَ')

  await user.click(screen.getByRole('button', { name: 'Back to drafts' }))
  await user.click(screen.getByRole('checkbox', { name: /2:3:2/ }))
  await user.click(screen.getByRole('button', { name: 'Dismiss selected' }))

  expect(screen.getByRole('status')).toHaveTextContent('All drafts dismissed')
  expect(screen.getByRole('button', { name: 'Review later' })).toHaveFocus()
})

it('hides a single draft’s original and edited answers in the list, prompt and printed page until reveal', async () => {
  const user = await openStudyDrafts()
  await user.click(screen.getByRole('checkbox', { name: /2:3:2/ }))
  await user.click(screen.getByRole('button', { name: 'Dismiss selected' }))
  await user.click(screen.getByRole('button', { name: 'Edit 2:2:6' }))
  const question = await screen.findByLabelText('Question')
  await user.clear(question)
  await user.type(question, 'Compare هدى and بالغيب')
  const answer = screen.getByLabelText('Answer')
  await user.clear(answer)
  await user.type(answer, 'بالغيب')

  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))

  expect(screen.getByRole('dialog')).not.toHaveTextContent(/هدى|بالغيب/)

  await user.click(screen.getByRole('button', { name: 'Preview 2:2:6' }))

  const preview = screen.getByRole('dialog')
  await within(preview).findByRole('region', { name: 'Page 2' })
  expect(preview).toHaveTextContent('Compare')
  expect(preview).not.toHaveTextContent(/هدى|بالغيب|هُدٗى|بِٱلۡغَيۡبِ/)

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(preview).toHaveTextContent('بالغيب')
  expect(preview).toHaveTextContent('هُدٗى')
})

it('shows the draft position, word reference, mark and schedule reminder before reveal', async () => {
  const user = await openStudyDrafts()

  await user.click(screen.getByRole('button', { name: 'Preview 2:3:2' }))

  const preview = within(screen.getByRole('dialog'))
  expect(await preview.findByText('Missing word · 2 of 2')).toBeVisible()
  expect(preview.getByText('Recite the outlined word.')).toBeVisible()
  expect(preview.getByText('Word 2 in 2:3 was marked as a peek.')).toBeVisible()
  expect(
    preview.getByText('Preview leaves your schedule unchanged.'),
  ).toBeVisible()
})

it('describes when a personal note appears and marks a whitespace-only question invalid', async () => {
  const user = await openStudyDrafts()
  await user.click(screen.getByRole('button', { name: 'Edit 2:2:6' }))
  const question = await screen.findByLabelText('Question')

  expect(screen.getByLabelText('Personal note')).toHaveAccessibleDescription(
    /after reveal/,
  )

  await user.clear(question)
  await user.type(question, ' ')

  expect(question).toBeInvalid()
  expect(question).toHaveAccessibleDescription(
    'Enter a question and an answer.',
  )
})

it('focuses the editor and prevents previewing or retaining a blank question or answer', async () => {
  const user = await openStudyDrafts()
  await user.click(screen.getByRole('button', { name: 'Edit 2:2:6' }))
  const question = await screen.findByLabelText('Question')
  const preview = screen.getByRole('button', { name: 'Preview changes' })
  const keep = screen.getByRole('button', { name: 'Keep as draft' })
  expect(question).toHaveFocus()

  await user.clear(question)
  await user.type(question, ' ')

  expect(preview).toBeDisabled()
  expect(keep).toBeDisabled()

  await user.type(question, 'Try again')
  await user.clear(screen.getByLabelText('Answer'))

  expect(preview).toBeDisabled()
  expect(keep).toBeDisabled()
})
