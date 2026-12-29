import { act, fireEvent, screen } from '@testing-library/react'
import { createAuthenticatedSession } from '@scratch-pages/auth'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi } from 'vitest'
import { renderAtPath } from '../src/app/test-utils/render-at-path'
import {
  getQulAssetUrl,
  buildQulPageResponse,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import page19 from '../public/qul-1405h/p19.json'
import {
  buildFontResponse,
  fontIntegrity,
} from '../src/features/mushaf/mushaf.test-data'

afterEach(() => {
  window.history.replaceState({}, '', '/')
  vi.unstubAllGlobals()
})

function libraryIndex(...ids: number[]) {
  return http.get('*/data/qul/downloads/library/index.json', () =>
    HttpResponse.json(ids),
  )
}

function openExplorer() {
  mockPageFontAndGetRegistry()
  server.use(
    libraryIndex(),
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('english-wbw-translation.json', 'qul'), () =>
      HttpResponse.json({ '1:1:1': 'In the name' }),
    ),
  )

  renderAtPath(`${import.meta.env.BASE_URL}qul-resource-browser/`)

  return userEvent.setup()
}

async function openExplorerWithMarker() {
  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  const marker = await screen.findByRole('button', { name: 'Aayah 1:1' })

  return { user, marker }
}

it('shows the signed-in Adaptive preference in the menu even when the QUL page is unavailable', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()

  server.use(
    libraryIndex(),
    http.get(getQulAssetUrl('p1.json'), () => HttpResponse.error()),
  )

  renderAtPath(`${import.meta.env.BASE_URL}qul-resource-browser/`, {
    observeSession(listener) {
      listener(createAuthenticatedSession({ id: 'reader' }))

      return () => {}
    },
    signIn: async () => {},
    signOut: async () => {},
    reading: {
      load: async () => ({ edition: 'qul-1405h', layout: 'adaptive' }),
      save: async () => {},
    },
  })

  await act(() => vi.dynamicImportSettled())
  await screen.findByText(/Page 1 could not be loaded/)

  expect(screen.queryByRole('button', { name: /Reading settings/ })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Page menu' }))
  await user.click(
    screen.getByRole('button', { name: 'Reading settings Adaptive' }),
  )

  expect(screen.getByText('Using profile setting (Adaptive)')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Adaptive', pressed: true }),
  ).toBeVisible()
})

it('hides both bars without opening details on an aayah click', async () => {
  const { user, marker } = await openExplorerWithMarker()

  await user.click(marker)

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Page menu' })).toBeNull()
  expect(screen.queryByRole('region', { name: 'Resources' })).toBeNull()
})

it('hides both bars on a short touch of an aayah number without opening details', async () => {
  const { user, marker } = await openExplorerWithMarker()

  await user.pointer({ keys: '[TouchA]', target: marker })

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Page menu' })).toBeNull()
  expect(screen.queryByRole('region', { name: 'Resources' })).toBeNull()
})

it('keeps both bars visible after holding an aayah number and closing details', async () => {
  const { user, marker } = await openExplorerWithMarker()
  const touch = { pointerType: 'touch', pointerId: 1, isPrimary: true }

  fireEvent.pointerDown(marker, touch)
  const details = await screen.findByRole('dialog', { name: 'Aayah 1:1' })
  fireEvent.pointerUp(marker, touch)
  fireEvent.click(marker, { detail: 1 })

  expect(details).toBeVisible()

  await user.keyboard('{Escape}')

  expect(screen.getByRole('button', { name: 'Page menu' })).toBeVisible()
  expect(screen.getByRole('region', { name: 'Resources' })).toBeVisible()
})

it('hides both bars on a background click and restores them with Enter', async () => {
  const user = openExplorer()
  const hide = await screen.findByRole('button', { name: 'Hide page controls' })

  await user.click(hide)

  expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull()
  expect(screen.queryByRole('region', { name: 'Resources' })).toBeNull()
  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toHaveFocus()

  await user.keyboard('{Enter}')

  expect(screen.getByRole('button', { name: 'Next page' })).toBeVisible()
  expect(screen.getByRole('region', { name: 'Resources' })).toBeVisible()
})

