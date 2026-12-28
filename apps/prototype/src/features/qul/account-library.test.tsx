import { createAuthenticatedSession } from '@scratch-pages/auth'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { it, expect } from 'vitest'
import {
  PrototypeLayout,
  guestSession,
  PrototypePageMenu,
} from '../../app/prototype-layout'
import { server } from '../../test-server'
import { Downloads } from './downloads'
import QulResourceBrowser from '../../../qul-resource-browser/explorer'
import {
  mockPageFontAndGetRegistry,
  buildQulPageResponse,
  getQulAssetUrl,
} from '../mushaf/mushaf.test-data'
import { onTestFinished, vi } from 'vitest'

it('opens the signed-in study sheet from a word and removes its contents on sign-out', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  const chapter = await compress({
    '1:1': {
      roots: {},
      lemmas: null,
      juz: 1,
      translation: 'My study translation',
      commentary: 'Study',
      commentaryKey: '1:1',
      topics: [],
      similar: [],
      audio: {
        audio_url: 'https://audio-cdn.tarteel.ai/quran/husary/001001.mp3',
        segments: [],
      },
      sync: false,
    },
  })
  const index = await compress({
    'explorer/1.json': [1, 0, chapter.byteLength],
  })
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('english-wbw-translation.json', 'qul'), () =>
      HttpResponse.json({ '1:1:1': 'In the name' }),
    ),
    http.get('*/reader/v1/index.bin', () => HttpResponse.arrayBuffer(index)),
    http.get('*/reader/v1/part-1.bin', () => HttpResponse.arrayBuffer(chapter)),
  )
  const view = render(
    <PrototypeLayout
      session={createAuthenticatedSession({ id: 'reader' })}
      getAccessToken={async () => 'token'}
    >
      <QulResourceBrowser />
    </PrototypeLayout>,
  )

  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(await screen.findByRole('button', { name: 'Explore' }))

  expect(await screen.findByText('My study translation')).toBeVisible()

  view.rerender(
    <PrototypeLayout session={guestSession}>
      <QulResourceBrowser />
    </PrototypeLayout>,
  )

  expect(screen.queryByText('My study translation')).not.toBeInTheDocument()
})

it('links to the private library from the shared page menu without copying private query parameters', async () => {
  const user = userEvent.setup()
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}mushaf-reader/?page=19&note=private`,
  )
  onTestFinished(() => {
    window.history.replaceState({}, '', '/')
  })
  render(
    <PrototypeLayout
      session={createAuthenticatedSession({ id: 'reader' })}
      getAccessToken={async () => 'token'}
    >
      <PrototypePageMenu />
    </PrototypeLayout>,
  )

  await user.click(screen.getByRole('button', { name: 'Page menu' }))

  expect(
    screen.getByRole('link', { name: 'QUL Resource Browser' }),
  ).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}qul-resource-browser/?page=19`,
  )
})

it('offers sign-in when there is no local study export', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('english-wbw-translation.json', 'qul'), () =>
      HttpResponse.json({}),
    ),
    http.get(
      '*/data/qul/downloads/explorer/1.json',
      () => new HttpResponse(null, { status: 404 }),
    ),
  )
  render(
    <PrototypeLayout session={guestSession}>
      <QulResourceBrowser />
    </PrototypeLayout>,
  )

  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Explore' }))

  expect(
    await screen.findByRole('link', { name: 'Sign in to your QUL library' }),
  ).toHaveAttribute('href', expect.stringContaining('sign-in/'))
})

async function compress(value: unknown) {
  return new Response(
    new Response(JSON.stringify(value)).body?.pipeThrough(
      new CompressionStream('gzip'),
    ),
  ).arrayBuffer()
}

it('opens a private chapter for the signed-in reader and clears it on sign-out', async () => {
  const user = userEvent.setup()
  const ids = await compress([70])
  const chapter = await compress({
    '2': {
      name: 'Al-Baqarah',
      name_arabic: 'البقرة',
      id: 2,
      verses_count: 286,
      revelation_order: 87,
      revelation_place: 'madinah',
    },
  })
  const index = await compress({
    'library/index.json': [1, 0, ids.byteLength],
    'library/70/2.json': [2, 0, chapter.byteLength],
  })
  server.use(
    http.get('*/reader/v1/index.bin', () => HttpResponse.arrayBuffer(index)),
    http.get('*/reader/v1/part-1.bin', () => HttpResponse.arrayBuffer(ids)),
    http.get('*/reader/v1/part-2.bin', () => HttpResponse.arrayBuffer(chapter)),
  )
  const view = render(
    <PrototypeLayout
      session={createAuthenticatedSession({ id: 'reader' })}
      getAccessToken={async () => 'token'}
    >
      <Downloads reference="2:120:2" />
    </PrototypeLayout>,
  )

  await user.click(screen.getByRole('button', { name: 'Browse downloads' }))
  await user.selectOptions(await screen.findByLabelText('Resource'), '70')

  expect(await screen.findByText('البقرة')).toBeVisible()

  view.rerender(
    <PrototypeLayout session={guestSession}>
      <Downloads reference="2:120:2" />
    </PrototypeLayout>,
  )

  expect(screen.queryByText('البقرة')).not.toBeInTheDocument()
})
