import { fireEvent, render, screen } from '@testing-library/react'
import { CleanupSheet } from './cleanup-sheet'
import { buildOriginal } from './memos'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { chapterCatalogueEndpoint, server } from '@prototype/src/test-server'
import { afterEach, assert, expect, it, onTestFinished, vi } from 'vitest'
import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'

const path = `${import.meta.env.BASE_URL}recitation-library/`

async function openCleanup() {
  const user = userEvent.setup()
  const file = new File(['tone'], 'tone.m4a')
  const original = buildOriginal(
    {
      id: 'a'.repeat(64),
      version: 1,
      date: '',
      place: '',
      reciter: '',
      passages: [12, 30].map((seconds) => ({
        surah: 2,
        first: 261,
        last: 261,
        seconds,
      })),
    },
    file,
  )

  const onSave = vi.fn()
  render(<CleanupSheet original={original} onOpen={vi.fn()} onSave={onSave} />)

  await user.click(screen.getByRole('button', { name: 'Clean up audio' }))
  const audio = screen.getByLabelText('Original audio')
  Object.defineProperty(audio, 'duration', { value: 60 })
  fireEvent.loadedMetadata(audio)

  return { user, onSave }
}

it('flags only excluded starts for correction and discards the trim on cancel', async () => {
  const { user, onSave } = await openCleanup()
  const start = screen.getByLabelText('Start (mm:ss)')
  const end = screen.getByLabelText('End (mm:ss)')

  expect(end).toHaveValue('01:00')

  await user.clear(start)
  await user.type(start, '00:12.1')
  await user.clear(end)
  await user.type(end, '00:30')

  expect(screen.getByText(/2:261 · 0:12 · Outside trim/)).toBeVisible()
  expect(screen.getByText(/2:261 · 0:30 · Outside trim/)).toBeVisible()

  await user.type(end, '.1')

  expect(screen.queryByText(/0:30 · Outside trim/)).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  await user.click(screen.getByRole('button', { name: 'Clean up audio' }))

  expect(screen.getByLabelText('Start (mm:ss)')).toHaveValue('00:00')
  expect(onSave).not.toHaveBeenCalled()
})

it('sets each trim edge from the playhead without moving the other edge', async () => {
  const { user } = await openCleanup()
  const audio = screen.getByLabelText('Original audio')

  assert.instanceOf(audio, HTMLAudioElement)
  audio.currentTime = 9.25
  await user.click(
    screen.getByRole('button', { name: 'Use current time for start' }),
  )

  expect(screen.getByLabelText('Start (mm:ss)')).toHaveValue('00:09.25')
  expect(screen.getByLabelText('End (mm:ss)')).toHaveValue('01:00')

  audio.currentTime = 41
  await user.click(
    screen.getByRole('button', { name: 'Use current time for end' }),
  )

  expect(screen.getByLabelText('Start (mm:ss)')).toHaveValue('00:09.25')
  expect(screen.getByLabelText('End (mm:ss)')).toHaveValue('00:41')
})

it('keeps the time fields in sync and stops the start handle just before the end', async () => {
  const { user } = await openCleanup()
  const start = screen.getByRole('slider', { name: 'Trim start' })
  const end = screen.getByRole('slider', { name: 'Trim end' })
  const endTime = screen.getByLabelText('End (mm:ss)')

  fireEvent.change(start, { target: { value: '10.5' } })
  fireEvent.change(end, { target: { value: '40' } })

  expect(screen.getByLabelText('Start (mm:ss)')).toHaveValue('00:10.5')
  expect(endTime).toHaveValue('00:40')

  await user.clear(endTime)
  await user.type(endTime, '00:20')

  expect(end).toHaveAttribute('aria-valuetext', '00:20')

  fireEvent.change(start, { target: { value: '30' } })

  expect(screen.getByRole('button', { name: 'Edited preview' })).toBeEnabled()
  expect(start).toHaveValue('19.99')
})

it('keeps the original selected after failed processing and clears the error on adjustment', async () => {
  const { user, onSave } = await openCleanup()
  const end = screen.getByLabelText('End (mm:ss)')
  const preview = screen.getByRole('button', { name: 'Edited preview' })

  await user.clear(end)
  await user.type(end, '00:00')

  expect(preview).toBeDisabled()

  await user.type(end, '.5')
  await user.click(preview)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not prepare',
  )
  expect(
    screen.getByRole('button', { name: 'Original', pressed: true }),
  ).toBeVisible()
  expect(screen.getByRole('button', { name: 'Keep edit' })).toBeDisabled()
  expect(onSave).not.toHaveBeenCalled()

  await user.clear(end)
  await user.type(end, '00:45')

  expect(screen.queryByRole('alert')).toBeNull()
  expect(preview).toBeEnabled()
})

