import type { ReactNode } from 'react'
import { Icon } from '@scratch-pages/ui'
import {
  EntryHeading,
  arabicStyle,
  definitionStyle,
  getOpening,
} from './entry-choice'

export const disclosureStyle =
  'flex list-none items-center justify-between box-border min-h-11 cursor-pointer border-t border-ui-border py-3 text-sm font-semibold text-ui-primary hover:underline after:me-1 after:size-2 after:shrink-0 after:rotate-45 after:border-r after:border-b after:border-current [details[open]>&]:after:-rotate-[135deg] [&::-webkit-details-marker]:hidden'

type Preview = {
  readonly title: string
  readonly word: string
  readonly text: string
}

function getBrowseLabel(count: number, article: boolean) {
  if (count === 1)
    return article ? 'Read full Arabic article' : 'Browse 1 related entry'

  return `Browse all ${count} related entries`
}

export function RelatedEntries({
  children,
  rootOnly,
  expanded,
  onToggle,
  root,
  previews = [],
  article = false,
  more = false,
}: {
  readonly children: readonly ReactNode[]
  readonly rootOnly: boolean
  readonly expanded?: boolean
  readonly onToggle?: (open: boolean) => void
  readonly root?: string | undefined
  readonly previews?: readonly Preview[]
  readonly article?: boolean
  readonly more?: boolean
}) {
  if (!children.length) return null
  const count = children.length
  const preview = rootOnly && root && previews.length > 0
  const label = count === 1 ? 'related entry' : 'related entries'

  return (
    <div className="my-4">
      {preview && (
        <>
          <EntryHeading title="No direct match" word={root}>
            {count} {article && count === 1 ? 'related article' : label} for
            this root
          </EntryHeading>

          <div hidden={expanded}>
            {previews.map(({ title, word, text }) => (
              <div
                key={title + word + text}
                className="border-t border-ui-border py-3"
              >
                <div className="flex items-center justify-between">
                  <strong className="font-['Source_Serif_4',Georgia,serif] text-lg font-semibold text-ui-primary">
                    {title}
                  </strong>

                  <bdi
                    lang="ar"
                    dir="rtl"
                    translate="no"
                    className={arabicStyle}
                  >
                    {word}
                  </bdi>
                </div>

                <p
                  dir={article ? 'rtl' : 'ltr'}
                  lang={article ? 'ar' : 'en'}
                  translate={article ? 'no' : undefined}
                  className={`m-0 ${article ? arabicStyle : definitionStyle}`}
                >
                  {getOpening(text)}
                </p>
              </div>
            ))}
          </div>
        </>
      )}

      {rootOnly && !preview && (
        <p className="text-sm text-ui-muted">
          No direct match. See related entries below.
        </p>
      )}

      <details
        open={expanded}
        onToggle={(event) => onToggle?.(event.currentTarget.open)}
      >
        <summary className="group flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-ui-control bg-ui-primary/10 px-3 text-sm font-semibold text-ui-primary hover:bg-ui-primary/15 [&::-webkit-details-marker]:hidden">
          <svg
            aria-hidden="true"
            height="17"
            width="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          >
            <path d="M5 3v15h13M5 9h13" />

            <circle cx="18" cy="9" r="1.6" />

            <circle cx="18" cy="18" r="1.6" />
          </svg>

          {preview
            ? getBrowseLabel(count, article)
            : `Related entries (${count})${more ? ' so far' : ''}`}

          <span className="ms-auto flex [details[open]>&]:rotate-90">
            <Icon name="next" />
          </span>
        </summary>

        {children}
      </details>
    </div>
  )
}
