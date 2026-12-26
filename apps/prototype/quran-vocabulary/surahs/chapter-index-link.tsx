import { arabicFontClassName } from '../../src/features/quran/arabic-presentation'
import type { Chapter } from '../../src/features/quran/quran-api'

export function ChapterIndexLink({
  chapter,
  href,
  page,
}: {
  readonly chapter: Chapter
  readonly href: string
  readonly page: number
}) {
  return (
    <a
      href={href}
      className="grid min-h-16 grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 border-b border-ui-border px-2 py-3 text-ui-foreground no-underline hover:bg-ui-background focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ui-focus"
    >
      <span className="col-start-2 grid min-w-0 gap-1">
        <span
          lang="ar"
          dir="rtl"
          translate="no"
          className={`${arabicFontClassName} wrap-anywhere text-start text-xl`}
        >
          {chapter.arabic}
        </span>

        <span className="wrap-anywhere text-sm text-ui-muted">
          {chapter.name}
        </span>
      </span>

      <span className="col-start-1 row-start-1 text-center text-sm text-ui-muted tabular-nums">
        {chapter.id}
      </span>

      <span className="col-start-3 row-start-1 text-sm text-ui-muted tabular-nums">
        Page {page}
      </span>
    </a>
  )
}
