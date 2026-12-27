import type { QafLayout } from '@prototype/src/features/study/qaf-layout'
import Markdown from 'react-markdown'
import { QafQuiz } from './qaf-quiz'
import { citationUrlSchema } from '@prototype/src/features/study/study-source-url'
import { StudyVisualAnswer } from '@prototype/src/features/study/study-visual-answer'

type Block = QafLayout['blocks'][number]

function getOrigin(block: Block) {
  if (block.kind === 'gap' || block.kind === 'quiz') return null
  if (block.origin === 'generated') return 'محتوى مولّد'

  const original = block.origin === 'original'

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

  if (block.kind === 'text')
    return (
      <Markdown
        allowedElements={[
          'p',
          'strong',
          'em',
          'a',
          'br',
          'ol',
          'li',
          'ul',
          'code',
        ]}
        unwrapDisallowed
        components={{
          a: ({ href, children }) => {
            const url = citationUrlSchema.safeParse(href)

            if (!url.success) return <span>{children} · رابط غير مؤكد</span>

            return (
              <a
                className="inline-block min-h-11 py-2 text-ui-primary underline"
                href={url.data}
                rel="noreferrer"
              >
                {children}
              </a>
            )
          },
        }}
      >
        {block.text}
      </Markdown>
    )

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
    return <h4 className="text-lg font-semibold">{block.text}</h4>

  if (block.kind === 'timeline')
    return <StudyVisualAnswer blocks={[{ ...block, kind: 'diagram' }]} />

  return <StudyVisualAnswer blocks={[block]} />
}

export function OrderedAnswer({
  layout,
  answer,
}: {
  readonly layout: QafLayout
  readonly answer: string
}) {
  return (
    <article
      lang="ar"
      dir="rtl"
      aria-label="الإجابة"
      className="min-w-0 space-y-3 wrap-anywhere text-start leading-relaxed"
    >
      {answer !== layout.original && (
        <p className="whitespace-pre-wrap">{answer}</p>
      )}

      {answer === layout.original &&
        layout.blocks.map((block, position) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: Repeated sections have immutable positions in the source answer.
          <div key={position}>
            <small>{getOrigin(block)}</small>

            {block.kind === 'image' && !block.attachment && (
              <small>المرفق مفقود</small>
            )}

            <Content block={block} />
          </div>
        ))}

      <details>
        <summary className="min-h-11 cursor-pointer py-2">
          عرض النص الأصلي
        </summary>

        <p className="whitespace-pre-wrap">{layout.original}</p>
      </details>
    </article>
  )
}
