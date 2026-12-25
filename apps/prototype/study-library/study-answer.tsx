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
        <fieldset className="flex flex-wrap items-center gap-2 m-0 min-w-0 border-0 p-0">
          <legend className="sr-only">Answer format</legend>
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
        <table className="w-full table-fixed border-collapse [&_:is(th,td)]:border-b [&_:is(th,td)]:border-study-rule [&_:is(th,td)]:p-2 [&_:is(th,td)]:text-start [&_thead_th]:bg-study-paper [&_th:first-child]:w-[24%] [&_td]:font-study-arabic [&_td]:text-[1.2em] [&_td]:leading-[1.6] [&_mark]:rounded-sm [&_mark]:bg-study-accent [&_mark]:px-1 [&_mark]:text-study-inverse">
          <caption className="sr-only">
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
        <p className="min-w-0 max-w-prose" dir="auto">
          {entry.answer}
        </p>
      )}
      {entry.occurrence && (
        <details className="w-full border-y border-study-rule [&_summary]:cursor-pointer [&_summary]:py-3 [&_summary]:font-bold [&_dl]:grid [&_dl]:grid-cols-[auto_minmax(0,1fr)] [&_dl]:gap-x-3 [&_dl]:gap-y-2 [&_dl]:pb-3 [&_dd]:ms-0">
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
