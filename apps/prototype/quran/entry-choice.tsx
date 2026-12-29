import { type ReactNode, useState } from 'react'
import { Icon } from '@scratch-pages/ui'

export const definitionStyle =
  "font-['Source_Serif_4',Georgia,serif] text-[1.19rem] leading-[1.48]"
export const titleStyle =
  "font-['Source_Serif_4',Georgia,serif] text-[1.55rem] leading-tight font-semibold tracking-tight"
export const arabicStyle =
  "font-['Noto_Naskh_Arabic',serif] text-[1.4rem] leading-[1.8]"

export function EntryHeading({
  title,
  word,
  children,
}: {
  readonly title: string
  readonly word: string
  readonly children?: ReactNode
}) {
  return (
    <div className="my-4 flex items-center justify-between gap-x-2">
      <div>
        <h3 className={`m-0 ${titleStyle}`}>{title}</h3>

        <div className="text-sm text-ui-muted">{children}</div>
      </div>

      <bdi
        lang="ar"
        dir="rtl"
        translate="no"
        className={`${arabicStyle} max-w-1/2 shrink-0 text-[1.85rem]! font-semibold`}
      >
        {word}
      </bdi>
    </div>
  )
}

export function EntryExpansion({
  expanded,
  onChange,
  identity,
}: {
  readonly expanded: boolean
  readonly onChange: (expanded: boolean) => void
  readonly identity?: string
}) {
  const label = expanded ? 'Show less' : 'Read more'

  return (
    <button
      type="button"
      aria-label={identity ? `${label} · ${identity}` : undefined}
      aria-expanded={expanded}
      onClick={() => onChange(!expanded)}
      className="inline-flex min-h-11 cursor-pointer items-center gap-2 border-0 bg-transparent px-0 font-ui-body text-sm font-semibold text-ui-primary underline-offset-4 hover:underline after:mb-1 after:size-2 after:rotate-45 after:border-r after:border-b after:border-current aria-expanded:after:mt-2 aria-expanded:after:-rotate-[135deg]"
    >
      {label}
    </button>
  )
}

export function getOpening(text: string, limit = 66) {
  const trimmed = text.trim()

  if (trimmed.length <= limit) return trimmed

  const words = trimmed.slice(0, limit).replace(/\s+\S*$/u, '')

  return `${words} …`
}

export function EntryChoice({
  number,
  opening,
  arabic = false,
  children,
}: {
  readonly number: number
  readonly opening: string
  readonly arabic?: boolean
  readonly children: ReactNode
}) {
  const [open, setOpen] = useState(false)

  return (
    <div className="border-t border-ui-border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="group flex min-h-11 w-full cursor-pointer items-start gap-3 border-0 bg-transparent px-0 py-3 text-start text-ui-foreground hover:text-ui-primary aria-expanded:text-ui-primary"
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ui-primary/10 font-ui-body text-sm font-semibold text-ui-primary group-aria-expanded:bg-ui-primary group-aria-expanded:text-ui-on-primary">
          {number}
        </span>{' '}
        <span
          lang={arabic ? 'ar' : 'en'}
          dir={arabic ? 'rtl' : 'ltr'}
          translate={arabic ? 'no' : undefined}
          className={`min-w-0 flex-1 font-semibold ${arabic ? arabicStyle : definitionStyle}`}
        >
          {opening}
        </span>
        <span className="mt-1 text-ui-primary group-aria-expanded:[&_path:last-child]:hidden">
          <Icon name="add" />
        </span>
      </button>

      {open && <div className="ps-10 pb-3">{children}</div>}
    </div>
  )
}
