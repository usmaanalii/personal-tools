import {
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  Icon,
  IconButton,
} from '@scratch-pages/ui'
import { chapters } from '../src/features/mushaf/surah-names'
import { formatBookDate } from './book-date'
import type { BookPage, Reading } from './enrolment'
import { sortMarks } from './practice'
import { getAssignedPassage } from './practice-passages'
import { readingTime } from './reading-insights'
import { dueLabel } from './reading-link'
import { backButton } from './recitation-styles'

export function ReadingStudyQuestions({
  page,
  read,
}: {
  readonly page: BookPage
  readonly read: Reading
}) {
  const { marks } = read

  if (!marks?.length) return null

  const count = `${marks.length} ${marks.length === 1 ? 'draft' : 'drafts'}`
  const reading = [
    `Page ${page.page}`,
    `${formatBookDate(read.completed_date)} ${read.completed_date.slice(0, 4)}`,
    readingTime(read),
    dueLabel(read),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <DialogRoot>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`Study questions, ${count}, ${reading}`}
          className="flex min-h-11 cursor-pointer items-center gap-2 border-0 border-t border-dashed border-book-rule bg-transparent px-0 font-sans text-sm font-semibold text-book-mark hover:bg-book-wash"
        >
          <span>Study questions</span>

          <span className="ms-auto text-book-ink">{count}</span>

          <Icon name="next" />
        </button>
      </DialogTrigger>

      <DialogContent className="book-dialog bg-book-paper! text-book-ink! px-3 pb-3">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-book-paper py-2">
          <DialogTitle className="m-0! font-book-slab! text-lg! text-book-ink!">
            Study questions
          </DialogTitle>

          <DialogClose asChild>
            <IconButton icon="close" label="Close study questions" />
          </DialogClose>
        </header>

        <p className="mt-0 mb-3 text-sm text-book-muted">{reading}</p>

        <div className="flex items-center justify-between gap-2 border-0 border-t border-solid border-book-rule py-3">
          <strong className="font-book-slab">
            {chapters[page.first_aayah[0] - 1]} · {getAssignedPassage(page)}
          </strong>

          <span className="shrink-0 text-sm text-book-muted">{count}</span>
        </div>

        {sortMarks(marks).map(({ ref, kind }) => {
          const [, aayah, word] = ref.split(':')

          return (
            <div
              key={ref}
              className="border-0 border-t border-solid border-book-rule py-3"
            >
              <strong className="text-sm">
                {ref} · {kind}
              </strong>

              <p
                lang="ar"
                dir="rtl"
                className="my-2 font-serif text-2xl leading-loose"
              >
                ما الكلمة رقم {word} في الآية {aayah}؟
              </p>
            </div>
          )
        })}

        <DialogClose asChild>
          <button type="button" className={backButton}>
            Review later
          </button>
        </DialogClose>
      </DialogContent>
    </DialogRoot>
  )
}
