import {
  Button,
  DialogRoot,
  DialogContent,
  DialogClose,
  DialogTitle,
  DialogTrigger,
  IconButton,
} from '@scratch-pages/ui'
import { useEffect, useState, type ReactNode } from 'react'
import { ReadingSheet } from '@prototype/src/features/mushaf/reading-controls'
import {
  MushafPage,
  type MushafPageProps,
  type MushafSource,
} from '@prototype/src/features/mushaf/mushaf-page'
import { createQulSource } from '@prototype/src/features/mushaf/mushaf-pages'
import { defaultQulEdition } from '@prototype/src/features/mushaf/mushaf-source'
import { acquirePage } from '@prototype/src/features/mushaf/mushaf-resources'
import { getQulPassagePage } from '@prototype/src/features/mushaf/qul-passage-page'
import { verifySequence } from '../verify-sequence'
import {
  PageChoices,
  getPageQueue,
  getQuestionCount,
  getPrompt,
  wouldReveal,
  type Queue,
} from './page-choices'
import { focusHeading } from '../focus-heading'
import { SequenceControls } from '../sequence-study'
import { ReferenceButton } from '../reference-button'
import {
  DirectRecall,
  recallPassageClass,
  type SaveRating,
} from './direct-recall'
import {
  getReferencedWords,
  getAayahReference,
} from '@prototype/src/features/study/study-mushaf-location'
import {
  getSavedAnswer,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'
import { ComparisonAnswer, isDisputed } from '../comparison-answer'
import {
  getRecallTargets,
  getExplanationTargets,
  getOccurrenceTargets,
} from './recall-targets'

type Questions = readonly StudyQuestion[] | undefined
export type Rate = (
  questionId: string,
  ...review: Parameters<SaveRating>
) => ReturnType<SaveRating>

export function getProtectedReferences(
  questions: Questions,
  edition: MushafSource['edition'],
  number: number,
) {
  const references = questions?.flatMap((question) => {
    const sequence = question.capture_details?.sequence

    if (sequence)
      return sequence.entry.data.steps.flatMap(({ from, to }) =>
        [from, to].filter(
          (ref) =>
            edition === 'foundation-1441h' ||
            (getQulPassagePage(`${ref}:1`, edition) <= number &&
              getQulPassagePage(`${ref}:999`, edition) >= number),
        ),
      )

    const occurrences = question.capture_details?.occurrences

    if (
      occurrences &&
      question.passages?.some((p) => p.location?.edition === edition)
    )
      return occurrences.hits
        .filter((hit) => hit.page === number)
        .map((hit) => getAayahReference(hit.start))

    const saved = question.capture_details?.explanation

    if (
      !saved ||
      !question.passages?.some(
        (p) => p.location?.edition === edition && p.location.page === number,
      )
    )
      return []

    return [saved.entry.data.ref]
  })

  return [...new Set(references)]
}

function getComparisonReferences(
  questions: Questions,
  edition: MushafSource['edition'],
  number: number,
) {
  return (
    questions?.flatMap((question) => {
      const comparison = question.capture_details?.comparison

      if (!comparison) return []

      const { left, right } = comparison.entry.data

      return [left, right].filter((reference) =>
        question.passages?.some(
          ({ surah, start, location }) =>
            `${surah}:${start}` === reference &&
            location?.edition === edition &&
            location.page === number,
        ),
      )
    }) ?? []
  )
}

export function isEligibleForRecall(question: StudyQuestion) {
  const saved = getSavedAnswer(question)

  if (!saved) return Boolean(question.answer?.trim())

  return (
    saved.entry.answer === question.answer &&
    !saved.entry.details.some(isDisputed) &&
    !question.capture_details?.unlinked_references?.length
  )
}

export async function verifyPage(
  questions: Questions,
  source: MushafSource,
  number: number,
  reload: boolean,
  signal: AbortSignal,
  additionalReferences: readonly string[] = getComparisonReferences(
    questions,
    source.edition,
    number,
  ),
) {
  const references = new Set([
    ...getProtectedReferences(questions, source.edition, number),
    ...additionalReferences,
  ])
  const lease = acquirePage(number, source, reload)

  try {
    const page = await lease.ready

    if (!page) throw new Error('Missing page')

    const printed = getReferencedWords(page)
    const visible = new Set(printed.map((word) => getAayahReference(word.ref)))
    const sequences = new Map(
      await Promise.all(
        (questions ?? []).flatMap((question) => {
          const entry = question.capture_details?.sequence?.entry

          if (
            !entry?.data.steps.some(
              ({ from, to }) => visible.has(from) || visible.has(to),
            )
          )
            return []

          return [
            verifySequence(entry, source.edition, signal, page).then(
              ({ steps }) => [question.id, steps] as const,
            ),
          ]
        }),
      ),
    )

    const pageReferences = [...visible].filter((ref) => references.has(ref))

    if (
      source.edition !== 'foundation-1441h' &&
      pageReferences.length !== references.size
    )
      throw new Error('Missing linked aayah')

    const groups = await Promise.all(
      pageReferences.map(async (reference) => {
        const words = printed
          .filter(({ ref }) => getAayahReference(ref) === reference)
          .map((word) => ({ ...word, page: number }))
        const items =
          questions?.flatMap((question) => {
            const saved = getSavedAnswer(question)
            if (!saved) return []

            const data = saved.entry.data
            if ('steps' in data)
              return data.steps.some(
                (step) => step.to === reference || step.from === reference,
              )
                ? [{ question, saved }]
                : []

            if ('matches' in data)
              return data.matches.some((match) => match.ref === reference)
                ? [{ question, saved }]
                : []

            const refs = 'ref' in data ? [data.ref] : [data.left, data.right]

            if (!refs.includes(reference)) return []

            return [{ question, saved }]
          }) ?? []

        const prompts = await Promise.all(
          items.map(async ({ question, saved }) => {
            const eligible = isEligibleForRecall(question)

            if ('hits' in saved)
              return {
                question,
                saved,
                eligible,
                ...getOccurrenceTargets(saved, words, reference),
              }

            if ('matches' in saved) {
              const { refs, prompt } = await getRecallTargets(
                saved,
                question.passages,
                source,
              )

              const side =
                saved.entry.data.left === reference ? 'left' : 'right'
              const first = saved.matches.find((pair) => pair[side])?.[side]
              const phrase = words.slice(
                words.findIndex((word) => word.ref === first?.start),
                words.findIndex((word) => word.ref === first?.end) + 1,
              )

              return {
                question,
                saved,
                eligible,
                prompt,
                refs: refs.filter(
                  (ref) => getAayahReference(ref) === reference,
                ),
                phrase: phrase.map((word) => word.ref),
              }
            }

            if (!('spans' in saved)) {
              const steps = sequences.get(question.id)

              if (!steps) throw new Error('Unresolved sequence')

              const refs = steps.flatMap((step) => step.refs)

              return { question, saved, eligible, steps, refs, phrase: refs }
            }

            return {
              question,
              saved,
              eligible,
              ...getExplanationTargets(saved, words),
            }
          }),
        )

        return { reference, prompts, words }
      }),
    )

    return { groups, printed }
  } finally {
    lease.release()
  }
}

export type Groups = Awaited<ReturnType<typeof verifyPage>>['groups']
type CoveredWords = NonNullable<MushafPageProps['concealedWords']>

function getCoveredWords(groups: Groups) {
  return groups.flatMap((group) =>
    group.prompts.flatMap((prompt) => prompt.refs),
  )
}

export function ProtectedPage({
  questions,
  onRate,
  renderNotes,
  renderPage = (props, cues) => (
    <>
      <MushafPage {...props} />

      {cues}
    </>
  ),
  ...page
}: MushafPageProps & {
  readonly renderPage?: (page: MushafPageProps, cues?: ReactNode) => ReactNode
  readonly renderNotes?: (covered: CoveredWords | null) => ReactNode
  readonly questions: Questions
  readonly onRate: Rate
}) {
  const { number, source } = page
  const edition = source?.edition ?? defaultQulEdition
  const protectedRefs = getProtectedReferences(questions, edition, number)
  const needed =
    protectedRefs.length > 0 ||
    getComparisonReferences(questions, edition, number).length > 0
  const [trigger, setTrigger] = useState<HTMLButtonElement>()
  const [result, setResult] = useState<{
    number: number
    edition: MushafSource['edition']
    questions: Questions
    groups: Groups | null
  }>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!needed) return

    const controller = new AbortController()

    void verifyPage(
      questions,
      source ?? createQulSource(),
      number,
      attempt > 0,
      controller.signal,
    )
      .then(({ groups }) => {
        if (!controller.signal.aborted)
          setResult({ questions, groups, number, edition })
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult({ questions, groups: null, number, edition })
      })

    return () => controller.abort()
  }, [questions, source, number, needed, attempt, edition])

  function renderWithNotes(
    content: ReactNode,
    covered: CoveredWords | null,
    dialog?: ReactNode,
  ) {
    return (
      <>
        {content}

        {renderNotes?.(covered)}

        {dialog}
      </>
    )
  }

  if (!needed)
    return renderWithNotes(renderPage(page), page.concealedWords ?? [])

  const groups =
    result?.number === number &&
    result.edition === edition &&
    result.questions === questions
      ? result.groups
      : undefined

  if (!groups && !protectedRefs.length)
    return renderWithNotes(
      renderPage(
        page,
        groups === null ? (
          <p role="alert">
            Could not verify page practice. Check the saved comparisons.
          </p>
        ) : (
          <p role="status">Checking page questions…</p>
        ),
      ),
      page.concealedWords ?? [],
    )

  if (groups === null)
    return renderWithNotes(
      <div role="alert">
        Could not verify the protected words.{' '}
        <Button
          onClick={() => {
            setResult(undefined)
            setAttempt(attempt + 1)
          }}
        >
          Retry verification
        </Button>
      </div>,
      null,
    )

  if (!groups)
    return renderWithNotes(
      <p role="status">Checking the protected words…</p>,
      null,
    )

  const direct = groups.filter((group) =>
    protectedRefs.includes(group.reference),
  )
  const covered = getCoveredWords(direct)
  const queue = getPageQueue(groups)
  const content = renderPage(
    {
      ...page,
      concealedWords: covered,
      getMarkerAction: (ayah) => {
        const count = groups
          .find((group) => group.reference === ayah)
          ?.prompts.filter((prompt) => prompt.eligible).length

        if (!count) return

        return {
          label: `Aayah ${ayah} · ${getQuestionCount(count)}`,
          onSelect: setTrigger,
        }
      },
    },
    (direct.length > 0 || queue.length > 0) && (
      <div className="flex flex-wrap items-center gap-x-2 text-sm">
        {queue.length > 0 && (
          <ReferenceButton
            aria-haspopup="dialog"
            onClick={(event) => setTrigger(event.currentTarget)}
          >
            {getQuestionCount(queue.length)} on page {number}
          </ReferenceButton>
        )}

        {direct.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="text-ui-muted">Recall</span>

            {direct.map(({ reference, prompts }) => (
              <DialogRoot key={reference}>
                <DialogTrigger asChild>
                  <ReferenceButton
                    aria-label={`Recall ${reference}`}
                    ref={(element) => {
                      const target = page.highlightedWords?.find(
                        (word) =>
                          getAayahReference(word) === reference &&
                          covered.includes(word),
                      )

                      if (target) page.onWordElement?.(target, element)
                    }}
                  >
                    <bdi>{reference}</bdi>
                  </ReferenceButton>
                </DialogTrigger>

                <DialogContent className="grid h-dvh! max-h-dvh! w-full! max-w-5xl grid-rows-[minmax(0,1fr)_auto] overflow-hidden! rounded-none! border-0! **:box-border lg:grid-cols-[36rem_1fr] lg:grid-rows-1">
                  <Practice
                    reading={page.reading}
                    reference={reference}
                    prompts={prompts}
                    groups={groups}
                    number={number}
                    source={source}
                    onRate={onRate}
                  />
                </DialogContent>
              </DialogRoot>
            ))}
          </div>
        )}
      </div>
    ),
  )

  return renderWithNotes(
    content,
    covered,
    trigger && (
      <DialogRoot
        defaultOpen
        onOpenChange={(open) => {
          if (!open) setTrigger(undefined)
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            trigger.focus({ preventScroll: true })
          }}
          className="grid max-h-dvh! w-full! max-w-5xl grid-rows-[minmax(0,1fr)_auto] overflow-hidden! **:box-border lg:grid-cols-[36rem_1fr] lg:grid-rows-1"
        >
          <PageRun
            groups={groups}
            number={number}
            source={source}
            reading={page.reading}
            onRate={onRate}
            queue={queue}
          />
        </DialogContent>
      </DialogRoot>
    ),
  )
}

