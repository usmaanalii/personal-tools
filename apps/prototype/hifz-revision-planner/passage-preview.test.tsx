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
  backend,
  bookResponse,
  endpoint,
  openBook,
  setToday,
  setupPreviewFonts,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'
import type { AayahRange } from './enrolment'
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

  const attempts: unknown[] = []
  server.use(
    http.get(endpoint, () =>
      bookResponse([
        {
          ...page,
          completions: page.completions.map((read) => ({
            ...read,
            repeats: attempts,
          })),
        },
      ]),
    ),
    http.post(
      `${backend}/rest/v1/prototype_hifz__repeats`,
      async ({ request }) => {
        const body = await request.json()
        if (!body || typeof body !== 'object')
          return new HttpResponse(null, { status: 400 })

        attempts.push({ ...body, recorded_at: new Date().toISOString() })

        return new HttpResponse(null, { status: 201 })
      },
    ),
  )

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
    await screen.findByRole('dialog', { name: 'Page 2 البقرة' }),
  )

  await user.click(await dialog.findByRole('button', { name: /View on page/ }))
  await dialog.findByRole('region', { name: 'Page 2' })

  const tap = async (name: string | RegExp) =>
    user.click(await dialog.findByRole('button', { name }))

  return { user, dialog, tap, attempts }
}

it('opens the marked range from reading results and keeps the full assignment available without showing words during setup', async () => {
  const { user, tap } = await openMarkedPage(undefined, [
    { ref: '2:3:1', kind: 'Mistake' },
    { ref: '2:4:1', kind: 'Mistake' },
  ])

  await tap('Close preview')
  await user.click(screen.getByText('Reading results'))

  expect(screen.queryByText('Change passage')).not.toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Preview 2:3–4' }))
  const preview = within(await screen.findByRole('dialog'))

  expect(
    await preview.findByRole('slider', { name: 'First aayah' }),
  ).toHaveAttribute('aria-valuetext', '2:3')
  expect(preview.getByRole('slider', { name: 'Last aayah' })).toHaveAttribute(
    'aria-valuetext',
    '2:4',
  )

  await user.click(preview.getByText('Use this range'))

  expect(preview.queryByRole('region', { name: 'Page 2' })).toBeNull()
  expect(preview.getByRole('button', { name: /Whole page/ })).toHaveTextContent(
    '2:2–5',
  )
  expect(
    preview.getByRole('button', { name: 'Marked passage 2:3–4' }),
  ).toHaveAttribute('aria-pressed', 'true')
  expect(
    preview.getByRole('button', { name: 'Custom range Choose' }),
  ).toBeVisible()
})

it('shares a confirmed range between Preview and Practise without exposing words on direct entry', async () => {
  const { user, tap } = await openMarkedPage(undefined, [
    { ref: '2:3:1', kind: 'Mistake' },
  ])

  await tap('Close preview')
  await user.click(screen.getByText('Reading results'))
  await user.click(screen.getByRole('button', { name: 'Preview 2:3' }))
  await user.click(
    await screen.findByRole('button', { name: 'Later last aayah' }),
  )
  await user.click(screen.getByRole('button', { name: 'Use this range' }))
  await user.click(screen.getByRole('button', { name: 'Close preview' }))

  expect(screen.getByRole('button', { name: 'Preview 2:3–4' })).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Practise' }))

  const setup = within(await screen.findByRole('dialog', { name: '2:3–4' }))

  expect(setup.queryByRole('region', { name: 'Page 2' })).toBeNull()
  expect(
    setup.getByRole('button', { name: 'Custom range 2:3–4' }),
  ).toHaveAttribute('aria-pressed', 'true')
})

it('keeps one attempt identifier and the hinted word when retrying an unconfirmed save', async () => {
  const { dialog, tap, attempts } = await openMarkedPage()
  let first: unknown
  server.use(
    http.post(
      `${backend}/rest/v1/prototype_hifz__repeats`,
      async ({ request }) => {
        first = await request.json()

        return new HttpResponse(null, { status: 503 })
      },
      { once: true },
    ),
  )

  await tap('Practise 2:2–5')
  await tap('Practise manually')
  await tap('Hint')
  await tap('Finish')

  expect(await dialog.findByRole('alert')).toHaveTextContent('Couldn’t confirm')

  await tap('Retry save')

  expect(
    await dialog.findByRole('button', { name: 'Practise again' }),
  ).toBeVisible()
  expect(attempts).toMatchObject([first])
  expect(first).toMatchObject({ marks: [{ ref: '2:2:1', kind: 'Mistake' }] })
})

