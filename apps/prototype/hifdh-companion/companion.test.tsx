import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, expect, vi, onTestFinished } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { readFileSync } from 'node:fs'
import type {
  MicrophoneOptions,
  PositionCandidate,
  PositionEvent,
} from '@tilawa/core'
import { buildPlan } from '../src/features/recitation/recall'
import Companion from './companion'
import { SessionReview } from './review'

it('selects pages 121 to 122 for assisted recitation', async () => {
  const user = userEvent.setup()
  render(<Companion />)

  await user.click(screen.getByRole('button', { name: /Al-Ikhlas/ }))
  await user.click(screen.getByRole('button', { name: 'Page' }))
  const start = screen.getByLabelText('Page number')
  await user.clear(start)
  await user.type(start, '121')
  await user.type(screen.getByLabelText('Through page'), '122')
  await user.click(screen.getByRole('button', { name: 'Done' }))

  expect(
    screen.getByRole('button', { name: /Al-Ma’idah.*Pages 121–122/ }),
  ).toBeVisible()
})

it('limits assistance to a page or a set passage', async () => {
  render(<Companion />)

  await userEvent.click(screen.getByRole('button', { name: /Al-Ikhlas/ }))

  expect(screen.getByRole('button', { name: 'Set passage' })).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Free recitation' }),
  ).not.toBeInTheDocument()
})

const sdk = vi.hoisted(() => ({
  startMemorization: vi.fn(),
  stopPractice: vi.fn(),
  practiceTrack: vi.fn<() => { enabled: boolean } | undefined>(),
  release: vi.fn(),
  getAudioTracks: vi.fn<() => { enabled: boolean }[]>(),
  subscribe: vi.fn<(receive: (event: PositionEvent) => void) => () => void>(),
  listen: vi.fn(),
}))

vi.mock('@tilawa/core/web', () => ({
  createTilawa: async () => ({
    dispose: vi.fn(),
    startMemorization: sdk.startMemorization.mockImplementation(() => ({
      subscribe: sdk.subscribe,
      dispose: vi.fn(),
    })),
    listen: sdk.listen,
  }),
  prepareMicrophone: () => ({
    release: sdk.release,
    stream: Promise.resolve({
      getAudioTracks: sdk.getAudioTracks,
      clone: () => {
        const copy = {
          enabled: sdk.getAudioTracks()[0]?.enabled ?? false,
          stop: sdk.stopPractice,
        }
        sdk.practiceTrack.mockReturnValue(copy)

        return { getTracks: () => [copy] }
      },
    }),
  }),
}))

function servePages(...pages: number[]) {
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  for (const page of pages) {
    server.use(
      http.get(getQulAssetUrl(`p${page}.json`), () =>
        HttpResponse.text(
          readFileSync(`public/qul-1405h/p${page}.json`, 'utf8'),
        ),
      ),
      http.get(getQulAssetUrl(`p${page}.woff2`), () =>
        HttpResponse.arrayBuffer(
          new Uint8Array(readFileSync(`public/qul-1405h/p${page}.woff2`))
            .buffer,
        ),
      ),
    )
  }
}

