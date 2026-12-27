import { useEffect, useRef, useState } from 'react'
import { Button } from '@scratch-pages/ui'
import type { useStudyQuestions } from '@prototype/src/features/study/use-study-questions'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { StudySessionExpiredError } from '@prototype/src/features/study/study-question-client'
import {
  editionLabels,
  type MushafSource,
} from '../src/features/mushaf/mushaf-source'
import {
  describeStudyLocation,
  formatPassage,
} from '@prototype/src/features/study/study-passages'
import { QafAnswer } from './qaf-answer'
import {
  historySchema,
  previewConversation,
  type Conversation,
} from './study-history'

type Selection = {
  readonly chatId: string
  readonly number: number
  readonly question: StudyQuestion
}

function ConversationPreview({
  chat,
  edition,
  onChoose,
}: {
  readonly chat: Conversation
  readonly edition: MushafSource['edition']
  readonly onChoose: (item: Selection, checked: boolean) => void
}) {
  const [rows, setRows] =
    useState<Awaited<ReturnType<typeof previewConversation>>>()

  useEffect(() => {
    const controller = new AbortController()

    void previewConversation(chat, edition, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setRows(result)
      })
      .catch((error) => {
        if (!controller.signal.aborted) throw error
      })

    return () => controller.abort()
  }, [chat, edition])

  return (
    <div className="grid min-w-0 gap-3 wrap-anywhere">
      <p>
        Original edition ·{' '}
        {chat.edition ? editionLabels[chat.edition] : 'Unknown'}
      </p>

      {!rows && <p role="status">Checking passages…</p>}

      {rows?.map((row) => {
        if ('message' in row)
          return (
            <p key={row.number} dir="auto">
              {row.message}
            </p>
          )

        return (
          <section
            key={row.number}
            className="grid min-w-0 gap-2 border-t border-ui-border py-2"
          >
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                onChange={(event) =>
                  onChoose(
                    {
                      chatId: chat.id,
                      number: row.number,
                      question: row.question,
                    },
                    event.target.checked,
                  )
                }
              />
              Include turn {row.number}
            </label>

            <p>{row.relation}</p>

            <h3 dir="auto">
              {row.number}. {row.turn.question}
            </h3>

            {row.passages.map((passage) => (
              <p key={formatPassage(passage)}>
                {formatPassage(passage)} ·{' '}
                {describeStudyLocation(passage.location)}
              </p>
            ))}

            <details className="min-w-0">
              <summary className="min-h-11 cursor-pointer py-2">
                Read answer and sources for turn {row.number}
              </summary>

              <QafAnswer
                text={row.answer.text}
                blocks={row.answer.blocks}
                urls={row.answer.urls}
              />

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

export function StudyHistoryForm({
  edition,
  operations,
  reload,
}: { readonly edition: MushafSource['edition'] } & Pick<
  ReturnType<typeof useStudyQuestions>,
  'operations' | 'reload'
>) {
  const [chats, setChats] = useState<readonly Conversation[]>([])
  const picker = useRef<HTMLInputElement>(null)
  const [selected, setSelected] = useState<readonly string[]>([])
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const [chosen, setChosen] = useState<readonly Selection[]>([])
  const [report, setReport] = useState<{
    readonly message: string
    readonly failed: readonly Selection[]
  }>()

  async function submit() {
    const signal = operations.lifetime.current?.signal

    if (!signal || loading) return

    setLoading(true)
    const batch = report?.failed.length ? report.failed : chosen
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
      Promise.resolve<{
        saved: number
        updated: number
        skipped: number
        failed: readonly Selection[]
        expired: boolean
      }>({ saved: 0, updated: 0, skipped: 0, failed: [], expired: false }),
    )

    if (signal.aborted) return
    if (results.expired) operations.onExpired()

    const { saved, updated, skipped, failed } = results
    const updates = updated ? ` · ${updated} updated` : ''
    const message = `${saved} saved${updates} · ${skipped} skipped · ${failed.length} failed`
    setReport({ message, failed })
    setLoading(false)
    await reload().catch(() =>
      setReport(
        (current) =>
          current && {
            ...current,
            message: `${current.message} · Refresh to see saved questions.`,
          },
      ),
    )
  }

  function read(file: File | undefined) {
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

  return (
    <details className="min-w-0">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">
        Import Qaf chats
      </summary>

      <p>
        Choose a private file prepared from the Qaf project. Citations are
        unchecked. The file includes only images added separately. Qaf tool
        history is unavailable.
      </p>

      <label className="grid min-w-0 gap-2 py-2">
        Qaf history file
        <input
          type="file"
          ref={picker}
          accept=".json"
          className="min-h-11 w-full"
          disabled={loading}
          onChange={(event) => read(event.currentTarget.files?.[0])}
        />
      </label>

      {error && (
        <p role="alert">Choose a valid Qaf history file (version 1).</p>
      )}

      {chats.length > 0 && (
        <Button
          variant="ghost"
          disabled={loading}
          onClick={() => {
            if (!picker.current) return

            picker.current.value = ''
            read(undefined)
            picker.current.focus()
          }}
        >
          Clear preview
        </Button>
      )}

      <fieldset disabled={loading} className="min-w-0">
        {chats.map((chat) => (
          <div key={chat.id} className="min-w-0">
            <h2>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={selected.includes(chat.id)}
                  onChange={(event) => {
                    setReport(undefined)
                    setChosen(chosen.filter((item) => item.chatId !== chat.id))
                    setSelected(
                      event.target.checked
                        ? [...selected, chat.id]
                        : selected.filter((id) => id !== chat.id),
                    )
                  }}
                />

                <bdi className="wrap-anywhere">{chat.title}</bdi>
              </label>
            </h2>

            {selected.includes(chat.id) && (
              <ConversationPreview
                chat={chat}
                edition={edition}
                onChoose={(item, checked) => {
                  setReport(undefined)
                  setChosen(
                    checked
                      ? [...chosen, item]
                      : chosen.filter(
                          (row) => row.question.id !== item.question.id,
                        ),
                  )
                }}
              />
            )}
          </div>
        ))}
      </fieldset>

      {chats.length > 0 && (
        <Button
          disabled={!chosen.length}
          aria-disabled={loading}
          onClick={submit}
        >
          {report?.failed.length ? 'Retry failed turns' : 'Save selected turns'}
        </Button>
      )}

      {(loading || report) && (
        <p role="status">{loading ? 'Working…' : report?.message}</p>
      )}

      {report?.failed.map(({ question }) => (
        <p key={question.id}>
          Failed · <bdi>{question.question}</bdi>
        </p>
      ))}
    </details>
  )
}