it('saves each finished portion with its own marks on the source reading without counting an abandoned attempt', async () => {
  const { tap, attempts } = await openMarkedPage()

  await tap('Practise 2:2–5')
  await tap(/Custom range/)
  await tap('Earlier last aayah')
  await tap('Earlier last aayah')
  await tap('Use this range')
  await tap('Practise manually')
  await tap('Hint')
  await tap('Finish')
  await tap('Practise again')
  await tap('Finish')
  await tap('Practise again')
  await tap('Back to preview')

  const portion = {
    scheduled_date: '2026-12-21',
    recited_date: '2026-12-22',
    from_aayah: [2, 2],
    to_aayah: [2, 3],
    attempt_id: expect.any(String),
  }

  expect(attempts).toEqual([
    expect.objectContaining({
      ...portion,
      marks: [{ ref: '2:2:1', kind: 'Mistake' }],
    }),
    expect.objectContaining({ ...portion, marks: [] }),
  ])
})

it('shows the page total ahead and compares each partial attempt with the same verses on the original reading', async () => {
  const { user, dialog, tap } = await openMarkedPage(undefined, [
    { ref: '2:5:1', kind: 'Mistake' },
  ])

  await tap('Whole page')
  await tap('Practise 2:2–5')
  await tap(/Custom range/)
  await tap('Earlier last aayah')
  await tap('Earlier last aayah')
  await tap('Use this range')
  await tap('Practise manually')
  await tap('Hint')
  await tap('Finish')
  await tap('Practise again')
  await tap('Finish')
  await dialog.findByRole('button', { name: 'Practise again' })

  expect(dialog.getByText('Reading · 0 mistakes')).toBeVisible()
  expect(dialog.getByText('Practice · 0 mistakes')).toBeVisible()

  await tap('Close preview')

  const today = within(screen.getByRole('region', { name: 'Recitations' }))

  expect(today.getByText('Recited 2 times')).toBeVisible()

  await user.click(today.getByRole('button', { name: /Preview page 2,/ }))
  const compact = within(await screen.findByRole('dialog'))
  expect(await compact.findByText('2 recitations · 2 today')).toBeVisible()
  expect(
    await compact.findByRole('button', { name: /Last practised.*ذَٰلِكَ.*يُنفِقُونَ/ }),
  ).toHaveAttribute('aria-pressed', 'true')
  await user.click(compact.getByText('Practice history'))
  expect(
    compact.getByText(/ذَٰلِكَ.*يُنفِقُونَ/, { selector: 'details span' }),
  ).toBeVisible()
  await user.click(
    compact.getByRole('button', { name: 'Practise selected passage' }),
  )
  expect(await compact.findByRole('heading', { name: '2:2–3' })).toBeVisible()
  await user.click(compact.getByRole('button', { name: 'Back to preview' }))
  expect(
    compact.getByRole('button', { name: 'Practise selected passage' }),
  ).toHaveFocus()
  await user.click(compact.getByRole('button', { name: 'Close preview' }))

  await user.click(screen.getByText('Reading results'))

  const results = within(
    screen.getByRole('region', { name: 'Reading results' }),
  )

  expect(results.getByText('2:2–3 × 2')).not.toBeVisible()

  await user.click(results.getByText('2 recitations'))
  await user.click(results.getByText('2:2–3 × 2'))

  expect(results.getByText('Reading · 0 mistakes')).toBeVisible()
  expect(results.getByText('Practice 1 · 22 Dec · 1 mistake')).toBeVisible()
  expect(results.getByText('Practice 2 · 22 Dec · 0 mistakes')).toBeVisible()
  expect(results.getByRole('region', { name: '2:2' })).toBeVisible()
})

