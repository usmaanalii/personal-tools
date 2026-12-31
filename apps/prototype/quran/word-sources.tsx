import { type ReactNode, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Button,
  DialogClose,
  DialogRoot,
  Icon,
  TabsRoot,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@scratch-pages/ui'
import {
  occurrenceKey,
  type QuranWord,
  type WordGrammar as Analysis,
} from '@scratch-pages/api-contracts/quran-reading'
import { CoverageLookupRequestSchema } from '@scratch-pages/api-contracts/quran-coverage'
import type { WordReference } from '@scratch-pages/api-contracts/quran-word-details'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { usePrototypeSession } from '../src/app/prototype-layout'
import { getWordGrammar } from '../src/features/quran/quran-api'
import { useCoverageLookup } from '../src/features/quran/use-coverage-lookup'
import { useChapters } from '../src/features/quran/use-chapters'
import { arabicFontClassName } from '../src/features/quran/arabic-presentation'
import { createOccurrenceDictionaries } from './occurrence-dictionaries'
import { WordGrammar } from './word-grammar'
import { ReaderLayout } from './reader-layout'
import { WordSourcesHeader } from './word-sources-header'
import { ReviewQueueContent } from './review-queue'
import { AayahSources } from './aayah-sources'
import { WordDictionary } from './word-dictionary'
import { WordMufradat } from './word-mufradat'
import { WordHansWehr } from './word-hans-wehr'
import { DictionarySources, WordTools } from './word-tools'

const sources: Readonly<Record<string, string>> = {
  grammar: 'Grammar',
  'hans-wehr': 'Hans Wehr',
  lane: 'Lane’s',
  mufradat: 'Mufradāt',
}

export default function WordSources() {
  const session = usePrototypeSession()
  const account =
    session?.status === 'authenticated' ? session.identity.id : undefined
  const [reviewOpen, setReviewOpen] = useState(false)
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const [input, setInput] = useState('')
  const { state, result, continuation, search, reset } = useCoverageLookup()
  const field = useRef<HTMLInputElement>(null)
  const [selected, setSelected] = useState<string>()
  const { state: catalogue } = useChapters()
  const matches = result?.mode === 'word' ? result.items : []
  const [flagged, setFlagged] = useState<WordReference>()
  const current =
    flagged ??
    matches.find((item) => occurrenceKey(item) === selected) ??
    matches[0]
  const [source, setSource] = useState('grammar')
  const occurrenceLabel = `Occurrences of ${input.trim()}`
  const lane = useRef<HTMLButtonElement>(null)

  function submit(value: string) {
    setFlagged(undefined)
    const parsed = CoverageLookupRequestSchema.shape.query.safeParse(value)

    if (!parsed.success || /\s/u.test(parsed.data)) {
      reset('invalid')
      field.current?.focus()
      return
    }

    setSelected(undefined)
    void search({ request: { mode: 'word', query: parsed.data } })
  }

  function getAayahLabel({ chapter, verse }: WordReference) {
    const chapters = catalogue.status === 'ready' ? catalogue.chapters : []
    const name = chapters.find((item) => item.id === chapter)?.name
    const reference = `${chapter}:${verse}`

    return name ? `${name} ${reference}` : reference
  }

  function getLocationLabel(word: WordReference) {
    return `${getAayahLabel(word)} · Word ${word.position}`
  }

  function compareLane() {
    setSource('lane')
    lane.current?.focus()
  }

  return (
    <ReaderLayout showSources={Boolean(current)}>
      <WordSourcesHeader triggerRef={menuTrigger}>
        {account && (
          <DialogClose asChild>
            <Button
              variant="ghost"
              className="justify-start! rounded-none! border-t! border-solid! border-ui-border px-2! font-semibold! text-inherit!"
              aria-haspopup="dialog"
              onClick={() => setReviewOpen(true)}
            >
              Review flags
            </Button>
          </DialogClose>
        )}
      </WordSourcesHeader>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit(input)
        }}
      >
        <label
          htmlFor="arabic-word"
          className="block mb-1 text-sm font-medium text-ui-muted"
        >
          Arabic word
        </label>

        <div className="flex gap-2">
          <input
            id="arabic-word"
            ref={field}
            maxLength={
              CoverageLookupRequestSchema.shape.query.maxLength ?? undefined
            }
            aria-invalid={state.status === 'invalid'}
            aria-describedby={
              state.status === 'invalid' ? 'word-error' : undefined
            }
            className={`ui-field min-w-0 flex-1 text-2xl ${arabicFontClassName}`}
            dir="rtl"
            lang="ar"
            value={input}
            onChange={(event) => {
              setInput(event.target.value)
              setFlagged(undefined)

              if (state.status !== 'idle') reset('idle')
            }}
          />

          <Button type="submit" aria-label="Search" icon="search" size="icon" />
        </div>
      </form>

      {state.status === 'invalid' && (
        <p id="word-error" role="alert">
          Enter one Arabic word.
        </p>
      )}

      <TabsRoot
        value={source}
        onValueChange={setSource}
        activationMode="manual"
      >
        <TabsList
          aria-label="Word source"
          className="my-3 flex flex-wrap border-b border-ui-border [&>button]:flex-1 [&>button]:whitespace-nowrap [&>button]:px-0.5 max-sm:[&>button]:text-sm max-[23rem]:[&>button]:text-xs"
        >
          {Object.entries(sources).map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value}
              ref={value === 'lane' ? lane : undefined}
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        {!current && (
          <TabsContent value={source}>
            {state.status === 'idle' && !input && (
              <div className="pt-8 text-center text-ui-muted">
                <p>Search for a Quran word to see its entry.</p>

                <Button
                  variant="ghost"
                  onClick={() => {
                    setInput('بسم')
                    submit('بسم')
                  }}
                >
                  Try{' '}
                  <span
                    lang="ar"
                    className={`${arabicFontClassName} text-2xl underline`}
                  >
                    بسم
                  </span>
                </Button>
              </div>
            )}

            {state.status === 'failed' && (
              <div role="alert">
                Search unavailable.{' '}
                <Button variant="ghost" onClick={() => submit(input)}>
                  Retry search
                </Button>
              </div>
            )}

            {state.status === 'pending' && <p role="status">Searching…</p>}

            {result?.total === 0 && (
              <p role="status">
                No occurrences found. Check the Arabic spelling and try again.
              </p>
            )}
          </TabsContent>
        )}

        {state.status === 'pending' && state.attempt.previous && (
          <p role="status">Loading more occurrences…</p>
        )}

        {current && (
          <Entry reference={current} source={source} compareLane={compareLane}>
            {matches.length <= 1 ? (
              <span>{getLocationLabel(current)}</span>
            ) : (
              <span className="relative inline-grid min-h-11 min-w-0 content-center rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ui-focus">
                <span
                  aria-hidden="true"
                  className="flex items-center gap-1 font-semibold text-ui-primary"
                >
                  {getAayahLabel(current)}

                  <span className="flex rotate-90">
                    <Icon name="next" />
                  </span>
                </span>

                <span aria-hidden="true" className="text-ui-muted">
                  Word {current.position}
                </span>

                <select
                  className="absolute inset-0 size-full cursor-pointer text-base opacity-0"
                  aria-label={occurrenceLabel}
                  value={occurrenceKey(current)}
                  onChange={(event) => setSelected(event.target.value)}
                >
                  <optgroup label={occurrenceLabel}>
                    {matches.map((item) => (
                      <option
                        key={occurrenceKey(item)}
                        value={occurrenceKey(item)}
                      >
                        {getLocationLabel(item)}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </span>
            )}

            {continuation && (
              <Button
                variant="ghost"
                size="compact"
                onClick={() => void search(continuation)}
              >
                Load more occurrences
              </Button>
            )}

            {state.status === 'page_failed' && (
              <div role="alert">
                Could not load more occurrences.
                {state.expired ? (
                  <Button variant="ghost" onClick={() => submit(input)}>
                    Restart search
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    onClick={() => void search(state.attempt)}
                  >
                    Retry page
                  </Button>
                )}
              </div>
            )}
          </Entry>
        )}
      </TabsRoot>

      {account && (
        <DialogRoot open={reviewOpen} onOpenChange={setReviewOpen}>
          <ReviewQueueContent
            key={account}
            account={account}
            onCloseAutoFocus={() => menuTrigger.current?.focus()}
            onOpenFlag={(reference, flag) => {
              reset('idle')
              setInput(flag.arabic)
              setFlagged(reference)
              setSource(flag.dictionary)
            }}
          />
        </DialogRoot>
      )}
    </ReaderLayout>
  )
}

function Entry({
  reference,
  source,
  compareLane,
  children,
}: {
  readonly source: string
  readonly reference: WordReference
  readonly compareLane: () => void
  readonly children: ReactNode
}) {
  const client = useAccountQueryClient()
  const { data, isPending, isError, refetch } = useQuery(
    {
      queryKey: ['word', occurrenceKey(reference)],
      queryFn: async ({ signal }) => {
        const dictionaries = createOccurrenceDictionaries()
        const details = await dictionaries.select(reference, signal)

        return { ...details, dictionaries }
      },
    },
    client,
  )

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 bg-ui-primary/10 p-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
          {children}
        </div>

        {data && (
          <div className="ms-auto text-right">
            <span role="status" className="sr-only">
              {sources[source]} · {reference.chapter}:{reference.verse} · Word{' '}
              {reference.position}
            </span>

            <h2
              lang="ar"
              dir="rtl"
              className={`m-0 ${arabicFontClassName} text-3xl`}
            >
              {data.word.arabic}
            </h2>

            <div>
              {data.translation.status === 'available'
                ? data.translation.meaning
                : 'No word translation'}
            </div>
          </div>
        )}
      </div>

      <AayahSources ayah={`${reference.chapter}:${reference.verse}`} />

      {isPending && (
        <TabsContent value={source}>
          <p role="status">Loading {sources[source]}…</p>
        </TabsContent>
      )}

      {isError && (
        <TabsContent value={source}>
          <div role="alert">
            Word details unavailable.{' '}
            <Button variant="ghost" onClick={() => void refetch()}>
              Retry word
            </Button>
          </div>
        </TabsContent>
      )}

      {data && (
        <WordPanels
          key={occurrenceKey(reference)}
          dictionaries={data.dictionaries}
          compareLane={compareLane}
          selected={{
            ...data.word,
            meaning:
              data.translation.status === 'available'
                ? data.translation.meaning
                : null,
            grammar: data.grammar?.result,
          }}
        />
      )}
    </>
  )
}

function WordPanels({
  selected,
  dictionaries,
  compareLane,
}: {
  readonly selected: QuranWord
  readonly dictionaries: ReturnType<typeof createOccurrenceDictionaries>
  readonly compareLane: () => void
}) {
  const [recovered, setRecovered] = useState<Analysis>()
  const [notes, setNotes] = useState<HTMLDivElement | null>(null)
  const word = { ...selected, grammar: recovered ?? selected.grammar }

  return (
    <>
      <WordTools value={{ flag: null, sources: notes }}>
        <TabsContent value="grammar">
          <WordGrammar
            word={word}
            onRetryGrammar={async (selected, signal) => {
              const result = await getWordGrammar(
                selected,
                signal,
                selected.arabic,
              )

              signal.throwIfAborted()

              if (result.status === 'temporarily_unavailable') return 'failed'

              setRecovered(result)

              return 'recovered'
            }}
          />

          <DictionarySources label="Source notes">
            <p>Grammar · Quranic Arabic Corpus v0.4</p>
          </DictionarySources>
        </TabsContent>

        <TabsContent value="lane">
          <WordDictionary word={word} reader={dictionaries.lane} />
        </TabsContent>

        <TabsContent value="mufradat">
          <WordMufradat
            word={word}
            reader={dictionaries.mufradat}
            compareLane={compareLane}
          />
        </TabsContent>

        <TabsContent value="hans-wehr">
          <WordHansWehr word={word} />
        </TabsContent>
      </WordTools>

      <div ref={setNotes} />
    </>
  )
}
