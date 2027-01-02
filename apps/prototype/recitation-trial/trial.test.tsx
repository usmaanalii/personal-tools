import type { Quote } from './download'
import { render, screen, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi, onTestFinished } from 'vitest'
import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { Trial } from './trial'
import { recognition } from './recognition'
import {
  chapters,
  verseCounts,
} from '@prototype/src/features/recitation/chapters'
import { getAayahs } from '@prototype/src/features/recitation/reference'

const button = (name: string) => screen.getByRole('button', { name })
const input = (name: string) => screen.getByLabelText(name)
const quote: Quote = { files: [], bytes: 191078887 }
const passage = {
  surah: 2,
  first: 260,
  last: 262,
  start: 4,
  end: 9,
  uncertainStart: false,
  uncertainEnd: true,
}

it('keeps manual ranges within the offline reference for all 114 surahs', () => {
  expect(chapters).toHaveLength(114)
  expect(verseCounts).toEqual(chapters.map((_, i) => getAayahs(i + 1).length))
})

it('offers the trial as a standalone investigation', async () => {
  renderAtPath(import.meta.env.BASE_URL)

  expect(
    screen.getByRole('link', { name: /Recitation Trial/ }),
  ).toHaveAttribute('href', `${import.meta.env.BASE_URL}recitation-trial/`)
})

it('defers a measured download and cancels a later attempt before offering retry', async () => {
  const prepare = vi.fn(
    (_: typeof quote, signal: AbortSignal) =>
      new Promise<void>((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason)),
      ),
  )
  const user = userEvent.setup()
  render(
    <Trial
      service={{ ...recognition, checkDownload: async () => quote, prepare }}
    />,
  )

  await user.click(button('Check download size'))
  await user.click(
    await screen.findByRole('button', { name: 'Wait for Wi-Fi' }),
  )
  expect(prepare).not.toHaveBeenCalled()

  await user.click(button('Check download size'))
  await user.click(
    await screen.findByRole('button', { name: 'Download 191.1 MB' }),
  )
  await user.click(button('Cancel'))

  expect(prepare.mock.calls[0]?.[1].aborted).toBe(true)
  expect(
    await screen.findByRole('button', { name: 'Check download size' }),
  ).toBeVisible()
})

it('retains manual ranges on quota failure and rejects out-of-range aayahs', async () => {
  const user = userEvent.setup()
  render(
    <Trial
      service={{
        ...recognition,
        checkDownload: async () => quote,
        prepare: async () => {
          throw new DOMException('Quota', 'QuotaExceededError')
        },
      }}
    />,
  )

  await user.click(button('Enter manually'))
  await user.selectOptions(input('Surah'), '2')
  await user.clear(input('Last aayah'))
  await user.type(input('Last aayah'), '287')
  expect(button('Add passage')).toBeDisabled()
  await user.clear(input('Last aayah'))
  await user.type(input('Last aayah'), '286')
  await user.click(button('Add passage'))
  await user.click(button('Check download size'))
  await user.click(
    await screen.findByRole('button', { name: 'Download 191.1 MB' }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(/space/)
  expect(screen.getByText(/Al-Baqarah 2:1–286/)).toBeVisible()
})

it('opens a dropped M4A and focuses the original audio player', async () => {
  const memo = new File(['tone'], 'sample.M4A')
  render(<Trial service={{ ...recognition, installed: async () => true }} />)
  await screen.findByText('Ready offline')

  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [memo] } })

  expect(screen.getByText(memo.name)).toBeVisible()
  expect(input('Original audio')).toHaveFocus()
})

it('opens a pasted M4A in the original audio player from the empty page', async () => {
  const memo = new File(['tone'], 'sample.M4A')
  render(<Trial service={{ ...recognition, installed: async () => true }} />)
  await screen.findByText('Ready offline')

  fireEvent.paste(document.body, { clipboardData: { files: [memo] } })

  expect(screen.getByText(memo.name)).toBeVisible()
  expect(input('Original audio')).toBeVisible()
})

it('labels a dropped M4A without a filename as Voice Memo.m4a', async () => {
  const memo = new File(['tone'], '', { type: 'audio/x-m4a' })
  render(<Trial service={{ ...recognition, installed: async () => true }} />)
  await screen.findByText('Ready offline')

  fireEvent.drop(input('Choose M4A'), { dataTransfer: { files: [memo] } })

  expect(screen.getByText('Voice Memo.m4a')).toBeVisible()
})

