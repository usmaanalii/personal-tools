import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, expect, vi, onTestFinished } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { readFileSync } from 'node:fs'
import type { MicrophoneOptions, PositionEvent } from '@tilawa/core'
import Companion from './companion'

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
    startMemorization: () => ({ subscribe: sdk.subscribe, dispose: vi.fn() }),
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

async function preparePassage() {
  vi.stubGlobal(
    'AudioContext',
    class {
      async resume() {}
      async close() {}
    },
  )
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  sdk.subscribe.mockReturnValue(() => {})
  sdk.listen.mockResolvedValue({})
  const track = { enabled: true }
  sdk.getAudioTracks.mockReturnValue([track])
  server.use(
    http.get(getQulAssetUrl('p604.json'), () =>
      HttpResponse.text(readFileSync('public/qul-1405h/p604.json', 'utf8')),
    ),
    http.get(getQulAssetUrl('p604.woff2'), () =>
      HttpResponse.arrayBuffer(
        new Uint8Array(readFileSync('public/qul-1405h/p604.woff2')).buffer,
      ),
    ),
  )

  const user = userEvent.setup()
  render(<Companion />)
  await user.click(screen.getByRole('button', { name: 'Prepare offline' }))
  const start = await screen.findByRole('button', { name: 'Start reciting' })

  vi.useFakeTimers()

  return start
}

async function startReciting() {
  const start = await preparePassage()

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

function hear(number: number, ayah = 1, confidence = 1, firstWord = number) {
  const word = { surah: 112, ayah, word: number }
  const receive = sdk.subscribe.mock.calls.at(-1)?.[0]

  if (!receive) throw new Error('No position subscription')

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
          span: { start: { ...word, word: firstWord }, end: word },
          confidence,
          cost: 0,
          per: 0,
        },
      ],
    }),
  )
}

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

it('conceals later words on returning to an earlier aayah and resumes from that word', async () => {
  await startReciting()
  hear(1)
  hear(2)
  hear(3)
  hear(4)
  hear(1, 2)
  hear(2, 2)
  expect(screen.getByText('ٱلصَّمَدُ')).toBeInTheDocument()

  hear(1)

  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(screen.queryByText('هُوَ')).not.toBeInTheDocument()
  expect(screen.queryByText('ٱلصَّمَدُ')).not.toBeInTheDocument()

  hear(2)
  expect(screen.getByText('هُوَ')).toBeInTheDocument()
  expect(screen.queryByText('أَحَدٌ')).not.toBeInTheDocument()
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

  hear(4, 1, 1, 1)
  expect(screen.getByText('قُلۡ')).toBeInTheDocument()
  expect(screen.getByText('أَحَدٌ')).toBeInTheDocument()

  hear(4, 3, 1, 1)
  expect(screen.queryByText('ٱلصَّمَدُ')).not.toBeInTheDocument()
  expect(screen.queryByText('لَمۡ')).not.toBeInTheDocument()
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
  advance(15000)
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
  click('Finish')

  expect(screen.getByText('1 word revealed across 1 aayah')).toBeVisible()
  expect(screen.getByRole('mark')).toHaveTextContent('هُوَ')
})

it('groups timed and manual hints by aayah and marks the assisted words after Finish', async () => {
  await startReciting()
  advance(5000)
  hear(1)
  hear(2)
  hear(3)
  hear(4)
  click('Hint')
  click('Hint')

  click('Finish')
  advance(10000)

  expect(screen.getByRole('heading', { name: 'Session review' })).toBeVisible()
  expect(screen.getByText('3 words revealed across 2 aayaat')).toBeVisible()
  expect(screen.getByText('1 word')).toBeVisible()
  expect(screen.getByText('2 words')).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Aayah 1' })).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Aayah 2' })).toBeVisible()
  expect(screen.getAllByRole('mark').map((item) => item.textContent)).toEqual([
    'قُلْ',
    'ٱللَّهُ',
    'ٱلصَّمَدُ',
  ])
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
  click('Finish')
  expect(screen.getAllByRole('mark').map((item) => item.textContent)).toEqual([
    'قُلْ',
    'ٱللَّهُ',
    'ٱلصَّمَدُ',
  ])
})

it('follows all three repetitions by voice and returns to the same review with the microphone released', async () => {
  await startReciting()
  click('Hint')
  click('Finish')
  sdk.release.mockClear()

  click('Practise aayah 1')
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
  expect(screen.getByText('1 word revealed across 1 aayah')).toBeVisible()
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
  click('Finish')
  sdk.listen.mockRejectedValueOnce(new Error('Microphone unavailable'))

  await act(async () => click('Practise aayah 1'))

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
  click('Finish')

  click('Practise aayah 2')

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
  expect(screen.getByText('2 words revealed across 2 aayaat')).toBeVisible()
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
  expect(screen.getByText('1 word revealed across 1 aayah')).toBeVisible()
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
