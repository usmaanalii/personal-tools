import { act, fireEvent, screen, within } from '@testing-library/react'
import type { PositionEvent } from '@tilawa/core'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import pageTwo from '../public/qul-1405h/p2.json'
import pageThree from '../public/qul-1405h/p3.json'
import {
  buildFontResponse,
  buildQulPageResponse,
  fontIntegrity,
  getQulAssetUrl,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import type { StudyDefaults } from '../src/features/quran/study-works'
import { serveOpeningStudy } from '../src/features/quran/test-utils/study'
import {
  bookResponse,
  endpoint,
  openBook,
  setToday,
  setupPreviewFonts,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'
import type { AayahRange } from './enrolment'
import { getAssignedPassage } from './practice-passages'
import type { CurrentMark } from './practice'

const voice = vi.hoisted(() => ({
  createTilawa: vi.fn(),
  prepareMicrophone: vi.fn(),
}))

vi.mock('@tilawa/core/web', () => voice)

function setupVoice() {
  const track = { enabled: true }
  const release = vi.fn()
  const subscribe = vi.fn<
    (receive: (event: PositionEvent) => void) => () => void
  >(() => () => {})

  const startMemorization = vi.fn(() => ({ subscribe, dispose: vi.fn() }))
  const listen = vi.fn().mockResolvedValue({})

  voice.createTilawa.mockResolvedValue({
    startMemorization,
    listen,
    dispose: vi.fn(),
  })

  voice.prepareMicrophone.mockImplementation(() => ({
    stream: Promise.resolve({ getAudioTracks: () => [track] }),
    release,
  }))

  function recite(wordNumber: number) {
    const receive = subscribe.mock.calls.at(-1)?.[0]
    const word = { surah: 2, ayah: 2, word: wordNumber }

    if (!receive) throw new Error('Missing listener')

    act(() =>
      receive({
        type: 'position',
        v: 1,
        timeMs: 1000,
        referenceVersion: 'ref-v6-45',
        expected: word,
        state: 'locked',
        observed: [
          {
            word,
            span: { start: word, end: word },
            confidence: 1,
            cost: 0,
            per: 0,
          },
        ],
      }),
    )
  }

  return { track, release, recite, startMemorization }
}

async function openMarkedPage(
  range: AayahRange = { first_aayah: [2, 2], last_aayah: [2, 5] },
  marks: CurrentMark[] = [],
) {
  setupPreviewFonts()
  const completed = '2026-12-21'
  setToday('2026-12-22')
  const page = buildBookPage({
    edition: 'qul-1405h',
    ...range,
    completions: [
      {
        scheduled_date: completed,
        completed_date: completed,
        mistakes: 1,
        marks,
      },
    ],
  })

  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook(page.edition)
  server.use(
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({ ...pageTwo, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
  )

  const today = within(
    await screen.findByRole('region', { name: 'Recitations' }),
  )

  await user.click(today.getByRole('button', { name: /Preview page 2,/ }))
  const dialog = within(
    await screen.findByRole('dialog', { name: getAssignedPassage(range) }),
  )

  await dialog.findByRole('region', { name: 'Page 2' })

  const tap = async (name: string) =>
    user.click(await dialog.findByRole('button', { name }))

  return { user, dialog, tap }
}

it('hides the assigned words again for the second repetition and returns to the preview on Finish', async () => {
  const { user, dialog } = await openMarkedPage()
  const button = (name: string) => dialog.getByRole('button', { name })

  await user.click(
    await dialog.findByRole('button', { name: 'Practise passage' }),
  )
  await user.selectOptions(
    dialog.getByRole('combobox', { name: 'Repetitions' }),
    '2',
  )
  await user.click(button('Practise manually'))

  expect(dialog.getByText('1 of 2')).toBeVisible()
  expect(dialog.queryByText('ذَٰلِكَ')).toBeNull()
  expect(dialog.getByText('الٓمٓ')).toBeInTheDocument()

  await user.click(button('Hint'))

  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()
  expect(dialog.queryByText('ٱلۡكِتَٰبُ')).toBeNull()

  await user.click(button('Next repetition'))

  expect(dialog.getByText('2 of 2')).toBeVisible()
  expect(dialog.queryByText('ذَٰلِكَ')).toBeNull()

  await user.click(button('Finish'))

  expect(button('Practise passage')).toHaveFocus()
  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()
})

it('follows the selected passage by voice across pause, resume and a fresh repetition until the preview closes', async () => {
  const { track, release, recite, startMemorization } = setupVoice()
  const { user, dialog, tap } = await openMarkedPage()

  await tap('Practise passage')
  await tap('Prepare voice tracking')
  await tap('Start reciting')

  expect(await dialog.findByText('Listening')).toBeVisible()
  expect(startMemorization).toHaveBeenCalledWith({
    from: { surah: 2, ayah: 2 },
    to: { surah: 2, ayah: 5 },
  })

  recite(1)
  await tap('Pause')
  recite(2)

  expect(track.enabled).toBe(false)
  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()
  expect(dialog.queryByText('ٱلۡكِتَٰبُ')).toBeNull()

  await tap('Resume')
  recite(2)

  expect(track.enabled).toBe(true)
  expect(dialog.getByText('ٱلۡكِتَٰبُ')).toBeInTheDocument()

  await tap('Next repetition')

  expect(await dialog.findByText('2 of 3')).toBeVisible()
  expect(dialog.queryByText('ذَٰلِكَ')).toBeNull()

  recite(1)

  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()

  await user.keyboard('{Escape}')

  expect(release).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('offers manual practice in the same round when microphone access is denied', async () => {
  const { release } = setupVoice()
  const { dialog, tap } = await openMarkedPage()
  voice.prepareMicrophone.mockImplementationOnce(() => ({
    stream: Promise.reject(new DOMException('Denied', 'NotAllowedError')),
    release,
  }))

  await tap('Practise passage')
  await tap('Prepare voice tracking')
  await tap('Start reciting')

  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Microphone access denied',
  )
  expect(release).toHaveBeenCalledOnce()

  await tap('Hint')

  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()
  expect(dialog.getByText('1 of 3')).toBeVisible()

  await tap('Next repetition')

  expect(dialog.getByText('2 of 3')).toBeVisible()
  expect(dialog.queryByRole('alert')).toBeNull()
  expect(release).toHaveBeenCalledOnce()
})

it('practises the assignment after browsing away and returns to the browsed page', async () => {
  const { dialog, tap } = await openMarkedPage()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

  await tap('Previous page')
  await dialog.findByRole('region', { name: 'Page 1' })
  await tap('Practise passage')
  await tap('Practise manually')

  expect(await dialog.findByRole('region', { name: 'Page 2' })).toBeVisible()
  expect(dialog.queryByText('ذَٰلِكَ')).toBeNull()

  await tap('Hint')

  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()

  await tap('Back to preview')

  expect(await dialog.findByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(dialog.getByRole('button', { name: 'Next page' })).toBeEnabled()
})

it('starts each repetition on the first assigned page and follows hints onto the next page', async () => {
  const { dialog, tap } = await openMarkedPage({
    first_aayah: [2, 5],
    last_aayah: [2, 6],
  })

  server.use(
    http.get(getQulAssetUrl('p3.json'), () =>
      HttpResponse.json({ ...pageThree, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p3.woff2'), buildFontResponse),
  )

  await tap('Next page')
  await dialog.findByRole('region', { name: 'Page 3' })
  await tap('Practise passage')
  await tap('Practise manually')

  expect(await dialog.findByRole('region', { name: 'Page 2' })).toBeVisible()

  for (let word = 0; word < 9; word++) await tap('Hint')

  expect(await dialog.findByRole('region', { name: 'Page 3' })).toBeVisible()
  expect(dialog.getByText('إِنَّ')).toBeInTheDocument()
  expect(dialog.queryByText('سَوَآءٌ')).toBeNull()

  await tap('Next repetition')

  expect(await dialog.findByRole('region', { name: 'Page 2' })).toBeVisible()
})

it('changes a marked aayah from read aloud to gaps to memory with a reversible reveal', async () => {
  const { user, dialog, tap } = await openMarkedPage(undefined, [
    { ref: '2:2:2', kind: 'Mistake' },
  ])

  await tap('Practise passage')
  await user.selectOptions(
    dialog.getByRole('combobox', { name: 'Practise' }),
    'Aayah 2:2',
  )
  await tap('Practise manually')

  expect(dialog.getByText('1 of 3 · Read aloud')).toBeVisible()
  expect(dialog.getByText('ٱلۡكِتَٰبُ')).toBeInTheDocument()

  await tap('Next repetition')

  expect(dialog.getByText('2 of 3 · Fill the gaps')).toBeVisible()
  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()
  expect(dialog.queryByText('ٱلۡكِتَٰبُ')).toBeNull()

  await tap('Next repetition')

  expect(dialog.getByText('3 of 3 · Recite from memory')).toBeVisible()
  expect(dialog.queryByText('ذَٰلِكَ')).toBeNull()

  await tap('Show aayah')

  expect(dialog.getByText('ٱلۡكِتَٰبُ')).toBeInTheDocument()

  await tap('Hide aayah')

  expect(dialog.queryByText('ٱلۡكِتَٰبُ')).toBeNull()
})

async function openTodayPreview(sources: StudyDefaults = {}) {
  setupPreviewFonts()
  setToday('2026-12-21')
  server.use(http.get(endpoint, () => bookResponse([buildBookPage()])))
  const { user } = openBook({ edition: 'qul-1405h', layout: 'strict', sources })
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({ ...pageTwo, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p3.json'), () =>
      HttpResponse.json({ ...pageThree, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p3.woff2'), buildFontResponse),
  )

  const today = within(
    await screen.findByRole('region', { name: 'Recitations' }),
  )

  await user.click(today.getByRole('button', { name: /Preview page 2,/ }))
  const preview = within(await screen.findByRole('dialog', { name: '2:1–5' }))
  await preview.findByRole('region', { name: 'Page 2' })

  return { user, preview }
}

it('shows the pages before and after a single-page assignment and stops at page one', async () => {
  const { user, preview } = await openTodayPreview()

  await user.click(preview.getByRole('button', { name: 'Previous page' }))

  expect(await preview.findByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(preview.getByRole('button', { name: 'Previous page' })).toBeDisabled()

  await user.click(preview.getByRole('button', { name: 'Next page' }))
  await preview.findByRole('region', { name: 'Page 2' })
  await user.click(preview.getByRole('button', { name: 'Next page' }))

  expect(await preview.findByRole('region', { name: 'Page 3' })).toBeVisible()
  expect(preview.getByRole('heading', { name: '2:1–5' })).toBeVisible()
})

it('swipes left to page one, stays there at the boundary and swipes right back to the assignment', async () => {
  const { preview } = await openTodayPreview()
  const assigned = preview.getByRole('region', { name: 'Page 2' })
  const left = { clientX: 50, clientY: 100 }
  const right = { clientX: 200, clientY: 100 }

  fireEvent.touchStart(assigned, { touches: [right], changedTouches: [right] })
  fireEvent.touchEnd(assigned, { changedTouches: [left] })

  const first = await preview.findByRole('region', { name: 'Page 1' })
  expect(first).toBeVisible()

  fireEvent.touchStart(first, { touches: [right], changedTouches: [right] })
  fireEvent.touchEnd(first, { changedTouches: [left] })

  expect(first).toBeVisible()

  fireEvent.touchStart(first, { touches: [left], changedTouches: [left] })
  fireEvent.touchEnd(first, { changedTouches: [right] })

  expect(await preview.findByRole('region', { name: 'Page 2' })).toBeVisible()
})

async function openFirstAayahWithSources() {
  serveOpeningStudy()
  const { user, preview } = await openTodayPreview({
    translation: '20',
    tafsir: '14',
  })

  await user.click(preview.getByRole('button', { name: 'Previous page' }))
  const marker = await preview.findByRole('button', { name: 'Aayah 1:1' })
  await user.click(marker)

  const details = within(
    await screen.findByRole('dialog', { name: 'Aayah 1:1' }),
  )

  return { user, preview, marker, details }
}

it('shows the saved translation and Arabic tafsir for an aayah on the previous page and returns focus to its number', async () => {
  const { user, preview, marker, details } = await openFirstAayahWithSources()

  expect(await details.findByText('Translation for 1:1')).toBeVisible()
  expect(await details.findByText('تفسير 1:1')).toBeVisible()
  expect(details.getByText('الفاتحة')).toBeVisible()
  expect(details.queryByRole('combobox')).toBeNull()

  await user.keyboard('{Escape}')

  expect(marker).toHaveFocus()
  expect(preview.getByRole('region', { name: 'Page 1' })).toBeVisible()
})

it('hides and restores each saved work independently while keeping the Arabic aayah visible', async () => {
  const { user, details } = await openFirstAayahWithSources()
  const translation = await details.findByText('Saheeh International')
  const tafsir = await details.findByText('ابن كثير')

  await user.click(translation)

  expect(details.getByText('Translation for 1:1')).not.toBeVisible()
  expect(details.getByText('Translator note')).not.toBeVisible()
  expect(details.getByText('تفسير 1:1')).toBeVisible()

  await user.click(tafsir)

  expect(details.getByText('تفسير 1:1')).not.toBeVisible()
  expect(details.getByText('بِسۡمِ')).toBeVisible()

  await user.click(translation)
  await user.click(tafsir)

  expect(details.getByText('Translation for 1:1')).toBeVisible()
  expect(details.getByText('تفسير 1:1')).toBeVisible()
})

it('shows the Arabic aayah and points to Profile when the only saved source is an English tafsir', async () => {
  const { user, preview } = await openTodayPreview({ tafsir: '169' })

  await user.click(preview.getByRole('button', { name: 'Aayah 2:2' }))

  const details = within(
    await screen.findByRole('dialog', { name: 'Aayah 2:2' }),
  )

  expect(details.getByText('ذَٰلِكَ ٱلۡكِتَٰبُ لَا رَيۡبَۛ فِيهِۛ هُدٗى لِّلۡمُتَّقِينَ')).toBeVisible()
  expect(details.getByText('Profile → Translation and tafsir')).toBeVisible()
  expect(details.queryByRole('region', { name: 'Tafsir' })).toBeNull()
})

it('offers the whole assignment for salah when the preferred edition lacks its last aayah', async () => {
  setupPreviewFonts()
  const today = '2026-12-21'
  setToday(today)
  const page = buildBookPage({
    completions: [
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 3,
        repetitions: 1,
      },
    ],
  })

  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook('qul-1405h')
  server.use(
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({
        ...pageTwo,
        lines: pageTwo.lines.slice(0, -2),
        fontIntegrity,
      }),
    ),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
  )

  await user.click(
    await screen.findByRole('button', { name: 'Preview passage 2:1–5' }),
  )
  const dialog = within(await screen.findByRole('dialog', { name: '2:1–5' }))

  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Couldn’t locate this passage in QUL 1405H',
  )
  expect(dialog.queryByRole('region')).toBeNull()

  await user.keyboard('{Escape}')

  expect(
    screen.getByRole('button', { name: /Recited in salah for 2:1–5/ }),
  ).toBeVisible()
})

it('keeps the edited range when the next page font fails and returns to New page', async () => {
  setupPreviewFonts()

  server.use(http.get(endpoint, () => bookResponse([])))
  const { user } = openBook()
  server.use(
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({ ...pageTwo, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p3.json'), () => HttpResponse.json(pageThree)),
    http.get(getQulAssetUrl('p3.woff2'), () => HttpResponse.error()),
  )

  await user.click(await screen.findByRole('button', { name: 'New page' }))
  await user.type(screen.getByLabelText('Page'), '2')
  const last = await screen.findByLabelText('Last aayah')
  await user.clear(last)
  await user.type(last, '2:6')
  const preview = screen.getByRole('button', { name: /Preview passage/ })
  await user.click(preview)
  const dialog = within(await screen.findByRole('dialog'))
  await dialog.findByRole('region', { name: 'Page 2' })
  await user.click(dialog.getByRole('button', { name: 'Next page' }))

  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Page 3 could not be loaded',
  )
  expect(
    dialog.getByText('Use the reference above or retry the page.'),
  ).toBeVisible()
  expect(dialog.getByRole('heading', { name: '2:1–6' })).toBeVisible()

  await user.click(dialog.getByRole('button', { name: 'Close preview' }))

  expect(last).toHaveValue('2:6')
  expect(preview).toHaveFocus()
})
