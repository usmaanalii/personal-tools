import type { SpawnSyncReturns } from 'node:child_process'
import { z } from 'zod'
import { getPageEntries } from '../../page-entries'

export function getHostedDesignPages(
  baseURL: string,
  includePolicies: boolean,
) {
  return Object.values(getPageEntries(includePolicies)).map(
    (path) => new URL('.', new URL(path, baseURL)).href,
  )
}

const findings = z.array(
  z.looseObject({
    file: z.url(),
    antipattern: z.string(),
    severity: z.string(),
  }),
)

export function parseDesignFindings(
  result: Pick<SpawnSyncReturns<string>, 'status' | 'stdout' | 'stderr'>,
) {
  if (result.status !== 0 && result.status !== 2)
    throw new Error(
      result.stderr.trim() || `Impeccable exited with ${result.status}`,
    )

  return findings.parse(JSON.parse(result.stdout))
}

const bothSizes = ['390x844', '1440x900']
const exceptions = [
  {
    route: 'quran-questions-recall/',
    sizes: bothSizes,
    rule: 'cream-palette',
    snippet: 'cream/beige page background rgb(253, 247, 235)',
    reason: 'Questions & Recall uses an ivory page with sienna ink.',
  },
  {
    route: 'quran-com-content-explorer/',
    sizes: ['390x844'],
    rule: 'flat-type-hierarchy',
    snippet:
      'Role sizes: body 14px, h1 14px, h2 14.4px (largest adjacent step 1.03:1; target 1.25:1)',
    reason: 'Explorer scales the ornamental surah glyph inside the heading.',
  },
  {
    route: 'quran-vocabulary-tracker/surahs/',
    sizes: bothSizes,
    rule: 'overused-font',
    snippet: 'Primary font: geist (75% of text)',
    reason: 'Vocabulary uses Geist for its interface and separate Quran fonts.',
  },
]

export function reviewDesignFindings(
  results: z.infer<typeof findings>,
  baseURL: string,
  size: string,
) {
  return results.map((finding) => {
    const match = exceptions.find(
      (exception) =>
        finding.file === new URL(exception.route, baseURL).href &&
        exception.sizes.includes(size) &&
        finding.severity === 'warning' &&
        finding['selector'] === 'body' &&
        finding.antipattern === exception.rule &&
        finding['snippet'] === exception.snippet,
    )

    if (match)
      return { ...finding, classification: 'known', reason: match.reason }

    return { ...finding, classification: 'new', reason: undefined }
  })
}

export function formatDesignSummary(
  size: string,
  pageCount: number,
  results: ReturnType<typeof reviewDesignFindings>,
) {
  const fresh = results.filter((item) => item.classification === 'new')
  const known = results.filter((item) => item.classification === 'known')
  const lines = [...fresh, ...known].map((item) => {
    const label = item.classification === 'new' ? 'New' : 'Known'
    const reason = item.reason ? ` · ${item.reason}` : ''

    return `    ${label} · ${new URL(item.file).pathname} · ${item.severity} ${item.antipattern}${reason}`
  })

  return [
    `### Impeccable ${size} · ${pageCount} pages · ${fresh.length} new · ${known.length} known`,
    '',
    ...lines,
    '',
  ].join('\n')
}
