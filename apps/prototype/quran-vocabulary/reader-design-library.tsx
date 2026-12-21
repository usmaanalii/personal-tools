import { Button } from '@scratch-pages/ui'
import { useState } from 'react'

export const sampleWords = [
  {
    word: 'بِسۡمِ',
    gloss: 'In the name',
    root: 'س م و',
    surah: 'Al-Fatihah',
    page: 1,
    ref: '1:1:1',
  },
  {
    word: 'ٱلرَّحۡمَٰنِ',
    gloss: 'The Most Compassionate',
    root: 'ر ح م',
    surah: 'Al-Fatihah',
    page: 1,
    ref: '1:1:3',
  },
  {
    word: 'ٱلرَّحِيمِ',
    gloss: 'The Most Merciful',
    root: 'ر ح م',
    surah: 'Al-Fatihah',
    page: 1,
    ref: '1:1:4',
  },
  {
    word: 'ٱلۡحَمۡدُ',
    gloss: 'All praise',
    root: 'ح م د',
    surah: 'Al-Fatihah',
    page: 1,
    ref: '1:2:1',
  },
  {
    word: 'ٱلۡكِتَٰبُ',
    gloss: 'The Book',
    root: 'ك ت ب',
    surah: 'Al-Baqarah',
    page: 2,
    ref: '2:2:2',
  },
  {
    word: 'لِّلۡمُتَّقِينَ',
    gloss: 'For those who are mindful of Allah',
    root: 'و ق ي',
    surah: 'Al-Baqarah',
    page: 2,
    ref: '2:2:7',
  },
]

const views = ['Recent', 'By surah', 'By root'] as const

export function ReaderDesignLibrary({
  entries,
  onOpen,
}: {
  readonly entries: readonly (typeof sampleWords)[number][]
  readonly onOpen: (word: (typeof sampleWords)[number]) => void
}) {
  const [view, setView] = useState<(typeof views)[number]>('Recent')
  const [query, setQuery] = useState('')
  const shown = entries.filter((entry) =>
    `${entry.word} ${entry.gloss} ${entry.root}`
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .includes(
        query.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(),
      ),
  )
  function groupName(entry: (typeof sampleWords)[number]) {
    if (view === 'By root') return entry.root
    if (view === 'By surah') return entry.surah

    return 'Recently learned'
  }

  const groups = [...new Set(shown.map(groupName))].map((label) => ({
    label,
    entries: shown.filter((entry) => groupName(entry) === label),
  }))

  return (
    <div className="grid gap-4 pt-3">
      <label className="grid gap-2 text-sm font-semibold">
        Search learned words
        <input
          type="search"
          dir="auto"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          className="box-border min-h-11 w-full rounded-ui-control border border-ui-border bg-ui-background px-3 text-base focus-visible:outline-2 focus-visible:outline-ui-focus"
        />
      </label>
      <fieldset className="m-0 grid min-w-0 grid-cols-3 gap-1 rounded-ui-control border-0 bg-ui-background p-1">
        <legend className="sr-only">Organise learned words</legend>
        {views.map((label) => (
          <Button
            key={label}
            variant="ghost"
            size="compact"
            className="transition-none"
            aria-pressed={view === label}
            onClick={() => setView(label)}
          >
            {label}
          </Button>
        ))}
      </fieldset>
      {shown.length === 0 && (
        <p role="status" className="m-0">
          No words match your search.
        </p>
      )}
      <div className="grid gap-7">
        {groups.map(({ label, entries }) => (
          <section
            key={label}
            aria-label={view === 'By root' ? `Root ${label}` : label}
          >
            <header
              dir={view === 'By root' ? 'rtl' : undefined}
              className="mb-2 flex items-center justify-between gap-2 border-b-2 border-ui-primary pb-2"
            >
              <h3
                lang={view === 'By root' ? 'ar' : undefined}
                className="m-0 text-lg font-bold"
              >
                {label}
              </h3>
              <span dir="ltr" className="text-sm text-ui-muted">
                {entries.length} {entries.length === 1 ? 'word' : 'words'}
              </span>
            </header>
            <ul
              className="m-0 list-none divide-y divide-ui-border p-0"
              // biome-ignore lint/a11y/noRedundantRoles: Safari drops list semantics when list-style is none.
              role="list"
            >
              {entries.map((entry) => (
                <li key={entry.ref} className="grid gap-1 py-2">
                  <span
                    lang="ar"
                    dir="rtl"
                    className="text-2xl leading-relaxed"
                  >
                    {entry.word}
                  </span>
                  <span lang="en" dir="ltr" className="text-base">
                    {entry.gloss}
                  </span>
                  <Button
                    variant="ghost"
                    size="compact"
                    aria-label={`Open ${entry.surah} ${entry.ref} · ${entry.gloss}`}
                    className="justify-self-start underline underline-offset-4"
                    onClick={() => onOpen(entry)}
                  >
                    Open {entry.surah}{' '}
                    <bdi dir="ltr">
                      {entry.ref.split(':').slice(0, 2).join(':')}
                    </bdi>
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