type PracticeProps = Pick<MushafPageProps, 'number' | 'source' | 'reading'> & {
  readonly groups: Groups
  readonly onRate: Rate
}

function PageRun({
  queue,
  ...props
}: PracticeProps & {
  readonly queue: Queue
}) {
  const [scope, start] = useState<Queue>()
  const [position, setPosition] = useState(0)
  const [skipped, setSkipped] = useState(0)
  const { groups, number, onRate } = props

  if (!scope)
    return (
      <PageChoices
        groups={groups}
        number={number}
        queue={queue}
        start={start}
      />
    )

  const current = scope[position]

  if (!current)
    return (
      <>
        <div className="mx-auto w-full max-w-xl overflow-y-auto px-4">
          <MushafPage
            reading={props.reading}
            source={props.source}
            number={number}
            concealedWords={getCoveredWords(groups)}
          />
        </div>

        <div className="grid content-start justify-items-center gap-3 border-t border-ui-border p-4 lg:border-s lg:border-t-0">
          <DialogTitle tabIndex={-1} ref={focusHeading} className="m-0 text-xl">
            {position - skipped} of {scope.length} recalled
          </DialogTitle>

          <DialogClose asChild>
            <Button>Return to page {number}</Button>
          </DialogClose>
        </div>
      </>
    )

  return (
    <Practice
      {...props}
      key={current.prompt.question.id}
      reference={current.reference}
      prompts={[current.prompt]}
      progress={{
        position: position + 1,
        total: scope.length,
        skip: () => {
          setSkipped(skipped + 1)
          setPosition(position + 1)
        },
      }}
      onRate={(...args) => {
        const result = onRate(...args)

        setPosition(position + 1)

        return result
      }}
    />
  )
}

