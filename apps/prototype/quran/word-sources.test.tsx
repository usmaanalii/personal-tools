import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished } from 'vitest'
import { CoveragePageResponseSchema } from '@scratch-pages/api-contracts/quran-coverage'
import {
  StudySchema,
  type StudyQuery,
} from '@scratch-pages/api-contracts/quran-explorer'
import { server } from '../src/test-server'
import { buildSwitchableReaderAuth } from '../quran-vocabulary-tracker/test-utils/vocabulary-learning'
import { renderAtPath } from '../src/app/test-utils/render-at-path'
import {
  buildDictionaries,
  occurrence,
} from './test-utils/occurrence-dictionaries'
import WordSources from './word-sources'

const coverage = '*/functions/v1/quran-reader/v3/word-root-coverage'
const study = '*/functions/v1/quran-reader/v3/quran-com-content-explorer/study'

function buildStudy({ ayah, view }: StudyQuery) {
  const translation = view === '20'

  return StudySchema.parse({
    ayah,
    view,
    environment: 'production',
    path: 'study',
    items: [
      translation
        ? {
            id: view,
            lang: 'en',
            title: 'Saheeh International',
            text: `Translation for ${ayah}`,
            notes: [{ id: 1, text: 'Translator note' }],
          }
        : {
            id: view,
            lang: 'ar',
            title: 'ابن كثير',
            text: `تفسير ${ayah}`,
            from: '1:1',
            to: '1:7',
          },
    ],
  })
}

function openSearch() {
  const user = userEvent.setup()
  render(<WordSources />)

  return user
}

function serveBism() {
  const details = buildDictionaries()
  const { chapter, verse, position, arabic } = details.word

  server.use(
    http.get(coverage, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (params.get('mode') !== 'word' || params.get('query') !== 'بسم')
        return new HttpResponse(null, { status: 404 })

      return HttpResponse.json(
        CoveragePageResponseSchema.parse({
          mode: 'word',
          items: [{ chapter, verse, position, spelling: arabic, analyses: [] }],
          total: 1,
          nextCursor: null,
        }),
      )
    }),
    http.get(occurrence, () => HttpResponse.json(details)),
  )
}

it('shows the first occurrence, meaning and grammar when searching for an Arabic word', async () => {
  serveBism()
  const user = openSearch()

  await user.type(
    screen.getByRole('textbox', { name: 'Arabic word' }),
    ' بسم {Enter}',
  )

  expect(await screen.findByText('Genitive')).toBeVisible()
  expect(screen.getByText('Al-Fātiḥah 1:1 · Word 1')).toBeVisible()
  expect(screen.getByText('In (the) name')).toBeVisible()
  expect(screen.getByText('بِسْمِ')).toBeVisible()
})

it('restores the analysis after retrying unavailable grammar', async () => {
  serveBism()
  const details = buildDictionaries()

  server.use(
    http.get(occurrence, ({ request }) => {
      if (new URL(request.url).searchParams.get('include') === 'grammar')
        return HttpResponse.json(details)

      return HttpResponse.json({
        ...details,
        grammar: {
          ...details.grammar,
          result: { status: 'temporarily_unavailable' },
        },
      })
    }),
  )

  const user = openSearch()
  await user.type(screen.getByLabelText('Arabic word'), 'بسم{Enter}')

  await user.click(await screen.findByRole('button', { name: 'Retry grammar' }))

  expect(await screen.findByText('Genitive')).toBeVisible()
  expect(screen.getByText('In (the) name')).toBeVisible()
})

it('keeps the same word and meaning while switching from Lane’s through Mufradāt and Hans Wehr to Grammar', async () => {
  serveBism()
  const user = openSearch()
  const choose = (name: string) => user.click(screen.getByRole('tab', { name }))

  await choose('Lane’s')
  await user.type(screen.getByLabelText('Arabic word'), 'بسم{Enter}')

  expect(await screen.findByText('Entry n20831')).toBeVisible()

  await choose('Mufradāt')

  expect(await screen.findByRole('article', { name: 'سما' })).toBeVisible()
  expect(screen.queryByText('Entry n20831')).toBeNull()

  await choose('Hans Wehr')

  expect(
    await screen.findByRole('link', { name: /Open سمو in a new tab/ }),
  ).toBeVisible()

  await choose('Grammar')

  expect(screen.getByText('Genitive')).toBeVisible()
  expect(screen.getByText('In (the) name')).toBeVisible()
  expect(screen.getByLabelText('Arabic word')).toHaveValue('بسم')
})