it('marks a hint, removes it on tap and counts a missed mistake added while checking the passage', async () => {
  const { dialog, tap, user } = await openMarkedPage()

  await tap('Practise 2:2–5')
  await tap('Practise manually')
  await tap('Hint')

  const hint = dialog.getByRole('button', { name: /ذَٰلِكَ/ })

  expect(hint).toHaveAttribute('aria-pressed', 'true')

  await user.click(hint)

  expect(hint).toHaveAttribute('aria-pressed', 'false')

  await tap('Check words')
  const missed = dialog.getByRole('button', { name: /ٱلۡكِتَٰبُ/ })
  await user.click(missed)

  expect(missed).toHaveAttribute('aria-pressed', 'true')

  await tap('Finish')

  expect(dialog.getByText('Practice · 1 mistake')).toBeVisible()
  expect(dialog.getByRole('mark')).toHaveTextContent('ٱلۡكِتَٰبُ')
})

it('previews the marked span, switches to the whole page and cancels edits without changing the confirmed range', async () => {
  const { tap, dialog, attempts } = await openMarkedPage(undefined, [
    { ref: '2:4:1', kind: 'Mistake' },
    { ref: '2:3:1', kind: 'Mistake' },
  ])

  expect(
    await dialog.findByRole('button', { name: 'Marked passage' }),
  ).toHaveAttribute('aria-pressed', 'true')
  expect(dialog.getByText('Practise 2:3–4')).toBeVisible()

  await tap('Whole page')
  expect(dialog.getByText('Practise 2:2–5')).toBeVisible()

  await tap('Custom range')
  await tap('Reset to marks')

  expect(dialog.getByRole('heading', { name: 'Page 2 · 2:3–4' })).toBeVisible()

  await tap('Use this range')
  await tap(/Custom range/)
  await tap('Earlier first aayah')
  await tap('Cancel')

  await tap('Practise 2:3–4')
  expect(dialog.getByRole('heading', { name: '2:3–4' })).toBeVisible()
  expect(attempts).toHaveLength(0)
})

it('returns to a selected Arabic excerpt for the confirmed custom passage and starts that exact range', async () => {
  const { dialog, tap } = await openMarkedPage()

  await tap('Custom range')
  await tap('Earlier last aayah')
  await tap('Use this range')
  await tap('Back to passages')

  expect(dialog.queryByRole('button', { name: 'Custom range' })).toBeNull()
  expect(
    await dialog.findByRole('button', { name: /Custom passage.*ذَٰلِكَ.*يُوقِنُونَ/ }),
  ).toHaveAttribute('aria-pressed', 'true')

  await tap('Practise selected passage')

  expect(await dialog.findByRole('heading', { name: '2:2–4' })).toBeVisible()
})

it('keeps the sliders in order and tracks only the confirmed aayaat by voice', async () => {
  const { startMemorization } = setupVoice()
  const { dialog, tap } = await openMarkedPage()

  await tap('Practise 2:2–5')
  await tap(/Custom range/)
  const first = dialog.getByRole('slider', { name: 'First aayah' })
  const last = dialog.getByRole('slider', { name: 'Last aayah' })

  fireEvent.change(first, { target: { value: '1' } })
  fireEvent.change(last, { target: { value: '0' } })

  expect(last).toHaveAttribute('aria-valuetext', '2:3')

  await tap('Later last aayah')

  expect(dialog.getByRole('heading', { name: 'Page 2 · 2:3–4' })).toBeVisible()

  await tap('Use this range')
  await tap('Prepare voice tracking')
  await tap('Start reciting')

  expect(await dialog.findByText('Listening')).toBeVisible()
  expect(startMemorization).toHaveBeenCalledWith({
    from: { surah: 2, ayah: 3 },
    to: { surah: 2, ayah: 4 },
  })
})

