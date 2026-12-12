import { Button } from '@scratch-pages/ui'
import type { Chapter } from '../src/features/quran/quran-api'
import { Icon } from './reader-icon'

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
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-2 text-sm">
        <Button
          variant="outline"
          size="compact"
          disabled={page === 1}
          onClick={onPreviousPage}
        >
          Previous verses
        </Button>
        <span>Page {page}</span>
        <Button
          variant="outline"
          size="compact"
          disabled={!hasNextPage}
          onClick={onNextPage}
        >
          Next verses
        </Button>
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
          <Icon name="back" size={17} />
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
          <Icon name="next" size={17} />
        </Button>
      </div>
    </>
  )
}
