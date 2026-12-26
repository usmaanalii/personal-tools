import { parseArgs } from 'node:util'
import { resolve } from 'node:path'
import { generateData } from './generate.ts'
import { pinnedFoundationReference } from './source.ts'

const { values } = parseArgs({
  options: {
    output: { type: 'string' },
    reference: { type: 'string' },
    'require-publication': { type: 'boolean' },
    'notices-only': { type: 'boolean' },
  },
})
const outputDirectory = values.output ?? resolve('public/quran-data')
const report = await generateData({
  outputDirectory,
  referenceFile: values.reference ?? pinnedFoundationReference,
  requirePublication: values['require-publication'],
  noticesOnly: values['notices-only'],
})
console.log(
  JSON.stringify({
    ...report,
    missingOccurrences: report.missingOccurrences.length,
    mismatchedOccurrences: report.mismatchedOccurrences.length,
    ambiguousOccurrences: report.ambiguousOccurrences.length,
  }),
)