it('offers another attempt only after finishing and resets the revealed words', async () => {
  const { user, dialog } = await openMarkedPage()
  const button = (name: string) => dialog.getByRole('button', { name })

  await user.click(
    await dialog.findByRole('button', { name: 'Practise 2:2–5' }),
  )
  expect(dialog.queryByRole('combobox', { name: 'Repetitions' })).toBeNull()

  await user.click(button('Practise manually'))

  expect(dialog.queryByRole('button', { name: 'Practise again' })).toBeNull()
  expect(dialog.queryByText('ذَٰلِكَ')).toBeNull()
  expect(dialog.queryByText('الٓمٓ')).toBeNull()
  expect(dialog.queryByText('١')).toBeNull()
  expect(dialog.queryByText('Missing word')).toBeNull()

  await user.click(button('Hint'))

  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()
  expect(dialog.queryByText('ٱلۡكِتَٰبُ')).toBeNull()

  await user.click(button('Finish'))
  await user.click(button('Practise again'))

  expect(dialog.queryByText('ذَٰلِكَ')).toBeNull()

  await user.click(button('Finish'))
  await user.click(button('Back to preview'))

  expect(button('Practise 2:2–5')).toHaveFocus()
  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()
})

it('follows the selected passage by voice across pause, resume and a fresh repetition until the preview closes', async () => {
  const { track, release, recite, startMemorization } = setupVoice()
  const { user, dialog, tap } = await openMarkedPage()

  await tap('Practise 2:2–5')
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

  await tap('Finish')

  expect(release).toHaveBeenCalledOnce()

  await tap('Practise again')

  expect(await dialog.findByText('Listening')).toBeVisible()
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

  await tap('Practise 2:2–5')
  await tap('Prepare voice tracking')
  await tap('Start reciting')

  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Microphone access denied',
  )
  expect(release).toHaveBeenCalledOnce()

  await tap('Hint')

  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()

  await tap('Finish')
  await tap('Practise again')

  expect(dialog.queryByText('ذَٰلِكَ')).toBeNull()
  expect(dialog.queryByRole('alert')).toBeNull()
  expect(release).toHaveBeenCalledOnce()
})

