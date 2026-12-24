import { useId } from 'react'
import type { ReactNode } from 'react'
import { RecallMistakes, RecallSequence } from './study-recall'
import {
  comparisonEntry,
  comparisonPhrases,
  correctedPassage,
  studyEntries,
} from './study-fixtures'

export function CorrectedPassage() {
  return (
    <dl className="study-correction">
      <dt>Remembered</dt>
      <dd>
        {correctedPassage.remembered.passage} ·{' '}
        <bdi lang="ar" dir="rtl">
          {correctedPassage.remembered.term}
        </bdi>
      </dd>
      <dt>Confirmed</dt>
      <dd>
        {correctedPassage.confirmed.passage} ·{' '}
        <bdi lang="ar" dir="rtl">
          {correctedPassage.confirmed.term}
        </bdi>
      </dd>
    </dl>
  )
}

function Fixture({
  title,
  children,
}: {
  readonly title: string
  readonly children: ReactNode
}) {
  const heading = useId()

  return (
    <article aria-labelledby={heading} className="study-example">
      <h2 id={heading}>{title}</h2>
      {children}
    </article>
  )
}

export function FixtureGallery() {
  return (
    <main className="study-shell">
      <header className="study-header">
        <h1>Study Library fixtures</h1>
        <p>
          Synthetic study notes with Quran text from the bundled QUL Mushaf.
        </p>
      </header>
      <div className="study-gallery">
        <Fixture title="Find an entry">
          <p>
            Search for <bdi lang="ar">وصية</bdi> or “Luqman advice” to find
            Luqmān 13.
          </p>
        </Fixture>
        <Fixture title="Read a detailed answer">
          <p lang="ar" dir="rtl">
            {comparisonEntry.title}
          </p>
          <p dir="auto">{comparisonEntry.answer}</p>
        </Fixture>
        <Fixture title="Browse a Surah">
          <p>Al-Fatḥ 2 is a follow-up to Al-Fatḥ 1. Both are on page 511.</p>
          {studyEntries
            .filter(({ id }) => id.startsWith('fat-h'))
            .map(({ id, title }) => (
              <p key={id} lang="ar" dir="rtl">
                {title}
              </p>
            ))}
        </Fixture>
        <Fixture title="Compare passages">
          {comparisonPhrases.map(({ aayah, opening, next }) => (
            <p key={aayah} lang="ar" dir="rtl">
              {aayah} · {opening} {next}
            </p>
          ))}
        </Fixture>
        <Fixture title="Capture an entry">
          <p lang="ar" dir="rtl">
            ما خاتمة الآية؟
          </p>
          <p>Ṭā Hā 119 · Pending answer</p>
        </Fixture>
        <Fixture title="Import a structured answer">
          <CorrectedPassage />
          <p>Review the confirmed occurrence before saving.</p>
        </Fixture>
        <Fixture title="Practise recall">
          <p>Maryam 65–66 · Transition into the next aayah</p>
          <RecallSequence showStep />
          <RecallMistakes />
        </Fixture>
      </div>
    </main>
  )
}