function serveOccurrences() {
  serveBism()
  const details = buildDictionaries()
  const second = { ...details.word, chapter: 11, verse: 41, position: 4 }

  server.use(
    http.get(coverage, ({ request }) => {
      const cursor = new URL(request.url).searchParams.get('cursor')
      const word = cursor === 'next' ? second : details.word

      return HttpResponse.json(
        CoveragePageResponseSchema.parse({
          mode: 'word',
          items: [{ ...word, spelling: word.arabic, analyses: [] }],
          total: 2,
          nextCursor: cursor ? null : 'next',
        }),
      )
    }),
    http.get('*/chapters/11/verses/41/words/4', () =>
      HttpResponse.json({
        ...details,
        word: second,
        translation: { ...details.translation, meaning: 'In the name of' },
      }),
    ),
  )
}

it('keeps Lane’s selected when switching to an occurrence on the next page', async () => {
  serveOccurrences()

  const user = openSearch()
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))
  await user.type(screen.getByLabelText('Arabic word'), 'بسم{Enter}')
  await screen.findByText('In (the) name')

  await user.click(
    screen.getByRole('button', { name: 'Load more occurrences' }),
  )
  await user.selectOptions(
    await screen.findByRole('combobox', { name: 'Occurrences of بسم' }),
    '11:41:4',
  )

  expect(await screen.findByText('In the name of')).toBeVisible()
  expect(
    screen.getByRole('tab', { name: 'Lane’s', selected: true }),
  ).toBeVisible()
  expect(await screen.findByText('Entry n20831')).toBeVisible()
})

function serveOpeningStudy() {
  serveBism()
  server.use(
    http.get(study, ({ request }) => {
      const params = new URL(request.url).searchParams
      const view = params.get('view')

      if (params.get('ayah') !== '1:1' || (view !== '20' && view !== '14'))
        return new HttpResponse(null, { status: 404 })

      return HttpResponse.json(buildStudy({ ayah: '1:1', view }))
    }),
  )
}

it('shows a word and reports unavailable defaults when reading settings fail', async () => {
  const user = userEvent.setup()
  const { auth } = buildSwitchableReaderAuth()
  serveBism()
  onTestFinished(() => window.history.pushState({}, '', '/'))
  renderAtPath('/personal-tools/quran-translation-grammar/', {
    ...auth,
    reading: {
      load: async () => {
        throw new Error('Settings unavailable')
      },
      save: async () => {},
    },
  })

  await user.click(await screen.findByRole('button', { name: 'Try بسم' }))

  expect(await screen.findByText('Genitive')).toBeVisible()
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Could not load your default translation and tafsir.',
  )
})

it('shows both profile defaults with the first word without opening the source picker', async () => {
  const user = userEvent.setup()
  const { auth } = buildSwitchableReaderAuth()
  serveOpeningStudy()
  onTestFinished(() => window.history.pushState({}, '', '/'))
  renderAtPath('/personal-tools/quran-translation-grammar/', {
    ...auth,
    reading: {
      load: async () => ({
        edition: 'qul-1405h',
        layout: 'strict',
        sources: { translation: '20', tafsir: '14' },
      }),
      save: async () => {},
    },
  })

  await user.click(await screen.findByRole('button', { name: 'Try بسم' }))

  expect(await screen.findByText('Translation for 1:1')).toBeVisible()
  expect(await screen.findByText('تفسير 1:1')).toBeVisible()
  expect(screen.getByText('Genitive')).toBeVisible()
})