function Practice({
  progress,
  reading,
  reference,
  prompts,
  groups,
  number,
  source,
  onRate,
}: Pick<Groups[number], 'reference' | 'prompts'> &
  PracticeProps & {
    readonly progress?: {
      readonly position: number
      readonly total: number
      readonly skip: () => void
    }
  }) {
  const choices = prompts.filter((prompt) => prompt.eligible)
  const [selected, select] = useState(choices[0])
  const [both, setBoth] = useState(false)
  const [mode, setMode] = useState<
    'covered' | 'reading' | 'study' | 'revealed'
  >('covered')
  const revealed = mode === 'revealed'
  const [session] = useState(() => crypto.randomUUID())
  const [failed, setFailed] = useState(false)
  const [index, setIndex] = useState(0)

  if (!selected)
    return (
      <div className="p-4">
        <DialogTitle>Check the saved answers before recall.</DialogTitle>

        <DialogClose asChild>
          <Button>Return to reading</Button>
        </DialogClose>
      </div>
    )

  const steps = 'steps' in selected ? selected.steps : undefined
  const step = steps?.[index]
  const active = step?.refs ?? selected.refs
  const concealed = groups.flatMap((group) =>
    group.prompts.flatMap((prompt) => {
      if (prompt.question.id !== selected.question.id || mode === 'covered')
        return prompt.refs

      if (step) return prompt.refs.filter((ref) => !active.includes(ref))

      if (mode === 'reading')
        return prompt.refs.filter((ref) => !prompt.phrase.includes(ref))

      return []
    }),
  )
  const positions = [
    ...new Set(active.map((ref) => Number(ref.split(':')[2]))),
  ].sort((a, b) => a - b)
  const consecutive =
    positions.length > 1 &&
    positions.every((position, index) => position - index === positions[0])
  const range = consecutive
    ? `${positions[0]}–${positions.at(-1)}`
    : positions.join(', ')
  const targets = groups.flatMap((group) => group.prompts)
  const pending = targets.filter(
    (prompt) => prompt.question.id !== selected.question.id,
  )

  const answer = step?.opening.text ?? selected.saved.entry.recall.reveal
  const blocked = wouldReveal(answer, groups, pending)
  const skip = progress && revealed && blocked && (
    <Button variant="outline" onClick={progress.skip}>
      Skip question
    </Button>
  )
  const ordered = Boolean(steps || 'hits' in selected.saved)
  const questionId = selected.question.id

  const passage = (
    <div
      className={`mx-auto w-full max-w-xl overflow-y-auto px-4 ${ordered ? '' : recallPassageClass}`}
    >
      <MushafPage
        reading={reading}
        source={source}
        number={number}
        concealedWords={concealed}
        highlightedWords={active}
      />
    </div>
  )

  const navigation = (
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      {ordered ? (
        <DialogTitle className="m-0 text-base font-semibold">
          <span className="sr-only">Recall</span> {step?.to ?? reference}
        </DialogTitle>
      ) : (
        <bdi className="font-semibold">{reference}</bdi>
      )}

      <span className="text-sm" aria-live="polite">
        Active {positions.length === 1 ? 'word' : 'words'} {range}
      </span>

      <div className="flex">
        {reading && <ReadingSheet controls={reading} page={number} />}

        <DialogClose asChild>
          <IconButton icon="close" label="Close practice" />
        </DialogClose>
      </div>
    </div>
  )

  const canPractiseBoth =
    choices.length === 2 &&
    choices.every(
      (choice) =>
        ('spans' in choice.saved || 'matches' in choice.saved) &&
        !wouldReveal(
          choice.saved.entry.recall.reveal,
          groups,
          targets.filter((target) => target !== choice),
        ),
    )
  const switcher = choices.length > 1 && !both && (
    <div className="flex flex-1 flex-wrap gap-2">
      {choices.map((choice, index) => {
        const prompt = getPrompt(choice, groups)

        return (
          <Button
            key={choice.question.id}
            size="compact"
            variant="ghost"
            aria-label={`Question ${index + 1} · ${prompt}`}
            title={prompt}
            aria-pressed={selected === choice}
            onClick={() => {
              select(choice)
              setIndex(0)
              setMode('covered')
              setFailed(false)
            }}
          >
            {index + 1}
          </Button>
        )
      })}

      {canPractiseBoth && (
        <Button
          size="compact"
          variant="ghost"
          className="ms-auto text-ui-primary!"
          onClick={() => {
            select(choices[0])
            setMode('covered')
            setBoth(true)
          }}
        >
          Practise both
        </Button>
      )}
    </div>
  )

  const readingActions = (
    <div className="flex flex-wrap gap-2 border-t border-ui-border pt-1.5">
      <Button
        variant="ghost"
        icon="read"
        size="compact"
        onClick={() => setMode(mode === 'reading' ? 'covered' : 'reading')}
      >
        {mode === 'reading' ? 'Cover phrase' : 'Read phrase'}
      </Button>

      <Button
        variant="ghost"
        icon="library"
        size="compact"
        onClick={() => setMode(mode === 'study' ? 'covered' : 'study')}
      >
        {mode === 'study' ? 'Close study' : 'Study'}
      </Button>
    </div>
  )
  const study =
    mode === 'study' &&
    (wouldReveal(
      JSON.stringify([
        selected.saved,
        selected.question.answer,
        selected.question.answer_support,
      ]),
      groups,
      pending,
    ) ? (
      <p role="status">
        Study details would reveal another question. Open the full answer in
        Library.
      </p>
    ) : (
      <>
        <p dir="auto">{selected.question.answer}</p>

        <ComparisonAnswer
          comparison={selected.saved}
          initialReference={reference}
          support={selected.question.answer_support}
        />
      </>
    ))

  if (!ordered) {
    const position = choices.indexOf(selected) + 1
    const next = both && choices[position]

    function nextQuestion() {
      if (!next) return

      select(next)
      setMode('covered')
    }

    return (
      <>
        {passage}

        <DirectRecall
          key={JSON.stringify([questionId, both])}
          prompt={getPrompt(selected, groups)}
          onRetry={progress ? () => setMode('covered') : undefined}
          position={progress?.position ?? position}
          total={progress?.total ?? choices.length}
          page={number}
          answer={blocked ? undefined : answer}
          revealed={revealed}
          onReveal={() => setMode('revealed')}
          onRate={(id, rating) => onRate(questionId, id, rating)}
          onNext={next ? nextQuestion : undefined}
          navigation={navigation}
          switcher={switcher}
        >
          {!blocked && mode !== 'covered' && readingActions}

          {skip}

          {study}
        </DirectRecall>
      </>
    )
  }

  return (
    <>
      {passage}

      <div className="max-h-[48dvh] min-w-0 space-y-2 overflow-y-auto border-t border-ui-border px-3 pb-3 wrap-anywhere lg:max-h-none lg:border-s lg:border-t-0 lg:p-4">
        {navigation}

        {switcher}

        {progress && (
          <span aria-live="polite">
            {progress.position} of {progress.total}
          </span>
        )}

        {!steps && <p dir="auto">{getPrompt(selected, groups)}</p>}

        {revealed && blocked && (
          <p role="status">
            This answer would reveal another question. Shared words stay
            covered.
          </p>
        )}

        {skip}

        {steps && (
          <SequenceControls
            steps={steps}
            index={index}
            revealed={revealed}
            blocked={blocked}
            cueBlocked={Boolean(
              step && wouldReveal(step.ending.text, groups, pending),
            )}
            onChange={(position, show) => {
              setIndex(position)
              setMode(show ? 'revealed' : 'covered')
              setFailed(false)
            }}
          />
        )}

        {!steps && revealed && !blocked && (
          <p dir="auto" aria-live="polite" className="m-0 text-xl">
            {answer}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {!steps && (
            <Button
              size="compact"
              variant={revealed ? 'soft' : 'primary'}
              className={revealed ? 'flex-1' : ''}
              icon={revealed ? 'reset' : undefined}
              onClick={() => {
                setMode(revealed ? 'covered' : 'revealed')
                setFailed(false)
              }}
            >
              {revealed ? 'Try again' : 'Reveal answer'}
            </Button>
          )}

          {!steps && !revealed && readingActions}

          {revealed && !blocked && (!steps || index === steps.length - 1) && (
            <DialogClose asChild>
              <Button
                variant="soft"
                className="flex-1"
                icon="check"
                onClick={(event) => {
                  if (progress) event.preventDefault()

                  try {
                    onRate(selected.question.id, session, 'recalled')
                  } catch {
                    event.preventDefault()
                    setFailed(true)
                  }
                }}
              >
                Recalled
              </Button>
            </DialogClose>
          )}
        </div>

        {failed && (
          <p role="alert">
            Could not save your rating. Select Recalled to retry.
          </p>
        )}

        {study}
      </div>
    </>
  )
}
