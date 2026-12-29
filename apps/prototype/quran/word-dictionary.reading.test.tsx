import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import {
  buildLanePage,
  buildWord,
} from '@prototype/src/features/quran/quran-fixtures.test-data'
import {
  WordGrammarSchema,
  type LaneMatch,
} from '@scratch-pages/api-contracts/quran'
import { WordDictionary } from './word-dictionary'
import { buildDictionaryWord, buildLaneEntry } from './test-utils/lane-entry'

const endpoint = '*/functions/v1/quran-reader/v3/dictionaries/lane/entries'

function serveSelectedEntry(
  selectedEntry = buildLaneEntry(),
  match?: LaneMatch,
) {
  server.use(
    http.get(endpoint, ({ request }) => {
      const query = new URL(request.url).searchParams
      if (
        query.get('root') !== 'سمو' ||
        query.get('lemma') !== 'ٱسْم' ||
        request.headers.get('apikey') !== 'sb_publishable_test_only'
      ) {
        return new HttpResponse(null, { status: 400 })
      }
      return HttpResponse.json(
        buildLanePage({
          entries: [{ id: selectedEntry.id, entry: selectedEntry, match }],
        }),
      )
    }),
  )
}

it('previews a related Lane verb’s first explanation after its alternative forms', async () => {
  const user = userEvent.setup()
  const root = 'غفر'
  const headword = 'استغفر ٱللّٰهَ'
  const entry = buildLaneEntry('n32099', {
    root,
    headword,
    blocks: [
      {
        kind: 'form',
        label: '',
        runs: [
          { text: '10 ', lang: null, emphasis: false },
          { text: headword, lang: 'ar', emphasis: false },
        ],
      },
      {
        kind: 'text',
        label: '',
        runs: [
          { text: ', (Msb,) and ', lang: null, emphasis: false },
          { text: 'لِذَنْبِهِ', lang: 'ar', emphasis: false },
          { text: ', (K,) ', lang: null, emphasis: false },
        ],
      },
      {
        kind: 'text',
        label: '',
        runs: [
          {
            text: 'He begged of God forgiveness, or pardon;',
            lang: null,
            emphasis: true,
          },
          { text: ' he sought forgiveness.', lang: null, emphasis: false },
        ],
      },
    ],
  })

  const word = buildWord({
    grammar: WordGrammarSchema.parse({
      status: 'available',
      segments: [
        {
          kind: 'stem',
          arabic: 'ٱسْتَغْفِرُ',
          lemma: 'ٱسْتَغْفَرَ',
          root,
          partOfSpeech: 'Verb',
          features: ['Verb form X'],
        },
      ],
    }),
  })

  render(
    <WordDictionary
      word={word}
      reader={async () => ({
        items: [{ id: entry.id, entry, match: { kind: 'root', key: root } }],
      })}
    />,
  )

  expect(await screen.findByText('Related verb form')).toBeVisible()
  expect(
    screen.getByText('He begged of God forgiveness, or pardon …'),
  ).toBeVisible()
  expect(screen.getByText('لِذَنْبِهِ')).not.toBeVisible()

  await user.click(screen.getByText('More from Lane'))

  expect(screen.getByText('لِذَنْبِهِ')).toBeVisible()
  expect(screen.getByText('he sought forgiveness.')).toBeVisible()
})

it('qualifies a root-only Lane page while there are still entries to load', async () => {
  const entry = buildLaneEntry('n20832', { headword: 'سُمُوٌّ' })

  render(
    <WordDictionary
      word={buildDictionaryWord()}
      reader={async () => ({
        items: [{ id: entry.id, entry, match: { kind: 'root', key: 'سمو' } }],
        more: true,
        ambiguous: true,
      })}
    />,
  )

  expect(await screen.findByText('Only related entries so far.')).toBeVisible()
  expect(
    screen.queryByText(/More than one Lane entry|No direct match/),
  ).toBeNull()
  expect(
    screen.getByRole('button', { name: 'Load more Lane entries' }),
  ).toBeVisible()
})