afterEach(() => window.history.replaceState(null, '', '/'))

it('shows three results and nearby coverage at the shareable reference after choosing Al-Baqarah', async () => {
  const user = userEvent.setup()
  renderAtPath(path)
  const surah = await screen.findByRole('button', {
    name: /Al-Baqarah.*3 saved/,
  })

  await user.click(surah)
  await user.type(
    screen.getByRole('textbox', { name: 'Jump to aayah' }),
    '255{Enter}',
  )

  expect(location.search).toBe('?ref=2:255')
  expect(screen.getByRole('heading', { name: '3 recordings' })).toBeVisible()
  expect(
    screen.getByRole('button', { name: '255, 3 recordings', pressed: true }),
  ).toBeVisible()
  expect(screen.getByRole('button', { name: '254, 1 recording' })).toBeVisible()
  expect(
    screen.getByRole('button', { name: '256, 2 recordings' }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: '258, 0 recordings' }),
  ).toBeVisible()
  expect(screen.getByText('2:253–257')).toBeVisible()
  expect(screen.getByText('Sample C')).toBeVisible()
})

it('opens a typed reference and restores it after loading the same link', async () => {
  const user = userEvent.setup()
  const view = renderAtPath(path)
  const input = await screen.findByRole('textbox', {
    name: 'Search by reference',
  })

  await user.type(input, '2:255{Enter}')

  expect(location.search).toBe('?ref=2:255')
  expect(screen.getByRole('heading', { name: '3 recordings' })).toBeVisible()

  view.unmount()
  renderAtPath(location.href)

  expect(
    await screen.findByRole('heading', { name: 'Al-Baqarah' }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: '255, 3 recordings', pressed: true }),
  ).toBeVisible()
})

it('keeps the selection on an invalid jump, offers Add at 258 and returns to the surah list', async () => {
  const user = userEvent.setup()
  renderAtPath(`${path}?ref=2:255`)
  const input = await screen.findByRole('textbox', { name: 'Jump to aayah' })

  await user.type(input, '287{Enter}')

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter an aayah from 1 to 286',
  )
  expect(location.search).toBe('?ref=2:255')

  await user.click(screen.getByRole('button', { name: '258, 0 recordings' }))
  await user.click(screen.getByRole('button', { name: 'Add a recording' }))

  expect(screen.getByRole('status')).toHaveTextContent('2:258')
  expect(screen.queryByRole('alert')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  await user.click(screen.getByRole('button', { name: 'Back to surahs' }))

  expect(screen.getByRole('heading', { name: 'Surahs' })).toBeVisible()
  expect(location.search).toBe('')
})

it('pauses, resumes, seeks, jumps and switches recordings without losing 2:255', async () => {
  const user = userEvent.setup()
  const play = vi
    .spyOn(HTMLMediaElement.prototype, 'play')
    .mockImplementation(async function (this: HTMLMediaElement) {
      this.dispatchEvent(new Event('play'))
    })

  const pause = vi
    .spyOn(HTMLMediaElement.prototype, 'pause')
    .mockImplementation(function (this: HTMLMediaElement) {
      this.dispatchEvent(new Event('pause'))
    })

  onTestFinished(() => {
    play.mockRestore()
    pause.mockRestore()
  })

  renderAtPath(`${path}?ref=2:255`)
  const start = await screen.findByRole('button', { name: 'Play Sample A' })
  await user.click(start)
  const audio = screen.getByLabelText('Sample audio')

  assert.instanceOf(audio, HTMLAudioElement)
  Object.defineProperty(audio, 'duration', { value: 60 })
  fireEvent.durationChange(audio)

  await user.click(screen.getByRole('button', { name: 'Pause' }))
  await user.click(screen.getByRole('button', { name: 'Resume' }))
  await user.click(screen.getByRole('button', { name: /Open player/ }))
  fireEvent.change(screen.getByRole('slider', { name: 'Seek' }), {
    target: { value: '9' },
  })

  expect(audio.currentTime).toBe(9)

  await user.click(screen.getByRole('button', { name: 'Forward 15 seconds' }))

  expect(audio.currentTime).toBe(24)

  await user.click(screen.getByRole('button', { name: 'Back 15 seconds' }))

  expect(audio.currentTime).toBe(9)

  await user.click(screen.getByRole('button', { name: /Jump to 2:255/ }))

  expect(audio.currentTime).toBe(24)
  expect(pause).toHaveBeenCalledOnce()
  expect(play).toHaveBeenCalledTimes(3)

  await user.click(screen.getByRole('button', { name: 'Collapse player' }))
  await user.click(screen.getByRole('button', { name: 'Play Sample B' }))

  expect(audio.src).toMatch(/255-257\.mp3$/)
  expect(audio.currentTime).toBe(0)
  expect(
    screen.getByRole('button', { name: '255, 3 recordings', pressed: true }),
  ).toBeVisible()
})

