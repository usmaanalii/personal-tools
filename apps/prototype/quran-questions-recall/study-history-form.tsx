import { type ComponentProps, useEffect, useId, useRef, useState } from 'react'
import { StudyQuestionList } from './study-question-list'
import { flushSync } from 'react-dom'
import { Button, Icon } from '@scratch-pages/ui'
import type { useStudyQuestions } from '@prototype/src/features/study/use-study-questions'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { StudySessionExpiredError } from '@prototype/src/features/study/study-question-client'
import {
  describeStudyLocation,
  formatPassage,
} from '@prototype/src/features/study/study-passages'
import { SavedAnswerText } from './qaf-answer'
import { focusHeading } from './focus-heading'
import {
  historySchema,
  previewConversation,
  type Conversation,
} from './study-history'

type Selection = {
  readonly conversation: string
  readonly number: number
  readonly question: StudyQuestion
}

type HistorySource = Parameters<typeof previewConversation>[1]
type Operations = ReturnType<typeof useStudyQuestions>['operations']

function turnCount(count: number) {
  return `${count} ${count === 1 ? 'turn' : 'turns'}`
}

function ConversationPreview({
  chat,
  source,
  onChoose,
}: {
  readonly chat: Conversation
  readonly source: HistorySource
  readonly onChoose: (item: Selection, checked: boolean) => void
}) {
  const conversationId = useId()
  const [rows, setRows] =
    useState<Awaited<ReturnType<typeof previewConversation>>>()

  useEffect(() => {
    const controller = new AbortController()

    void previewConversation(chat, source, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setRows(result)
      })
      .catch((error) => {
        if (!controller.signal.aborted) throw error
      })

    return () => controller.abort()
  }, [chat, source])

  return (
    <div className="grid min-w-0 gap-3 wrap-anywhere">
      {!rows && <p role="status">Checking passages…</p>}

      {rows?.map((row) => {
        if ('message' in row)
          return (
            <p key={row.number} dir="auto">
              {row.message}
            </p>
          )

        const description = `${conversationId}-${row.number}`

        return (
          <section
            key={row.number}
            className="grid min-w-0 gap-1 border-t border-ui-border py-3"
          >
            <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1">
              <input
                type="checkbox"
                className="mt-1 size-5 shrink-0 accent-ui-primary"
                aria-label={`Include turn ${row.number}`}
                aria-describedby={description}
                onChange={(event) =>
                  onChoose(
                    {
                      conversation: chat.title,
                      number: row.number,
                      question: row.question,
                    },
                    event.target.checked,
                  )
                }
              />

              <span className="pt-0.5 text-ui-muted">{row.number}</span>

              <span id={description} className="grid min-w-0 flex-1 gap-1">
                <bdi className="text-lg font-semibold">{row.turn.question}</bdi>{' '}
                {row.relation !== 'Question' && (
                  <span className="text-sm text-ui-primary">
                    {row.relation}
                  </span>
                )}{' '}
                {row.matches.map(({ passage, excerpt }) => (
                  <span key={formatPassage(passage)} className="grid gap-1">
                    <span className="text-sm text-ui-muted">
                      {formatPassage(passage)} ·{' '}
                      {describeStudyLocation(passage.location)}
                    </span>{' '}
                    <span
                      lang="ar"
                      dir="rtl"
                      className="line-clamp-2 text-xl leading-loose"
                    >
                      {excerpt}
                    </span>
                  </span>
                ))}
              </span>
            </label>

            <details className="min-w-0">
              <summary className="min-h-11 cursor-pointer py-2 font-semibold text-ui-primary">
                Read answer and sources for turn {row.number}
              </summary>

              <SavedAnswerText question={row.question} />

              <ol className="list-decimal ps-6">
                {row.answer.urls.map((url) => (
                  <li key={url}>
                    <a
                      href={url}
                      rel="noreferrer"
                      className="inline-block min-h-11 py-2 text-ui-primary underline"
                    >
                      {url}
                    </a>
                  </li>
                ))}
              </ol>
            </details>
          </section>
        )
      })}
    </div>
  )
}

type Report = {
  readonly saved: number
  readonly updated: number
  readonly skipped: number
  readonly failed: readonly Selection[]
}

function focusResults(heading: HTMLHeadingElement | null) {
  if (document.activeElement === document.body) focusHeading(heading)
}

