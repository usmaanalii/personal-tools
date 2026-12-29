import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'

export function WordContent({ word }: { word: QuranWord }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: This groups live word text, not form controls.
    <div
      role="group"
      aria-label="Word summary"
      aria-live="polite"
      aria-atomic="true"
      className="flex min-w-0 flex-1 items-center justify-between gap-3 text-sm"
    >
      <p className="m-0 min-w-0 font-['Source_Serif_4',Georgia,serif] text-[1.6rem] leading-tight font-semibold tracking-tight wrap-anywhere">
        {word.meaning ?? 'Meaning unavailable for this word.'}
      </p>

      <div className="max-w-1/2 shrink-0 text-right">
        <p
          className="m-0 [font:600_34px/1.5_'Noto_Naskh_Arabic',serif]"
          lang="ar"
          dir="rtl"
          translate="no"
        >
          {word.arabic}
        </p>

        <p className="m-0 text-ui-muted wrap-anywhere">
          {word.transliteration ?? 'Transliteration unavailable'}
        </p>
      </div>
    </div>
  )
}
