import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { JSON_SCHEMA, load } from 'js-yaml'
import { readDesignRecords } from './records.mjs'

function markdown(contents) {
  return [
    '<div className="min-w-0 overflow-x-auto wrap-anywhere">',
    `<Markdown options={{disableParsingRawHTML: true}}>{${JSON.stringify(contents)}}</Markdown>`,
    '</div>',
  ].join('\n')
}

function renderEvidence(entry, directory, output, index) {
  const variable = `evidence${index}`
  const path = join(directory, entry.file)
  const importedPath = relative(output, path).split(sep).join('/')
  const imported = `import ${variable} from ${JSON.stringify(`./${importedPath}?url&no-inline`)}`

  if (entry.kind === 'screenshot' || entry.kind === 'mockup') {
    const context =
      entry.kind === 'mockup'
        ? `Concept mockup · ${entry.viewport}`
        : entry.viewport

    return {
      imported,
      visual: {
        variable,
        alt: entry.alt,
        state: entry.state,
        viewport: entry.viewport,
        revision: entry.revision,
      },
      body: [
        '<figure className="design-history-evidence mx-0 my-6">',
        `  <img className="block h-auto max-w-full" src={${variable}} alt={${JSON.stringify(entry.alt)}} loading="lazy" />`,
        '  <figcaption className="mt-3 max-w-[40ch] font-ui-body text-base [&_p]:mx-0 [&_p]:mt-0 [&_p]:mb-1.5 [&_details]:text-sm/normal [&_summary]:min-h-7 [&_summary]:cursor-pointer">',
        `    <p><strong>{${JSON.stringify(entry.state)}}</strong></p>`,
        entry.caption && `    <p>{${JSON.stringify(entry.caption)}}</p>`,
        `    <p><small>{${JSON.stringify(context)}}</small></p>`,
        '    <details>',
        '      <summary>Capture details</summary>',
        `      <p>{${JSON.stringify(`${entry.phase} ${entry.kind}`)}} · <time dateTime={${JSON.stringify(entry.capturedAt)}}>{${JSON.stringify(entry.capturedAt)}}</time></p>`,
        `      <p>{${JSON.stringify(entry.fixture)}}</p>`,
        '    </details>',
        '  </figcaption>',
        '</figure>',
      ]
        .filter(Boolean)
        .join('\n'),
    }
  }

  const scope = `${entry.phase} · ${entry.capturedAt} · ${entry.state} · ${entry.viewport} · ${entry.fixture}`
  const original = readFileSync(path, 'utf8')
  const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(original)
  const metadata = frontMatter
    ? load(frontMatter[1], { schema: JSON_SCHEMA })
    : {}
  const report = frontMatter ? original.slice(frontMatter[0].length) : original
  const score = Number.isFinite(metadata?.total_score)
    ? `${metadata.total_score}/${metadata.max_score ?? '?'}`
    : 'Score unavailable'

  return {
    imported,
    assessment: {
      kind: entry.kind,
      score,
      key:
        metadata?.target_identity && Number.isFinite(metadata.max_score)
          ? JSON.stringify([
              metadata.target_identity,
              metadata.max_score,
              metadata.na_heuristics,
              entry.skillVersion,
              entry.viewport,
              entry.state,
              entry.fixture,
            ])
          : undefined,
    },
    body: [
      `<h3>{${JSON.stringify(`${entry.kind === 'audit' ? 'Audit' : 'Critique'} · ${score}`)}}</h3>`,
      `<p className="wrap-anywhere">{${JSON.stringify(scope)}}</p>`,
      `<p className="wrap-anywhere">{${JSON.stringify(`${entry.command} · Impeccable ${entry.skillVersion} · Revision ${entry.revision}`)}}</p>`,
      markdown(report),
      `<p><a href={${variable}} download>Original report</a></p>`,
    ].join('\n\n'),
  }
}

function renderScoreHistory(entries, kind) {
  const reports = entries.flatMap(({ assessment }) =>
    assessment?.kind === kind ? [assessment] : [],
  )
  if (reports.length < 2) return []

  const groups = Map.groupBy(reports, ({ key }, index) => key ?? index)
  const label = kind === 'critique' ? 'Critique scores' : 'Audit scores'
  const lines = [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => `${label} · ${group.map(({ score }) => score).join(' → ')}`)

  if (groups.size > 1) {
    lines.push(
      `${label} · Review conditions differ or comparison details are missing.`,
    )
  }

  return lines.map((line) => `<p>{${JSON.stringify(line)}}</p>`)
}