function HistoryResults({ report }: { readonly report: Report }) {
  return (
    <>
      <div role="status">
        <dl className="m-0 grid grid-cols-[1fr_auto] gap-y-3 border-b border-ui-border py-4 text-lg tabular-nums">
          <dt>Saved</dt>

          <dd className="m-0 text-end">{report.saved}</dd>

          <dt>Updated</dt>

          <dd className="m-0 text-end">{report.updated}</dd>

          <dt>Skipped</dt>

          <dd className="m-0 text-end">{report.skipped}</dd>

          <dt>Failed</dt>

          <dd className="m-0 text-end">{report.failed.length}</dd>
        </dl>
      </div>

      {report.failed.map(({ conversation, number, question }) => (
        <div key={question.id} className="space-y-2 py-2">
          <h3 className="m-0 flex items-center gap-2 font-ui-heading text-lg font-bold text-ui-primary">
            <Icon name="alert" />

            <span>
              {conversation} · Turn {number}
            </span>
          </h3>

          <p dir="auto" className="m-0">
            {question.question}
          </p>
        </div>
      ))}
    </>
  )
}

export function StudyHistoryForm({
  onClose,
  questions,
  onOpen,
  source,
  operations,
  reload,
}: {
  readonly source: HistorySource
  readonly operations: Pick<Operations, 'lifetime' | 'onExpired'> & {
    readonly client: Pick<Operations['client'], 'importQuestion'>
  }
  readonly onClose: () => void
} & Pick<ComponentProps<typeof StudyQuestionList>, 'questions' | 'onOpen'> &
  Pick<ReturnType<typeof useStudyQuestions>, 'reload'>) {
  const [chats, setChats] = useState<readonly Conversation[]>([])
  const picker = useRef<HTMLInputElement>(null)
  const [selected, setSelected] = useState<readonly string[]>([])
  const [reviewing, setReviewing] = useState(false)
  const conversations = chats.filter((chat) => selected.includes(chat.id))
  const total = conversations.reduce(
    (count, chat) => count + chat.turns.length,
    0,
  )
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const [chosen, setChosen] = useState<readonly Selection[]>([])
  const [report, setReport] = useState<Report>()
  const [viewing, setViewing] = useState(false)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const stage = reviewing ? 'Review turns' : 'Import Qaf chats'
  const title = report ? 'Import results' : stage

  useEffect(() => {
    if (error && document.activeElement === document.body)
      picker.current?.focus()
  }, [error])

  async function submit() {
    const signal = operations.lifetime.current?.signal

    if (!signal || loading) return

    setLoading(true)
    setRefreshFailed(false)
    const batch = report?.failed ?? chosen
    const ordered = [...batch].sort((a, b) => a.number - b.number)
    const results = await ordered.reduce(
      async (pending, item) => {
        const counts = await pending

        if (signal.aborted || counts.expired)
          return { ...counts, failed: [...counts.failed, item] }

        try {
          const result = await operations.client.importQuestion(
            item.question,
            signal,
          )

          return { ...counts, [result]: counts[result] + 1 }
        } catch (error) {
          return {
            ...counts,
            failed: [...counts.failed, item],
            expired: error instanceof StudySessionExpiredError,
          }
        }
      },
      Promise.resolve<Report & { readonly expired: boolean }>({
        saved: report?.saved ?? 0,
        updated: report?.updated ?? 0,
        skipped: report?.skipped ?? 0,
        failed: [],
        expired: false,
      }),
    )

    if (signal.aborted) return
    if (results.expired) operations.onExpired()

    await reload().catch(() => setRefreshFailed(true))
    setReport(results)
    setLoading(false)
  }

  function read(file: File | undefined) {
    setViewing(false)
    setReviewing(false)
    setChats([])
    setChosen([])
    setReport(undefined)
    setSelected([])
    setError(false)

    if (!file) return

    const reader = new FileReader()
    setLoading(true)
    reader.onloadend = () => {
      setLoading(false)

      try {
        const data: unknown = JSON.parse(String(reader.result))
        setChats(historySchema.parse(data).conversations)
      } catch {
        setError(true)
      }
    }
    reader.readAsText(file)
  }

  if (loading && report) return <p role="status">Retrying failed turns…</p>

  return (
    <section
      className="grid min-w-0 gap-3 wrap-anywhere"
      aria-labelledby={viewing ? undefined : 'history-heading'}
    >
      {!viewing && (
        <h2
          key={title}
          id="history-heading"
          tabIndex={-1}
          ref={report ? focusResults : focusHeading}
          className="my-0 font-ui-heading text-2xl font-bold text-ui-primary"
        >
          {title}
        </h2>
      )}

      <div hidden={reviewing}>
        <p className="mt-1 leading-relaxed text-ui-muted">
          Choose your private Qaf history JSON. Only separately attached images
          are included. Check citations yourself.
        </p>

        <label className="grid min-w-0 gap-2 py-2">
          Qaf history file
          <input
            type="file"
            ref={picker}
            aria-invalid={error}
            aria-describedby={error ? 'history-error' : undefined}
            accept=".json"
            className="min-h-11 w-full min-w-0 file:me-3 file:min-h-11 file:cursor-pointer file:rounded-ui-control file:border file:border-ui-border file:bg-ui-surface file:px-3 file:text-ui-primary"
            disabled={loading}
            onChange={(event) => read(event.currentTarget.files?.[0])}
          />
        </label>

        {error && (
          <p role="alert" id="history-error">
            Choose a valid Qaf history file (version 1 or 2). Check that the
            JSON names the Qaf project and includes at least one conversation
            with turns.
          </p>
        )}

        {chats.length > 0 && !reviewing && (
          <>
            <fieldset
              disabled={loading}
              className="my-4 min-w-0 divide-y divide-ui-border border-0 p-0"
            >
              <legend className="py-2 font-ui-heading text-xl font-bold text-ui-primary">
                Choose conversations
              </legend>

              {chats.map((chat, index) => (
                <label
                  key={chat.id}
                  className="flex min-h-11 cursor-pointer items-start gap-3 py-3"
                >
                  <input
                    type="checkbox"
                    className="mt-1 size-5 shrink-0 accent-ui-primary"
                    aria-describedby={`turn-count-${index}`}
                    checked={selected.includes(chat.id)}
                    onChange={(event) => {
                      setSelected(
                        event.target.checked
                          ? [...selected, chat.id]
                          : selected.filter((id) => id !== chat.id),
                      )
                    }}
                  />

                  <span className="grid gap-1">
                    <bdi className="font-semibold">{chat.title}</bdi>

                    <span
                      aria-hidden="true"
                      className="text-sm text-ui-muted"
                      id={`turn-count-${index}`}
                    >
                      {turnCount(chat.turns.length)}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>

            <Button
              disabled={!total || loading}
              onClick={() => setReviewing(true)}
            >
              Preview {turnCount(total)}
            </Button>
          </>
        )}
      </div>

      {reviewing && !report && (
        <>
          <Button
            variant="ghost"
            icon="back"
            disabled={loading}
            className="justify-self-start"
            onClick={() => {
              setReviewing(false)
              setChosen([])
            }}
          >
            Back to conversations
          </Button>

          <fieldset disabled={loading} className="min-w-0 border-0 p-0">
            {conversations.map((chat) => (
              <section key={chat.id} aria-label={chat.title}>
                <h3
                  dir="auto"
                  className="font-ui-heading text-xl font-bold text-ui-primary"
                >
                  {chat.title}
                </h3>

                <ConversationPreview
                  chat={chat}
                  source={source}
                  onChoose={(item, checked) => {
                    setChosen(
                      checked
                        ? [...chosen, item]
                        : chosen.filter(
                            (row) => row.question.id !== item.question.id,
                          ),
                    )
                  }}
                />
              </section>
            ))}
          </fieldset>

          <Button
            disabled={!chosen.length || loading}
            icon="check"
            onClick={submit}
          >
            Save {turnCount(chosen.length)}
          </Button>
        </>
      )}

      {loading && <p role="status">Working…</p>}

      {report && !viewing && (
        <>
          <HistoryResults report={report} />

          {refreshFailed && <p role="alert">Refresh to see saved questions.</p>}

          {report.failed.length > 0 && (
            <Button icon="retry" onClick={submit}>
              Retry failed turns
            </Button>
          )}

          {!refreshFailed && chosen.length > report.failed.length && (
            <Button
              icon="library"
              variant={report.failed.length ? 'ghost' : 'primary'}
              onClick={() => setViewing(true)}
            >
              View saved questions
            </Button>
          )}
        </>
      )}

      {report && viewing && (
        <>
          <Button
            icon="back"
            variant="ghost"
            className="justify-self-start"
            onClick={() => setViewing(false)}
          >
            Back to import results
          </Button>

          <StudyQuestionList
            library
            headingRef={focusHeading}
            failed={false}
            onOpen={onOpen}
            questions={questions?.filter(({ id }) =>
              chosen.some(
                (item) =>
                  item.question.id === id && !report.failed.includes(item),
              ),
            )}
          />
        </>
      )}

      <div className="flex flex-wrap gap-2">
        {chats.length > 0 && (
          <Button
            variant="ghost"
            disabled={loading}
            onClick={() => {
              if (!picker.current) return

              picker.current.value = ''
              flushSync(() => read(undefined))
              picker.current.focus()
            }}
          >
            Clear preview
          </Button>
        )}

        <Button
          variant="ghost"
          icon="close"
          disabled={loading}
          onClick={onClose}
        >
          Cancel import
        </Button>
      </div>
    </section>
  )
}
