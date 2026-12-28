import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  DialogRoot,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
  Icon,
  IconButton,
} from '@scratch-pages/ui'
import { useReadingEdition } from '../src/app/reading-settings'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { MushafPage } from '../src/features/mushaf/mushaf-page'
import {
  editionLabels,
  type MushafPageAssets,
} from '../src/features/mushaf/mushaf-source'
import {
  getRangePages,
  getReferencedWords,
  getAayahReference,
} from '../src/features/study/study-mushaf-location'
import { containsWord, type AayahRange } from './enrolment'
import { getAssignedPassage } from './practice-passages'
import { backButton } from './recitation-styles'

export function PassagePreview({ range }: { readonly range: AayahRange }) {
  return (
    <DialogRoot>
      <DialogTrigger
        className={backButton}
        aria-label={`Preview passage ${getAssignedPassage(range)}`}
      >
        <Icon name="read" /> Preview passage
      </DialogTrigger>

      <DialogContent className="flex h-fit flex-col">
        <PreviewPages range={range} />
      </DialogContent>
    </DialogRoot>
  )
}

function PreviewPages({ range }: { readonly range: AayahRange }) {
  const edition = useReadingEdition()
  const source = useMemo(() => createEditionSource(edition), [edition])
  const client = useAccountQueryClient()
  const [index, setIndex] = useState(0)
  const first = range.first_aayah.join(':')
  const last = range.last_aayah.join(':')
  const { data: pages, isError } = useQuery(
    {
      queryKey: ['preview', source.id, first, last],
      queryFn: ({ signal }) =>
        getRangePages(source, range.first_aayah, range.last_aayah, signal),
    },
    client,
  )
  const page = pages?.[index]
  const [loaded, setLoaded] = useState<MushafPageAssets>()
  const ready = loaded && loaded.number === page
  const refs = ready
    ? getReferencedWords(loaded)
        .map(({ ref }) => ref)
        .filter((ref) => containsWord(range, ref))
    : []
  const unsupported =
    ready &&
    (!refs.length ||
      (index === 0 && !refs.some((ref) => getAayahReference(ref) === first)) ||
      (page === pages?.at(-1) &&
        !refs.some((ref) => getAayahReference(ref) === last)))
  const unavailable = isError || unsupported

  return (
    <>
      <div className="flex items-center justify-between gap-1 bg-book-paper p-2 text-book-ink">
        <div>
          <DialogTitle className="m-0 wrap-anywhere font-book-slab text-lg">
            {getAssignedPassage(range)}
          </DialogTitle>

          <span className="text-sm" role="status">
            {editionLabels[edition]}

            {page && ` · Page ${page}`}
          </span>
        </div>

        {pages && pages.length > 1 && (
          <>
            <IconButton
              icon="previous"
              label="Next page"
              disabled={index === pages.length - 1}
              onClick={() => setIndex(index + 1)}
            />

            <IconButton
              icon="next"
              label="Previous page"
              disabled={!index}
              onClick={() => setIndex(index - 1)}
            />
          </>
        )}

        <DialogClose asChild>
          <IconButton icon="close" label="Close preview" />
        </DialogClose>
      </div>

      {unavailable && (
        <p className="p-3" role="alert">
          Couldn’t locate this passage in {editionLabels[edition]}. Use the
          reference above.
        </p>
      )}

      {!unavailable && page && (
        <div className="flex justify-center [--mushaf-available-height:calc(90dvh-5rem)] [&>.mushaf-sheet]:max-w-(--mushaf-width-limit)">
          <MushafPage
            number={page}
            source={source}
            onPageReady={setLoaded}
            highlightedWords={refs}
            recoveryActions={<p>Use the reference above or retry the page.</p>}
          />
        </div>
      )}
    </>
  )
}