it('practises the assignment after browsing away and returns to the browsed page', async () => {
  const { dialog, tap } = await openMarkedPage()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

  await tap('Previous page')
  await dialog.findByRole('region', { name: 'Page 1' })
  await tap('Practise 2:2–5')
  await tap('Practise manually')

  expect(await dialog.findByRole('region', { name: 'Page 2' })).toBeVisible()
  expect(dialog.queryByText('ذَٰلِكَ')).toBeNull()

  await tap('Hint')

  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()

  await tap('Back to preview')

  expect(await dialog.findByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(dialog.getByRole('button', { name: 'Next page' })).toBeEnabled()
})

it('follows hints across pages, lets the reader check either page and restarts on the first', async () => {
  const { dialog, tap, user } = await openMarkedPage({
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
  await tap('Practise 2:5–6')
  await tap('Practise manually')

  expect(await dialog.findByRole('region', { name: 'Page 2' })).toBeVisible()

  for (let word = 0; word < 9; word++) await tap('Hint')

  expect(await dialog.findByRole('region', { name: 'Page 3' })).toBeVisible()
  expect(dialog.getByText('إِنَّ')).toBeInTheDocument()
  expect(dialog.queryByText('سَوَآءٌ')).toBeNull()

  await tap('Check words')
  await user.selectOptions(dialog.getByLabelText('Check page'), '2')

  expect(await dialog.findByRole('region', { name: 'Page 2' })).toBeVisible()

  await user.selectOptions(dialog.getByLabelText('Check page'), '3')

  expect(await dialog.findByRole('region', { name: 'Page 3' })).toBeVisible()

  await tap('Finish')
  await tap('Practise again')

  expect(await dialog.findByRole('region', { name: 'Page 2' })).toBeVisible()
})

it('hints the next hidden gap and restarts hints at the first word for memory practice', async () => {
  const { user, dialog, tap } = await openMarkedPage(undefined, [
    { ref: '2:2:2', kind: 'Mistake' },
    { ref: '2:2:3', kind: 'Mistake' },
  ])

  await tap('Practise 2:2')
  await user.selectOptions(
    dialog.getByRole('combobox', { name: 'Guided practice' }),
    'Aayah 2:2',
  )
  await tap('Practise manually')

  expect(dialog.queryByRole('button', { name: 'Hint' })).toBeNull()

  await tap('Next step')
  await tap('Hint')

  expect(dialog.getByRole('button', { name: /ٱلۡكِتَٰبُ/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(dialog.getByRole('button', { name: /ذَٰلِكَ/ })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  expect(dialog.getByText('Practice · 1 mistake')).toBeVisible()

  await tap('Hint')

  expect(dialog.getByRole('button', { name: 'Hint' })).toBeDisabled()
  expect(dialog.getByText('Practice · 2 mistakes')).toBeVisible()

  await tap('Next step')
  await tap('Hint')

  expect(dialog.getByRole('button', { name: /ذَٰلِكَ/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(dialog.queryByText('ٱلۡكِتَٰبُ')).toBeNull()
})

it('changes a marked aayah from read aloud to gaps to memory with a reversible reveal', async () => {
  const { user, dialog, tap } = await openMarkedPage(undefined, [
    { ref: '2:2:2', kind: 'Mistake' },
  ])

  await tap('Practise 2:2')
  await user.selectOptions(
    dialog.getByRole('combobox', { name: 'Guided practice' }),
    'Aayah 2:2',
  )
  await tap('Practise manually')

  expect(dialog.getByText('Read aloud')).toBeVisible()
  expect(dialog.getByText('ٱلۡكِتَٰبُ')).toBeInTheDocument()

  await tap('Next step')

  expect(dialog.getByText('Fill the gaps')).toBeVisible()
  expect(dialog.getByText('ذَٰلِكَ')).toBeInTheDocument()
  expect(dialog.queryByText('ٱلۡكِتَٰبُ')).toBeNull()

  await tap('Next step')

  expect(dialog.getByText('Recite from memory')).toBeVisible()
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
  const preview = within(
    await screen.findByRole('dialog', { name: 'Page 2 البقرة' }),
  )
  await user.click(await preview.findByRole('button', { name: /View on page/ }))
  await preview.findByRole('region', { name: 'Page 2' })

  return { user, preview }
}

it('saves practice before the first reading and shows its frequency without completing the scheduled page', async () => {
  const { user, preview } = await openTodayPreview()
  const attempts: unknown[] = []

  server.use(
    http.post(
      `${backend}/rest/v1/prototype_hifz__repeats`,
      async ({ request }) => {
        const attempt = await request.json()

        if (!attempt || typeof attempt !== 'object') return HttpResponse.error()

        attempts.push({ ...attempt, recorded_at: new Date().toISOString() })

        return new HttpResponse(null, { status: 201 })
      },
    ),
    http.get(endpoint, ({ request }) => {
      const query = new URL(request.url).searchParams

      if (
        !query.get('select')?.includes('standalone:prototype_hifz__repeats(') ||
        query.get('standalone.scheduled_date') !== 'is.null'
      )
        return HttpResponse.error()

      return bookResponse([{ ...buildBookPage(), standalone: attempts }])
    }),
  )

  expect(preview.queryByRole('button', { name: 'Marked passage' })).toBeNull()
  await user.click(
    await preview.findByRole('button', { name: 'Practise 2:1–5' }),
  )
  await user.click(preview.getByRole('button', { name: 'Practise manually' }))
  await user.click(preview.getByRole('button', { name: 'Hint' }))
  await user.click(preview.getByRole('button', { name: 'Finish' }))

  expect(
    await preview.findByRole('button', { name: 'Practise again' }),
  ).toBeVisible()
  expect(attempts).toMatchObject([
    {
      scheduled_date: null,
      from_aayah: [2, 1],
      to_aayah: [2, 5],
      marks: [{ ref: '2:1:1', kind: 'Mistake' }],
    },
  ])

  await user.click(preview.getByRole('button', { name: 'Close preview' }))

  const today = within(screen.getByRole('region', { name: 'Recitations' }))
  expect(today.getByText('Recited 1 time')).toBeVisible()
  expect(today.getByRole('form')).toBeVisible()

  await user.click(today.getByText('Recited 1 time'))

  expect(today.getByText('2:1–5 × 1')).toBeVisible()
})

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