it('previews Lane’s root-only result before opening the related entry', async () => {
  const user = userEvent.setup()
  serveSelectedEntry(buildLaneEntry('n20832', { headword: 'سُمُوٌّ' }), {
    kind: 'root',
    key: 'سمو',
  })
  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(await screen.findByText('No direct match')).toBeVisible()
  expect(screen.getByText('1 related entry for this root')).toBeVisible()
  expect(screen.getByText('Related entry 1')).toBeVisible()
  expect(
    screen.getByText(/The name of a thing/, { selector: 'p' }),
  ).toBeVisible()
  expect(screen.getByText('Entry n20832')).not.toBeVisible()

  await user.click(screen.getByText('Browse 1 related entry'))
  expect(screen.getByText('Related entry 1')).not.toBeVisible()

  expect(screen.getByText('Entry n20832')).toBeVisible()
  expect(screen.getByText(/Related to root/)).toHaveTextContent('سمو')
})

it('discloses dictionary attribution and entry links under Source notes', async () => {
  const user = userEvent.setup()
  const selectedEntry = buildLaneEntry()
  serveSelectedEntry(selectedEntry)
  render(<WordDictionary word={buildDictionaryWord()} />)
  const article = within(await screen.findByRole('article', { name: 'اِسْمٌ' }))
  expect(article.getByText('Match basis unavailable.')).toBeVisible()
  expect(
    article.queryByText(/Lemma match|Related to root/),
  ).not.toBeInTheDocument()
  expect(article.getByText('Entry n20831')).toBeVisible()
  expect(
    article.queryByRole('link', { name: /Original XML/ }),
  ).not.toBeInTheDocument()
  const sources = within(screen.getByLabelText('Dictionary sources'))

  expect(sources.getByText('Original XML · n20831')).not.toBeVisible()

  await user.click(screen.getByText('Source notes'))

  const original = sources.getByRole('link', { name: 'Original XML · n20831' })
  expect(original).toBeVisible()
  expect(original).toHaveAttribute('href', selectedEntry.sourceUrl)
  expect(
    sources.getByText(/Dictionary senses are not the contextual verse meaning/),
  ).toBeVisible()
  const licence = sources.getByRole('link', { name: 'CC BY-SA 3.0 US' })
  expect(licence).toBeVisible()
  expect(licence).toHaveAttribute(
    'href',
    'https://creativecommons.org/licenses/by-sa/3.0/us/',
  )
})

it('previews a bracketed Lane gloss after spelling notes and keeps the complete explanation available', async () => {
  const user = userEvent.setup()
  const spelling = ', (S, M, K,) with the conjunctive ا, and ↓ سِمٌ, (K,)'
  const explanation =
    'a sign [spoken or written] conveying knowledge of a thing'
  const entry = buildLaneEntry('n20831', {
    blocks: [
      {
        kind: 'form',
        label: '',
        runs: [{ text: 'اِسْمٌ', lang: 'ar', emphasis: false }],
      },
      {
        kind: 'text',
        label: '',
        runs: [
          { text: `${spelling} [The `, lang: null, emphasis: false },
          { text: 'name', lang: null, emphasis: true },
          {
            text: ` of a thing; i. e.] ${explanation}; syn. عَلَامَةٌ.`,
            lang: null,
            emphasis: false,
          },
        ],
      },
    ],
  })

  serveSelectedEntry(entry, { kind: 'lemma', key: 'ٱسْم' })
  render(<WordDictionary word={buildDictionaryWord()} />)

  const article = await screen.findByRole('article')

  expect(
    within(article).getByText(`[The name of a thing; i. e.] ${explanation} …`),
  ).toBeVisible()
  expect(within(article).getByText(/with the conjunctive/)).not.toBeVisible()
  expect(
    within(article).getByText('Show source abbreviations'),
  ).not.toBeVisible()
  expect(within(article).getByText('Entry n20831')).not.toBeVisible()

  await user.click(within(article).getByText('More from Lane'))

  expect(within(article).getByText(/with the conjunctive/)).toBeVisible()
  expect(within(article).getByText(/syn. عَلَامَةٌ/)).toBeVisible()
  expect(within(article).getByText('Entry n20831')).toBeVisible()

  await user.click(
    within(article).getByRole('button', { name: 'Show source abbreviations' }),
  )

  expect(within(article).getByText(/with the conjunctive/)).toHaveTextContent(
    spelling,
  )
})

