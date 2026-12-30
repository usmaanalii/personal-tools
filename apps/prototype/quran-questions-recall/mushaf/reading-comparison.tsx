import {
  Button,
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  IconButton,
} from '@scratch-pages/ui'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ReadingSheet,
  type ReadingControls,
} from '@prototype/src/features/mushaf/reading-controls'
import {
  getAayahReference,
  getReferencedWords,
  locateAayahPage,
} from '@prototype/src/features/study/study-mushaf-location'
import { createEditionSource } from '@prototype/src/features/mushaf/edition-source'
import {
  defaultQulEdition,
  type MushafPageAssets,
} from '@prototype/src/features/mushaf/mushaf-source'
import { getQulPassagePage } from '@prototype/src/features/mushaf/qul-passage-page'
import { getMatchingWords } from '../study-comparison-text'
import { ReferenceButton } from '../reference-button'
import { ComparisonAnswer, isDisputed } from '../comparison-answer'
import { getRecallTargets } from './recall-targets'
import {
  MushafPage,
  type MushafSource,
} from '@prototype/src/features/mushaf/mushaf-page'
import type { SavedComparison } from '@prototype/src/features/study/qaf-comparison'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'

function getMatch(comparison: SavedComparison, reference: string) {
  const side = reference === comparison.entry.data.left ? 'left' : 'right'

  return comparison.matches.find((pair) => pair[side])?.[side]
}

function getExcerptWords(text: string | undefined) {
  return text?.split(' ').map((word, ref) => ({ text: word, ref })) ?? []
}

export function Excerpts({
  pair,
  data,
}: {
  readonly pair: SavedComparison['matches'][number]
  readonly data: SavedComparison['entry']['data']
}) {
  const left = getExcerptWords(pair.left?.text)
  const right = getExcerptWords(pair.right?.text)
  const matches = getMatchingWords(left, right)

  return (
    <div
      dir="rtl"
      className="divide-y divide-ui-border border-y border-ui-border"
    >
      {[left, right].map((words, index) => {
        const reference = index === 0 ? data.left : data.right
        const unchanged = new Set(matches.map((match) => match[index]))

        return (
          <fieldset
            key={reference}
            aria-label={reference}
            className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-3 border-0 px-0 py-1"
          >
            <bdi dir="ltr" className="text-sm font-semibold">
              {reference}
            </bdi>

            {!words.length && <p dir="ltr">Absent</p>}

            <p lang="ar" className="m-0 text-xl leading-loose">
              {words.map(({ text, ref }) => (
                <span key={ref}>
                  {unchanged.has(ref) ? (
                    <span>{text}</span>
                  ) : (
                    <mark className="bg-transparent text-ui-primary underline decoration-2 underline-offset-8">
                      {text}
                    </mark>
                  )}{' '}
                </span>
              ))}
            </p>
          </fieldset>
        )
      })}
    </div>
  )
}

export function ReadingComparison(props: {
  readonly reading?: ReadingControls
  readonly questions?: readonly StudyQuestion[]
  readonly comparison: SavedComparison
  readonly onRecalled: (sessionId: string) => void
  readonly question: Pick<
    StudyQuestion,
    'question' | 'answer' | 'passages' | 'answer_support' | 'capture_details'
  >
  readonly origins: readonly string[]
  readonly page: number
  readonly source: MushafSource | undefined
}) {
  const { entry } = props.comparison
  const unresolved = props.question.capture_details?.unlinked_references?.some(
    ({ reference }) =>
      reference === entry.data.left || reference === entry.data.right,
  )
  const canRecall =
    !unresolved &&
    props.question.answer === entry.answer &&
    !entry.details.some(isDisputed)

  const [origin] = props.origins

  if (!origin) return null

  function actions(action: DialogProps['action']) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 text-sm">
        <span className="text-ui-muted">{action}</span>

        {props.origins.map((reference) => (
          <ComparisonDialog
            key={reference}
            {...props}
            origin={reference}
            action={action}
          />
        ))}
      </div>
    )
  }

  if (props.origins.length > 1)
    return (
      <>
        {actions('Compare')}

        {canRecall && actions('Recall')}
      </>
    )

  return (
    <div className="flex flex-wrap items-center gap-x-2 text-sm">
      <bdi dir="ltr" className="text-ui-muted">
        {origin}
      </bdi>

      <ComparisonDialog {...props} origin={origin} action="Compare" />

      {canRecall && (
        <ComparisonDialog {...props} origin={origin} action="Recall" />
      )}
    </div>
  )
}

