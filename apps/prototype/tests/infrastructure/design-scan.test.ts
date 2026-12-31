import { expect, it } from 'vitest'
import {
  formatDesignSummary,
  getHostedDesignPages,
  parseDesignFindings,
  reviewDesignFindings,
} from './design-scan'

const baseURL = 'https://example.org/personal-tools/'

it('includes the deployed root, nested entries and published policies under the Pages prefix', () => {
  const pages = getHostedDesignPages(baseURL, true)
  const withoutPolicies = getHostedDesignPages(baseURL, false)

  expect(withoutPolicies).toContain(baseURL)
  expect(withoutPolicies).toContain(
    `${baseURL}quran-vocabulary-tracker/surahs/`,
  )
  expect(pages.filter((url) => !withoutPolicies.includes(url))).toEqual([
    `${baseURL}privacy/`,
    `${baseURL}terms/`,
  ])
})

function buildIvoryFinding() {
  return {
    file: `${baseURL}quran-questions-recall/`,
    antipattern: 'cream-palette',
    severity: 'warning',
    selector: 'body',
    snippet: 'cream/beige page background rgb(253, 247, 235)',
  }
}

it('recognises only the reviewed ivory background on Questions & Recall', () => {
  const ivory = buildIvoryFinding()
  const changed = {
    ...ivory,
    snippet: 'cream/beige page background rgb(253, 247, 234)',
  }
  const other = { ...ivory, file: `${baseURL}terms/` }

  const results = reviewDesignFindings(
    [ivory, changed, other],
    baseURL,
    '390x844',
  )

  expect(results).toEqual([
    {
      ...ivory,
      classification: 'known',
      reason: expect.stringContaining('ivory'),
    },
    { ...changed, classification: 'new' },
    { ...other, classification: 'new' },
  ])
})

it('keeps the Explorer surah heading exception specific to the mobile warning', () => {
  const heading = {
    file: `${baseURL}quran-com-content-explorer/`,
    antipattern: 'flat-type-hierarchy',
    severity: 'warning',
    selector: 'body',
    snippet:
      'Role sizes: body 14px, h1 14px, h2 14.4px (largest adjacent step 1.03:1; target 1.25:1)',
  }

  const mobile = reviewDesignFindings([heading], baseURL, '390x844')
  const desktop = reviewDesignFindings([heading], baseURL, '1440x900')

  expect(mobile).toEqual([
    {
      ...heading,
      classification: 'known',
      reason: expect.stringContaining('surah'),
    },
  ])
  expect(desktop).toEqual([{ ...heading, classification: 'new' }])
})

it.each(['390x844', '1440x900'])(
  'recognises only the approved Geist warning on Chapters at %s',
  (size) => {
    const geist = {
      file: `${baseURL}quran-vocabulary-tracker/surahs/`,
      antipattern: 'overused-font',
      severity: 'warning',
      selector: 'body',
      snippet: 'Primary font: geist (75% of text)',
    }

    const others = [
      { ...geist, selector: 'h1' },
      { ...geist, severity: 'error' },
      { ...geist, antipattern: 'unexpected-rule' },
      { ...geist, file: `${baseURL}quran-vocabulary-tracker/` },
    ]

    const results = reviewDesignFindings([geist, ...others], baseURL, size)

    expect(results).toEqual([
      {
        ...geist,
        classification: 'known',
        reason: expect.stringContaining('Geist'),
      },
      ...others.map((other) => ({ ...other, classification: 'new' })),
    ])
  },
)

it('reports new findings first with separate counts and reasons for known exceptions', () => {
  const size = '1440x900'
  const ivory = buildIvoryFinding()
  const other = { ...ivory, file: `${baseURL}terms/` }
  const changed = { ...ivory, antipattern: 'new-rule' }
  const results = reviewDesignFindings([ivory, other, changed], baseURL, size)

  const summary = formatDesignSummary(size, 20, results)

  expect(summary).toContain('1440x900 · 20 pages · 2 new · 1 known')
  expect(summary).toMatch(
    /New · \/personal-tools\/terms\/ · warning cream-palette.*New · .*new-rule.*Known · \/personal-tools\/quran-questions-recall\/ · warning cream-palette.*ivory/s,
  )
})

it('keeps the flagged URL, rule and evidence when Impeccable exits with findings', () => {
  const warning = {
    file: 'http://127.0.0.1:5173/personal-tools/privacy/',
    antipattern: 'heading-rhythm',
    severity: 'warning',
    selector: 'h2',
    snippet: 'Heading too close to previous paragraph',
  }

  const findings = parseDesignFindings({
    status: 2,
    stdout: JSON.stringify([warning]),
    stderr: '',
  })

  expect(findings).toEqual([warning])
})

it('reports the browser error even when the detector returns an empty list', () => {
  const result = { status: 1, stdout: '[]', stderr: 'Browser launch failed' }

  expect(() => parseDesignFindings(result)).toThrow(result.stderr)
})