it('keeps a Lane cross-reference visible and puts the next marked sense under More from Lane', async () => {
  const user = userEvent.setup()
  const entry = buildLaneEntry('n20831', {
    blocks: [
      {
        kind: 'form',
        label: '',
        runs: [{ text: 'اِسْمٌ', lang: 'ar', emphasis: false }],
      },
      {
        kind: 'text',
        label: '',
        runs: [
          { text: ': see سَمَا, in two places. ― ', lang: null, emphasis: false },
        ],
      },
      { kind: 'sense', label: '2', runs: [] },
      {
        kind: 'text',
        label: '',
        runs: [{ text: '-b2- Another meaning.', lang: null, emphasis: false }],
      },
    ],
  })

  serveSelectedEntry(entry, { kind: 'lemma', key: 'ٱسْم' })
  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(await screen.findByText('See سَمَا, in two places.')).toBeVisible()
  expect(screen.getByText('Sense 2')).not.toBeVisible()

  await user.click(screen.getByText('More from Lane'))

  expect(screen.getByText('Sense 2')).toBeVisible()
  expect(screen.getByText('Another meaning.')).toBeVisible()
})

it('keeps brackets and negation together in a long Lane opening and discloses the continuation', async () => {
  const user = userEvent.setup()
  const opening =
    'A record [written; not spoken] of a contract (not a certificate)'
  const continuation = 'another use with additional explanation. '.repeat(10)
  const entry = buildLaneEntry('n20831', {
    blocks: [
      {
        kind: 'text',
        label: '',
        runs: [
          {
            text: `${opening}; (S, Msb;) ${continuation}`,
            lang: null,
            emphasis: true,
          },
        ],
      },
    ],
  })

  serveSelectedEntry(entry, { kind: 'lemma', key: 'ٱسْم' })
  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(await screen.findByText(`${opening} …`)).toBeVisible()
  expect(screen.getByText(/another use/)).not.toBeVisible()

  await user.click(screen.getByText('More from Lane'))

  expect(screen.getByText(/another use/)).toBeVisible()
  expect(screen.getByRole('article')).not.toHaveTextContent('Msb')
})

it('starts the Lane reading after a bracketed grammar note and retains that note in More from Lane', async () => {
  const user = userEvent.setup()
  const note = '[inf. n. of 1, q. v. ― '
  const entry = buildLaneEntry('n20831', {
    blocks: [
      {
        kind: 'text',
        label: '',
        runs: [{ text: note, lang: null, emphasis: false }],
      },
      { kind: 'sense', label: '2', runs: [] },
      {
        kind: 'text',
        label: '',
        runs: [
          {
            text: '-b2- as a subst.,] A thing in which one writes: [a book:]',
            lang: null,
            emphasis: true,
          },
        ],
      },
    ],
  })

  serveSelectedEntry(entry, { kind: 'lemma', key: 'ٱسْم' })
  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(await screen.findByText('A thing in which one writes …')).toBeVisible()
  expect(screen.getByText(/inf\. n\./)).not.toBeVisible()

  await user.click(screen.getByText('More from Lane'))

  expect(screen.getByText(/inf\. n\./)).toBeVisible()
  expect(screen.getByText('Sense 2')).toBeVisible()
})

it('leads with Lane’s explanation after a vocalisation note and keeps the note available', async () => {
  const user = userEvent.setup()
  const spelling = ', (S, K,) with the ل quiescent, like نَعَمْ'
  const entry = buildLaneEntry('n20831', {
    blocks: [
      {
        kind: 'text',
        label: '',
        runs: [
          { text: spelling + ': (TA:) ', lang: null, emphasis: false },
          {
            text: 'it is a particle (Mughnee) denoting a reply; like نَعَمْ',
            lang: null,
            emphasis: false,
          },
        ],
      },
    ],
  })

  serveSelectedEntry(entry, { kind: 'lemma', key: 'ٱسْم' })
  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(
    await screen.findByText('it is a particle denoting a reply …'),
  ).toBeVisible()
  expect(screen.getByText(/quiescent/)).not.toBeVisible()

  await user.click(screen.getByText('More from Lane'))

  expect(screen.getByText(/quiescent/)).toBeVisible()
  expect(
    screen.getByText(/particle \(Mughnee\) denoting a reply/),
  ).toBeVisible()
})