it('shows the selected aayah translation, footnote and Arabic tafsir range alongside the word', async () => {
  serveOpeningStudy()
  const user = openSearch()
  await user.type(screen.getByLabelText('Arabic word'), 'بسم{Enter}')

  await user.click(await screen.findByText('Translations and tafsir'))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Translation' }),
    'Saheeh International',
  )
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Tafsir' }),
    'ابن كثير',
  )

  expect(await screen.findByText('تفسير 1:1')).toHaveAttribute('dir', 'rtl')
  expect(screen.getByText('1:1–1:7')).toBeVisible()
  expect(screen.getByText('Translation for 1:1')).toBeVisible()
  expect(screen.getByText('Translator note')).toBeVisible()
  expect(screen.getByText('In (the) name')).toBeVisible()
})

it('hides long footnotes until the reader opens the notes', async () => {
  const translation = buildStudy({ ayah: '1:1', view: '20' })
  const notes = [
    { id: 1, text: 'An extended explanation. '.repeat(20) },
    { id: 2, text: 'Second note' },
  ]

  serveBism()
  server.use(
    http.get(study, () =>
      HttpResponse.json({
        ...translation,
        items: translation.items.map((item) => ({ ...item, notes })),
      }),
    ),
  )

  const user = openSearch()
  await user.click(screen.getByRole('button', { name: 'Try بسم' }))
  await user.click(await screen.findByText('Translations and tafsir'))
  await user.selectOptions(
    screen.getByLabelText('Translation', { selector: 'select' }),
    '20',
  )

  expect(await screen.findByText('Second note')).not.toBeVisible()

  await user.click(screen.getByText('Footnotes (2)'))

  expect(screen.getByText('Second note')).toBeVisible()
})

it('shows an excerpt of a long tafsir and expands the complete text on request', async () => {
  const commentary = 'نص تجريبي '.repeat(50) + 'النهاية'
  serveBism()
  server.use(
    http.get(study, () =>
      HttpResponse.json({
        ...buildStudy({ ayah: '1:1', view: '14' }),
        items: [{ id: '14', title: 'ابن كثير', lang: 'ar', text: commentary }],
      }),
    ),
  )

  const user = openSearch()
  await user.click(screen.getByRole('button', { name: 'Try بسم' }))
  await user.click(await screen.findByText('Translations and tafsir'))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Tafsir' }),
    '14',
  )

  expect(await screen.findByText(/^نص تجريبي/)).toBeVisible()
  expect(screen.queryByText(/النهاية/)).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Read more · ابن كثير' }))

  expect(screen.getByText(commentary)).toBeVisible()
})

it('adds, replaces and removes a comparison while keeping the first translation and tafsir', async () => {
  serveBism()
  server.use(
    http.get(study, ({ request }) => {
      const params = new URL(request.url).searchParams
      const view = params.get('view')

      if (!view || params.get('ayah') !== '1:1') return HttpResponse.error()

      return HttpResponse.json({
        ...buildStudy({ ayah: '1:1', view }),
        items: [
          { id: view, title: 'Sample', lang: 'en', text: `Work ${view}` },
        ],
      })
    }),
  )

  const user = openSearch()
  await user.click(screen.getByRole('button', { name: 'Try بسم' }))
  await user.click(await screen.findByText('Translations and tafsir'))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Translation' }),
    '20',
  )
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Tafsir' }),
    '169',
  )

  await user.selectOptions(screen.getByLabelText('Add translation'), '85')
  await user.selectOptions(screen.getByLabelText('Add tafsir'), '168')

  expect(await screen.findByText('Work 85')).toBeVisible()
  expect(await screen.findByText('Work 168')).toBeVisible()

  await user.selectOptions(screen.getByLabelText('Translation 2'), '22')
  await user.selectOptions(screen.getByLabelText('Tafsir 2'), 'None')

  expect(await screen.findByText('Work 22')).toBeVisible()
  expect(screen.queryByText('Work 85')).toBeNull()
  expect(screen.queryByText('Work 168')).toBeNull()
  expect(screen.getByText('Work 20')).toBeVisible()
  expect(screen.getByText('Work 169')).toBeVisible()
})

