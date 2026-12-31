import { expect, it } from 'vitest'
import { parseDesignFindings } from './design-scan'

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