it('shows a player for pasted M4A audio without a filename', async () => {
  const memo = new File(['tone'], '', { type: 'audio/mp4' })
  render(<Trial service={{ ...recognition, installed: async () => true }} />)
  await screen.findByText('Ready offline')

  fireEvent.paste(input('Paste M4A'), { clipboardData: { files: [memo] } })

  expect(screen.getByText('Voice Memo.m4a')).toBeVisible()
  expect(input('Original audio')).toBeVisible()
})

it('moves focus from Paste M4A to the player after pasting a memo', async () => {
  const user = userEvent.setup()
  const memo = new File(['tone'], 'clip.m4a', { type: 'audio/mp4' })
  render(<Trial service={{ ...recognition, installed: async () => true }} />)
  const target = screen.getByRole('textbox', { name: 'Paste M4A' })

  await user.click(target)
  fireEvent.paste(target, { clipboardData: { files: [memo] } })

  expect(input('Original audio')).toHaveFocus()
})

const invalidTransfers = [
  { content: 'no file', files: () => [] },
  { content: 'an image', files: () => [new File(['image'], 'image.png')] },
  {
    content: 'two memos',
    files: () => [new File(['a'], 'first.m4a'), new File(['b'], 'second.m4a')],
  },
  { content: 'an empty memo', files: () => [new File([], 'empty.m4a')] },
]

it.each(invalidTransfers)(
  'offers Choose M4A without opening a player after dropping $content',
  async ({ files }) => {
    render(<Trial service={{ ...recognition, installed: async () => true }} />)
    await screen.findByText('Ready offline')

    fireEvent.drop(screen.getByRole('main'), {
      dataTransfer: { files: files() },
    })

    expect(screen.getByRole('alert')).toHaveTextContent(/Drop one M4A/)
    expect(input('Choose M4A')).toBeEnabled()
    expect(screen.queryByLabelText('Original audio')).toBeNull()
  },
)

it.each(invalidTransfers)(
  'offers Choose M4A after pasting $content',
  async ({ files }) => {
    render(<Trial service={{ ...recognition, installed: async () => true }} />)
    await screen.findByText('Ready offline')
    const target = input('Paste M4A')

    fireEvent.paste(target, { clipboardData: { files: files() } })

    expect(screen.getByRole('alert')).toHaveTextContent(/Choose M4A/)
    expect(input('Choose M4A')).toBeEnabled()
  },
)

it('clears typed text in Paste M4A and asks for a file', async () => {
  const user = userEvent.setup()
  render(<Trial service={{ ...recognition, installed: async () => true }} />)
  const target = input('Paste M4A')

  await user.type(target, 'clip.m4a')

  expect(target).toHaveValue('')
  expect(target).toHaveAccessibleDescription(/Copy one M4A file/)
})

it.each(['Enter manually', 'Check download size'])(
  'keeps file selection disabled and ignores a paste and drop after choosing %s',
  async (action) => {
    const user = userEvent.setup()
    const memo = new File(['tone'], 'sample.m4a')
    const pending = Promise.withResolvers<Quote>()
    render(
      <Trial
        service={{ ...recognition, checkDownload: () => pending.promise }}
      />,
    )

    await user.click(button(action))
    fireEvent.paste(document.body, { clipboardData: { files: [memo] } })
    fireEvent.drop(screen.getByRole('main'), {
      dataTransfer: { files: [memo] },
    })

    expect(input('Paste M4A')).toBeDisabled()
    expect(input('Choose M4A')).toBeDisabled()
    expect(screen.queryByLabelText('Original audio')).toBeNull()
  },
)

it('keeps the open memo when a different M4A is dropped on the player', async () => {
  const user = userEvent.setup()
  const original = new File(['tone'], 'original.m4a')
  const replacement = new File(['other'], 'replacement.m4a')
  render(<Trial service={{ ...recognition, installed: async () => true }} />)
  await user.upload(input('Choose M4A'), original)

  fireEvent.drop(input('Original audio'), {
    dataTransfer: { files: [replacement] },
  })

  expect(screen.getByText(original.name)).toBeVisible()
})

