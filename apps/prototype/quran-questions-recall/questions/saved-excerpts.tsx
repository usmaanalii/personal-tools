import { useEffect, useMemo, useState } from 'react'
import { useReadingEdition } from '@prototype/src/app/reading-settings'
import { getStudyPassageWord } from '@prototype/src/features/study/study-mushaf-location'
import {
  formatPassage,
  studyPassageKey,
  type StudyPassage,
} from '@prototype/src/features/study/study-passages'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { loadAayah } from './location-picker'
import { EditorExcerpt, type ExcerptWords } from './editor-excerpt'

function SavedExcerpt({ passage }: { readonly passage: StudyPassage }) {
  const reading = useReadingEdition()
  const edition = passage.location?.edition ?? reading
  const [words, setWords] = useState<ExcerptWords | null>()
  const reference = formatPassage(passage)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    void loadAayah(passage, edition, signal)
      .then((result) => {
        if (!signal.aborted) setWords(result)
      })
      .catch(() => {
        if (!signal.aborted) setWords(null)
      })

    return () => controller.abort()
  }, [passage, edition])

  if (words === null)
    return <p role="status">{reference} · Excerpt unavailable</p>
  if (!words) return <p role="status">Loading {reference}…</p>

  return (
    <EditorExcerpt
      reference={reference}
      words={words}
      selected={getStudyPassageWord(passage)}
    />
  )
}

export function SavedExcerpts({
  question,
}: {
  readonly question: StudyQuestion
}) {
  const { surah, aayah, edition, page, word } = question
  const primary = useMemo(() => {
    if (!surah || !aayah || !edition || !page) return

    return {
      surah,
      start: aayah,
      end: aayah,
      location: {
        edition,
        page,
        ...(word && { occurrence: Number(word.split(':')[2]) }),
      },
    }
  }, [surah, aayah, edition, page, word])

  return (
    <>
      {primary && <SavedExcerpt passage={primary} />}

      {question.passages?.map((passage) =>
        passage.start === passage.end ? (
          <SavedExcerpt key={studyPassageKey(passage)} passage={passage} />
        ) : (
          <bdi key={studyPassageKey(passage)}>{formatPassage(passage)}</bdi>
        ),
      )}
    </>
  )
}
