import {
  Button,
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  IconButton,
} from '@scratch-pages/ui'
import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { getVersePageNumber } from '../src/features/quran/reading-location'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import type { MushafAyahActivation } from '../src/features/mushaf/mushaf-page'
import {
  quranWordClassName,
  verseArabicClassName,
} from '../src/features/quran/arabic-presentation'
import { getVersePage } from '../src/features/quran/quran-api'
import { vocabularyTypeClassName } from './vocabulary-type'

export function AayahDialog({
  marker,
  onClose,
}: {
  readonly marker: MushafAyahActivation
  readonly onClose: () => void
}) {
  const client = useAccountQueryClient()
  const [index, setIndex] = useState(0)
  const next = useRef<HTMLButtonElement>(null)
  const previous = useRef<HTMLButtonElement>(null)
  const { ayah, trigger } = marker
  const result = useQuery(
    {
      queryKey: ['vocabulary-aayah', ayah],
      queryFn: async ({ signal }) => {
        const [chapter, number] = ayah.split(':').map(Number)

        if (!chapter || !number) throw new Error('Invalid aayah reference')

        const page = await getVersePage(
          {
            chapter,
            page: getVersePageNumber(number),
            include: ['words'],
          },
          signal,
        )
        const verse = page.items.find((item) => item.number === number)

        if (!verse) throw new Error('Aayah unavailable')

        return { verse, translationName: page.translationName }
      },
    },
    client,
  )
  const verse = result.data?.verse
  const words = verse?.words
  const selected = words?.[index]

  return (
    <DialogRoot
      defaultOpen
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        className={`${vocabularyTypeClassName} flex flex-col`}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          trigger.focus({ preventScroll: true })
        }}
      >
        <header className="flex items-center justify-between px-4 py-2">
          <DialogTitle className="m-0 text-lg">Aayah {ayah}</DialogTitle>

          <DialogClose asChild>
            <IconButton label="Close aayah details" icon="close" />
          </DialogClose>
        </header>

        <div className="min-h-0 overflow-auto overscroll-contain px-5 pb-4">
          {result.isPending && <p role="status">Loading aayah…</p>}

          {verse && (
            <>
              <div
                className={verseArabicClassName}
                lang="ar"
                dir="rtl"
                translate="no"
              >
                {words?.map((word, position) => (
                  <button
                    key={word.position}
                    type="button"
                    className={quranWordClassName}
                    aria-pressed={position === index}
                    onClick={() => setIndex(position)}
                  >
                    {word.arabic}
                  </button>
                )) ?? verse.arabic}
              </div>

              <p className="mb-1 leading-relaxed">{verse.translation}</p>

              <p className="m-0 text-sm text-ui-muted">
                {result.data?.translationName}
              </p>
            </>
          )}

          {(result.isError || (verse && !words)) && (
            <>
              <p role="alert">
                {verse
                  ? 'Word meanings unavailable.'
                  : 'Could not load this aayah.'}
              </p>

              <Button onClick={() => void result.refetch()}>Retry</Button>
            </>
          )}
        </div>

        {words && selected && (
          <div className="flex items-center justify-between gap-2 border-t border-ui-border bg-ui-background p-3">
            <IconButton
              ref={next}
              icon="previous"
              label="Next word"
              disabled={index === words.length - 1}
              onClick={() => {
                if (index === words.length - 2) previous.current?.focus()

                setIndex(index + 1)
              }}
            />

            <div role="status" className="min-w-0 text-center wrap-anywhere">
              <div className="text-sm text-ui-muted">
                Word {selected.position} of {words.length}
              </div>

              <div lang="ar" dir="rtl" className="text-3xl leading-relaxed">
                {selected.arabic}
              </div>

              <div>{selected.meaning ?? 'Meaning unavailable'}</div>
            </div>

            <IconButton
              ref={previous}
              icon="next"
              label="Previous word"
              disabled={index === 0}
              onClick={() => {
                if (index === 1) next.current?.focus()

                setIndex(index - 1)
              }}
            />
          </div>
        )}
      </DialogContent>
    </DialogRoot>
  )
}