it('keeps the translation visible when retrying tafsir that returned the wrong aayah', async () => {
  serveBism()
  server.use(
    http.get(study, ({ request }) => {
      const view = new URL(request.url).searchParams.get('view')

      if (view === '20')
        return HttpResponse.json(buildStudy({ ayah: '1:1', view }))

      return HttpResponse.json(buildStudy({ ayah: '2:2', view: '14' }))
    }),
  )

  const user = openSearch()
  await user.type(screen.getByLabelText('Arabic word'), 'بسم{Enter}')
  await user.click(await screen.findByText('Translations and tafsir'))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Translation' }),
    '20',
  )
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Tafsir' }),
    '14',
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Tafsir unavailable for 1:1',
  )
  expect(screen.queryByText('تفسير 2:2')).toBeNull()
  expect(screen.getByText('Translation for 1:1')).toBeVisible()

  server.use(
    http.get(study, () =>
      HttpResponse.json(buildStudy({ ayah: '1:1', view: '14' })),
    ),
  )

  await user.click(screen.getByRole('button', { name: 'Retry tafsir' }))

  expect(await screen.findByText('تفسير 1:1')).toBeVisible()
  expect(screen.getByText('Translation for 1:1')).toBeVisible()
})

it('replaces the open translation with the same translator’s text for the new aayah', async () => {
  serveOccurrences()
  server.use(
    http.get(study, ({ request }) => {
      const params = new URL(request.url).searchParams
      const ayah = params.get('ayah')

      if (!ayah || params.get('view') !== '20') return HttpResponse.error()

      return HttpResponse.json(buildStudy({ ayah, view: '20' }))
    }),
  )

  const user = openSearch()
  await user.type(screen.getByLabelText('Arabic word'), 'بسم{Enter}')
  await user.click(await screen.findByText('Translations and tafsir'))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Translation' }),
    '20',
  )
  await screen.findByText('Translation for 1:1')
  await user.click(
    screen.getByRole('button', { name: 'Load more occurrences' }),
  )

  await user.selectOptions(
    await screen.findByRole('combobox', { name: 'Occurrences of بسم' }),
    '11:41:4',
  )

  expect(await screen.findByText('Translation for 11:41')).toBeVisible()
  expect(screen.queryByText('Translation for 1:1')).toBeNull()
})

it('shows the pending search and a spelling suggestion when no occurrence matches', async () => {
  const response = Promise.withResolvers<Response>()
  server.use(http.get(coverage, () => response.promise))

  const user = openSearch()

  await user.type(screen.getByLabelText('Arabic word'), 'مثال{Enter}')

  expect(screen.getByText('Searching…')).toBeVisible()

  response.resolve(
    HttpResponse.json({ mode: 'word', items: [], total: 0, nextCursor: null }),
  )

  expect(
    await screen.findByText(/No occurrences found.*spelling/),
  ).toBeVisible()
  expect(screen.getByLabelText('Arabic word')).toHaveValue('مثال')
})

it('prompts for a single Arabic word and focuses the field for a phrase', async () => {
  const user = openSearch()
  const field = screen.getByLabelText('Arabic word')
  await user.type(field, 'بسم الله')

  await user.click(screen.getByRole('button', { name: 'Search' }))

  expect(screen.getByRole('alert')).toHaveTextContent('Enter one Arabic word.')
  expect(field).toHaveFocus()
  expect(field).toHaveAccessibleDescription('Enter one Arabic word.')
})