async function preparePassage(
  mode: 'passage' | 'page' | 'range' | 'short' = 'passage',
) {
  vi.stubGlobal(
    'AudioContext',
    class {
      async resume() {}
      async close() {}
    },
  )
  if (mode === 'range') servePages(602, 603, 604)
  else servePages(604)
  onTestFinished(() => {
    localStorage.clear()
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  sdk.subscribe.mockReturnValue(() => {})
  sdk.listen.mockResolvedValue({})
  const track = { enabled: true }
  sdk.getAudioTracks.mockReturnValue([track])

  const user = userEvent.setup()
  render(<Companion />)

  if (mode === 'short') {
    await user.click(screen.getByRole('button', { name: /Al-Ikhlas/ }))
    await user.selectOptions(screen.getByLabelText('To'), '2')
    await user.click(screen.getByRole('button', { name: 'Done' }))
  }

  if (mode === 'page' || mode === 'range') {
    await user.click(screen.getByRole('button', { name: /Al-Ikhlas/ }))
    await user.click(screen.getByRole('button', { name: 'Page' }))
    if (mode === 'range') {
      const page = screen.getByLabelText('Page number')
      await user.clear(page)
      await user.type(page, '602')
      await user.type(screen.getByLabelText('Through page'), '604')
    }
    await user.click(screen.getByRole('button', { name: 'Done' }))
  }

  await user.click(screen.getByRole('button', { name: 'Prepare offline' }))
  const start = await screen.findByRole(
    'button',
    { name: 'Start reciting' },
    { timeout: 5000 },
  )

  vi.useFakeTimers()

  return start
}

async function startReciting(at?: Date) {
  const start = await preparePassage()

  if (at) vi.setSystemTime(at)

  await act(async () => {
    fireEvent.click(start)
  })
  click('Show page controls')
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

it('gives Tilawa the range from Al-Ikhlas 1 through An-Nas 6 for page 604', async () => {
  const start = await preparePassage('page')

  await act(async () => fireEvent.click(start))

  expect(sdk.startMemorization).toHaveBeenCalledWith({
    from: { surah: 112, ayah: 1 },
    to: { surah: 114, ayah: 6 },
  })
})

it('shows the three surah headings and basmalahs on page 604 while keeping the aayaat hidden', async () => {
  const start = await preparePassage('page')

  await act(async () => fireEvent.click(start))

  for (const name of ['سُورَةُ الإخلاص', 'سُورَةُ الفلق', 'سُورَةُ الناس']) {
    expect(screen.getByRole('heading', { name })).toBeVisible()
  }

  expect(screen.getAllByText(/^بِسْمِ/)).toHaveLength(3)
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()
})

it('starts with controls hidden and toggles both bars without interrupting a timed hint', async () => {
  const start = await preparePassage()
  await act(async () => fireEvent.click(start))

  expect(
    screen.queryByRole('button', { name: 'Finish' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('heading', { name: /Al-Ikhlas/ }),
  ).not.toBeInTheDocument()
  advance(3000)
  click('Show page controls')
  expect(screen.getByRole('heading', { name: /Al-Ikhlas/ })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Finish' })).toBeVisible()
  click('Hide page controls')
  advance(2000)

  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Hint' })).not.toBeInTheDocument()
  click('Show page controls')
  expect(screen.getByRole('button', { name: 'Practise aayah 1' })).toBeVisible()
})

it('reveals the first word after five seconds and the next after another five', async () => {
  await startReciting()

  advance(4999)
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()

  advance(1)
  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(screen.queryByText('هُوَ')).not.toBeInTheDocument()

  advance(5000)
  expect(screen.getByText('هُوَ')).toBeInTheDocument()
})

function hear(
  reference: number | PositionCandidate['word'],
  ayah = 1,
  evidence:
    | number
    | (Pick<PositionCandidate, 'confidence' | 'support'> &
        Pick<PositionEvent, 'previousWordSupport'>) = 1,
  start?: Pick<PositionCandidate['word'], 'ayah' | 'word'>,
  state: PositionEvent['state'] = 'locked',
) {
  const word =
    typeof reference === 'number'
      ? { surah: 112, ayah, word: reference }
      : reference
  const receive = sdk.subscribe.mock.calls.at(-1)?.[0]

  if (!receive) throw new Error('No position subscription')

  const { confidence, support, ...updates } =
    typeof evidence === 'number' ? { confidence: evidence } : evidence

  act(() =>
    receive({
      type: 'position',
      v: 1,
      timeMs: 1000,
      referenceVersion: 'ref-v6-45',
      expected: word,
      state,
      ...updates,
      observed: [
        {
          word,
          span: { start: { ...word, ...start }, end: word },
          confidence,
          ...(support && { support }),
          cost: 0,
          per: 0,
        },
      ],
    }),
  )
}

it('keeps aayah 2 hidden after two weak matches with few matching sounds', async () => {
  await startReciting()
  hear(4, 1, 1, { ayah: 1, word: 1 })

  hear(1, 2, {
    confidence: 0.65,
    support: { matched: 0, covered: 1, length: 6 },
  })
  hear(2, 2, { confidence: 0, support: { matched: 1, covered: 5, length: 5 } })

  expect(screen.getByText('أَحَدٌ')).toBeVisible()
  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(1)
  expect(screen.queryByText('ٱلصَّمَدُ')).not.toBeInTheDocument()
})

it('reveals just the matched opening aayah when the next aayah starts unclearly', async () => {
  await startReciting()
  const start = { ayah: 1, word: 3 }

  hear(
    4,
    1,
    { confidence: 0.22, support: { matched: 5, covered: 5, length: 5 } },
    start,
  )

  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()

  hear(
    1,
    2,
    { confidence: 0, support: { matched: 0, covered: 1, length: 6 } },
    start,
  )

  expect(screen.getByText('قُلۡ')).toBeVisible()
  expect(screen.getByText('أَحَدٌ')).toBeVisible()
  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(1)
})

it('catches up through the first word of aayah 2 when its sounds are confirmed late', async () => {
  await startReciting()
  const start = { ayah: 1, word: 3 }
  hear(
    4,
    1,
    { confidence: 0.58, support: { matched: 5, covered: 5, length: 5 } },
    start,
  )
  hear(
    1,
    2,
    { confidence: 0, support: { matched: 0, covered: 1, length: 6 } },
    start,
  )

  hear(
    2,
    2,
    {
      confidence: 0,
      support: { matched: 1, covered: 5, length: 5 },
      previousWordSupport: {
        word: { surah: 112, ayah: 2, word: 1 },
        support: { matched: 3, covered: 6, length: 6 },
      },
    },
    start,
  )

  expect(screen.getByText('أَحَدٌ')).toBeVisible()
  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(2)
  expect(screen.queryByText('ٱلصَّمَدُ')).not.toBeInTheDocument()
})

it('keeps aayah 2 hidden when the first sound matches but the rest of the word does not', async () => {
  await startReciting()
  hear(4, 1, 1, { ayah: 1, word: 1 })
  hear(1, 2, {
    confidence: 0.65,
    support: { matched: 1, covered: 1, length: 6 },
  })

  hear(2, 2, {
    confidence: 0.2,
    support: { matched: 1, covered: 1, length: 5 },
    previousWordSupport: {
      word: { surah: 112, ayah: 2, word: 1 },
      support: { matched: 1, covered: 6, length: 6 },
    },
  })

  expect(screen.getByText('أَحَدٌ')).toBeVisible()
  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(1)
})

it('reveals the expected word when every sound matches despite low confidence', async () => {
  await startReciting()

  hear(1, 1, {
    confidence: 0.3,
    support: { matched: 3, covered: 3, length: 3 },
  })

  expect(screen.getByText('قُلۡ')).toBeVisible()
  expect(screen.queryByText('هُوَ')).not.toBeInTheDocument()
})

it('gives one timed hint during sustained background sound', async () => {
  await startReciting()
  const options: MicrophoneOptions = sdk.listen.mock.calls.at(-1)?.[1]
  hear(1)

  options.onLevel?.(-35)
  advance(2000)
  options.onLevel?.(-36)
  advance(2000)
  options.onLevel?.(-33)
  advance(999)

  expect(screen.queryByText('هُوَ')).not.toBeInTheDocument()

  advance(1)

  expect(screen.getByText('هُوَ')).toBeVisible()
  expect(screen.queryByText('ٱللَّهُ')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Practise aayah 1' })).toBeVisible()
})

it('waits a fresh interval when speech resumes at the same volume after a pause', async () => {
  await startReciting()
  const options: MicrophoneOptions = sdk.listen.mock.calls.at(-1)?.[1]
  options.onLevel?.(-22)

  advance(4000)
  options.onLevel?.(-22)
  advance(4999)

  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()

  advance(1)

  expect(screen.getByText('قُلۡ')).toBeVisible()
})

it('delays the first hint while Tilawa confirms a strong opening', async () => {
  await startReciting()

  advance(3400)
  hear(4, 1, 1, { ayah: 1, word: 3 }, 'acquiring')
  advance(4999)

  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()

  advance(1)

  expect(screen.getByText('قُلۡ')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Practise aayah 1' })).toBeVisible()
})

it('gives the next hint on time after an unsupported guess', async () => {
  await startReciting()
  hear(1)

  advance(4500)
  hear(2, 1, {
    confidence: 0.4,
    support: { matched: 0, covered: 1, length: 4 },
  })
  advance(500)

  expect(screen.getByText('هُوَ')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Practise aayah 1' })).toBeVisible()
})

it('gives the first hint on time when Tilawa picks up another surah', async () => {
  await startReciting()

  advance(4000)
  hear({ surah: 60, ayah: 1, word: 1 })
  advance(1000)

  expect(screen.getByText('قُلۡ')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Practise aayah 1' })).toBeVisible()
})

it('waits for a full quiet interval after repetition and unrecognised speech', async () => {
  await startReciting()
  const options: MicrophoneOptions = sdk.listen.mock.calls.at(-1)?.[1]

  hear(1)
  advance(4000)
  hear(1)
  advance(4000)
  expect(screen.queryByText('هُوَ')).not.toBeInTheDocument()
  options.onLevel?.(-22)
  advance(3000)
  options.onLevel?.(-75)
  advance(1999)
  expect(screen.queryByText('هُوَ')).not.toBeInTheDocument()

  advance(1)
  expect(screen.getByText('هُوَ')).toBeInTheDocument()
})

it('holds aayah 2 through an earlier match and rewinds within aayah 2', async () => {
  await startReciting()
  hear(1)
  hear(2)
  hear(3)
  hear(4)
  hear(1, 2)
  hear(2, 2)
  expect(screen.getByText('ٱلصَّمَدُ')).toBeInTheDocument()

  hear(1)

  expect(screen.getByText('ٱلصَّمَدُ')).toBeInTheDocument()

  hear(1, 2)

  expect(screen.getByText('أَحَدٌ')).toBeInTheDocument()
  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(2)
  expect(screen.queryByText('ٱلصَّمَدُ')).not.toBeInTheDocument()
})

it('holds a skipped aayah at its first missing word until a manual hint or a confirmed return', async () => {
  await startReciting()
  hear(1)
  hear(2)
  hear(3)
  hear(4)

  hear(1, 2, 0.65)
  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(1)
  hear(2, 3, 0.64)
  hear(3, 3)
  hear(1, 4)

  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(1)
  expect(screen.queryByText('لَمۡ')).not.toBeInTheDocument()
  click('Hint')
  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(2)
  expect(screen.queryByText('ٱلصَّمَدُ')).not.toBeInTheDocument()

  hear(2, 2)
  expect(screen.getByText('ٱلصَّمَدُ')).toBeInTheDocument()
})

it('reveals an opening aayah recognised as one run but holds a later run that starts past a gap', async () => {
  await startReciting()

  hear(4, 1, 1, { ayah: 1, word: 1 })
  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(screen.getByText('أَحَدٌ')).toBeInTheDocument()

  hear(4, 3, 1, { ayah: 3, word: 1 })
  expect(screen.queryByText('ٱلصَّمَدُ')).not.toBeInTheDocument()
  expect(screen.queryByText('لَمۡ')).not.toBeInTheDocument()
})

it('catches up within the current aayah after two consecutive matches beyond a gap', async () => {
  await startReciting()
  hear(1)
  hear(3)
  hear(3)
  expect(screen.queryByText('هُوَ')).not.toBeInTheDocument()

  hear(4)

  expect(screen.getByText('هُوَ')).toBeInTheDocument()
  expect(screen.getByText('أَحَدٌ')).toBeInTheDocument()
  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(1)
  click('Finish')
  expect(screen.getByText('No hints used this session.')).toBeVisible()
})

it('reveals the whole aayah when a strong match covers the opening after a weak partial match', async () => {
  await startReciting()
  const start = { ayah: 1, word: 1 }
  hear(3, 1, 0.58, start)
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()

  hear(4, 1, 1, start)

  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(screen.getByText('أَحَدٌ')).toBeInTheDocument()
  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(1)
})

it('waits for three consecutive weak matches to recover a missed opening across the aayah boundary', async () => {
  await startReciting()
  const start = { ayah: 1, word: 2 }
  hear(4, 1, 0.1, start)
  hear(1, 2, 0.01, start)
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()

  hear(2, 2, 0.29, start)

  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(screen.getByText('ٱلصَّمَدُ')).toBeInTheDocument()
  expect(screen.queryByText('لَمۡ')).not.toBeInTheDocument()
})

it('recovers an opening first detected before lock when two locked words continue the same span', async () => {
  await startReciting()
  const start = { ayah: 1, word: 3 }
  hear(4, 1, 1, start, 'acquiring')
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()
  hear(1, 2, 0.63, start)
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()

  hear(2, 2, 0.82, start)

  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(screen.getByText('ٱلصَّمَدُ')).toBeInTheDocument()
  expect(screen.queryByText('لَمۡ')).not.toBeInTheDocument()
})

it('keeps the opening hidden when Tilawa abandons its first guess and locks onto the next aayah', async () => {
  await startReciting()
  hear(4, 1, 1, { ayah: 1, word: 3 }, 'acquiring')

  hear(1, 2)
  hear(2, 2)
  hear(1, 3)

  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()
  expect(screen.queryByText('ٱلصَّمَدُ')).not.toBeInTheDocument()
  click('Hint')
  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(screen.queryByText('هُوَ')).not.toBeInTheDocument()
})

it('reveals the final word of a continuing weak run without waiting for another aayah', async () => {
  await startReciting()
  hear(4, 1, 1, { ayah: 1, word: 1 })
  hear(2, 2, 1, { ayah: 2, word: 1 })
  hear(4, 3, 1, { ayah: 3, word: 1 })
  const start = { ayah: 1, word: 2 }
  hear(1, 4, 0.4, start)
  expect(screen.getAllByText('وَلَمۡ')).toHaveLength(1)
  hear(2, 4, 0.46, start)
  hear(3, 4, 0.51, start)
  hear(4, 4, 0.54, start)

  hear(5, 4, 0.59, start)

  expect(screen.getByText('أَحَدُۢ')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Hint' })).toBeDisabled()
  advance(5000)
  click('Finish')
  expect(screen.getByText('No hints used this session.')).toBeVisible()
})

it('accepts a tentative word when the next word confirms it but holds a single word gap', async () => {
  await startReciting()

  hear(1, 1, 0.55)
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()
  hear(2, 1, 0.55)
  expect(screen.getByText('هُوَ')).toBeInTheDocument()

  hear(4)
  expect(screen.queryByText('أَحَدٌ')).not.toBeInTheDocument()
  advance(5000)
  expect(screen.getByText('ٱللَّهُ')).toBeInTheDocument()
  expect(screen.queryByText('أَحَدٌ')).not.toBeInTheDocument()
})

it('waits another full interval when the reciter catches up to the hinted word', async () => {
  await startReciting()
  advance(5000)
  advance(4500)

  hear(1)
  advance(4999)
  expect(screen.queryByText('هُوَ')).not.toBeInTheDocument()

  advance(1)
  expect(screen.getByText('هُوَ')).toBeInTheDocument()
})

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
}

it('automatically practises a hinted aayah after its last spoken word and returns to the next aayah', async () => {
  const start = await preparePassage()
  click('Automatic hints, 5s')
  const practice = screen.getByRole('switch', { name: 'Practise after hints' })
  expect(practice).not.toBeChecked()
  fireEvent.click(practice)
  click('Done')

  await act(async () => fireEvent.click(start))
  advance(5000)
  hear(1)
  hear(2)
  hear(3)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  hear(4)
  advance(900)

  expect(screen.getByRole('dialog')).toHaveAccessibleName('Al-Ikhlas · Aayah 1')
  expect(screen.getByRole('mark')).toHaveTextContent('قُلْ')

  for (const round of [
    '1 of 3 · Read aloud',
    '2 of 3 · Fill the gaps',
    '3 of 3 · Recite from memory',
  ]) {
    expect(screen.getByText(round)).toBeVisible()
    hear(1)
    hear(2)
    hear(3)
    hear(4)
    advance(900)
  }

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toBeVisible()
  advance(4999)
  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(1)
  advance(1)
  expect(screen.getAllByText('ٱللَّهُ')).toHaveLength(2)
})

it('opens practice for the hinted aayah when the next aayah confirms its ending', async () => {
  await startReciting()
  click('Automatic hints, 5s')
  fireEvent.click(screen.getByRole('switch', { name: 'Practise after hints' }))
  click('Done')
  click('Hint')
  hear(4)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  hear(1, 2)
  advance(900)

  expect(screen.getByRole('dialog')).toHaveAccessibleName('Al-Ikhlas · Aayah 1')
  expect(screen.getByRole('mark')).toHaveTextContent('قُلْ')
})

it('waits for the spoken final word after a manual hint with timed hints off', async () => {
  await startReciting()
  click('Automatic hints, 5s')
  fireEvent.click(screen.getByRole('switch', { name: 'Automatic hints' }))
  fireEvent.click(screen.getByRole('switch', { name: 'Practise after hints' }))
  click('Done')
  hear(1)
  hear(2)
  hear(3)

  click('Hint')
  advance(10000)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  hear(4)
  advance(900)

  expect(screen.getByRole('dialog')).toHaveAccessibleName('Al-Ikhlas · Aayah 1')
  expect(screen.getByRole('mark')).toHaveTextContent('أَحَدٌ')
  click('Resume recitation')
  advance(5000)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('stays on the page for an unassisted aayah and cancels pending practice when switched off', async () => {
  await startReciting()
  click('Automatic hints, 5s')
  fireEvent.click(screen.getByRole('switch', { name: 'Practise after hints' }))
  click('Done')

  hear(1)
  hear(2)
  hear(3)
  hear(4)
  advance(1000)

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  click('Hint')
  click('Automatic hints, 5s')
  fireEvent.click(screen.getByRole('switch', { name: 'Practise after hints' }))
  click('Done')
  hear(2, 2)
  advance(1000)

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByText('ٱلصَّمَدُ')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Practise aayah 2' })).toBeVisible()
})

it('restores the delay and both hint switches when Companion reopens', async () => {
  await preparePassage()
  click('Automatic hints, 5s')
  click('Increase delay')
  fireEvent.click(screen.getByRole('switch', { name: 'Automatic hints' }))
  fireEvent.click(screen.getByRole('switch', { name: 'Practise after hints' }))
  click('Done')

  cleanup()
  vi.useRealTimers()
  await preparePassage()
  click('Automatic hints, Off')

  expect(screen.getByText('6 seconds')).toBeVisible()
  expect(
    screen.getByRole('switch', { name: 'Automatic hints' }),
  ).not.toBeChecked()
  expect(
    screen.getByRole('switch', { name: 'Practise after hints' }),
  ).toBeChecked()
})

it('pauses hints while editing and applies the new delay on closing settings', async () => {
  await startReciting()

  click('Automatic hints, 5s')
  advance(7000)
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()
  click('Increase delay')
  click('Done')

  advance(5999)
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()
  advance(1)
  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
})

it('lets the reader turn off timed hints and reveal one word manually', async () => {
  const start = await preparePassage()
  click('Automatic hints, 5s')
  click('Decrease delay')
  expect(screen.getByText('4 seconds')).toBeVisible()
  fireEvent.click(screen.getByRole('switch', { name: 'Automatic hints' }))
  click('Done')

  await act(async () => {
    fireEvent.click(start)
  })
  const options: MicrophoneOptions = sdk.listen.mock.calls.at(-1)?.[1]
  for (let i = 0; i < 15; i++) {
    options.onLevel?.(-35)
    advance(1000)
  }
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()

  click('Show page controls')
  click('Hint')
  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(screen.queryByText('هُوَ')).not.toBeInTheDocument()
})

it('counts the same hinted word once in review when it is requested again after rewinding', async () => {
  await startReciting()
  hear(1)
  click('Hint')
  hear(3)

  hear(1)
  click('Hint')
  await act(async () => click('Finish'))

  expect(screen.getByText('1 word marked across 1 aayah')).toBeVisible()
  expect(screen.getByRole('mark')).toHaveTextContent('هُوَ')
})

it('marks timed and manual hints on the printed review page and opens practice from a marked word', async () => {
  await startReciting()
  advance(5000)
  hear(1)
  hear(2)
  hear(3)
  hear(4)
  click('Hint')
  click('Hint')

  await act(async () => click('Finish'))
  advance(10000)

  expect(screen.getByRole('heading', { name: 'Session review' })).toBeVisible()
  expect(screen.getByText('3 words marked across 2 aayaat')).toBeVisible()
  const page = within(screen.getByRole('region', { name: 'Page 604' }))
  expect(page.getByText('هُوَ')).toBeInTheDocument()
  expect(page.getAllByRole('mark').map((item) => item.textContent)).toEqual([
    'قُلۡ',
    'ٱللَّهُ',
    'ٱلصَّمَدُ',
  ])

  const word = page.getByRole('button', {
    name: 'Practise aayah 2, word 2 · ٱلصَّمَدُ',
  })
  fireEvent.click(word)

  const dialog = screen.getByRole('dialog', { name: 'Al-Ikhlas · Aayah 2' })
  expect(within(dialog).getAllByRole('mark')).toHaveLength(2)
  click('Back to review')
  expect(page.getAllByRole('mark')).toHaveLength(3)
})

it('navigates between marked pages in reading order and keeps the page after practice', async () => {
  const user = userEvent.setup()
  servePages(602, 604)

  render(<SessionReview number={604} hints={['112:1:1', '106:1:1']} />)

  expect(await screen.findByRole('region', { name: 'Page 602' })).toBeVisible()
  expect(screen.getByRole('mark')).toHaveTextContent('لِإِيلَٰفِ')
  await user.click(screen.getByRole('button', { name: 'Next marked page' }))
  const last = await screen.findByRole('region', { name: 'Page 604' })
  await user.click(within(last).getByRole('mark'))
  await user.click(screen.getByRole('button', { name: 'Back to review' }))

  expect(last).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Next marked page' }),
  ).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Previous marked page' }))
  expect(await screen.findByRole('region', { name: 'Page 602' })).toBeVisible()
})

it('swipes right to the next marked page and left to the previous one', async () => {
  servePages(602, 604)
  render(<SessionReview number={604} hints={['106:1:1', '112:1:1']} />)
  const first = await screen.findByRole('region', { name: 'Page 602' })

  fireEvent.touchStart(first, { touches: [{ clientX: 50, clientY: 50 }] })
  fireEvent.touchEnd(first, {
    touches: [],
    changedTouches: [{ clientX: 180, clientY: 50 }],
  })

  const last = await screen.findByRole('region', { name: 'Page 604' })
  fireEvent.touchStart(last, { touches: [{ clientX: 180, clientY: 50 }] })
  fireEvent.touchEnd(last, {
    touches: [],
    changedTouches: [{ clientX: 50, clientY: 50 }],
  })

  expect(await screen.findByRole('region', { name: 'Page 602' })).toBeVisible()
})

it('resumes the original hint timer after three spoken repetitions of the latest assisted aayah', async () => {
  await startReciting()
  const [track] = sdk.getAudioTracks()
  click('Hint')
  hear(2)
  hear(3)
  hear(4)
  advance(5000)

  click('Practise aayah 2')
  expect(track?.enabled).toBe(false)
  expect(sdk.practiceTrack()?.enabled).toBe(true)
  expect(screen.getByText('Listening · Hints paused')).toBeVisible()
  expect(
    within(screen.getByRole('dialog')).getByRole('mark'),
  ).toHaveTextContent('ٱللَّهُ')
  hear(2, 2)
  advance(15000)
  expect(screen.getByText('1 of 3 · Read aloud')).toBeVisible()
  hear(1, 2)
  hear(2, 2)
  hear(2, 2)
  advance(900)
  expect(screen.getByText('2 of 3 · Fill the gaps')).toBeVisible()
  hear(1, 2)
  hear(2, 2)
  advance(900)
  hear(1, 2)
  hear(2, 2)
  advance(900)

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(sdk.stopPractice).toHaveBeenCalled()
  expect(track?.enabled).toBe(true)
  advance(4999)
  expect(screen.queryByText('ٱلصَّمَدُ')).not.toBeInTheDocument()
  advance(1)
  await act(async () => click('Finish'))
  expect(screen.getAllByRole('mark').map((item) => item.textContent)).toEqual([
    'قُلۡ',
    'ٱللَّهُ',
    'ٱلصَّمَدُ',
  ])
})

it('follows all three repetitions by voice and returns to the same review with the microphone released', async () => {
  await startReciting()
  click('Hint')
  await act(async () => click('Finish'))
  sdk.release.mockClear()

  click('Practise aayah 1, word 1 · قُلۡ')
  const exercise = within(screen.getByRole('dialog'))
  hear(1)
  expect(exercise.getByRole('mark')).toHaveAttribute('aria-current', 'true')
  hear(2)
  hear(3)
  hear(4)
  advance(900)
  expect(exercise.getByText('2 of 3 · Fill the gaps')).toBeVisible()
  expect(exercise.queryByText('قُلْ')).not.toBeInTheDocument()

  hear(4)
  hear(1, 2)
  expect(exercise.getByText('2 of 3 · Fill the gaps')).toBeVisible()
  hear(1)
  expect(exercise.getByRole('mark')).toHaveTextContent('قُلْ')
  hear(2)
  hear(3)
  hear(4)
  expect(exercise.getByText('أَحَدٌ')).toHaveAttribute('aria-current', 'true')
  advance(900)
  expect(exercise.getByText('3 of 3 · Recite from memory')).toBeVisible()
  hear(1)
  expect(exercise.getByRole('mark')).toHaveTextContent('قُلْ')
  expect(exercise.queryByText('هُوَ')).not.toBeInTheDocument()
  hear(2)
  hear(3)
  hear(4)
  advance(1500)

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByText('1 word marked across 1 aayah')).toBeVisible()
  expect(sdk.release).toHaveBeenCalledOnce()
})

it('scrolls the active practice word into view as the reciter moves through the aayah', async () => {
  await startReciting()
  click('Hint')
  click('Practise aayah 1')
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
  onTestFinished(() => scroll.mockRestore())

  hear(1)
  hear(2)

  const exercise = within(screen.getByRole('dialog'))
  expect(scroll.mock.contexts.at(-1)).toBe(exercise.getByText('هُوَ'))
})

it('offers manual repetition when the review microphone fails and ignores late position events', async () => {
  await startReciting()
  click('Hint')
  await act(async () => click('Finish'))
  sdk.listen.mockRejectedValueOnce(new Error('Microphone unavailable'))

  await act(async () => click('Practise aayah 1, word 1 · قُلۡ'))

  expect(screen.getByRole('alert')).toHaveTextContent('Use Next repetition')
  hear(1)
  hear(2)
  hear(3)
  hear(4)
  expect(screen.getByText('1 of 3 · Read aloud')).toBeVisible()
  click('Next repetition')
  expect(screen.getByText('2 of 3 · Fill the gaps')).toBeVisible()
  click('Back to review')
  expect(screen.getByRole('heading', { name: 'Session review' })).toBeVisible()
})

it('practises the selected review aayah with gaps then from memory and returns to both hints', async () => {
  await startReciting()
  click('Hint')
  hear(2)
  hear(3)
  hear(4)
  click('Hint')
  await act(async () => click('Finish'))

  click('Practise aayah 2, word 1 · ٱللَّهُ')

  const exercise = within(screen.getByRole('dialog'))
  expect(exercise.getByText('1 of 3 · Read aloud')).toBeVisible()
  expect(exercise.getByRole('mark')).toHaveTextContent('ٱللَّهُ')
  expect(exercise.queryByText('قُلْ')).not.toBeInTheDocument()

  click('Next repetition')
  expect(exercise.getByText('2 of 3 · Fill the gaps')).toBeVisible()
  expect(exercise.queryByText('ٱللَّهُ')).not.toBeInTheDocument()
  expect(exercise.getByText('ٱلصَّمَدُ')).toBeVisible()

  click('Next repetition')
  expect(exercise.getByText('3 of 3 · Recite from memory')).toBeVisible()
  expect(exercise.getByRole('button', { name: 'Show aayah' })).toHaveFocus()
  expect(exercise.queryByText('ٱلصَّمَدُ')).not.toBeInTheDocument()

  click('Show aayah')
  expect(exercise.getByText('ٱلصَّمَدُ')).toBeVisible()
  click('Back to review')

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByText('2 words marked across 2 aayaat')).toBeVisible()
})

it('clears hints on Recite again and returns to setup after a session with no hints', async () => {
  await startReciting()
  click('Hint')
  click('Finish')

  await act(async () => click('Recite again'))
  click('Show page controls')
  expect(screen.getByText('Listening')).toBeVisible()
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()
  click('Finish')
  expect(screen.getByText('No hints used this session.')).toBeVisible()
  click('Done')

  expect(screen.getByRole('button', { name: /Al-Ikhlas/ })).toBeEnabled()
  expect(screen.queryByText('Listening')).not.toBeInTheDocument()
})

it('stops revealing words and keeps the review available if tracking fails', async () => {
  const fail = vi.fn()
  sdk.listen.mockImplementationOnce((_, options) => {
    fail.mockImplementation(options.onError)
  })
  await startReciting()
  click('Hint')

  act(() => {
    fail()
  })
  advance(10000)

  expect(screen.getByRole('alert')).toHaveTextContent('Tracking stopped')
  expect(screen.queryByText('هُوَ')).not.toBeInTheDocument()
  click('Finish')
  expect(screen.getByText('1 word marked across 1 aayah')).toBeVisible()
})

it('waits a fresh interval after returning from a hidden tab', async () => {
  await startReciting()
  advance(4000)
  const visibility = vi
    .spyOn(document, 'visibilityState', 'get')
    .mockReturnValue('hidden')
  onTestFinished(() => visibility.mockRestore())

  fireEvent(document, new Event('visibilitychange'))
  advance(11000)
  visibility.mockReturnValue('visible')
  fireEvent(document, new Event('visibilitychange'))
  advance(4999)

  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()
  advance(1)
  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
})

it('moves keyboard focus to the session review heading after Finish', async () => {
  await startReciting()
  const finish = screen.getByRole('button', { name: 'Finish' })
  finish.focus()

  fireEvent.click(finish)

  expect(screen.getByRole('heading', { name: 'Session review' })).toHaveFocus()
})

it('keeps invalid page ranges open for correction when the passage title is tapped', async () => {
  const user = userEvent.setup()
  render(<Companion />)
  const title = screen.getByRole('button', { name: /Al-Ikhlas/ })
  await user.click(title)
  await user.click(screen.getByRole('button', { name: 'Page' }))
  await user.type(screen.getByLabelText('Through page'), '603')

  await user.click(title)

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter pages from 1 to 604 in order.',
  )
  expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled()
})

it('identifies the current passage as a heading during recitation', async () => {
  await startReciting()

  expect(
    screen.getByRole('heading', { name: 'Al-Ikhlas Page 604' }),
  ).toBeVisible()
})

it('mutes the mic, holds the page and restarts a full hint delay after resuming', async () => {
  await startReciting()
  advance(2000)
  click('Pause')
  expect(sdk.getAudioTracks()[0]?.enabled).toBe(false)
  expect(screen.getByRole('button', { name: 'Hint' })).toBeDisabled()
  hear(1)
  advance(12000)
  expect(screen.getByText('00:02')).toBeVisible()
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()
  click('Resume')
  expect(sdk.getAudioTracks()[0]?.enabled).toBe(true)
  advance(4999)
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()
  advance(1)
  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  click('Finish')
  click('Summary')
  expect(screen.getByText('12s')).toBeVisible()
  expect(screen.getByText('7s')).toBeVisible()
  expect(screen.getByText(/^Partial read ·/)).toBeVisible()
})

it('shows the aayah opening on the resume button and confirmation without a numbered position', async () => {
  const phrase = 'قُلْ هُوَ ٱللَّهُ'
  await startReciting()
  hear(1)
  click('Finish')
  click('Summary')

  expect(screen.queryByText(/Through word/)).not.toBeInTheDocument()

  click(`Resume from ${phrase}`)

  const dialog = within(screen.getByRole('dialog', { name: 'Resume session?' }))

  expect(dialog.getByText(phrase)).toBeVisible()
  expect(dialog.queryByText(/Start at aayah|word \d/i)).not.toBeInTheDocument()
})

it('restarts the unfinished aayah from history and updates one session with both marks and only active time', async () => {
  await startReciting(new Date(2027, 0, 1, 12))
  hear(1)
  click('Hint')
  advance(3000)
  click('Finish')
  click('Done')
  advance(60000)
  click('History & flags')
  fireEvent.click(screen.getByRole('button', { name: /الإخلاص/ }))

  click('Resume from قُلْ هُوَ ٱللَّهُ')

  expect(screen.getByRole('dialog', { name: 'Resume session?' })).toBeVisible()
  expect(screen.getByText('Al-Ikhlas · 1–4')).toBeVisible()

  click('Cancel')

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  click('Resume from قُلْ هُوَ ٱللَّهُ')
  await act(async () => click('Resume recitation'))
  click('Show page controls')
  advance(2000)

  expect(screen.getByText('00:05')).toBeVisible()
  expect(screen.queryByText('قُلۡ')).not.toBeInTheDocument()

  click('Hint')

  expect(
    screen.getByRole('button', { name: /Remove mark .*word 1/ }),
  ).toBeVisible()

  click('Finish')
  click('Summary')

  expect(screen.getByRole('row', { name: 'Mistakes 2' })).toBeVisible()

  fireEvent.click(screen.getByText('2 sessions over 1 day'))

  expect(screen.getByText('Paused during sessions · 0s')).toBeVisible()

  click('Back to history')

  expect(screen.getAllByRole('button', { name: /الإخلاص/ })).toHaveLength(1)
  expect(screen.getByText('5s')).toBeVisible()
})

it('keeps excluded hints out of the mistake total after resuming', async () => {
  await startReciting()
  click('Hint')
  await act(async () => click('Finish'))
  await act(async () => click('Practise aayah 1, word 1 · قُلۡ'))
  click('Exclude mistake · Word 1')
  click('Back to review')
  click('Summary')

  click('Resume from قُلْ هُوَ ٱللَّهُ')
  await act(async () => click('Resume recitation'))
  click('Show page controls')
  hear(1)
  click('Hint')
  click('Finish')
  click('Summary')

  expect(screen.getByRole('row', { name: 'Mistakes 1' })).toBeVisible()
  expect(
    screen.getByRole('button', {
      name: 'Review marked words (2) · 1 excluded',
    }),
  ).toBeVisible()
})

it('shows two dated sessions within one full read and removes Resume at the selected end', async () => {
  await startReciting(new Date(2027, 0, 1, 14, 42))
  advance(3000)
  hear(4, 1, 1, { ayah: 1, word: 1 })
  click('Finish')
  click('Summary')
  vi.setSystemTime(new Date(2027, 0, 2, 8, 37))

  click('Resume from ٱللَّهُ ٱلصَّمَدُ')
  await act(async () => click('Resume recitation'))
  click('Show page controls')
  advance(2000)
  hear(2, 2, 1, { ayah: 2, word: 1 })
  hear(4, 3, 1, { ayah: 3, word: 1 })
  hear(5, 4, 1, { ayah: 4, word: 1 })
  click('Finish')

  expect(screen.getByText('First full read')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: /Resume/ }),
  ).not.toBeInTheDocument()
  expect(screen.getByText('Full surah completed · 1–2 Jan')).toBeVisible()
  expect(
    screen.getByRole('columnheader', { name: 'This read 1–2 Jan' }),
  ).toBeVisible()
  expect(screen.getByText('5s active reading')).toBeVisible()
  expect(screen.getByText('1 Jan · Aayah 1')).not.toBeVisible()

  fireEvent.click(screen.getByText('2 sessions over 2 days'))

  const sessions = screen.getAllByRole('listitem')
  expect(sessions[0]).toHaveTextContent(
    /1 Jan · Aayah 1.*3s.*2:42:00.*2:42:03 PM/,
  )
  expect(sessions[1]).toHaveTextContent(
    /2 Jan · Aayahs 2–4.*2s.*8:37:00.*8:37:02 AM/,
  )
})

it('shows no words tracked for a resumed sitting stopped before the next aayah', async () => {
  await startReciting()
  hear(4, 1, 1, { ayah: 1, word: 1 })
  click('Finish')
  click('Summary')

  click('Resume from ٱللَّهُ ٱلصَّمَدُ')
  await act(async () => click('Resume recitation'))
  click('Show page controls')
  advance(1000)
  click('Finish')
  click('Summary')
  fireEvent.click(screen.getByText(/2 sessions over/))

  expect(screen.getByText(/· No words tracked/)).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Resume from ٱللَّهُ ٱلصَّمَدُ' }),
  ).toBeVisible()
})

it('keeps the first surah’s active time and full read when resuming on the next surah of a page', async () => {
  const start = await preparePassage('page')
  await act(async () => fireEvent.click(start))
  click('Show page controls')
  advance(3000)
  hear(4, 1, 1, { ayah: 1, word: 1 })
  hear(2, 2, 1, { ayah: 2, word: 1 })
  hear(4, 3, 1, { ayah: 3, word: 1 })
  hear(5, 4, 1, { ayah: 4, word: 1 })
  click('Finish')

  click('Resume from قُلْ أَعُوذُ بِرَبِّ')
  await act(async () => click('Resume recitation'))
  click('Show page controls')
  advance(2000)
  hear({ surah: 113, ayah: 1, word: 1 })
  click('Finish')

  expect(screen.getByText('First full read')).toBeVisible()
  expect(screen.getByRole('row', { name: 'Active time 3s' })).toBeVisible()
})

it('shows two days after reloading and finishing a short selection across midnight without further Resume', async () => {
  const start = await preparePassage('short')
  vi.setSystemTime(new Date(2027, 0, 1, 23, 59, 50))
  await act(async () => fireEvent.click(start))
  click('Show page controls')
  hear(4, 1, 1, { ayah: 1, word: 1 })
  click('Finish')
  cleanup()
  render(<Companion />)

  click('History & flags')
  fireEvent.click(screen.getByRole('button', { name: /الإخلاص/ }))
  click('Resume from ٱللَّهُ ٱلصَّمَدُ')

  expect(screen.getByText('Al-Ikhlas · 2')).toBeVisible()

  await act(async () => click('Prepare offline'))
  vi.setSystemTime(new Date(2027, 0, 1, 23, 59, 59))
  await act(async () => click('Resume recitation'))
  click('Show page controls')
  advance(2000)
  hear(2, 2, 1, { ayah: 2, word: 1 })
  click('Finish')
  click('Summary')

  expect(screen.getByText('Al-Ikhlas · 1–2')).toBeVisible()
  expect(screen.getByText('2 sessions over 2 days')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: /Resume/ }),
  ).not.toBeInTheDocument()
})

function recitePage602() {
  act(() => {
    for (const ref of buildPlan(602, 'qul-1405h').words) {
      const [surah, ayah, word] = ref.split(':')

      hear({ surah: Number(surah), ayah: Number(ayah), word: Number(word) })
    }
  })
}

it('opens the next page and surah when resuming at a page boundary', async () => {
  const start = await preparePassage('range')
  await act(async () => fireEvent.click(start))
  click('Show page controls')
  recitePage602()
  click('Finish')

  click('Resume from قُلْ يَـٰٓأَيُّهَا ٱلْكَـٰفِرُونَ')
  await act(async () => click('Resume recitation'))
  click('Show page controls')

  expect(
    screen.getByRole('heading', { name: /Al-Kafirun Page 603/ }),
  ).toBeVisible()
})

it('keeps a manual mistake marked without offering hint practice after resume', async () => {
  await startReciting()
  hear(1)
  fireEvent.click(screen.getByRole('button', { name: /Mark mistake.*word 1/ }))
  click('Finish')
  click('Summary')

  click('Resume from قُلْ هُوَ ٱللَّهُ')
  await act(async () => click('Resume recitation'))
  click('Show page controls')
  hear(1)

  expect(
    screen.getByRole('button', { name: /Remove mark .*word 1/ }),
  ).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Practise aayah 1' }),
  ).not.toBeInTheDocument()
})

it('undoes the latest mark with bars hidden, keeps the word revealed and cancels automatic practice', async () => {
  const start = await preparePassage()
  click('Automatic hints, 5s')
  fireEvent.click(screen.getByRole('switch', { name: 'Practise after hints' }))
  click('Done')
  await act(async () => fireEvent.click(start))
  advance(5000)
  click('Undo mark')
  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(screen.getByText('Removed from review')).toBeVisible()
  click('Restore')
  click('Undo mark')
  hear(2)
  hear(3)
  hear(4)
  advance(1200)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  click('Show page controls')
  click('Finish')
  expect(screen.getByText('No hints used this session.')).toBeVisible()
})

it('counts retained hints by default, allows exclusions and skips shorter reads when comparing full surahs', async () => {
  await startReciting()
  function recite() {
    for (const [index, count] of [4, 2, 4, 5].entries()) {
      for (let word = 1; word <= count; word++) hear(word, index + 1)
    }
  }
  click('Hint')
  advance(3400)
  recite()
  click('Finish')
  expect(screen.getByText('First full read')).toBeVisible()
  await act(async () => click('Review marked words (1)'))
  click('Aayah 112:1')
  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  click('Show page controls')
  await act(async () =>
    fireEvent.click(
      screen.getByRole('button', { name: /Practise aayah 1, word 1/ }),
    ),
  )
  click('Exclude mistake · Word 1')
  click('Back to review')
  click('Summary')
  expect(screen.getByRole('row', { name: 'Mistakes 0' })).toBeVisible()
  await act(async () => click('Review marked words (1) · 1 excluded'))
  await act(async () => click('Practise aayah 1, word 1 · قُلۡ'))
  click('Restore mistake · Word 1')
  click('Back to review')
  click('Summary')
  expect(screen.getByRole('row', { name: 'Mistakes 1' })).toBeVisible()
  await act(async () => click('Recite again'))
  click('Show page controls')
  hear(1)
  click('Finish')
  await act(async () => click('Recite again'))
  click('Show page controls')
  advance(1400)
  recite()
  click('Finish')
  expect(screen.getByText('Compared with your last full read')).toBeVisible()
  expect(screen.getByText('1 fewer')).toBeVisible()
  expect(screen.getByText('2s less')).toBeVisible()
})

it('hides the quick action after speech and lets the reciter remove an earlier mark without losing the latest one', async () => {
  await startReciting()
  click('Hint')
  expect(screen.getByText('Marked for review')).toBeVisible()
  hear(1)
  expect(screen.queryByText('Marked for review')).not.toBeInTheDocument()
  click('Hint')
  hear(3)
  click('Hide page controls')
  const earlier = /Remove mark.*aayah 1, word 1/i
  fireEvent.click(screen.getByRole('button', { name: earlier }))
  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toBeInTheDocument()
  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: earlier }),
  ).not.toBeInTheDocument()
  click('Restore')
  expect(screen.getByRole('button', { name: earlier })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: earlier }))
  hear(4)
  expect(screen.queryByText('Removed from review')).not.toBeInTheDocument()
  click('Show page controls')
  await act(async () => click('Finish'))
  expect(screen.getByRole('mark')).toHaveTextContent('هُوَ')
})

