import { act, fireEvent, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { server } from '../src/test-server'
import { openExplorer } from './explorer.test-data'

const endpoint =
  '*/functions/v1/quran-reader/v3/quran-com-content-explorer/audio'

it('keeps the current page when an arrow key is used on the audio controls', async () => {
  server.use(http.get(endpoint, () => HttpResponse.json(buildAudio())))

  const user = await selectWord()
  await user.click(screen.getByRole('button', { name: 'Audio' }))
  const track = await screen.findByLabelText('Aayah 1:1 audio')
  fireEvent.keyDown(track, { key: 'ArrowLeft' })

  expect(screen.getByRole('spinbutton', { name: 'Page number' })).toHaveValue(1)
  expect(track).toBeVisible()
})

it('shows the available timing count when opening audio from an aayah marker', async () => {
  server.use(
    http.get(endpoint, () => HttpResponse.json(buildAudio())),
    http.get(
      '*/functions/v1/quran-reader/v3/quran-com-content-explorer/details',
      () => new HttpResponse(null, { status: 503 }),
    ),
  )

  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('button', { name: 'Aayah 1:1' }))
  await user.click(screen.getByRole('button', { name: 'Audio' }))

  expect(
    await screen.findByText(
      '1 timing segment · Select a word to inspect its timing.',
    ),
  ).toBeVisible()
})

it('shows the recorded Qira’at access denial and all eleven operations with the current aayah', async () => {
  const user = await selectWord()
  await user.click(screen.getByRole('button', { name: 'Qira’at' }))

  expect(screen.getByText(/403 Forbidden/)).toBeVisible()
  expect(screen.getByText('qiraat.read')).toBeVisible()

  await user.click(screen.getByRole('tab', { name: 'API' }))

  expect(screen.getByLabelText('Qira’at access response')).toHaveTextContent(
    '"type": "insufficient_scope"',
  )
  expect(screen.getByText('11 operations')).toBeVisible()
  expect(screen.getByText('/qiraat/matrix/by_verse/1:1')).toBeVisible()
  expect(screen.getByText('/qiraat/junctures/by_verse/1:1')).toBeVisible()
  expect(screen.getByText('/qiraat/readers')).toBeVisible()
  expect(screen.getByText('/qiraat/transmitters')).toBeVisible()
})

it('retries an unavailable audio request and withholds a mismatched Arabic word', async () => {
  server.use(
    http.get(endpoint, () => new HttpResponse(null, { status: 502 }), {
      once: true,
    }),
    http.get(endpoint, ({ request }) => {
      if (new URL(request.url).searchParams.get('mode') === 'word')
        return HttpResponse.json({
          ...buildAudio(),
          mode: 'word',
          id: '1',
          text: 'الْحَمْدُ',
          url: 'https://audio.qurancdn.com/wbw/001_001_001.mp3',
        })

      return HttpResponse.json(buildAudio())
    }),
  )

  const user = await selectWord()
  await user.click(screen.getByRole('button', { name: 'Audio' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Audio unavailable for 1:1',
  )

  await user.click(screen.getByRole('button', { name: 'Retry audio' }))
  expect(await screen.findByLabelText('Aayah 1:1 audio')).toBeVisible()

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Playback' }),
    'word',
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Word audio does not match',
  )
  expect(screen.queryByLabelText('Word 1:1:1 audio')).toBeNull()
})

it('keeps the recording response inspectable when media fails and offers a fresh player', async () => {
  server.use(http.get(endpoint, () => HttpResponse.json(buildAudio())))

  const user = await selectWord()
  await user.click(screen.getByRole('button', { name: 'Audio' }))
  const original = await screen.findByLabelText('Aayah 1:1 audio')
  act(() => {
    original.dispatchEvent(new Event('error'))
  })

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Recording unavailable',
  )
  await user.click(screen.getByRole('tab', { name: 'API' }))
  expect(screen.getByLabelText('Audio response')).toHaveTextContent(
    buildAudio().url,
  )

  await user.click(screen.getByRole('button', { name: 'Retry playback' }))

  expect(screen.getByLabelText('Aayah 1:1 audio')).not.toBe(original)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('pauses the recording when closing the selected passage', async () => {
  server.use(http.get(endpoint, () => HttpResponse.json(buildAudio())))

  const user = await selectWord()
  await user.click(screen.getByRole('button', { name: 'Audio' }))
  const track =
    await screen.findByLabelText<HTMLAudioElement>('Aayah 1:1 audio')
  const pause = vi.spyOn(track, 'pause').mockImplementation(() => undefined)
  await user.click(screen.getByRole('button', { name: 'Close details' }))

  expect(pause).toHaveBeenCalled()
  expect(track).not.toBeInTheDocument()
})

it('switches to chapter playback and seeks to the selected aayah start on request', async () => {
  const url = 'https://download.quranicaudio.com/qdc/example/1.mp3'
  server.use(
    http.get(endpoint, ({ request }) => {
      if (new URL(request.url).searchParams.get('mode') !== 'chapter')
        return HttpResponse.json(buildAudio())

      return HttpResponse.json({
        ...buildAudio(),
        mode: 'chapter',
        start: 2500,
        end: 7000,
        url,
      })
    }),
  )

  const user = await selectWord()
  await user.click(screen.getByRole('button', { name: 'Audio' }))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Playback' }),
    'chapter',
  )
  const track = await screen.findByLabelText('Chapter 1 audio')
  await user.click(screen.getByRole('button', { name: 'Go to 1:1' }))

  expect(track).toHaveAttribute('src', url)
  expect(track).toHaveProperty('currentTime', 2.5)
  expect(screen.getByText('Aayah 1:1 · 2500–7000 ms')).toBeVisible()
})

it('plays the selected word only when its Arabic matches and prompts for a word after selecting a marker', async () => {
  const url = 'https://audio.qurancdn.com/wbw/001_001_001.mp3'
  server.use(
    http.get(endpoint, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('mode') !== 'word') return HttpResponse.json(buildAudio())

      return HttpResponse.json({
        ...buildAudio(),
        mode: 'word',
        id: params.get('id'),
        text: 'بِسۡمِ',
        segments: [],
        url,
      })
    }),
  )

  const user = await selectWord()
  await user.click(screen.getByRole('button', { name: 'Audio' }))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Playback' }),
    'word',
  )

  expect(await screen.findByLabelText('Word 1:1:1 audio')).toHaveAttribute(
    'src',
    url,
  )

  await user.click(screen.getByRole('button', { name: 'Aayah 1:1' }))

  expect(
    screen.getByText('Select a word on the page to hear it.'),
  ).toBeVisible()
  expect(screen.queryByLabelText('Word 1:1:1 audio')).toBeNull()
})

