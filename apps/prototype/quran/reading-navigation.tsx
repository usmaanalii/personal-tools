import { Button, Icon, IconButton } from '@scratch-pages/ui'
import type { Chapter } from '../src/features/quran/quran-api'

type AdjacentChapter = Pick<Chapter, 'id' | 'name'>

export function ReadingNavigation({
  page,
  hasNextPage,
  previousChapter,
  nextChapter,
  onPreviousPage,
  onNextPage,
  onOpenChapter,
}: {
  readonly page: number
  readonly hasNextPage: boolean
  readonly previousChapter: AdjacentChapter | undefined
  readonly nextChapter: AdjacentChapter | undefined
  readonly onPreviousPage: () => void
  readonly onNextPage: () => void
  readonly onOpenChapter: (id: number) => void
}) {
  return (
    <>
      <div className="flex items-center justify-center gap-2 py-2 text-sm">
        <IconButton
          icon="previous"
          label="Previous verses"
          disabled={page === 1}
          onClick={onPreviousPage}
        />

        <span>Page {page}</span>

        <IconButton
          icon="next"
          label="Next verses"
          disabled={!hasNextPage}
          onClick={onNextPage}
        />
      </div>

      <div className="grid grid-cols-2 items-center gap-2 border-0 border-t border-solid border-ui-border pt-2">
        <Button
          variant="ghost"
          className="min-w-0 flex-1 basis-40"
          disabled={!previousChapter}
          onClick={() => {
            if (previousChapter) onOpenChapter(previousChapter.id)
          }}
        >
          <Icon name="back" />

          <span className="min-w-0 text-left wrap-anywhere">
            <span className="block text-xs whitespace-nowrap">PREVIOUS</span>

            {previousChapter?.name ?? 'Beginning'}
          </span>
        </Button>

        <Button
          variant="ghost"
          className="min-w-0 flex-1 basis-40"
          disabled={!nextChapter}
          onClick={() => {
            if (nextChapter) onOpenChapter(nextChapter.id)
          }}
        >
          <span className="min-w-0 text-right wrap-anywhere">
            <span className="block text-xs whitespace-nowrap">NEXT</span>

            {nextChapter?.name ?? 'End of Quran'}
          </span>

          <Icon name="forward" />
        </Button>
      </div>
    </>
  )
}
