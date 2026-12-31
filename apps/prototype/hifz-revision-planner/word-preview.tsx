import {
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  IconButton,
} from '@scratch-pages/ui'
import { useQuery } from '@tanstack/react-query'
import { useContext, useId, useLayoutEffect, useRef, useState } from 'react'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { MushafPage } from '../src/features/mushaf/mushaf-page'
import {
  editionLabels,
  type MushafSource,
  type WordReference,
} from '../src/features/mushaf/mushaf-source'
import {
  getAayahReference,
  getReferencedWords,
} from '../src/features/study/study-mushaf-location'
import {
  coverWords,
  type Edits,
  exposesAnswer,
  getDraftAnswers,
  getTerms,
  type useDraftWords,
} from './draft-words'
import {
  answerLimit,
  questionLimit,
} from '../src/features/study/study-question-client'
import type { BookPage } from './enrolment'
import { PreviewReading } from './passage-preview'
import { ResearchEvidence } from './research-evidence'
import type { CurrentMark } from './practice'
import { backButton, primaryButton } from './recitation-styles'

// Keep nested portals in document order, below the Mushaf's aayah dialog.
export const draftDialog =
  'book-dialog z-50! bg-book-paper! text-book-ink! px-3 pb-3'
export const draftOverlay = 'bg-book-ink/70! backdrop-blur-lg'

type DraftProps = {
  readonly page: BookPage
  readonly marks: readonly CurrentMark[]
  readonly target: WordReference
  readonly question: string
  readonly changes: Edits | undefined
  readonly otherAnswers: readonly string[]
  readonly originals: ReturnType<typeof useDraftWords>['data']
  readonly unavailable: boolean
  readonly saving: boolean
  readonly onKeep: (edits: Edits) => Promise<void>
}

function useDraftPage({ page, originals, target }: DraftProps) {
  const client = useAccountQueryClient()
  const source = createEditionSource(page.edition)
  const number = originals?.find((word) => word.ref === target)?.number

  return useQuery(
    {
      queryKey: ['reading-preview', source.id, number, target, originals],
      enabled: !!number,
      staleTime: Infinity,
      queryFn: async ({ signal }) => {
        if (!number || !originals) throw new Error('Missing marked word')

        const sheet = await source.load(number, signal, false)
        const words = getReferencedWords(sheet)
        const original = words.find(({ ref }) => ref === target)

        if (
          !original ||
          originals.some(
            (answer) =>
              answer.number === number &&
              !words.some(
                (word) => word.ref === answer.ref && word.text === answer.text,
              ),
          )
        )
          throw new Error('Missing marked word')

        // Openings can repeat an answer without a word reference. Keep their printed space.
        const preview: MushafSource = {
          ...source,
          id: `reading-preview:${source.id}`,
          reuse: 'in-flight',
          load: async () => ({
            ...sheet,
            lines: sheet.lines.map((line) =>
              line.type === 'ayah'
                ? line
                : {
                    type: 'ayah',
                    number: line.number,
                    centered: true,
                    tokens: [],
                  },
            ),
          }),
        }

        return {
          source: preview,
          number,
          words,
          original,
          answers: originals,
        }
      },
    },
    client,
  )
}

type DraftPage = NonNullable<ReturnType<typeof useDraftPage>['data']>

export function WordPreview(props: DraftProps & { readonly edit: boolean }) {
  const { data, isError } = useDraftPage(props)
  const [edit, setEdit] = useState(props.edit)

  if (edit && data) return <DraftEditor {...props} data={data} />

  return (
    <Preview
      {...props}
      data={data}
      isError={props.unavailable || isError}
      edit={edit}
      onEdit={() => setEdit(true)}
    />
  )
}

