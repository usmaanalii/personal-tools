import {
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  IconButton,
} from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
import { checkAnswers, type ResearchAnswer } from './research-answers'
import { ResearchEvidence } from './research-evidence'
import { BackgroundResearch } from './background-research'
import {
  coverWords,
  exposesAnswer,
  getTerms,
  getResearchWords,
  getDraftAnswers,
  type useDraftWords,
} from './draft-words'
import type { BookPage } from './enrolment'
import type { ReadingDrafts } from './reading-drafts'
import { getAssignedPassage } from './practice-passages'
import { backButton, outlineButton } from './recitation-styles'
import { draftDialog, draftOverlay } from './word-preview'

type Words = NonNullable<ReturnType<typeof useDraftWords>['data']>

function buildRequest(words: Words) {
  return `Use Qaf MCP in the Qaf project. Draft an Arabic Study question and answer for each selected word in رواية حفص عن عاصم. Search in Arabic and fetch the passage with context. Omit unsupported claims and skip a word if no passage supports it. Return only a JSON array of Study v2 entries, one per word. Use the exact selected word as the first left excerpt of a comparison, or the phrase of an explanation. Use the canonical wording. Keep the answer out of the question and recall prompt.
${words.map(({ ref, text }) => `${ref} ${text}`).join('\n')}

Each entry: {"version":2,"type":"comparison","question":"≤280","answer":"≤140","recall":{"prompt":"≤100","reveal":"≤140"},"data":{"left":"surah:aayah","right":"surah:aayah","differences":[{"label":"difference","left":"word","right":"word"}]},"details":[{"title":"evidence","text":"«exact Arabic quotation»","sourceNumbers":[1]},{"title":"memory aid","text":"optional mnemonic","sourceNumbers":[]}],"sources":[{"label":"author, work","locator":"volume and page · https://qaf.ai/ar/passages/UUID"}],"qafWorks":["work"]}. For explanation replace type and use data {"ref":"surah:aayah","phrase":"word","basis":"commentary"}. Use single lines and limit each detail to 600 characters. Cite every claim. Never mark sources checked.`
}

export function QafResearch({
  originals,
  page,
  storage,
  words,
  disabled,
  review,
  onOpenChange,
}: {
  readonly review?: string
  readonly onOpenChange?: (open: boolean) => void
  readonly page: BookPage
  readonly words: Words
  readonly disabled: boolean
  readonly originals: Words
  readonly storage: ReadingDrafts
}) {
  return (
    <DialogRoot
      onOpenChange={(open) => {
        onOpenChange?.(open)
        if (!open) void storage.refreshResearch?.()
      }}
    >
      <DialogTrigger
        disabled={disabled}
        aria-label={review ? `Review answer ${review}` : undefined}
        className={
          review
            ? 'min-h-11 cursor-pointer border-0 bg-transparent px-0 font-sans text-sm text-book-mark'
            : `${outlineButton} w-full my-2`
        }
      >
        {review ? 'Review answer ›' : 'Qaf research'}
      </DialogTrigger>

      <DialogContent overlayClassName={draftOverlay} className={draftDialog}>
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-book-paper py-2">
          <DialogTitle className="m-0! font-book-slab! text-lg! text-book-ink!">
            Qaf research
          </DialogTitle>

          <DialogClose asChild>
            <IconButton icon="close" label="Close research" />
          </DialogClose>
        </header>

        <p className="mt-0 text-sm text-book-muted">
          Page {page.page} · {getAssignedPassage(page)}
        </p>

        {!review && (
          <>
            <strong className="font-book-slab">
              {words.length} {words.length === 1 ? 'question' : 'questions'} ·
              Ḥafṣ
            </strong>

            <div className="my-3 flex flex-wrap gap-2 font-book-mono">
              {words.map(({ ref }) => (
                <span
                  key={ref}
                  className="border-0 border-b border-solid border-book-rule py-1"
                >
                  {ref}
                </span>
              ))}
            </div>
          </>
        )}

        <BackgroundResearch
          review={!!review}
          page={page}
          words={words}
          storage={storage}
          manual={
            <>
              <CopyRequest words={words} />

              <ImportAnswers
                page={page}
                words={words}
                originals={originals}
                storage={storage}
              />
            </>
          }
        >
          {(results) => (
            <CheckedAnswers
              results={results}
              storage={storage}
              originals={originals}
            />
          )}
        </BackgroundResearch>

        <DialogClose className={`${backButton} w-full justify-center`}>
          Back to drafts
        </DialogClose>
      </DialogContent>
    </DialogRoot>
  )
}

