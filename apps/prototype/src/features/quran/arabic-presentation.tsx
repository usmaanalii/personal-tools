export function ArabicFont() {
  return (
    // Keep the optional web font outside the lazy module's CSS preload.
    <link
      rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Noto+Naskh+Arabic:wght@400;500;600;700&display=swap"
    />
  )
}

export const arabicFontClassName =
  "font-['Noto_Naskh_Arabic',serif] font-medium"

export const verseArabicClassName = `${arabicFontClassName} m-0 mt-[4px] text-right text-[27px] leading-[1.9] text-ui-foreground [word-spacing:2px] [@media(max-width:760px)]:text-[28px]`

export const quranWordClassName =
  'relative inline-block min-h-[44px] min-w-[44px] rounded-ui-control border-0 bg-transparent px-[4px] py-0 align-baseline [font:inherit] whitespace-nowrap text-inherit hover:bg-ui-background aria-pressed:bg-ui-background aria-pressed:[box-shadow:inset_0_-2px_var(--theme-primary)] focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ui-focus'

export const ayahMarkClassName =
  'mr-[7px] text-[15px] whitespace-nowrap text-ui-muted'
