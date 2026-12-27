import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { citationUrlSchema } from '@prototype/src/features/study/study-source-url'

const components = {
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
  h1: ({ children }) => (
    <h4 className="mt-5 text-xl font-semibold">{children}</h4>
  ),
  h2: ({ children }) => (
    <h4 className="mt-5 text-lg font-semibold">{children}</h4>
  ),
  h3: ({ children }) => <h5 className="mt-4 font-semibold">{children}</h5>,
  p: ({ children }) => <p className="whitespace-pre-line">{children}</p>,
  ul: ({ children }) => <ul className="list-disc ps-6">{children}</ul>,
  ol: ({ children, start }) => (
    <ol className="list-decimal ps-6" start={start}>
      {children}
    </ol>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-start [&_td]:border-b [&_th]:border-b [&_td]:border-ui-border [&_th]:border-ui-border [&_td]:p-2 [&_th]:p-2 [&_th]:text-start [&_td]:min-w-20">
        {children}
      </table>
    </div>
  ),
} satisfies Components

export function AnswerMarkdown({
  text,
  link = components.a,
}: {
  readonly text: string
  readonly link?: Components['a']
}) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      disallowedElements={['img', 'input']}
      unwrapDisallowed
      components={{ ...components, a: link }}
    >
      {text}
    </Markdown>
  )
}
