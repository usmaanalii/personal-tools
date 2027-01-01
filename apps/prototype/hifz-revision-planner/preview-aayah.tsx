import { useLayoutEffect } from 'react'
import {
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  IconButton,
} from '@scratch-pages/ui'
import type { MushafAyahActivation } from '../src/features/mushaf/mushaf-page'
import { surahNames } from '../src/features/mushaf/surah-names'
import {
  type StudyEntryProps,
  StudyText,
} from '../src/features/quran/aayah-sources'
import {
  getArabicTafsir,
  type StudyDefaults,
} from '../src/features/quran/study-works'
import { dialogSummary } from './recitation-styles'

function PreviewWork({ title, children }: StudyEntryProps) {
  return (
    <details open>
      <summary
        className={`${dialogSummary} box-border bg-transparent! focus-visible:-outline-offset-2`}
      >
        <bdi className="min-w-0 flex-1 text-start">{title}</bdi>
      </summary>

      {children}
    </details>
  )
}

export function PreviewAayah({
  marker,
  text,
  sources,
  onClose,
}: {
  readonly marker: MushafAyahActivation
  readonly text: string
  readonly sources: StudyDefaults | undefined
  readonly onClose: () => void
}) {
  const { ayah, trigger } = marker
  const surah = surahNames[Number(ayah.split(':')[0]) - 1]
  const translation = sources?.translation
  const tafsir = getArabicTafsir(sources)

  useLayoutEffect(() => {
    // A long press can send a synthetic click to the newly opened dialog.
    const preventTap = (event: TouchEvent) => event.preventDefault()
    trigger.addEventListener('touchend', preventTap, {
      passive: false,
      once: true,
    })

    return () => trigger.removeEventListener('touchend', preventTap)
  }, [trigger])

  return (
    <DialogRoot
      defaultOpen
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        overlayClassName="z-52! bg-book-ink/50!"
        className="book-panel z-53! flex max-w-[calc(100%-4rem)] flex-col"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          trigger.focus({ preventScroll: true })
        }}
      >
        <header className="flex items-center justify-between gap-2 border-0 border-b border-solid border-book-margin py-2 pr-2 pl-5">
          <div>
            <DialogTitle className="m-0 font-book-slab text-xl">
              Aayah {ayah}
            </DialogTitle>

            <p className="m-0 text-sm text-book-muted">
              <bdi lang="ar" dir="rtl">
                {surah}
              </bdi>

              {(translation || tafsir) && ' · Quran Foundation'}
            </p>
          </div>

          <DialogClose asChild>
            <IconButton icon="close" label="Close aayah details" />
          </DialogClose>
        </header>

        <p
          className="m-0 max-h-[40dvh] shrink-0 overflow-y-auto overscroll-contain px-5 py-4 text-2xl leading-loose wrap-anywhere"
          lang="ar"
          dir="rtl"
          translate="no"
        >
          {text}
        </p>

        <div className="mx-5 min-h-0 divide-y divide-book-rule overflow-y-auto overscroll-contain border-0 border-t border-solid border-book-rule pb-2 wrap-anywhere">
          {!translation && !tafsir && (
            <p className="leading-relaxed">
              Choose an English translation or Arabic tafsir in{' '}
              <strong>Profile → Translation and tafsir</strong> to see it here.
            </p>
          )}

          {translation && (
            <section aria-label="Translation">
              <StudyText
                Entry={PreviewWork}
                ayah={ayah}
                view={translation}
                label="Translation"
                commentary={false}
              />
            </section>
          )}

          {tafsir && (
            <section aria-label="Tafsir">
              <StudyText
                Entry={PreviewWork}
                ayah={ayah}
                view={tafsir}
                label="Tafsir"
                commentary
              />
            </section>
          )}
        </div>
      </DialogContent>
    </DialogRoot>
  )
}
