import {
  type ReactNode,
  type Ref,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {
  Button,
  DialogRoot,
  DialogClose,
  DialogTrigger,
  DialogTitle,
  DialogContent,
  IconButton,
} from '@scratch-pages/ui'
import {
  useAccountToken,
  usePrototypeSession,
} from '../../app/prototype-layout'
import { useStudyQuestions } from './use-study-questions'
import { getConfirmedPassages } from './study-passages'
import { StudyVisualAnswer } from './study-visual-answer'
import { getStudyPassageWord } from './study-mushaf-location'
import { studyPath, type StudyQuestion } from './study-question-client'

type Target =
  | { readonly occurrence: string }
  | { readonly surah: number; readonly aayah: number }

function isExactWord(question: StudyQuestion, occurrence: string) {
  return (
    (question.edition?.startsWith('qul-') && question.word === occurrence) ||
    question.passages?.some(
      (passage) =>
        passage.location?.edition.startsWith('qul-') &&
        getStudyPassageWord(passage) === occurrence,
    )
  )
}

export function StudyQuestions(target: Target) {
  const session = usePrototypeSession()
  const getAccessToken = useAccountToken()

  if (session?.status !== 'authenticated' || !getAccessToken) return null

  const accountId = session.identity.id
  const reference =
    'occurrence' in target
      ? target.occurrence
      : `${target.surah}:${target.aayah}`
  const title = `Study questions for ${reference}`

  return (
    <DialogRoot key={accountId}>
      <DialogTrigger asChild>
        {'occurrence' in target ? (
          <Button
            variant="ghost"
            size="compact"
            className="min-h-11"
            aria-label={title}
          >
            Questions
          </Button>
        ) : (
          <IconButton icon="library" label={title} />
        )}
      </DialogTrigger>

      <DialogContent className="p-4 wrap-anywhere">
        <header className="flex items-center justify-between gap-2">
          <DialogTitle>{title}</DialogTitle>

          <DialogClose asChild>
            <IconButton icon="close" label="Close study questions" />
          </DialogClose>
        </header>

        <LinkedQuestions
          accountId={accountId}
          getAccessToken={getAccessToken}
          target={target}
        />
      </DialogContent>
    </DialogRoot>
  )
}

function LinkedQuestions({
  accountId,
  getAccessToken,
  target,
}: {
  readonly target: Target
  readonly accountId: string
  readonly getAccessToken: NonNullable<ReturnType<typeof useAccountToken>>
}) {
  const occurrence = 'occurrence' in target ? target.occurrence : undefined
  const { questions, loadFailed, retry, reload, operations } =
    useStudyQuestions(
      accountId,
      getAccessToken,
      occurrence ? 'vocabulary' : 'full',
    )

  if (loadFailed)
    return (
      <div role="alert">
        <p>Could not load questions.</p>

        <Button onClick={() => void retry()}>Try again</Button>
      </div>
    )

  if (!questions) return <p role="status">Loading questions…</p>

  if ('occurrence' in target)
    return (
      <WordQuestions
        questions={questions}
        occurrence={target.occurrence}
        operations={operations}
        reload={reload}
      />
    )

  const matches = questions.filter((question) =>
    getConfirmedPassages(question).some(
      (passage) =>
        passage.surah === target.surah &&
        passage.start <= target.aayah &&
        target.aayah <= passage.end,
    ),
  )

  if (!matches.length)
    return <p role="status">No linked questions for this aayah.</p>

  return matches.map((question) => (
    <QuestionDisclosure key={question.id} question={question} />
  ))
}

function QuestionDisclosure({
  question,
  relation,
  summaryRef,
  children,
}: {
  readonly question: StudyQuestion
  readonly relation?: string
  readonly summaryRef?: Ref<HTMLElement> | undefined
  readonly children?: ReactNode
}) {
  return (
    <details className="border-t border-ui-border">
      <summary
        ref={summaryRef}
        className="min-h-11 cursor-pointer py-3 font-semibold"
      >
        <bdi>{question.question}</bdi>

        {relation && (
          <span className="block text-sm text-ui-muted">{relation}</span>
        )}
      </summary>

      <StudyVisualAnswer blocks={question.capture_details?.blocks ?? []} />

      <p className="whitespace-pre-wrap" dir="auto">
        {question.answer ?? 'Unanswered'}
      </p>

      {question.image_data && question.image_description && (
        <figure className="m-0">
          <img
            className="max-w-full"
            src={question.image_data}
            alt={question.image_description}
          />

          <figcaption dir="auto">{question.image_description}</figcaption>
        </figure>
      )}

      <a
        className="inline-flex min-h-11 items-center text-ui-primary underline"
        href={`${studyPath}?question=${question.id}`}
      >
        Open in Quran Questions & Recall
      </a>

      {children}
    </details>
  )
}

function WordQuestions({
  questions,
  occurrence,
  operations,
  reload,
}: Pick<ReturnType<typeof useStudyQuestions>, 'operations' | 'reload'> & {
  readonly questions: readonly StudyQuestion[]
  readonly occurrence: string
}) {
  const [choosing, setChoosing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [linkedId, setLinkedId] = useState<string>()
  const picker = useRef<HTMLSelectElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const removedButton = useRef<Element | null>(null)
  const linkedSummary = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    if (choosing) picker.current?.focus()
  }, [choosing])

  useLayoutEffect(() => {
    if (!removedButton.current || removedButton.current.isConnected) return

    if (linkedId && !linkedSummary.current) return

    removedButton.current = null

    const active = document.activeElement

    if (active === document.body || active?.getAttribute('role') === 'dialog')
      (linkedSummary.current ?? addButton.current)?.focus()
  })

  async function changeLink(
    change: { linkId: string } | { questionId: string; occurrence: string },
  ) {
    const signal = operations.lifetime.current?.signal

    if (!signal || saving) return

    setSaving(true)
    setFailure(undefined)
    removedButton.current = document.activeElement
    setLinkedId('questionId' in change ? change.questionId : undefined)

    try {
      if ('linkId' in change)
        await operations.client.unlinkWord(change.linkId, signal)
      else
        await operations.client.linkWord(
          change.questionId,
          change.occurrence,
          signal,
        )

      await reload()
      setChoosing(false)
    } catch {
      if (signal.aborted) return

      setFailure(
        'linkId' in change
          ? 'Could not remove the link. Try again.'
          : 'Could not save the link. Try again.',
      )
    } finally {
      setSaving(false)
    }
  }

  const { matched = [], available = [] } = Object.groupBy(
    questions,
    (question) => {
      const linked =
        question.prototype_quran_questions_recall__word_links?.some(
          (item) => item.occurrence === occurrence,
        )

      return linked || isExactWord(question, occurrence)
        ? 'matched'
        : 'available'
    },
  )

  return (
    <>
      {failure && <p role="alert">{failure}</p>}

      {!matched.length && (
        <p role="status">No linked questions for this word.</p>
      )}

      {matched.map((question) => {
        const link =
          question.prototype_quran_questions_recall__word_links?.find(
            (item) => item.occurrence === occurrence,
          )

        return (
          <QuestionDisclosure
            key={question.id}
            question={question}
            summaryRef={question.id === linkedId ? linkedSummary : undefined}
            relation={
              isExactWord(question, occurrence)
                ? 'Exact occurrence'
                : 'Related word'
            }
          >
            {link && (
              <Button
                variant="ghost"
                aria-disabled={saving}
                onClick={() => void changeLink({ linkId: link.id })}
              >
                Unlink question
              </Button>
            )}
          </QuestionDisclosure>
        )
      })}

      {available.length > 0 &&
        (choosing ? (
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              const questionId = new FormData(event.currentTarget).get(
                'question',
              )

              if (typeof questionId === 'string')
                void changeLink({ questionId, occurrence })
            }}
          >
            <label className="grid min-w-0 gap-1">
              Question
              <select
                ref={picker}
                className="ui-field w-full"
                name="question"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  Choose a question
                </option>

                {available.map((question) => (
                  <option key={question.id} value={question.id} dir="auto">
                    {question.question}
                  </option>
                ))}
              </select>
            </label>

            <Button type="submit" aria-disabled={saving}>
              Link to {occurrence}
            </Button>
          </form>
        ) : (
          <Button ref={addButton} onClick={() => setChoosing(true)}>
            Link a question
          </Button>
        ))}
    </>
  )
}
