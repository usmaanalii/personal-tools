import { AnswerMarkdown } from './qaf-markdown'
import { OrderedAnswer } from './ordered-answer'
import { renderStudyAids } from './qaf-study-aids'
import { StudyVisualAnswer } from '@prototype/src/features/study/study-visual-answer'
import type { VisualBlock } from '@prototype/src/features/study/study-visual-blocks'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'

export function isQafHistory(question: StudyQuestion) {
  return question.capture_details?.summary.startsWith('Qaf · ') === true
}

export function SavedAnswerText({
  question,
}: {
  readonly question: StudyQuestion
}) {
  const text = question.answer ?? 'Unanswered'
  const layout = question.capture_details?.qaf_layout

  if (layout)
    return (
      <>
        <OrderedAnswer key={question.id} layout={layout} answer={text} />

        <StudyVisualAnswer blocks={question.capture_details?.blocks ?? []} />
      </>
    )

  if (isQafHistory(question))
    return (
      <QafAnswer
        text={text}
        blocks={question.capture_details?.blocks ?? []}
        urls={
          question.answer_support?.sources.map((source) =>
            source.kind === 'web' ? source.url : undefined,
          ) ?? []
        }
      />
    )

  return (
    <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
      {text}
    </p>
  )
}

export function QafAnswer({
  text,
  blocks,
  urls,
}: {
  readonly text: string
  readonly blocks: readonly VisualBlock[]
  readonly urls: readonly (string | undefined)[]
}) {
  return (
    <div
      className="min-w-0 space-y-3 wrap-anywhere text-start leading-relaxed [&_figure_img]:max-h-none [&_figure_img]:mx-auto"
      dir="auto"
    >
      {renderStudyAids(text.replaceAll('\r\n', '\n'), (source) => (
        <AnswerMarkdown
          link={({ href, children }) => {
            const number = /^#qaf-source-(\d+)$/u.exec(href ?? '')?.[1]
            const url = urls[Number(number) - 1]

            if (!url) return children

            return (
              <a
                className="inline-flex min-h-11 min-w-11 items-center justify-center text-ui-primary underline"
                href={url}
                rel="noreferrer"
                aria-label={`المصدر ${number}`}
              >
                [{number}]
              </a>
            )
          }}
          text={source.replace(/\[(\d+)\](?!\()/gu, (raw, number: string) =>
            urls[Number(number) - 1] ? `${raw}(#qaf-source-${number})` : raw,
          )}
        />
      ))}

      <StudyVisualAnswer
        blocks={blocks.filter((block) => block.kind !== 'table')}
      />
    </div>
  )
}
