import { useEffect, useMemo, useState } from 'react'
import { createQulSource } from '../src/features/mushaf/mushaf-pages'
import type { WordReference } from '../src/features/mushaf/mushaf-source'
import { getChapters } from '../src/features/quran/quran-api'
import { getReadingPreferences } from './use-reading-preferences'

export default function VocabularySignInContext({
  page,
  word,
}: {
  readonly page: number
  readonly word: WordReference
}) {
  const [chapter, aayah] = word.split(':')
  const [name, setName] = useState<string>()
  const [arabic, setArabic] = useState<string>()
  const source = useMemo(
    () => createQulSource(undefined, getReadingPreferences()?.edition),
    [],
  )

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    void source
      .loadWords(page, { signal })
      .then((words) => {
        if (!signal.aborted)
          setArabic(words.find((item) => item.ref === word)?.text)
      })
      .catch(() => {
        if (!signal.aborted) setArabic(undefined)
      })
    void getChapters(signal)
      .then((chapters) => {
        if (!signal.aborted)
          setName(chapters.find(({ id }) => String(id) === chapter)?.name)
      })
      .catch(() => {
        if (!signal.aborted) setName(undefined)
      })

    return () => controller.abort()
  }, [chapter, page, source, word])

  return (
    <section
      aria-label="Word you were reading"
      className="rounded-ui-card bg-[#edf3ea] p-4 text-[#152821]"
    >
      <p className="m-0 font-semibold">
        {name ?? `Surah ${chapter}`} ·{' '}
        <bdi>
          {chapter}:{aayah}
        </bdi>
      </p>

      {arabic && (
        <p
          lang="ar"
          dir="rtl"
          className="m-0 text-start text-2xl leading-relaxed"
        >
          {arabic}
        </p>
      )}
    </section>
  )
}
