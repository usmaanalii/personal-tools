import { Markdown } from '@storybook/addon-docs/blocks'
import { type ComponentProps, createElement, type KeyboardEvent } from 'react'

function scrollTable(event: KeyboardEvent<HTMLElement>) {
  const { currentTarget, key, target } = event
  const { clientWidth, scrollWidth } = currentTarget

  if (target !== currentTarget || scrollWidth <= clientWidth) return
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return

  event.preventDefault()
  const distance = clientWidth / 4
  currentTarget.scrollBy({ left: key === 'ArrowRight' ? distance : -distance })
}

const options: NonNullable<ComponentProps<typeof Markdown>['options']> = {
  disableParsingRawHTML: true,
  createElement(tag, props, ...children) {
    if (tag !== 'table') return createElement(tag, props, ...children)

    return (
      <figure
        key={props.key}
        aria-label="Report table"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: The scroll area needs keyboard focus in WebKit.
        tabIndex={0}
        onKeyDown={scrollTable}
        className="mx-0 overflow-x-auto wrap-normal focus-visible:outline-3 focus-visible:outline-ui-focus focus-visible:-outline-offset-3 [&>table]:min-w-md"
      >
        {createElement(tag, props, ...children)}
      </figure>
    )
  },
}

export function ReportMarkdown({ children }: { children: string }) {
  return (
    <div className="min-w-0 overflow-x-auto wrap-anywhere">
      <Markdown options={options}>{children}</Markdown>
    </div>
  )
}