it('browses only recited pages while paused, clears a past mark and resumes at the live word', async () => {
  const start = await preparePassage('range')
  await act(async () => fireEvent.click(start))
  click('Show page controls')
  click('Hint')
  recitePage602()
  hear({ surah: 109, ayah: 1, word: 1 })
  click('Pause')
  vi.useRealTimers()
  async function swipe(number: number, delta: number) {
    const region = await screen.findByRole('region', { name: `Page ${number}` })
    fireEvent.touchStart(region, { touches: [{ clientX: 160, clientY: 60 }] })
    fireEvent.touchEnd(region, {
      touches: [],
      changedTouches: [{ clientX: 160 + delta, clientY: 60 }],
    })
  }
  await swipe(603, 100)
  expect(
    screen.getByRole('button', { name: 'Next recited page' }),
  ).toBeDisabled()
  await swipe(603, -100)
  await swipe(602, -100)
  expect(
    screen.getByRole('button', { name: 'Previous recited page' }),
  ).toBeDisabled()
  expect(screen.getByText('Tap a word to edit marks')).toBeVisible()
  fireEvent.click(await screen.findByRole('button', { name: /Remove mark/i }))
  expect(sdk.getAudioTracks()[0]?.enabled).toBe(false)
  await swipe(602, 100)
  await screen.findByRole('region', { name: 'Page 603' })
  click('Previous recited page')
  await screen.findByRole('region', { name: 'Page 602' })
  click('Resume')
  const current = await screen.findByRole('region', { name: 'Page 603' })
  expect(within(current).queryByText('يَٰٓأَيُّهَا')).not.toBeInTheDocument()
  hear({ surah: 109, ayah: 1, word: 2 })
  expect(within(current).getByText('يَٰٓأَيُّهَا')).toBeInTheDocument()
  click('Finish')
  expect(screen.getByText('No hints used this session.')).toBeVisible()
})