it('shows the complete opening sentence of a Lane sense before its Arabic example', async () => {
  const user = userEvent.setup()
  const sentence = 'The ceremony (not certificate) of a marriage-contract.'
  const entry = buildLaneEntry('n20831', {
    blocks: [
      {
        kind: 'text',
        label: '',
        runs: [
          { text: sentence + ' ', lang: null, emphasis: true },
          { text: 'كَتَبُوا', lang: 'ar', emphasis: false },
        ],
      },
      { kind: 'sense', label: '2', runs: [] },
      {
        kind: 'text',
        label: '',
        runs: [{ text: '-b2- See another use.', lang: null, emphasis: false }],
      },
    ],
  })

  serveSelectedEntry(entry, { kind: 'lemma', key: 'ٱسْم' })
  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(await screen.findByText(sentence + ' …')).toBeVisible()
  expect(screen.getByText('كَتَبُوا')).not.toBeVisible()

  await user.click(screen.getByText('More from Lane'))

  expect(screen.getByText('كَتَبُوا')).toBeVisible()
  expect(screen.getByText('See another use.')).toBeVisible()
})

it('shows all senses for the selected lemma before the source controls and match guidance', async () => {
  serveSelectedEntry(buildLaneEntry(), { kind: 'lemma', key: 'ٱسْم' })
  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(await screen.findByText('The name of a thing.')).toBeVisible()
  const article = within(screen.getByRole('article', { name: 'اِسْمٌ' }))
  expect(article.getByText('Sense 2')).toBeVisible()
  expect(
    article.queryByRole('button', { name: 'Read more' }),
  ).not.toBeInTheDocument()
  expect(article.getByRole('heading', { name: /اِسْمٌ/ })).toHaveAttribute(
    'lang',
    'ar',
  )
  expect(article.getByText(/Lemma match/)).toHaveTextContent(
    'Lemma match · ٱسْم',
  )
  expect(article.getByText('ٱسْم', { exact: true })).toHaveAttribute(
    'lang',
    'ar',
  )
  const secondSense = article.getByText('Sense 2')
  expect(secondSense).toAppearBefore(
    article.getByRole('button', { name: 'Show source abbreviations' }),
  )
  expect(secondSense).toAppearBefore(screen.getByText(/Root-related entries/))
  expect(article.queryByText('Reading match')).toBeNull()
})

it('restores Lane’s source abbreviations in place without hiding later senses', async () => {
  serveSelectedEntry(buildLaneEntry(), { kind: 'lemma', key: 'ٱسْم' })
  const user = userEvent.setup()
  render(<WordDictionary word={buildDictionaryWord()} />)
  const article = await screen.findByRole('article', { name: 'اِسْمٌ' })

  expect(article).not.toHaveTextContent('Msb')

  await user.click(
    within(article).getByRole('button', { name: 'Show source abbreviations' }),
  )

  expect(article).toHaveTextContent('The name of a thing. (S, M, Msb, K.)')
  expect(within(article).getByText('Sense 2')).toBeVisible()
})

it('shows the remaining senses as safe text when Read more is selected', async () => {
  serveSelectedEntry()
  const user = userEvent.setup()
  render(<WordDictionary word={buildDictionaryWord()} />)
  const article = within(await screen.findByRole('article', { name: 'اِسْمٌ' }))

  await user.click(
    article.getByRole('button', { name: 'Read more', expanded: false }),
  )

  expect(
    article.getByRole('button', { name: 'Show less', expanded: true }),
  ).toHaveFocus()
  expect(article.getByText('Sense 2')).toBeVisible()
  expect(
    article.getByText('<img src=x onerror=alert(1)> More senses.'),
  ).toBeVisible()
  expect(article.queryByRole('img')).not.toBeInTheDocument()
})