it('shows the meaning when a word is tapped with both bars hidden', async () => {
  const user = openExplorer()
  await user.click(
    await screen.findByRole('button', { name: 'Hide page controls' }),
  )

  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

  expect(await screen.findByText('In the name')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Next page' })).toBeVisible()
})

it('labels installed Arabic titles in All sources and explains how to open them', async () => {
  const user = openExplorer()
  server.use(libraryIndex(251))

  await user.click(await screen.findByRole('button', { name: 'All sources' }))
  await user.type(screen.getByRole('searchbox'), 'Arabic Al-Mukhtasar')

  expect(await screen.findByText('Downloaded')).toBeVisible()
  expect(screen.getByText(/Browse downloads/)).toBeVisible()
})

it('distinguishes local QUL exports from catalogue links and opens the resource JSON and manifest', async () => {
  const user = openExplorer()
  await user.click(await screen.findByRole('button', { name: 'All sources' }))

  await user.type(screen.getByRole('searchbox'), 'English Al-Mukhtasar')

  expect(screen.getByText('Local export')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Catalogue JSON' })).toHaveAttribute(
    'href',
    'https://qul.tarteel.ai/api/catalog/resources/tafsir/english-al-mukhtasar.json',
  )
  await user.clear(screen.getByRole('searchbox'))
  await user.type(screen.getByRole('searchbox'), 'A. J. Arberry')

  expect(screen.getByText('On QUL')).toBeVisible()
  await user.click(screen.getByText('Catalogue API'))
  expect(screen.getByRole('link', { name: 'Manifest' })).toHaveAttribute(
    'href',
    'https://qul.tarteel.ai/api/catalog/manifest.json',
  )
})

it('opens sources with an upward swipe and dismisses the sheet with a downward swipe', async () => {
  openExplorer()
  const panel = await screen.findByRole('region', { name: 'Resources' })

  const start = [{ clientX: 160, clientY: 730 }]
  fireEvent.touchStart(panel, { touches: start, changedTouches: start })
  fireEvent.touchEnd(panel, { changedTouches: [{ clientY: 600 }] })

  const title = screen.getByRole('heading', { name: 'All sources' })
  expect(title).toBeVisible()

  const drag = [{ clientX: 160, clientY: 300 }]
  fireEvent.touchStart(title, { touches: drag, changedTouches: drag })
  fireEvent.touchEnd(title, { changedTouches: [{ clientY: 510 }] })

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('copies the selected word record with its QUL root and location', async () => {
  const user = openWithExports()
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Explore' }))
  await user.click(await screen.findByText('Source details'))

  await user.click(screen.getByRole('button', { name: 'Copy record' }))

  expect(JSON.parse(await navigator.clipboard.readText())).toMatchObject({
    ref: '1:1:1',
    root: 'س م و',
  })
})

it('keeps the aayah player available while reading with the study details collapsed', async () => {
  const user = openWithExports()
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Explore' }))
  const player = await screen.findByLabelText('Al-Husary 1:1')

  await user.click(screen.getByRole('button', { name: 'Listen' }))

  expect(player).toBeVisible()
  expect(screen.queryByText('Opening translation')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Study' }))

  expect(screen.getByText('Opening translation')).toBeVisible()
})

it('opens Juz 2 with the QUL 1421H page and highlights its first aayah', async () => {
  const user = openExplorer()
  const { default: page22 } = await import('../public/qul/p22.json')
  server.use(
    http.get(getQulAssetUrl('p22.json', 'qul'), () =>
      HttpResponse.json({ ...page22, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p22.woff2', 'qul'), buildFontResponse),
  )

  await user.click(await screen.findByRole('button', { name: 'Go to' }))
  await user.selectOptions(screen.getByLabelText('Mushaf edition'), 'QUL 1421H')
  await user.selectOptions(screen.getByLabelText('Juz'), 'Juz 2')

  expect(await screen.findByRole('region', { name: 'Page 22' })).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Aayah 2:142', pressed: true }),
  ).toBeVisible()
})

function openWithExports() {
  const user = openExplorer()
  server.use(
    http.get('*/data/qul/downloads/explorer/1.json', () =>
      HttpResponse.json({
        '1:1': {
          roots: { '1:1:1': 'س م و' },
          lemmas: { '1:1:1': 'اسْم' },
          juz: 1,
          translation: 'Opening translation',
          commentary: 'Opening commentary',
          commentaryKey: '1:1',
          topics: ['Allah'],
          similar: [{ matched_ayah_key: '27:30', score: 80 }],
          audio: {
            audio_url: 'https://audio-cdn.tarteel.ai/quran/husary/001001.mp3',
            segments: [
              [1, 0, 480],
              [2, 600, 1000],
            ],
          },
          sync: true,
        },
      }),
    ),
  )

  return user
}

it('highlights the timed word during playback and restores the selected word when playback ends', async () => {
  const user = openWithExports()
  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
  await user.click(word)
  await user.click(screen.getByRole('button', { name: 'Explore' }))
  const player = await screen.findByLabelText('Al-Husary 1:1')

  fireEvent.timeUpdate(player, { target: { currentTime: 0.8 } })

  expect(screen.getByRole('status')).toHaveTextContent('Playing 1:1:2')
  expect(word).toHaveAttribute('aria-pressed', 'false')

  fireEvent.ended(player)

  expect(screen.queryByText('Playing 1:1:2')).not.toBeInTheDocument()
  expect(word).toHaveAttribute('aria-pressed', 'true')
})

it('offers the selected aayah recording with repeat and shows its source record', async () => {
  const user = openWithExports()
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Explore' }))

  const player = await screen.findByLabelText('Al-Husary 1:1')
  await user.click(screen.getByRole('checkbox', { name: 'Repeat' }))

  expect(player).toHaveAttribute(
    'src',
    'https://audio-cdn.tarteel.ai/quran/husary/001001.mp3',
  )
  expect(player).toHaveAttribute('loop')

  await user.click(screen.getByText('Source details'))

  expect(screen.getByRole('link', { name: 'Al-Husary' })).toHaveAttribute(
    'href',
    'https://qul.tarteel.ai/resources/recitation/mahmoud-khalil-al-husary-murattal',
  )
  expect(
    screen.getByRole('textbox', { name: 'Record preview' }),
  ).toHaveDisplayValue(/001001\.mp3/)
})

async function browseDownloads(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Explore' }))
  await user.click(
    await screen.findByRole('button', { name: 'Browse downloads' }),
  )
}

it('labels the Warsh reference independently of the displayed Hafs text', async () => {
  const user = openWithExports()
  server.use(
    libraryIndex(581),
    http.get('*/data/qul/downloads/library/581/1.json', () =>
      HttpResponse.json({ '1:1': { text: 'اِ۬لْحَمْدُ' } }),
    ),
  )

  await browseDownloads(user)
  await user.selectOptions(await screen.findByLabelText('Resource'), '581')

  expect(await screen.findByText('اِ۬لْحَمْدُ')).toHaveAttribute('lang', 'ar')
  expect(screen.getByText(/Warsh 1:1 .*numbering differs/)).toBeVisible()
})

it('offers the Tablawi aayah recording from the QUL mirror', async () => {
  const user = openWithExports()
  const url = 'https://mirrors.quranicaudio.com/everyayah/example/001001.mp3'
  server.use(
    libraryIndex(106),
    http.get('*/data/qul/downloads/library/106/1.json', () =>
      HttpResponse.json({ '1:1': { audio_url: url } }),
    ),
  )

  await browseDownloads(user)
  await user.selectOptions(await screen.findByLabelText('Resource'), '106')

  expect(
    await screen.findByLabelText('Aayah 1:1', { selector: 'audio' }),
  ).toHaveAttribute('src', url)
})

it('shows the catalogue checksum warning for the alternate browser export', async () => {
  const user = openWithExports()
  server.use(
    libraryIndex(486),
    http.get('*/data/qul/downloads/library/486/1.json', () =>
      HttpResponse.json({ '1:1': { text: 'الحمد لله' } }),
    ),
  )

  await browseDownloads(user)
  await user.selectOptions(await screen.findByLabelText('Resource'), '486')

  expect(await screen.findByText('الحمد لله')).toBeVisible()
  expect(screen.getByText(/differs from the catalogue checksum/)).toBeVisible()
})

it('opens the first available heading and disables forward navigation at the end', async () => {
  const user = openWithExports()
  server.use(
    libraryIndex(592),
    http.get('*/data/qul/downloads/library/592/pages.json', () =>
      HttpResponse.json([2]),
    ),
    http.get('*/data/qul/downloads/library/592/2.json', () =>
      HttpResponse.json({ '2': { svg: '<svg></svg>' } }),
    ),
  )

  await browseDownloads(user)
  await user.selectOptions(await screen.findByLabelText('Resource'), '592')

  expect(await screen.findByText('Sample 2')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Next sample' })).toBeDisabled()
})

it.each([
  {
    id: 395,
    original:
      'https://download.quranicaudio.com/qdc/siddiq_al-minshawi/mujawwad/001.mp3',
    playback:
      'https://audio-cdn.tarteel.ai/quran/surah/minshawy/mujawwad/mp3/001.mp3',
    label: 'Full surah 1 · QUL Mujawwad recording',
  },
  {
    id: 473,
    original:
      'https://audio-cdn.tarteel.ai/quran/surah/abubakr_dhaby_hafs_2020/001.mp3',
    playback: 'https://archive.org/download/abu-bakr-alzabi-r-hafs/001.mp3',
    label: 'Full surah 1 · Alternate Hafs recording from Internet Archive',
  },
])(
  'offers a labelled replacement URL without a seek offset for $id',
  async ({ id, original, playback, label }) => {
    const user = openWithExports()
    server.use(
      libraryIndex(id),
      http.get(`*/data/qul/downloads/library/${id}/1.json`, () =>
        HttpResponse.json({
          '1': { audio_url: original },
          '1:1': { timestamp_from: 1440 },
        }),
      ),
    )

    await browseDownloads(user)
    await user.selectOptions(
      await screen.findByLabelText('Resource'),
      String(id),
    )

    expect(await screen.findByLabelText(label)).toHaveAttribute('src', playback)
  },
)

it('starts a surah track at the selected aayah timestamp', async () => {
  const user = openWithExports()
  const url = 'https://audio-cdn.tarteel.ai/quran/surah/example/001.mp3'
  server.use(
    libraryIndex(406),
    http.get('*/data/qul/downloads/library/406/1.json', () =>
      HttpResponse.json({
        '1': { audio_url: url },
        '1:1': { timestamp_from: 1440 },
      }),
    ),
  )

  await browseDownloads(user)
  await user.selectOptions(await screen.findByLabelText('Resource'), '406')

  expect(await screen.findByLabelText('Surah from 1:1')).toHaveAttribute(
    'src',
    `${url}#t=1.44`,
  )
})

it('shows an Arabic type sample and the original font file name', async () => {
  const user = openWithExports()
  server.use(
    libraryIndex(245),
    http.get('*/data/qul/downloads/library/245/pages.json', () =>
      HttpResponse.json([1]),
    ),
    http.get('*/data/qul/downloads/library/245/1.json', () =>
      HttpResponse.json({ '1': { font: '1.woff2', source: 'Hafs.woff2' } }),
    ),
  )

  await browseDownloads(user)
  await user.selectOptions(await screen.findByLabelText('Resource'), '245')

  expect(await screen.findByText('Hafs.woff2')).toBeVisible()
  expect(screen.getByLabelText('Font sample')).toHaveAttribute('lang', 'ar')
})

it('shows a layout as a separate numbered page with its own diagram', async () => {
  const user = openWithExports()
  server.use(
    libraryIndex(569),
    http.get('*/data/qul/downloads/library/569/pages.json', () =>
      HttpResponse.json([1, 2]),
    ),
    http.get('*/data/qul/downloads/library/569/2.json', () =>
      HttpResponse.json({ '2': { svg: '<svg></svg>' } }),
    ),
    http.get('*/data/qul/downloads/library/569/1.json', () =>
      HttpResponse.json({ '1': { svg: '<svg></svg>' } }),
    ),
  )

  await browseDownloads(user)
  await user.selectOptions(await screen.findByLabelText('Resource'), '569')
  await user.click(
    await screen.findByRole('button', { name: 'Next layout page' }),
  )

  expect(
    await screen.findByRole('img', { name: 'Layout page 2' }),
  ).toHaveAttribute('src', expect.stringMatching(/^data:image\/svg/))
})

it('switches from the selected word to its surah and aayah metadata', async () => {
  const user = openWithExports()
  const verse_mapping = { '1': '1-7', '2': '1-141' }
  const juz = { juz_number: 1, verses_count: 148, verse_mapping }

  server.use(
    libraryIndex(71, 3, 68),
    http.get('*/data/qul/downloads/library/71/1.json', () =>
      HttpResponse.json({ '1:1:1': "bis'mi" }),
    ),
    http.get('*/data/qul/downloads/library/3/1.json', () =>
      HttpResponse.json({ '1': { text: '<p>Surah introduction</p>' } }),
    ),
    http.get('*/data/qul/downloads/library/68/1.json', () =>
      HttpResponse.json({ '1:1': juz }),
    ),
  )

  await browseDownloads(user)
  const picker = await screen.findByLabelText('Resource')
  await user.selectOptions(picker, '71')

  expect(await screen.findByText("bis'mi")).toBeVisible()
  await user.selectOptions(picker, '3')
  expect(await screen.findByText('Surah introduction')).toBeVisible()
  await user.selectOptions(picker, '68')
  expect(await screen.findByRole('heading', { name: 'Juz 1' })).toBeVisible()
  expect(screen.getByText('148 aayahs')).toBeVisible()
  expect(screen.getByText('1–141')).toBeVisible()
  expect(screen.queryByText('Surah introduction')).not.toBeInTheDocument()
})

it('filters downloads by type and displays translation text with its original JSON', async () => {
  const user = openWithExports()
  server.use(
    libraryIndex(251, 278),
    http.get('*/data/qul/downloads/library/278/1.json', () =>
      HttpResponse.json({ '1:1': { t: 'In the Name of God' } }),
    ),
  )

  await browseDownloads(user)
  await user.selectOptions(
    await screen.findByLabelText('Category'),
    'translation',
  )
  await user.selectOptions(screen.getByLabelText('Resource'), '278')

  expect(
    screen.queryByRole('option', { name: /Arabic Al-Mukhtasar/ }),
  ).not.toBeInTheDocument()
  expect(await screen.findByText('In the Name of God')).toBeVisible()
  await user.click(screen.getByText('Original record'))
  expect(screen.getByLabelText('Source JSON')).toHaveDisplayValue(
    /"t": "In the Name of God"/,
  )
})

it('shows the selected Arabic tafsir with right-to-left text for the current aayah', async () => {
  const user = openWithExports()
  server.use(
    libraryIndex(251),
    http.get('*/data/qul/downloads/library/251/1.json', () =>
      HttpResponse.json({ '1:1': { text: '<p>باسم الله</p>' } }),
    ),
  )

  await browseDownloads(user)
  await user.selectOptions(await screen.findByLabelText('Resource'), '251')

  expect(await screen.findByText('باسم الله')).toHaveAttribute('dir', 'rtl')
  expect(screen.getByText('باسم الله')).toHaveAttribute('lang', 'ar')
})

it('shows roots, lemmas, translation, commentary, topics and similar passages for the selection', async () => {
  const user = openWithExports()

  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Explore' }))

  expect(await screen.findByText('س م و')).toBeVisible()
  expect(screen.getByText('اسْم')).toBeVisible()
  expect(screen.getByText('Opening translation')).toBeVisible()
  await user.click(screen.getByText('Tafsir'))
  expect(screen.getByText('Opening commentary')).toBeVisible()
  await user.click(screen.getByText('Topics & similar aayahs'))
  expect(screen.getByText('Allah')).toBeVisible()
  expect(screen.getByRole('button', { name: /27:30/ })).toBeVisible()
})

it('opens the requested page and keeps its number in the sign-in return link', async () => {
  const user = openExplorer()
  await user.click(await screen.findByRole('button', { name: 'Go to' }))
  const input = screen.getByRole('spinbutton', { name: 'Page number' })
  await user.clear(input)
  await user.type(input, '19')
  server.use(
    http.get(getQulAssetUrl('p19.json'), () =>
      HttpResponse.json({ ...page19, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p19.woff2'), buildFontResponse),
  )

  await user.click(screen.getByRole('button', { name: 'Go' }))
  expect(await screen.findByRole('region', { name: 'Page 19' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Page menu' }))

  expect(
    screen.getByRole('link', { name: 'Sign in' }).getAttribute('href'),
  ).toContain(encodeURIComponent('/qul-resource-browser/?page=19'))
})

it('finds English tafsir and links to its individual QUL record', async () => {
  const user = openExplorer()
  await user.click(await screen.findByRole('button', { name: 'All sources' }))

  await user.type(screen.getByRole('searchbox'), 'mukhtasar')

  expect(
    screen.getByRole('link', { name: /English Al-Mukhtasar/ }),
  ).toHaveAttribute(
    'href',
    'https://qul.tarteel.ai/resources/tafsir/english-al-mukhtasar',
  )
})

it('shows the selected QUL word reference and English meaning and restores focus on close', async () => {
  const user = openExplorer()
  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })

  await user.click(word)

  expect(await screen.findByText('In the name')).toBeVisible()
  expect(screen.getByText('1:1:1')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Close selection' }))

  expect(word).toHaveFocus()
  expect(screen.queryByText('In the name')).not.toBeInTheDocument()
})