it('retries a failed example search without retyping the word', async () => {
  server.use(http.get(coverage, () => HttpResponse.error()))
  const user = openSearch()

  await user.click(screen.getByRole('button', { name: 'Try بسم' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Search unavailable',
  )
  expect(screen.getByLabelText('Arabic word')).toHaveValue('بسم')

  serveBism()
  await user.click(screen.getByRole('button', { name: 'Retry search' }))

  expect(await screen.findByText('In (the) name')).toBeVisible()
})

it('names the loading source and restores it on retry when word details fail', async () => {
  serveBism()
  const response = Promise.withResolvers<Response>()
  server.use(http.get(occurrence, () => response.promise, { once: true }))
  const user = openSearch()

  await user.click(screen.getByRole('button', { name: 'Try بسم' }))

  expect(await screen.findByText('Loading Grammar…')).toBeVisible()

  response.resolve(HttpResponse.error())
  await user.click(await screen.findByRole('button', { name: 'Retry word' }))

  expect(await screen.findByText('Genitive')).toBeVisible()
})

it('shows grammar with a missing translation notice when the word has no gloss', async () => {
  serveBism()
  const details = buildDictionaries()
  server.use(
    http.get(occurrence, () =>
      HttpResponse.json({
        ...details,
        translation: {
          source: 'Quran Foundation',
          language: 'en',
          status: 'missing',
        },
      }),
    ),
  )

  const user = openSearch()

  await user.click(screen.getByRole('button', { name: 'Try بسم' }))

  expect(await screen.findByText('No word translation')).toBeVisible()
  expect(screen.getByText('Genitive')).toBeVisible()
})

it('keeps the current analysis while retrying the next page of occurrences', async () => {
  serveOccurrences()
  const user = openSearch()
  await user.click(screen.getByRole('button', { name: 'Try بسم' }))
  await screen.findByText('Genitive')
  server.use(http.get(coverage, () => HttpResponse.error(), { once: true }))

  await user.click(
    screen.getByRole('button', { name: 'Load more occurrences' }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load more occurrences',
  )
  expect(screen.getByText('Genitive')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry page' }))

  expect(
    await screen.findByRole('combobox', { name: 'Occurrences of بسم' }),
  ).toHaveValue('1:1:1')
})

it('reports loading and then missing tafsir for the selected aayah', async () => {
  serveBism()
  const response = Promise.withResolvers<Response>()
  server.use(http.get(study, () => response.promise))
  const user = openSearch()
  await user.click(screen.getByRole('button', { name: 'Try بسم' }))
  await user.click(await screen.findByText('Translations and tafsir'))

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Tafsir' }),
    '14',
  )

  expect(screen.getByText('Loading tafsir…')).toBeVisible()

  response.resolve(
    HttpResponse.json({
      ...buildStudy({ ayah: '1:1', view: '14' }),
      items: [],
    }),
  )

  expect(
    await screen.findByText('No tafsir for 1:1 in this source.'),
  ).toBeVisible()
})

it('labels the occurrence list with the submitted spelling and announces the chosen source and position', async () => {
  serveOccurrences()
  const user = openSearch()
  await user.type(screen.getByLabelText('Arabic word'), ' بسم {Enter}')
  await user.click(
    await screen.findByRole('button', { name: 'Load more occurrences' }),
  )

  expect(
    await screen.findByRole('group', { name: 'Occurrences of بسم' }),
  ).toBeInTheDocument()

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Occurrences of بسم' }),
    '11:41:4',
  )
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))

  expect(await screen.findByText('Lane’s · 11:41 · Word 4')).toHaveAttribute(
    'role',
    'status',
  )
})

it('lists English translations without transliteration and groups English and Arabic tafsirs separately', async () => {
  serveBism()
  const user = openSearch()
  await user.click(screen.getByRole('button', { name: 'Try بسم' }))

  await user.click(await screen.findByText('Translations and tafsir'))

  const translations = within(
    screen.getByRole('combobox', { name: 'Translation' }),
  )
  const tafsir = within(screen.getByRole('combobox', { name: 'Tafsir' }))
  const english = within(tafsir.getByRole('group', { name: 'English' }))
  const arabic = within(tafsir.getByRole('group', { name: 'Arabic' }))

  expect(
    translations.getByRole('option', { name: 'Saheeh International' }),
  ).toHaveValue('20')
  expect(
    english.getByRole('option', { name: 'Ibn Kathir (Abridged)' }),
  ).toHaveValue('169')
  expect(arabic.getByRole('option', { name: 'الطبري' })).toHaveAttribute(
    'lang',
    'ar',
  )
  expect(arabic.getByRole('option', { name: 'تفسير الجلالين' })).toHaveValue(
    '926',
  )
  expect(screen.queryByRole('option', { name: 'Transliteration' })).toBeNull()
})
