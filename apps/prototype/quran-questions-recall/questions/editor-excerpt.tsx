import { Fragment, type ReactNode } from 'react'
import type { MushafPageProps } from '@prototype/src/features/mushaf/mushaf-page'
import type { WordReference } from '@prototype/src/features/mushaf/mushaf-source'
import { arabicFontClassName } from '@prototype/src/features/quran/arabic-presentation'
import {
  getAayahReference,
  type getReferencedWords,
} from '@prototype/src/features/study/study-mushaf-location'

export type ExcerptWords = Readonly<ReturnType<typeof getReferencedWords>>
const excerptLength = 9

export function EditorExcerpt({
  reference,
  words,
  concealedWords,
  selected,
  label = reference,
  children,
}: {
  readonly reference: string
  readonly label?: string
  readonly children?: ReactNode
  readonly words: ExcerptWords
  readonly concealedWords?: MushafPageProps['concealedWords']
  readonly selected: WordReference | null
}) {
  const aayah = words.filter(({ ref }) => getAayahReference(ref) === reference)
  const position = aayah.findIndex(({ ref }) => ref === selected)
  const start = Math.max(
    0,
    Math.min(
      position - Math.floor(excerptLength / 2),
      aayah.length - excerptLength,
    ),
  )
  const end = start + excerptLength

  return (
    <section aria-label={label}>
      <div className="text-right font-semibold text-ui-primary">
        <bdi>{label}</bdi>
      </div>

      <p
        dir="rtl"
        lang="ar"
        className={`${arabicFontClassName} m-0 wrap-anywhere text-2xl leading-loose`}
      >
        {start > 0 && '… '}

        {aayah.slice(start, end).map(({ ref, text }, index) => {
          const content = concealedWords?.includes(ref) ? (
            <>
              <span className="sr-only" lang="en" dir="ltr">
                Missing word
              </span>

              <span aria-hidden="true">…</span>
            </>
          ) : (
            text
          )

          return (
            <Fragment key={ref}>
              {index > 0 && ' '}

              {selected && ref !== selected ? (
                content
              ) : (
                <mark className="bg-orange-200/60 text-ui-foreground underline decoration-orange-400 decoration-2 underline-offset-8">
                  {content}
                </mark>
              )}
            </Fragment>
          )
        })}

        {end < aayah.length && ' …'}
      </p>

      {children}
    </section>
  )
}
