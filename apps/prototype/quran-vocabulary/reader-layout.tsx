import type { ReactNode, Ref } from 'react'
import './reader-layout.css'

export function ReaderLayout({
  children,
  navigation,
  notice,
  tools,
  readingArea,
}: {
  readonly children: ReactNode
  readonly navigation: ReactNode
  readonly notice?: ReactNode
  readonly tools?: ReactNode
  readonly readingArea?: Ref<HTMLElement>
}) {
  return (
    <div className="vocabulary-reader-layout">
      <div className="vocabulary-reader-column">
        {notice}
        <main ref={readingArea} className="vocabulary-reader-print">
          {children}
        </main>
        {navigation}
      </div>
      {tools && <div className="vocabulary-reader-tools">{tools}</div>}
    </div>
  )
}