it('keeps duplicate reciter names distinct by style and ID and plays without word timings', async () => {
  server.use(
    http.get(endpoint, ({ request }) => {
      const id = new URL(request.url).searchParams.get('id')
      if (id === '7') return HttpResponse.json(buildAudio())

      return HttpResponse.json({
        ...buildAudio(),
        id,
        segments: [],
        url: 'https://audio.qurancdn.com/Minshawi/Murattal/mp3/001001.mp3',
      })
    }),
  )

  const user = await selectWord()
  await user.click(screen.getByRole('button', { name: 'Audio' }))
  const reciter = screen.getByRole('combobox', { name: 'Reciter' })

  expect(
    screen.getByRole('option', { name: /Minshawi · Mujawwad · ID 8/ }),
  ).toBeInTheDocument()

  await user.selectOptions(reciter, '9')

  expect(await screen.findByText('Word timing unavailable.')).toBeVisible()
  expect(screen.getByLabelText('Aayah 1:1 audio')).toHaveAttribute(
    'src',
    expect.stringContaining('/Murattal/'),
  )
  expect(
    screen.getByRole('option', { name: /Minshawi · Murattal · ID 9/ }),
  ).toBeInTheDocument()
})

async function selectWord() {
  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

  return user
}

function buildAudio() {
  return {
    environment: 'production',
    ayah: '1:1',
    mode: 'ayah',
    id: '7',
    path: 'recitations/7/by_ayah/1:1?fields=segments,verse_key,url',
    url: 'https://audio.qurancdn.com/Alafasy/mp3/001001.mp3',
    segments: [{ position: 1, start: 130, end: 1240 }],
  }
}

it('shows an aayah player, selected word timing and the same recording response on the API tab', async () => {
  const read = vi.fn(() => HttpResponse.json(buildAudio()))
  server.use(http.get(endpoint, read))

  const user = await selectWord()
  await user.click(screen.getByRole('button', { name: 'Audio' }))

  expect(await screen.findByLabelText('Aayah 1:1 audio')).toHaveAttribute(
    'src',
    buildAudio().url,
  )
  expect(screen.getByText('Word 1 · 130–1240 ms')).toBeVisible()

  await user.click(screen.getByRole('tab', { name: 'API' }))

  expect(screen.getByLabelText('Audio response')).toHaveTextContent(
    buildAudio().url,
  )
  expect(screen.getByText(/GET .*recitations\/7\/by_ayah\/1:1/)).toBeVisible()
  expect(read).toHaveBeenCalledTimes(1)
})
