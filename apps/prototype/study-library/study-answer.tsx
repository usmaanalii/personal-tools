import { StudyButton } from './study-button'
import { useState } from 'react'
import {
  comparisonEntry,
  comparisonPhrases,
  type StudyEntry,
} from './study-fixtures'

export function StudyAnswer({
  entry,
  assetBaseUrl,
}: {
  readonly entry: StudyEntry
  readonly assetBaseUrl: string
}) {
  const [visual, setVisual] = useState(false)
  const comparison = entry.id === comparisonEntry.id

  if (!entry.answer) return <p>Question saved for review. Answer pending.</p>

  return (
    <>
      {comparison && (
        <fieldset className="study-actions study-answer-format">
          <legend className="study-visually-hidden">Answer format</legend>
          <StudyButton
            variant="ghost"
            aria-pressed={!visual}
            onClick={() => setVisual(false)}
          >
            Dense answer
          </StudyButton>
          <StudyButton
            variant="ghost"
            aria-pressed={visual}
            onClick={() => setVisual(true)}
          >
            Visual comparison
          </StudyButton>
        </fieldset>
      )}
      {visual ? (
        <table className="study-comparison">
          <caption className="study-visually-hidden">
            {comparisonEntry.occurrence.passage}
          </caption>
          <thead>
            <tr>
              <th scope="col">Aayah</th>
              <th scope="col">Opening</th>
              <th scope="col">What follows</th>
            </tr>
          </thead>
          <tbody>
            {comparisonPhrases.map(({ aayah, shape, opening, next }) => (
              <tr key={aayah}>
                <th scope="row">
                  <span aria-hidden="true">{shape} </span>
                  <bdi>{aayah}</bdi>
                </th>
                <td lang="ar" dir="rtl">
                  <mark>{opening}</mark>
                </td>
                <td lang="ar" dir="rtl">
                  {next}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="study-prose" dir="auto">
          {entry.answer}
        </p>
      )}
      {entry.occurrence && (
        <details className="study-sources">
          <summary>Sources</summary>
          <dl>
            <dt>Checked wording</dt>
            <dd>
              <a
                href={`${assetBaseUrl}p${entry.occurrence.page}.json`}
                target="_blank"
                rel="noreferrer"
              >
                QUL page {entry.occurrence.page}
              </a>
            </dd>
            {comparison && (
              <>
                <dt>Al-Mufradāt</dt>
                <dd>Named reference · Unchecked</dd>
              </>
            )}
          </dl>
        </details>
      )}
    </>
  )
}
