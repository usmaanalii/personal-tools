import type { QafLayout } from '@prototype/src/features/study/qaf-layout'
import { AnswerMarkdown } from './qaf-markdown'
import { useState } from 'react'
import { QafQuiz } from './qaf-quiz'
import { StudyVisualAnswer } from '@prototype/src/features/study/study-visual-answer'

type Block = QafLayout['blocks'][number]
const stepNumbers = new Intl.NumberFormat('ar-EG')

function getOrigin(block: Block) {
  if (block.kind === 'gap' || block.kind === 'quiz') return null
  if (block.origin === 'generated') return 'محتوى مولّد'

  const original = block.origin === 'original'

  if (block.kind === 'heading' && original) return null
  if (block.kind === 'table') return original ? 'جدول أصلي' : 'جدول مستعاد'
  if (block.kind === 'timeline')
    return original ? 'تسلسل زمني أصلي' : 'تسلسل زمني مستعاد'
  if (block.kind === 'diagram' || block.kind === 'graph')
    return original ? 'رسم أصلي' : 'رسم مستعاد'
  if (block.kind === 'quote' || block.kind === 'text')
    return original ? 'نص أصلي' : 'نص مستعاد'

  return original ? 'محتوى أصلي' : 'محتوى مستعاد'
}

function Content({ block }: { readonly block: Block }) {
  if (block.kind === 'quiz')
    return <QafQuiz questions={block.questions} kind={block.origin} />

  if (block.kind === 'gap')
    return (
      <>
        <small>تعذّر عرض هذا الجزء</small>

        <p className="whitespace-pre-wrap">{block.text}</p>
      </>
    )

  if (block.kind === 'text') return <AnswerMarkdown text={block.text} />

  if (block.kind === 'quote')
    return (
      <blockquote className="border-s-2 border-ui-border ps-3">
        <p>{block.text}</p>

        <cite>
          {block.url ? (
            <a
              className="inline-block min-h-11 py-2 text-ui-primary underline"
              href={block.url}
              rel="noreferrer"
            >
              {block.attribution ?? block.url}
            </a>
          ) : (
            (block.attribution ?? 'المصدر غير متاح')
          )}
        </cite>

        {block.url === null && <small>رابط غير مؤكد</small>}
      </blockquote>
    )

  if (block.kind === 'graph') {
    const labels = new Map(block.nodes.map((node) => [node.id, node.label]))

    return (
      <figure aria-label={block.label} className="grid gap-2">
        <figcaption className="font-semibold">{block.label}</figcaption>

        {block.edges.map((edge, index) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: Multiple connections can have the same endpoints.
            key={index}
            className="flex flex-wrap items-center justify-center gap-2"
          >
            <span className="rounded-lg border border-ui-border p-2">
              {labels.get(edge.from)}
            </span>

            <span>
              {edge.label} <span aria-hidden="true">←</span>
            </span>

            <span className="rounded-lg border border-ui-border p-2">
              {labels.get(edge.to)}
            </span>
          </div>
        ))}
      </figure>
    )
  }

  if (block.kind === 'heading')
    return <h4 className="m-0 text-lg font-semibold">{block.text}</h4>

  if (block.kind === 'timeline')
    return (
      <div className="grid gap-2">
        <strong>{block.label}</strong>

        <ol aria-label={block.label} className="m-0 list-none p-0">
          {block.steps.map((step, index) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: The same step can recur at different positions.
              key={index}
              className="relative flex items-start gap-3 pb-3 last:pb-0 before:absolute before:inset-s-3.5 before:top-7 before:bottom-0 before:w-px before:bg-ui-border last:before:hidden"
            >
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full bg-ui-primary text-sm font-bold text-ui-on-primary"
              >
                {stepNumbers.format(index + 1)}
              </span>

              <bdi className="leading-7">{step}</bdi>
            </li>
          ))}
        </ol>
      </div>
    )

  return <StudyVisualAnswer blocks={[block]} />
}

export function OrderedAnswer({
  layout,
  answer,
}: {
  readonly layout: QafLayout
  readonly answer: string
}) {
  const [showOriginal, setShowOriginal] = useState(false)

  return (
    <article
      lang="ar"
      dir="rtl"
      aria-label="الإجابة"
      className="min-w-0 space-y-3 wrap-anywhere text-start leading-relaxed [&_table]:[direction:rtl]"
    >
      {answer !== layout.original && (
        <p className="whitespace-pre-wrap">{answer}</p>
      )}

      {answer === layout.original &&
        layout.blocks.map((block, position) => {
          const origin = getOrigin(block)

          return (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: Repeated sections have immutable positions in the source answer.
              key={position}
              className="min-w-0 [&>ol]:my-0 [&>ol>li]:border-t-0 [&>ol>li]:pt-0"
            >
              {origin && (
                <small className="block text-ui-muted">{origin}</small>
              )}

              {block.kind === 'image' && !block.attachment && (
                <small>المرفق مفقود</small>
              )}

              <Content block={block} />
            </div>
          )
        })}

      <details onToggle={(event) => setShowOriginal(event.currentTarget.open)}>
        <summary className="min-h-11 cursor-pointer py-2">
          عرض النص الأصلي
        </summary>

        {showOriginal && <AnswerMarkdown text={layout.original} />}
      </details>
    </article>
  )
}
