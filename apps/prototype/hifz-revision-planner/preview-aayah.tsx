import {
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  IconButton,
} from '@scratch-pages/ui'
import type { MushafAyahActivation } from '../src/features/mushaf/mushaf-page'
import { surahNames } from '../src/features/mushaf/surah-names'
import { StudyText } from '../src/features/quran/aayah-sources'
import {
  getArabicTafsir,
  type StudyDefaults,
} from '../src/features/quran/study-works'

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

        <div className="min-h-0 divide-y divide-book-rule overflow-y-auto overscroll-contain px-5 wrap-anywhere [&_h2]:font-book-slab [&_h2]:text-book-mark">
          <p
            className="m-0 py-4 text-2xl leading-loose"
            lang="ar"
            dir="rtl"
            translate="no"
          >
            {text}
          </p>

          {!translation && !tafsir && (
            <p className="leading-relaxed">
              Choose an English translation or Arabic tafsir in{' '}
              <strong>Profile → Translation and tafsir</strong> to see it here.
            </p>
          )}

          {translation && (
            <section aria-label="Translation" className="pb-2">
              <StudyText
                ayah={ayah}
                view={translation}
                label="Translation"
                commentary={false}
              />
            </section>
          )}

          {tafsir && (
            <section aria-label="Tafsir" className="pb-2">
              <StudyText ayah={ayah} view={tafsir} label="Tafsir" commentary />
            </section>
          )}
        </div>
      </DialogContent>
    </DialogRoot>
  )
}