function renderDecision(decision, directory, evidenceMetadata, entries) {
  const evidence = new Map(entries.map((entry) => [entry.id, entry.body]))
  const knownIds = new Set(evidenceMetadata.map(({ id }) => id))
  const inline = new Set()
  const parts = decision.split(
    /^\{\{evidence:[ \t]*([a-z0-9, \t-]+)\}\}[ \t]*$/gm,
  )
  const body = parts.flatMap((part, index) => {
    if (index % 2 === 0) return part.trim() ? [markdown(part)] : []

    const figures = part.split(',').flatMap((reference) => {
      const id = reference.trim()
      if (!knownIds.has(id)) {
        throw new Error(
          `${join(directory, 'decision.md')}: Unknown evidence ID "${id}"`,
        )
      }

      const figure = evidence.get(id)
      if (!figure) return []

      inline.add(id)
      return [figure]
    })

    return figures.length
      ? [
          `<div className="design-history-comparison my-6 grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-4 [&>figure]:m-0">\n${figures.join('\n')}\n</div>`,
        ]
      : []
  })

  return { body, appendix: entries.filter(({ id }) => !inline.has(id)) }
}

function renderReview(questions, entries, recordId, directory, preview) {
  if (!questions || preview) return []

  const visuals = new Map(entries.map(({ id, visual }) => [id, visual]))
  const sections = questions.map(({ evidence, ...question }) => {
    const figures = evidence.map((id) => {
      const figure = visuals.get(id)

      if (!figure) {
        throw new Error(
          `${join(directory, 'record.json')}: review question "${question.id}" must reference a published image: "${id}"`,
        )
      }

      const { variable, ...caption } = figure

      return `{...${JSON.stringify(caption)}, src: ${variable}}`
    })

    return `{...${JSON.stringify(question)}, figures: [${figures.join(', ')}]}`
  })

  return [
    `<DesignReview recordId={${JSON.stringify(recordId)}} questions={[${sections.join(', ')}]} />`,
  ]
}

export function generateDesignHistory(root, output, { preview = false } = {}) {
  const records = readDesignRecords(root).filter(
    ({ metadata }) => preview || metadata.publication === 'approved',
  )
  const pagesDirectory = join(output, preview ? 'preview' : 'public')
  mkdirSync(pagesDirectory, { recursive: true })

  return records.map(({ metadata, decision, directory }) => {
    const { id, title, domain, owner, date, status, issue, target } = metadata
    const page = join(pagesDirectory, `${id}.mdx`)
    const label = `Design History/${domain}/${owner}/${date} · ${title}`
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
    const entries = metadata.evidence
      .filter((entry) => preview || entry.publication === 'approved')
      .sort((left, right) => left.capturedAt.localeCompare(right.capturedAt))
      .map((entry, index) => ({
        id: entry.id,
        ...renderEvidence(entry, directory, pagesDirectory, index),
      }))
    const { body, appendix } = renderDecision(
      decision,
      directory,
      metadata.evidence,
      entries,
    )
    const review = renderReview(
      metadata.review,
      entries,
      id,
      directory,
      preview,
    )
    const reviewEvidence = new Set(
      review.length ? metadata.review.flatMap(({ evidence }) => evidence) : [],
    )
    const source = [
      "import { Markdown, Meta } from '@storybook/addon-docs/blocks'",
      ...(review.length
        ? [
            "import { DesignReview } from '@prototype/src/features/design-history/design-review'",
          ]
        : []),
      ...entries.map(({ imported }) => imported),
      `<Meta id="design-history-${id}" title="${label}" />`,
      `<p><time dateTime="${date}">${date}</time> · {${JSON.stringify(status)}} · <a href={${JSON.stringify(issue)}}>Linked issue</a></p>`,
      `<p>{${JSON.stringify(target)}}</p>`,
      ...(review.length
        ? ['<p><a href="#design-decisions">Go to design decisions</a></p>']
        : []),
      ...body,
      '## Evidence',
      ...renderScoreHistory(entries, 'critique'),
      ...renderScoreHistory(entries, 'audit'),
      ...appendix
        .filter(({ id }) => !reviewEvidence.has(id))
        .map(({ body }) => body),
      ...(entries.length
        ? []
        : ['No evidence has been approved for publication.']),
      ...review,
    ].join('\n\n')
    writeFileSync(page, source)

    return page
  })
}
