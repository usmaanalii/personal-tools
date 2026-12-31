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
import { SequenceControls } from '../sequence-study'
import { ReferenceButton } from '../reference-button'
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
  exposesAnswer,
  exposesOccurrence,
} from './recall-targets'

type Questions = readonly StudyQuestion[] | undefined
export type Rate = (questionId: string, sessionId: string) => void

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

async function verifyPage(
  questions: Questions,
  source: MushafSource,
  number: number,
  reload: boolean,
  signal: AbortSignal,
) {
  const references = getProtectedReferences(questions, source.edition, number)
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

    const pageReferences = references.filter(
      (ref) => source.edition !== 'foundation-1441h' || visible.has(ref),
    )

    return await Promise.all(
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
            const { entry } = saved
            const eligible =
              entry.answer === question.answer &&
              !entry.details.some(isDisputed) &&
              !question.capture_details?.unlinked_references?.length

            if ('hits' in saved)
              return {
                question,
                saved,
                eligible,
                ...getOccurrenceTargets(saved, words, reference),
              }

            if ('matches' in saved) {
              const { refs } = await getRecallTargets(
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
  } finally {
    lease.release()
  }
}

type Groups = Awaited<ReturnType<typeof verifyPage>>
type CoveredWords = NonNullable<MushafPageProps['concealedWords']>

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
  const needed =
    getProtectedReferences(
      questions,
      source?.edition ?? defaultQulEdition,
      number,
    ).length > 0
  const [result, setResult] = useState<{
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
      .then((groups) => {
        if (!controller.signal.aborted) setResult({ questions, groups })
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ questions, groups: null })
      })

    return () => controller.abort()
  }, [questions, source, number, needed, attempt])

  function renderWithNotes(content: ReactNode, covered: CoveredWords | null) {
    return (
      <>
        {content}

        {renderNotes?.(covered)}
      </>
    )
  }

  if (!needed)
    return renderWithNotes(renderPage(page), page.concealedWords ?? [])

  const groups = result?.questions === questions ? result?.groups : undefined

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

  const covered = groups.flatMap((group) =>
    group.prompts.flatMap((prompt) => prompt.refs),
  )

  const content = renderPage(
    { ...page, concealedWords: covered },
    groups.length > 0 && (
      <div className="flex flex-wrap items-center gap-x-2 text-sm">
        <span className="text-ui-muted">Recall</span>

        {groups.map(({ reference, prompts }) => (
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
    ),
  )

  return renderWithNotes(content, covered)
}

function Practice({
  reading,
  reference,
  prompts,
  groups,
  number,
  source,
  onRate,
}: Pick<Groups[number], 'reference' | 'prompts'> &
  Pick<MushafPageProps, 'number' | 'source' | 'reading'> & {
    readonly groups: Groups
    readonly onRate: Rate
  }) {
  const choices = prompts.filter((prompt) => prompt.eligible)
  const [selected, select] = useState(choices[0])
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
  const words = groups.flatMap((group) => group.words)

  function wouldReveal(text: string, protectedPrompts: typeof targets) {
    return exposesAnswer(
      text,
      words.filter((word) =>
        protectedPrompts.some((prompt) => prompt.refs.includes(word.ref)),
      ),
      protectedPrompts.map((prompt) => prompt.saved.entry.recall.reveal),
    )
  }

  const answer = step?.opening.text ?? selected.saved.entry.recall.reveal
  const blocked = wouldReveal(answer, pending)

  return (
    <>
      <div className="mx-auto w-full max-w-xl overflow-y-auto px-4">
        <MushafPage
          reading={reading}
          source={source}
          number={number}
          concealedWords={concealed}
          highlightedWords={active}
        />
      </div>

      <div className="max-h-[48dvh] min-w-0 space-y-2 overflow-y-auto border-t border-ui-border px-3 pb-3 wrap-anywhere lg:max-h-none lg:border-s lg:border-t-0 lg:p-4">
        <div className="flex items-center justify-between">
          <DialogTitle className="m-0 text-base font-semibold">
            <span className="sr-only">Recall</span> {step?.to ?? reference}
          </DialogTitle>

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

        {(!steps || choices.length > 1) &&
          choices.map((choice, index) => (
            <Button
              key={choice.question.id}
              className="w-full justify-start! text-start aria-pressed:border-ui-primary aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-ui-primary"
              size="compact"
              icon={selected === choice ? 'check' : undefined}
              variant="outline"
              aria-pressed={selected === choice}
              onClick={() => {
                select(choice)
                setIndex(0)
                setMode('covered')
                setFailed(false)
              }}
            >
              <bdi dir="auto">
                {'steps' in choice ||
                ('hits' in choice.saved && exposesOccurrence(choice.saved)) ||
                wouldReveal(choice.saved.entry.recall.prompt, targets)
                  ? `Question ${index + 1} · Prompt hidden`
                  : choice.saved.entry.recall.prompt}
              </bdi>
            </Button>
          ))}

        {revealed && blocked && (
          <p role="status">
            This answer would reveal another question. Shared words stay
            covered.
          </p>
        )}

        {steps && (
          <SequenceControls
            steps={steps}
            index={index}
            revealed={revealed}
            blocked={blocked}
            cueBlocked={Boolean(step && wouldReveal(step.ending.text, pending))}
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
              onClick={() => {
                setMode(revealed ? 'covered' : 'revealed')
                setFailed(false)
              }}
            >
              {revealed ? 'Try again' : 'Reveal answer'}
            </Button>
          )}

          {!steps && !revealed && (
            <Button
              variant="outline"
              size="compact"
              onClick={() =>
                setMode(mode === 'reading' ? 'covered' : 'reading')
              }
            >
              {mode === 'reading' ? 'Cover phrase' : 'Read phrase'}
            </Button>
          )}

          {!steps && !revealed && (
            <Button
              variant="ghost"
              size="compact"
              onClick={() => setMode(mode === 'study' ? 'covered' : 'study')}
            >
              {mode === 'study' ? 'Close study' : 'Study'}
            </Button>
          )}

          {revealed && !blocked && (!steps || index === steps.length - 1) && (
            <DialogClose asChild>
              <Button
                onClick={(event) => {
                  try {
                    onRate(selected.question.id, session)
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

        {mode === 'study' && (
          <>
            <p dir="auto">{selected.question.answer}</p>

            <ComparisonAnswer
              comparison={selected.saved}
              initialReference={reference}
              support={selected.question.answer_support}
            />
          </>
        )}
      </div>
    </>
  )
}