it('counts a manual mistake and a retained hint once each without scrolling', async () => {
  await startReciting()
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
  onTestFinished(() => scroll.mockRestore())
  hear(1)
  expect(screen.getAllByRole('button', { name: /Mark mistake/ })).toHaveLength(
    1,
  )
  click('Hint')
  hear(3)
  click('Hide page controls')
  const first = /Mark mistake.*aayah 1, word 1/i
  fireEvent.click(screen.getByRole('button', { name: first }))
  expect(screen.getByText('Mistake counted')).toBeVisible()
  click('Undo mark')
  expect(screen.getByRole('button', { name: first })).toBeVisible()
  click('Restore')
  hear(4)
  expect(screen.queryByText('Mistake counted')).not.toBeInTheDocument()
  click('Show page controls')
  click('Pause')
  fireEvent.click(screen.getByRole('button', { name: /Mark mistake.*word 3/ }))
  fireEvent.click(screen.getByRole('button', { name: /Remove mark.*word 3/ }))
  click('Resume')
  expect(scroll).not.toHaveBeenCalled()
  await act(async () => click('Finish'))
  const marks = screen.getAllByRole('mark')
  expect(marks).toHaveLength(2)
  expect(marks[0]).toHaveAttribute('data-confirmed', 'true')
  expect(marks[1]).toHaveAttribute('data-confirmed', 'true')
  click('Summary')
  expect(screen.getByRole('row', { name: 'Mistakes 2' })).toBeVisible()
})