it('keeps the open memo when a second M4A is pasted', async () => {
  const user = userEvent.setup()
  const original = new File(['tone'], 'original.m4a')
  const replacement = new File(['other'], 'replacement.m4a')
  render(<Trial service={{ ...recognition, installed: async () => true }} />)
  await user.upload(input('Choose M4A'), original)

  fireEvent.paste(document.body, { clipboardData: { files: [replacement] } })

  expect(screen.getByText(original.name)).toBeVisible()
})

async function chooseMemo(analyse: typeof recognition.analyse) {
  const user = userEvent.setup()
  const revoke = vi.fn()
  vi.stubGlobal(
    'URL',
    class extends URL {
      static override createObjectURL = () => 'blob:sample'
      static override revokeObjectURL = revoke
    },
  )
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  render(
    <Trial
      service={{ ...recognition, installed: async () => true, analyse }}
    />,
  )
  await user.upload(
    input('Choose M4A'),
    new File(['test'], 'example.m4a', { type: 'audio/mp4' }),
  )
  const audio = input('Original audio')
  Object.defineProperty(audio, 'duration', { value: 15 })
  fireEvent.loadedMetadata(audio)
  await user.click(await screen.findByRole('button', { name: 'Analyse memo' }))
  return { user, audio, revoke }
}

it('previews each edge, corrects an uncertain endpoint and discards the suggestion', async () => {
  const { user, audio, revoke } = await chooseMemo(async () => [passage])
  const play = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(audio, 'play', { value: play })
  expect(await screen.findByText(/Check last aayah/)).toBeVisible()
  await user.click(button('Hear start'))
  expect(audio).toHaveProperty('currentTime', 1)
  await user.click(button('Hear end'))
  expect(audio).toHaveProperty('currentTime', 6)
  expect(play).toHaveBeenCalledTimes(2)

  await user.click(button('Edit'))
  await user.clear(input('Last aayah'))
  await user.type(input('Last aayah'), '263')
  await user.click(button('Update passage'))
  expect(screen.getByText(/Al-Baqarah 2:260–263/)).toBeVisible()

  await user.click(button('Discard'))
  expect(screen.queryByText(/2:260/)).toBeNull()
  await user.click(button('Close memo'))
  expect(revoke).toHaveBeenCalledWith('blob:sample')
})

it('keeps the same analysis and shows its suggestions after switching apps', async () => {
  const hidden = vi.spyOn(document, 'hidden', 'get')
  onTestFinished(() => hidden.mockRestore())

  const pending = Promise.withResolvers<(typeof passage)[]>()
  const analyse = vi.fn<typeof recognition.analyse>(() => pending.promise)
  await chooseMemo(analyse)

  hidden.mockReturnValue(true)
  fireEvent(document, new Event('visibilitychange'))
  hidden.mockReturnValue(false)
  fireEvent(document, new Event('visibilitychange'))
  await act(async () => pending.resolve([passage]))

  expect(analyse).toHaveBeenCalledTimes(1)
  expect(screen.getByText(/Al-Baqarah 2:260–262/)).toBeVisible()
})

function stubWakeLock(request: () => Promise<unknown>) {
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: { request },
  })

  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'wakeLock')
  })
}

it('requests a screen wake lock again on return and releases it when analysis finishes', async () => {
  const hidden = vi.spyOn(document, 'hidden', 'get')
  onTestFinished(() => hidden.mockRestore())

  const release = vi.fn().mockResolvedValue(undefined)
  const request = vi.fn().mockResolvedValue({ release })
  stubWakeLock(request)

  const pending = Promise.withResolvers<(typeof passage)[]>()
  await chooseMemo(() => pending.promise)

  hidden.mockReturnValue(true)
  fireEvent(document, new Event('visibilitychange'))
  hidden.mockReturnValue(false)
  fireEvent(document, new Event('visibilitychange'))
  await act(async () => pending.resolve([]))

  expect(request.mock.calls).toEqual([['screen'], ['screen']])
  expect(release).toHaveBeenCalledTimes(2)
  expect(screen.getByText('No confident match')).toBeVisible()
})

it('explains that switching apps may pause analysis and finishes even if the wake lock is denied', async () => {
  stubWakeLock(vi.fn().mockRejectedValue(new DOMException('Denied')))
  const pending = Promise.withResolvers<(typeof passage)[]>()
  await chooseMemo(() => pending.promise)

  expect(screen.getByText(/Switching apps may pause analysis/)).toBeVisible()

  await act(async () => pending.resolve([passage]))

  expect(screen.getByText(/Al-Baqarah 2:260–262/)).toBeVisible()
})