it('retries a missing recording in place and keeps the other results available', async () => {
  const user = userEvent.setup()
  const play = vi
    .spyOn(HTMLMediaElement.prototype, 'play')
    .mockRejectedValueOnce(new DOMException('Missing', 'NotSupportedError'))
    .mockResolvedValue()

  onTestFinished(() => play.mockRestore())
  renderAtPath(`${path}?ref=2:255`)

  await user.click(await screen.findByRole('button', { name: 'Play Sample A' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Recording unavailable',
  )
  expect(screen.getByRole('button', { name: 'Play Sample B' })).toBeEnabled()

  await user.click(screen.getByRole('button', { name: 'Retry' }))

  expect(play).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(location.search).toBe('?ref=2:255')
})

it('expands and collapses the sheet while keeping the sample reference visible', async () => {
  const user = userEvent.setup()
  renderAtPath(`${path}?ref=2:255`)
  const expand = await screen.findByRole('button', { name: 'Expand results' })

  await user.click(expand)

  expect(
    screen.getByRole('button', { name: 'Collapse results', expanded: true }),
  ).toBeVisible()
  expect(screen.getByText('2:255 · Synthetic tones')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Collapse results' }))

  expect(
    screen.getByRole('button', { name: 'Expand results', expanded: false }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: '255, 3 recordings', pressed: true }),
  ).toBeVisible()
})

it('shows the duration of each full sample before playback', async () => {
  renderAtPath(`${path}?ref=2:255`)

  expect(await screen.findByText('1:00')).toBeVisible()
  expect(screen.getByText('0:36')).toBeVisible()
  expect(screen.getByText('0:24')).toBeVisible()
})

it('moves focus to the aayah input when a surah opens and restores the chosen row on return', async () => {
  const user = userEvent.setup()
  renderAtPath(path)
  const surah = await screen.findByRole('button', { name: /Al-Baqarah/ })

  await user.click(surah)

  expect(screen.getByRole('textbox', { name: 'Jump to aayah' })).toHaveFocus()

  await user.click(screen.getByRole('button', { name: 'Back to surahs' }))

  expect(screen.getByRole('button', { name: /Al-Baqarah/ })).toHaveFocus()
})

it('offers selectable diagnostics with unknown status when the network and clipboard are unavailable', async () => {
  const user = userEvent.setup()
  const write = vi
    .spyOn(navigator.clipboard, 'writeText')
    .mockRejectedValue(new Error('private clipboard error'))

  onTestFinished(() => write.mockRestore())

  server.use(http.get(chapterCatalogueEndpoint, () => HttpResponse.error()))

  renderAtPath(`${path}?ref=2:255`)
  await user.click(
    await screen.findByRole('button', { name: 'Copy diagnostics' }),
  )

  const report = await screen.findByRole('textbox', {
    name: 'Copy the text below manually.',
  })

  expect(report).toHaveAttribute('readonly')
  const summary = write.mock.calls[0]?.[0]

  expect(report).toHaveValue(summary)
  expect(summary).toContain('Reason no-response\nStatus unknown')
  expect(summary).not.toMatch(/Request |2:255|private clipboard error/)
})

it('keeps the page menu available on a catalogue failure and restores the reference on retry', async () => {
  const user = userEvent.setup()
  server.use(
    http.get(chapterCatalogueEndpoint, () => HttpResponse.error(), {
      once: true,
    }),
  )

  renderAtPath(`${path}?ref=2:255`)

  expect(await screen.findByRole('alert')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Page menu' })).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Try again' }))

  expect(
    await screen.findByRole('heading', { name: '3 recordings' }),
  ).toBeVisible()
})