it('preserves a single confirmed mistake when a repeated phrase needs a hint on the same word', async () => {
  await startReciting()
  hear(1)
  hear(2)
  fireEvent.click(screen.getByRole('button', { name: /Mark mistake.*word 2/ }))
  hear(1)
  click('Hint')
  click('Undo mark')
  expect(
    screen.getByRole('button', { name: /Mark mistake.*word 2/ }),
  ).toBeVisible()
  click('Restore')
  await act(async () => click('Finish'))
  expect(screen.getByText('1 word marked across 1 aayah')).toBeVisible()
  expect(screen.getByRole('mark')).toHaveAttribute('data-confirmed', 'true')
})

it('hides both overlays while paused and in review without losing the selected page or a mark', async () => {
  await startReciting()
  hear(1)
  click('Pause')
  click('Close page controls')
  expect(
    screen.queryByRole('button', { name: 'Resume' }),
  ).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Mark mistake.*word 1/ }))
  expect(sdk.getAudioTracks()[0]?.enabled).toBe(false)
  click('Show page controls')
  await act(async () => click('Finish'))
  click('Hide page controls')
  expect(
    screen.queryByRole('button', { name: 'Recite again' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('mark')).toHaveAttribute('data-confirmed', 'true')
  click('Show page controls')
  expect(screen.getByRole('button', { name: 'Done' })).toBeVisible()
})
