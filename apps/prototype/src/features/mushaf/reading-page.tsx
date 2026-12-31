import { MushafPage, type MushafPageProps } from './mushaf-page'

export function ReadingPage({
  controlsOpen,
  setControlsOpen,
  onWordActivate,
  onAyahActivate,
  showAyahDetails = false,
  ...page
}: Omit<MushafPageProps, 'children' | 'onAyahTap'> & {
  readonly controlsOpen: boolean
  readonly setControlsOpen: (visible: boolean) => void
}) {
  const adaptive = page.reading?.layout === 'adaptive'

  return (
    <div
      key={page.number}
      className={
        adaptive
          ? 'flex h-dvh min-h-0 w-full scroll-pt-14 items-start justify-center overflow-x-hidden overflow-y-auto pt-14 lg:pr-(--reading-sidebar) [&>div]:max-w-2xl'
          : 'flex w-full flex-1 items-center justify-center overflow-clip [--mushaf-available-height:100cqh] portrait:[container-type:size] [@media(min-height:36rem)]:[container-type:size] [@media(min-height:36rem)]:landscape:[&>div]:max-w-(--mushaf-width-limit) lg:before:flex-1 lg:after:flex-1 lg:after:min-w-(--reading-sidebar) lg:[&>div]:shrink'
      }
    >
      <MushafPage
        {...page}
        onWordElement={(ref, element) => {
          page.onWordElement?.(ref, element)

          if (adaptive && controlsOpen && page.highlightedWords?.includes(ref))
            element?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        }}
        showAyahDetails={showAyahDetails}
        onAyahTap={() => setControlsOpen(false)}
        onAyahActivate={
          onAyahActivate &&
          ((marker) => {
            setControlsOpen(true)
            onAyahActivate(marker)
          })
        }
        onWordActivate={
          onWordActivate &&
          ((word) => {
            setControlsOpen(true)
            onWordActivate(word)
          })
        }
      >
        <button
          type="button"
          aria-expanded={controlsOpen}
          aria-label={
            controlsOpen ? 'Hide page controls' : 'Show page controls'
          }
          className="absolute inset-0 w-full cursor-pointer border-0 bg-transparent before:absolute before:top-1/2 before:left-1/2 before:h-dvh before:w-[calc(100vw+var(--reading-sidebar,0px))] before:-translate-1/2 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ui-focus"
          onClick={() => setControlsOpen(!controlsOpen)}
        />
      </MushafPage>
    </div>
  )
}