it('keeps the link draft and identifies invalid URLs, unsupported starts and invalid passage boundaries', async () => {
  const user = userEvent.setup()
  renderAtPath(`${path}?ref=2:258`)
  await user.click(await screen.findByRole('button', { name: 'Add a link' }))
  const url = screen.getByLabelText('HTTPS link')
  const last = screen.getByLabelText('Last aayah')
  const start = screen.getByLabelText(/YouTube start/)
  const preview = screen.getByRole('button', { name: 'Preview' })
  const bookmark = 'https://example.org/audio'

  await user.type(url, 'http://example.org')
  await user.click(preview)

  expect(screen.getByRole('alert')).toHaveTextContent('Enter an HTTPS link')
  expect(url).toHaveValue('http://example.org')

  await user.clear(url)
  await user.type(url, bookmark)
  await user.type(start, '25')
  await user.click(preview)

  expect(screen.getByRole('alert')).toHaveTextContent('Only YouTube')

  await user.clear(start)
  await user.clear(last)
  await user.type(last, '257')
  await user.click(preview)

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Last aayah must be at least 258',
  )

  await user.clear(last)
  await user.type(last, '287')
  await user.click(preview)

  expect(screen.getByRole('alert')).toHaveTextContent('1 to 286')
  expect(url).toHaveValue(bookmark)
  expect(screen.queryByRole('button', { name: 'Save link' })).toBeNull()
})

it('reviews repeated starts, clears one marker and removes a passage before cancelling the draft', async () => {
  const user = userEvent.setup()
  const button = (name: string) => screen.getByRole('button', { name })
  renderAtPath(`${path}?ref=2:261`)
  await user.click(
    await screen.findByRole('button', { name: 'Add a recording' }),
  )
  await user.upload(
    screen.getByLabelText('From Files'),
    new File(['tone'], 'tone.m4a'),
  )
  const audio = screen.getByLabelText('Preview recording')

  assert.instanceOf(audio, HTMLAudioElement)
  Object.defineProperty(audio, 'duration', { value: 360 })
  fireEvent.loadedMetadata(audio)

  for (const seconds of [12, 310]) {
    if (seconds === 310) await user.click(button('Add another passage'))

    audio.currentTime = seconds
    await user.click(button('Use current time'))
    await user.click(button('Add passage'))
  }

  expect(screen.getByText('0:12')).toBeVisible()
  expect(screen.getByText('5:10')).toBeVisible()

  await user.click(button('Edit passage 2'))
  await user.clear(screen.getByLabelText('Start (mm:ss)'))
  await user.click(button('Update passage'))
  await user.click(button('Remove passage 1'))

  expect(screen.getAllByText('2:261')).toHaveLength(1)
  expect(screen.queryByText('5:10')).toBeNull()
  expect(screen.queryByText('0:12')).toBeNull()

  await user.click(button('Cancel'))

  expect(button('261, 0 recordings')).toBeVisible()
})

it('blocks an unreadable M4A and keeps the draft after a full storage warning', async () => {
  const user = userEvent.setup()
  const file = new File(['tone'], 'tone.m4a')
  vi.stubGlobal('navigator', {
    storage: { estimate: async () => ({ quota: 1, usage: 1 }) },
  })

  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  renderAtPath(`${path}?ref=2:261`)
  await user.click(
    await screen.findByRole('button', { name: 'Add a recording' }),
  )
  const files = screen.getByLabelText('From Files')

  await user.upload(files, new File(['invalid'], 'bad.m4a'))
  fireEvent.error(screen.getByLabelText('Preview recording'))

  expect(screen.getByRole('alert')).toHaveTextContent(/playable M4A/)
  expect(screen.getByRole('button', { name: 'Add passage' })).toBeDisabled()

  await user.upload(files, file)
  const audio = screen.getByLabelText('Preview recording')

  Object.defineProperty(audio, 'duration', { value: 360 })
  fireEvent.loadedMetadata(audio)
  await user.click(screen.getByRole('button', { name: 'Add passage' }))
  await user.click(screen.getByRole('button', { name: 'Save recording' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    /Not enough space.*draft/,
  )
  expect(screen.getByText('2:261')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Save recording' })).toBeEnabled()
})