function Preview({
  page,
  marks,
  target,
  question,
  changes,
  otherAnswers,
  data,
  isError,
  edit,
  onEdit,
}: DraftProps & {
  readonly data: DraftPage | undefined
  readonly isError?: boolean
  readonly edit: boolean
  readonly onEdit?: () => void
}) {
  const reading = useContext(PreviewReading)
  const [revealed, setRevealed] = useState(false)
  const context = useRef<HTMLDivElement>(null)

  const title = revealed ? 'Answer' : 'Preview question'
  const position = marks.findIndex(({ ref }) => ref === target)
  const reason = marks[position]?.kind.toLowerCase()
  const word = target.split(':')[2]
  const outstanding = [
    ...otherAnswers,
    ...(data?.answers
      .filter(({ ref }) => ref !== target)
      .map(({ text }) => text) ?? []),
  ]
  const all = getTerms([
    ...outstanding,
    data?.original.text ?? '',
    ...getDraftAnswers(changes),
  ])
  const terms = revealed ? getTerms(outstanding) : all
  const blocked = revealed && exposesAnswer(data?.original.text ?? '', terms)
  const research =
    changes?.capture_details?.comparison ??
    changes?.capture_details?.explanation

  return (
    <>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-book-paper py-2">
        <DialogTitle
          aria-live="polite"
          className="m-0! font-book-slab! text-lg! text-book-ink!"
        >
          {edit ? 'Edit question' : title}
        </DialogTitle>

        <DialogClose asChild>
          <IconButton icon="close" label="Close preview" />
        </DialogClose>
      </header>

      <p className="mt-0 mb-3 border-0 border-b border-solid border-book-rule pb-3 text-sm text-book-muted">
        {data && `Page ${data.number} · `}
        {target} · {editionLabels[page.edition]}
      </p>

      {isError && (
        <p role="alert">
          Couldn’t verify every marked word. Return to your drafts and try
          again.
        </p>
      )}

      {data && (
        <>
          <strong className="text-sm text-book-mark">
            Missing word · {position + 1} of {marks.length}
          </strong>

          <p
            lang={changes ? undefined : 'ar'}
            dir="auto"
            className="my-2 wrap-anywhere font-serif text-2xl leading-loose"
          >
            {coverWords(changes?.question ?? question, terms)}
          </p>

          <div
            ref={context}
            className="book-preview max-h-[clamp(9rem,46vw,16rem)] overflow-y-auto border-0 border-y border-solid border-book-rule [&_[data-active-mask=true]]:ring-book-mark! [&_[data-active-mask=true]]:bg-book-wash! [&_[data-highlighted=true]]:bg-book-wash! [&_[data-highlighted=true]]:shadow-[inset_0_-2px_var(--color-book-mark)]"
          >
            <MushafPage
              number={data.number}
              source={data.source}
              reading={reading}
              onPageReady={() => {
                const box = context.current
                const mask = box?.querySelector('[data-active-mask=true]')

                if (!box || !mask) return

                box.scrollTop +=
                  mask.getBoundingClientRect().top -
                  box.getBoundingClientRect().top +
                  (mask.clientHeight - box.clientHeight) / 2
              }}
              concealedWords={data.words
                .filter(({ ref, text }) => {
                  if (ref === target) return !revealed || blocked

                  return (
                    marks.some((mark) => mark.ref === ref) ||
                    exposesAnswer(text, all)
                  )
                })
                .map(({ ref }) => ref)}
              highlightedWords={[target]}
            />
          </div>

          {!revealed && (
            <div className="mt-3 grid gap-1 text-sm leading-relaxed">
              <strong>Recite the outlined word.</strong>

              <strong className="mt-2">Why this question?</strong>

              <span>
                Word {word} in {getAayahReference(target)} was marked as a{' '}
                {reason}.
              </span>

              <span className="mt-1 text-book-muted">
                Preview leaves your schedule unchanged.
              </span>
            </div>
          )}

          <div aria-live="polite">
            {blocked && <p>This answer would reveal another question.</p>}

            {revealed && !blocked && (
              <div className="mt-3 grid gap-1 wrap-anywhere">
                {changes?.answer && changes.answer !== data.original.text && (
                  <p
                    dir="auto"
                    className="my-1 whitespace-pre-wrap font-serif text-xl"
                  >
                    {coverWords(changes.answer, terms)}
                  </p>
                )}

                <strong>Original word · {target}</strong>

                <span
                  lang="ar"
                  dir="rtl"
                  className="block font-serif text-2xl leading-loose"
                >
                  {data.original.text}
                </span>

                {research && (
                  <ResearchEvidence entry={research.entry} terms={terms} />
                )}

                {changes?.personal_note && (
                  <>
                    <strong>Personal note</strong>

                    <p dir="auto" className="my-1 whitespace-pre-wrap">
                      {coverWords(changes.personal_note, terms)}
                    </p>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            className={`${primaryButton} mt-3 w-full`}
            onClick={() => setRevealed(!revealed)}
          >
            {revealed ? 'Hide answer' : 'Reveal answer'}
          </button>
        </>
      )}

      <div className="flex flex-wrap justify-between">
        <DialogClose className={backButton}>
          {onEdit ? 'Back to drafts' : 'Back to edit'}
        </DialogClose>

        {data && onEdit && (
          <button
            type="button"
            className={`${backButton} min-w-11`}
            onClick={onEdit}
          >
            Edit
          </button>
        )}
      </div>
    </>
  )
}

function DraftEditor(props: DraftProps & { readonly data: DraftPage }) {
  const { page, target, data } = props
  const [question, setQuestion] = useState(props.question)
  const [answer, setAnswer] = useState(
    props.changes?.answer ?? data.original.text,
  )
  const [note, setNote] = useState(props.changes?.personal_note ?? '')
  const [failed, setFailed] = useState(false)
  const edits = { ...props.changes, question, answer, personal_note: note }
  const incomplete = !question.trim() || !answer.trim()
  const errorId = useId()
  const noteId = useId()
  const firstField = useRef<HTMLTextAreaElement>(null)
  const input =
    'mt-1 block w-full box-border rounded-sm border border-solid border-book-rule bg-book-paper p-2 font-serif text-lg leading-relaxed text-book-ink'

  useLayoutEffect(() => {
    firstField.current?.focus()
  }, [])

  return (
    <>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-book-paper py-2">
        <DialogTitle className="m-0! font-book-slab! text-lg! text-book-ink!">
          Edit question
        </DialogTitle>

        <DialogClose asChild>
          <IconButton icon="close" label="Close editor" />
        </DialogClose>
      </header>

      <p className="mt-0 text-sm text-book-muted">
        Page {data.number} · {target} · {editionLabels[page.edition]}
      </p>

      <fieldset
        disabled={props.saving}
        className="m-0 grid min-w-0 gap-3 border-0 border-t border-solid border-book-rule px-0 pt-3 pb-0 text-sm font-semibold"
      >
        <label>
          Question
          <textarea
            ref={firstField}
            aria-invalid={!question.trim()}
            aria-describedby={!question.trim() ? errorId : undefined}
            required
            className={input}
            dir="auto"
            rows={2}
            maxLength={questionLimit}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />
        </label>

        <label>
          Answer
          <textarea
            aria-invalid={!answer.trim()}
            aria-describedby={!answer.trim() ? errorId : undefined}
            required
            className={input}
            dir="auto"
            rows={2}
            maxLength={answerLimit}
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
          />
        </label>

        <label>
          Personal note
          <textarea
            aria-describedby={noteId}
            className={input}
            dir="auto"
            rows={2}
            maxLength={answerLimit}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
      </fieldset>

      <p id={noteId} className="text-sm text-book-muted">
        Your note appears after reveal. The original word stays with the answer.
      </p>

      {incomplete && (
        <p id={errorId} role="alert" className="text-sm text-book-mark">
          Enter a question and an answer.
        </p>
      )}

      <DialogRoot>
        <DialogTrigger
          disabled={incomplete}
          className={`${primaryButton} w-full disabled:cursor-default disabled:bg-book-muted`}
        >
          Preview changes
        </DialogTrigger>

        <DialogContent overlayClassName={draftOverlay} className={draftDialog}>
          <Preview {...props} edit={false} changes={edits} />
        </DialogContent>
      </DialogRoot>

      {failed && <p role="alert">Couldn’t keep this draft. Try again.</p>}

      <div className="flex flex-wrap justify-between">
        <DialogClose disabled={props.saving} className={backButton}>
          Cancel
        </DialogClose>

        <button
          type="button"
          disabled={incomplete || props.saving}
          className={`${backButton} disabled:cursor-default disabled:text-book-muted`}
          onClick={() => {
            setFailed(false)
            void props.onKeep(edits).catch(() => setFailed(true))
          }}
        >
          {props.saving ? 'Keeping…' : 'Keep as draft'}
        </button>
      </div>
    </>
  )
}
