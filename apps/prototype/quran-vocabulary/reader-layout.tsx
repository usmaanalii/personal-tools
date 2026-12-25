import { type ReactNode, type Ref, useRef } from 'react'
import './reader-layout.css'

export function ReaderLayout({
  children,
  navigation,
  notice,
  tools,
  readingArea,
  onToggleControls,
}: {
  readonly children: ReactNode
  readonly navigation: ReactNode
  readonly notice?: ReactNode
  readonly tools?: ReactNode
  readonly readingArea?: Ref<HTMLElement>
  readonly onToggleControls: () => void
}) {
  const touchedMargin = useRef(false)

  return (
    <div className="vocabulary-reader-layout">
      <div className="vocabulary-reader-column">
        {notice}
        <main
          ref={readingArea}
          className="vocabulary-reader-print"
          onPointerDownCapture={(event) => {
            // Touch browsers can redirect a margin tap to a nearby word.
            touchedMargin.current =
              event.pointerType === 'touch' &&
              !document
                .elementFromPoint(event.clientX, event.clientY)
                ?.closest('button, a, input')
          }}
          onClickCapture={(event) => {
            if (event.detail === 0 || !(event.target instanceof Element)) return
            if (
              !touchedMargin.current &&
              event.target.closest('button, a, input')
            )
              return

            event.stopPropagation()
            onToggleControls()
          }}
        >
          {children}
        </main>
        {navigation}
      </div>
      {tools && <div className="vocabulary-reader-tools">{tools}</div>}
    </div>
  )
}
