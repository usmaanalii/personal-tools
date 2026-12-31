import { coverWords } from './draft-words'
import { backButton } from './recitation-styles'
import { parseLocator, type ResearchAnswer } from './research-answers'

export function ResearchEvidence({
  entry,
  terms,
}: {
  readonly terms: ReadonlySet<string>
  readonly entry: ResearchAnswer['verified']['entry']
}) {
  return (
    <>
      <strong className="text-sm text-book-mark">Sources · Unchecked</strong>

      {entry.sources.map(({ label, locator }, index) => {
        const source = parseLocator(locator)

        if (!source) return null

        return (
          <div key={label + locator} className="my-2 grid gap-1">
            <span>Source {index + 1}</span>

            <strong dir="auto">{coverWords(label, terms)}</strong>

            <span dir="auto">{coverWords(source.position, terms)}</span>

            <a
              className={backButton}
              href={source.url}
              target="_blank"
              rel="noreferrer"
            >
              Open source {index + 1} on Qaf
            </a>
          </div>
        )
      })}

      {entry.details.map((detail) => (
        <div key={detail.title}>
          <strong dir="auto">
            {detail.sourceNumbers.length
              ? coverWords(detail.title, terms)
              : 'Memory aid'}
          </strong>

          {!!detail.sourceNumbers.length && (
            <span> · Source {detail.sourceNumbers.join(', ')}</span>
          )}

          <p dir="auto" className="font-serif text-lg leading-relaxed">
            {coverWords(detail.text, terms)}
          </p>
        </div>
      ))}
    </>
  )
}