function CopyRequest({ words }: { readonly words: Words }) {
  const [status, setStatus] = useState<'copied' | 'manual'>()
  const request = buildRequest(words)

  async function copy() {
    try {
      await navigator.clipboard.writeText(request)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }

  return (
    <>
      <p className="text-sm leading-relaxed">
        Paste one request into your Qaf project. It includes the selected
        references, words and reading tradition. Your notes, history and
        screenshots stay private.
      </p>

      <button
        type="button"
        className={`${outlineButton} w-full`}
        onClick={copy}
      >
        Copy Qaf request
      </button>

      {status === 'copied' && (
        <p role="status">Request copied. Keep reviewing while you wait.</p>
      )}

      {status === 'manual' && (
        <label>
          Copy this request manually
          <textarea
            readOnly
            className="block w-full box-border"
            value={request}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </>
  )
}

function focusControl(element: HTMLElement | null) {
  element?.focus()
}

function ImportAnswers({
  originals,
  page,
  storage,
  words,
}: {
  readonly originals: Words
  readonly storage: ReadingDrafts
  readonly page: BookPage
  readonly words: Words
}) {
  const [raw, setRaw] = useState<string>()
  const [results, setResults] =
    useState<Awaited<ReturnType<typeof checkAnswers>>>()
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState(false)
  const request = useRef<AbortController>(null)

  useEffect(() => () => request.current?.abort(), [])

  async function check(text: string) {
    const controller = new AbortController()
    request.current = controller
    setChecking(true)
    setError(false)

    try {
      const items = await checkAnswers(
        text,
        page.edition,
        words.map(({ ref }) => ref),
        controller.signal,
      )
      controller.signal.throwIfAborted()
      setResults(items)
    } catch {
      if (!controller.signal.aborted) setError(true)
    } finally {
      setChecking(false)
    }
  }

  if (raw === undefined)
    return (
      <button
        type="button"
        className={`${outlineButton} mt-3 w-full`}
        onClick={() => setRaw('')}
      >
        Import Qaf answers
      </button>
    )

  if (results)
    return (
      <CheckedAnswers
        results={results}
        storage={storage}
        originals={originals}
        edit={() => setResults(undefined)}
      />
    )

  return (
    <PasteAnswers
      raw={raw}
      setRaw={setRaw}
      checking={checking}
      error={error}
      check={check}
    />
  )
}

function CheckedAnswers({
  results,
  storage,
  originals,
  edit,
}: {
  readonly results: Awaited<ReturnType<typeof checkAnswers>>
  readonly storage: ReadingDrafts
  readonly originals: Words
  readonly edit?: () => void
}) {
  const [active, setActive] = useState<{
    readonly item: ResearchAnswer
    readonly showShared: boolean
  }>()
  const pending = originals.flatMap(({ ref, text }) => [
    { ref, text },
    ...getDraftAnswers(storage.rows.find((row) => row.ref === ref)?.edits).map(
      (answer) => ({ ref, text: answer }),
    ),
  ])
  const answers = results.flatMap(({ item }) =>
    typeof item === 'string'
      ? []
      : getResearchWords(item.verified).map(({ text }) => ({
          ref: item.target.start,
          text,
        })),
  )
  const protectedWords = [...pending, ...answers]
  const all = getTerms(protectedWords.map((word) => word.text))

  return (
    <>
      <p role="status" tabIndex={-1} ref={edit ? focusControl : undefined}>
        Checked {results.length} {results.length === 1 ? 'answer' : 'answers'}.
        Check each quotation against its source before keeping a draft.
      </p>

      {results.map(({ item, number }) =>
        typeof item === 'string' ? (
          <p key={number} className="text-sm text-book-mark">
            Answer {number} · {item}
          </p>
        ) : (
          <ResearchReview
            key={number}
            item={item}
            storage={storage}
            question={coverWords(item.verified.entry.question, all)}
            terms={getTerms(
              protectedWords
                .filter((word) => word.ref !== item.target.start)
                .map((word) => word.text),
            )}
            revealed={active?.item === item}
            showShared={active?.item === item && active.showShared}
            onToggleShared={() =>
              setActive({ item, showShared: !active?.showShared })
            }
            onToggle={() =>
              setActive(
                active?.item === item ? undefined : { item, showShared: false },
              )
            }
          />
        ),
      )}

      {edit && (
        <button type="button" className={backButton} onClick={edit}>
          Edit JSON
        </button>
      )}
    </>
  )
}

function PasteAnswers({
  raw,
  setRaw,
  checking,
  error,
  check,
}: {
  readonly raw: string
  readonly setRaw: (text: string) => void
  readonly checking: boolean
  readonly error: boolean
  readonly check: (text: string) => void
}) {
  return (
    <div className="mt-3 grid gap-2">
      <label className="grid gap-2 text-sm">
        Qaf answers (JSON)
        <textarea
          ref={focusControl}
          rows={4}
          readOnly={checking}
          className="w-full min-w-0 box-border rounded-sm border border-solid border-book-rule bg-book-paper p-2 text-base text-book-ink"
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
        />
      </label>

      {error && (
        <p role="alert">Paste one JSON answer or an array of answers.</p>
      )}

      <button
        type="button"
        className={outlineButton}
        disabled={checking || !raw.trim()}
        onClick={() => check(raw)}
      >
        {checking ? 'Checking…' : 'Check answers'}
      </button>
    </div>
  )
}

function ResearchReview({
  item,
  storage,
  question,
  terms: protectedTerms,
  revealed,
  showShared,
  onToggleShared,
  onToggle,
}: {
  readonly item: ResearchAnswer
  readonly storage: ReadingDrafts
  readonly question: string
  readonly terms: ReadonlySet<string>
  readonly revealed: boolean
  readonly showShared: boolean
  readonly onToggleShared: () => void
  readonly onToggle: () => void
}) {
  const { entry } = item.verified
  const targetTerms = getTerms([item.target.text])
  const terms = showShared
    ? new Set([...protectedTerms].filter((term) => !targetTerms.has(term)))
    : protectedTerms

  return (
    <section className="border-0 border-y border-solid border-book-rule py-3">
      <strong>
        {item.target.start} ·{' '}
        {entry.type === 'comparison' ? 'Comparison' : 'Explanation'}
      </strong>

      <p
        dir="rtl"
        lang="ar"
        className="wrap-anywhere font-serif text-xl leading-loose"
      >
        {question}
      </p>

      {revealed && (
        <div className="wrap-anywhere">
          {exposesAnswer(item.target.text, protectedTerms) && (
            <div className="my-2 grid gap-2">
              <p>Another draft uses this word.</p>

              <button
                type="button"
                className={outlineButton}
                onClick={onToggleShared}
              >
                {showShared ? 'Hide shared word' : 'Show shared word'}
              </button>
            </div>
          )}

          {getResearchWords(item.verified).map(({ start, end, text }) => (
            <div
              key={`${start}-${end}`}
              className="flex items-center justify-between gap-2 border-0 border-b border-solid border-book-rule py-2"
            >
              <span className="font-book-mono text-sm">{start}</span>

              <span
                dir="rtl"
                lang="ar"
                className="font-serif text-2xl leading-relaxed"
              >
                {coverWords(
                  text,
                  start === item.target.start ? terms : protectedTerms,
                )}
              </span>
            </div>
          ))}

          <p dir="rtl" lang="ar" className="font-serif text-xl leading-loose">
            {coverWords(entry.answer, terms)}
          </p>

          <ResearchEvidence entry={entry} terms={terms} />

          <KeepResearch item={item} storage={storage} />
        </div>
      )}

      <button
        type="button"
        className={`${outlineButton} w-full`}
        onClick={onToggle}
      >
        {revealed ? 'Hide answer' : 'Reveal answer'}
      </button>
    </section>
  )
}

function KeepResearch({
  item,
  storage,
}: {
  readonly item: ResearchAnswer
  readonly storage: ReadingDrafts
}) {
  const [status, setStatus] = useState<'saving' | 'failed'>()
  const { verified, passages, target } = item
  const { question, answer } = verified.entry
  const current = storage.rows.find((row) => row.ref === target.start)
  const details = current?.edits?.capture_details
  const original =
    details?.comparison?.original ?? details?.explanation?.original

  async function keep() {
    setStatus('saving')
    const capture = verified.matches
      ? { comparison: verified }
      : { explanation: verified }

    try {
      await storage.keep(
        {
          ref: target.start,
          edits: {
            question,
            answer,
            personal_note: null,
            passages,
            capture_details: { summary: '', qaf_works: [], ...capture },
          },
        },
        true,
      )
      setStatus(undefined)
    } catch {
      setStatus('failed')
    }
  }

  if (original === verified.original) return <p role="status">Kept as draft</p>
  if (current) return <p role="status">Your existing draft is unchanged.</p>

  return (
    <>
      {status === 'failed' && (
        <p role="alert">Couldn’t keep this answer. Try again.</p>
      )}

      <button
        type="button"
        disabled={status === 'saving'}
        className={`${outlineButton} mb-2 w-full`}
        onClick={keep}
      >
        Keep as draft
      </button>
    </>
  )
}