it('keeps analysis progress when Safari caches the page for back navigation', async () => {
  const pending = Promise.withResolvers<(typeof passage)[]>()
  await chooseMemo((_file, _signal, report) => {
    report(64)

    return pending.promise
  })

  fireEvent(window, new PageTransitionEvent('pagehide', { persisted: true }))
  fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))

  expect(screen.getByRole('progressbar', { name: 'Analysing' })).toHaveValue(64)

  await act(async () => pending.resolve([]))

  expect(screen.getByText('No confident match')).toBeVisible()
})

it('restarts an interrupted analysis and ignores stale results after returning', async () => {
  const delayed = Promise.withResolvers<(typeof passage)[]>()
  const analyse = vi
    .fn<typeof recognition.analyse>()
    .mockReturnValueOnce(delayed.promise)
    .mockResolvedValue([])
  const { user } = await chooseMemo(analyse)
  fireEvent(window, new Event('pagehide'))
  expect(analyse.mock.calls[0]?.[1].aborted).toBe(true)

  await user.click(button('Restart'))
  await act(async () => delayed.resolve([passage]))

  expect(screen.getByText('No confident match')).toBeVisible()
  expect(screen.queryByText(/2:260/)).toBeNull()
  expect(button('Enter manually')).toBeEnabled()
})

it('asks for consent again after eviction before touching the file', async () => {
  const user = userEvent.setup()
  const installed = vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false)
  const analyse = vi.fn()
  render(<Trial service={{ ...recognition, installed, analyse }} />)
  await user.upload(
    input('Choose M4A'),
    new File(['audio'], 'memo.m4a', { type: 'audio/mp4' }),
  )
  const audio = input('Original audio')
  Object.defineProperty(audio, 'duration', { value: 30 })
  fireEvent.loadedMetadata(audio)
  await user.click(await screen.findByRole('button', { name: 'Analyse memo' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Download missing')
  expect(button('Check download size')).toBeVisible()
  expect(analyse).not.toHaveBeenCalled()
})

it('keeps a manual correction on a second run even after the start time changed', async () => {
  const { user } = await chooseMemo(async () => [passage])
  await user.click(await screen.findByRole('button', { name: 'Edit' }))
  await user.clear(input('Start (seconds)'))
  await user.type(input('Start (seconds)'), '3')
  await user.click(button('Update passage'))
  await user.click(button('Analyse memo'))

  expect(
    await screen.findByRole('heading', { name: 'Review suggestions' }),
  ).toBeVisible()
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(screen.getByText(/About 0:03/)).toBeVisible()
})

it('offers manual entry after a model failure', async () => {
  await chooseMemo(async () => {
    throw new Error('Model failure')
  })

  expect(await screen.findByRole('alert')).toHaveTextContent(
    /Could not analyse/,
  )
  expect(button('Restart')).toBeEnabled()
  expect(button('Enter manually')).toBeEnabled()
})

it('keeps the manual option available when offline before the first download', async () => {
  const user = userEvent.setup()
  render(
    <Trial
      service={{
        ...recognition,
        checkDownload: async () => {
          throw new TypeError('Offline')
        },
      }}
    />,
  )
  await user.click(button('Check download size'))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Setup unavailable',
  )
  await user.click(button('Enter manually'))
  expect(input('Surah')).toBeVisible()
})

it('offers another file and manual entry for unplayable M4A audio', async () => {
  const user = userEvent.setup()
  render(<Trial service={{ ...recognition, installed: async () => true }} />)
  await user.upload(
    input('Choose M4A'),
    new File(['invalid'], 'broken.m4a', { type: 'audio/mp4' }),
  )
  fireEvent.error(input('Original audio'))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Cannot play this file',
  )
  expect(button('Analyse memo')).toBeDisabled()
  expect(button('Enter manually')).toBeEnabled()
  await user.click(button('Close memo'))
  expect(input('Choose M4A')).toBeEnabled()
})

it('shows approximate worker cues to tenths of a second in the editor', async () => {
  const { user } = await chooseMemo(async () => [
    { ...passage, start: 4.21719, end: 9.784924 },
  ])
  await user.click(await screen.findByRole('button', { name: 'Edit' }))

  expect(input('Start (seconds)')).toHaveValue(4.2)
  expect(input('End (seconds)')).toHaveValue(9.8)
})