type DialogProps = Parameters<typeof ReadingComparison>[0] & {
  readonly origin: string
  readonly action: 'Compare' | 'Recall'
}

function ComparisonDialog(props: DialogProps) {
  const activePassage = useRef<HTMLButtonElement>(null)

  return (
    <DialogRoot>
      <DialogTrigger asChild>
        <ReferenceButton aria-label={`${props.action} ${props.origin}`}>
          {props.origins.length > 1 ? <bdi>{props.origin}</bdi> : props.action}
        </ReferenceButton>
      </DialogTrigger>

      <DialogContent
        className="grid h-dvh! max-h-dvh! w-full! max-w-5xl grid-rows-[minmax(0,1fr)_auto] overflow-hidden! rounded-none! border-0! **:box-border lg:grid-cols-[36rem_1fr] lg:grid-rows-1"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          activePassage.current?.focus()
        }}
      >
        <ComparisonPanel {...props} activePassage={activePassage} />
      </DialogContent>
    </DialogRoot>
  )
}

function ComparisonPanel({
  reading,
  onRecalled,
  action,
  activePassage,
  comparison,
  question,
  questions,
  origin,
  page,
  source,
}: DialogProps & {
  readonly activePassage: React.Ref<HTMLButtonElement>
}) {
  const [{ selected, number }, setLocation] = useState({
    selected: origin,
    number: page,
  })
  const [failed, setFailed] = useState<string>()
  const request = useRef<AbortController>(null)
  const [printed, setPrinted] = useState<MushafPageAssets>()
  const sheet = useRef<HTMLDivElement>(null)
  const { left, right } = comparison.entry.data
  const match = getMatch(comparison, selected)
  const recalling = action === 'Recall'
  const [revealed, setRevealed] = useState(false)
  const [sessionId] = useState(() => crypto.randomUUID())
  const [saveFailed, setSaveFailed] = useState(false)
  const [targets, setTargets] = useState<Awaited<
    ReturnType<typeof getRecallTargets>
  > | null>()

  useEffect(() => {
    if (!recalling) return

    const controller = new AbortController()

    void getRecallTargets(
      comparison,
      question.passages,
      source ?? createEditionSource(defaultQulEdition),
      questions,
    )
      .then((refs) => {
        if (!controller.signal.aborted) setTargets(refs)
      })
      .catch(() => {
        if (!controller.signal.aborted) setTargets(null)
      })

    return () => controller.abort()
  }, [recalling, comparison, question.passages, questions, source])

  useEffect(() => () => request.current?.abort(), [])

  async function selectPassage(reference: string) {
    request.current?.abort()
    setFailed(undefined)

    if (reference === origin) {
      setLocation({ selected: origin, number: page })
      return
    }

    const target = getMatch(comparison, reference)
    const edition = source?.edition ?? defaultQulEdition
    const saved = question.passages?.find(
      ({ surah, start }) => `${surah}:${start}` === reference,
    )

    if (target && saved?.location?.edition === edition) {
      setLocation({ selected: reference, number: target.page })
      return
    }

    const controller = new AbortController()
    request.current = controller

    try {
      const location = await locateAayahPage(
        createEditionSource(edition),
        target?.page ?? getQulPassagePage(`${reference}:1`),
        reference,
        controller.signal,
        target?.start,
      )
      controller.signal.throwIfAborted()
      setLocation({ selected: reference, number: location })
    } catch {
      if (!controller.signal.aborted) setFailed(reference)
    }
  }

  const words = printed?.number === number ? getReferencedWords(printed) : []
  const passage = words.filter(({ ref }) => getAayahReference(ref) === selected)
  const start = passage.findIndex(({ ref }) => ref === match?.start)
  const end = passage.findIndex(({ ref }) => ref === match?.end)
  const excerpt =
    start >= 0 && end >= start ? passage.slice(start, end + 1) : []
  const verified = excerpt.map(({ text }) => text).join(' ') === match?.text
  const highlighted = verified ? excerpt : passage
  const firstWord = highlighted[0]?.ref

  useLayoutEffect(() => {
    if (!firstWord) return

    sheet.current
      ?.querySelector('[data-highlighted=true], [data-concealed=true]')
      ?.scrollIntoView({ block: 'center' })
  }, [firstWord])

  return (
    <>
      <div ref={sheet} className="mx-auto w-full max-w-xl overflow-y-auto px-4">
        {(!recalling || targets) && (
          <MushafPage
            reading={reading}
            source={source}
            number={number}
            onPageReady={setPrinted}
            concealedWords={targets?.refs
              .filter((ref) => !revealed || getAayahReference(ref) !== selected)
              .concat(targets.pending)}
            highlightedWords={
              targets?.refs ?? highlighted.map(({ ref }) => ref)
            }
          />
        )}
      </div>

      <div className="flex max-h-[48dvh] min-w-0 flex-col border-t border-ui-border lg:max-h-none lg:border-s lg:border-t-0">
        <div className="flex items-center justify-between gap-2 px-4 py-2">
          <div dir="rtl" className="flex gap-2">
            {[left, right].map((reference) => (
              <Button
                key={reference}
                ref={selected === reference ? activePassage : undefined}
                variant="ghost"
                size="compact"
                aria-pressed={selected === reference}
                onClick={() => void selectPassage(reference)}
              >
                <bdi dir="ltr">{reference}</bdi>
              </Button>
            ))}
          </div>

          <div className="flex">
            {reading && <ReadingSheet controls={reading} page={number} />}

            <DialogClose asChild>
              <IconButton icon="close" label="Close comparison" />
            </DialogClose>
          </div>
        </div>

        <div className="space-y-2 overflow-y-auto px-4 pb-4 wrap-anywhere">
          {failed && (
            <p role="alert">
              Could not locate {failed}. Select it again to retry.
            </p>
          )}

          {recalling && !targets && (
            <>
              <DialogTitle>Check passages</DialogTitle>

              {targets === null ? (
                <p role="alert">
                  Could not verify both passages. Close and check the
                  comparison.
                </p>
              ) : (
                <p role="status">Checking both passages…</p>
              )}
            </>
          )}

          {targets && (
            <>
              <DialogTitle
                dir="auto"
                aria-live="polite"
                className="m-0 text-xl font-semibold"
              >
                {revealed && !targets.blocked
                  ? comparison.entry.recall.reveal
                  : comparison.entry.recall.prompt}
              </DialogTitle>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant={revealed ? 'outline' : 'primary'}
                  onClick={() => {
                    setSaveFailed(false)
                    setRevealed(!revealed)
                  }}
                >
                  {revealed ? 'Try again' : 'Reveal answer'}
                </Button>

                {revealed && targets.blocked && (
                  <p role="status">
                    This answer would reveal another question. Shared words stay
                    covered.
                  </p>
                )}

                {revealed && !targets.blocked && (
                  <DialogClose asChild>
                    <Button
                      onClick={(event) => {
                        try {
                          onRecalled(sessionId)
                        } catch {
                          event.preventDefault()
                          setSaveFailed(true)
                        }
                      }}
                    >
                      Recalled
                    </Button>
                  </DialogClose>
                )}
              </div>

              {saveFailed && (
                <p role="alert">
                  Could not save your rating. Select Recalled to retry.
                </p>
              )}
            </>
          )}

          {!recalling && (
            <>
              <DialogTitle dir="auto" className="m-0 text-xl font-semibold">
                {question.question}
              </DialogTitle>

              <p dir="auto" className="m-0 leading-relaxed">
                {question.answer}
              </p>

              <ComparisonAnswer
                comparison={comparison}
                support={question.answer_support}
                reader={{
                  answer: question.answer,
                  renderExcerpts: (pair) => (
                    <Excerpts pair={pair} data={comparison.entry.data} />
                  ),
                }}
              />
            </>
          )}
        </div>
      </div>
    </>
  )
}
