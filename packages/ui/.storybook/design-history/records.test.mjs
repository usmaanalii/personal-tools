import assert from 'node:assert/strict'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readDesignRecords } from './records.mjs'
import { generateDesignHistory } from './catalogue.mjs'

function createRepository(t) {
  const root = mkdtempSync(join(tmpdir(), 'design-history-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  return root
}

function writeRecord(root, metadata = {}, owner = 'word-availability') {
  const record = {
    id: 'availability-circles',
    title: 'Source availability circles',
    domain: 'Quran',
    owner: 'Word availability',
    target: 'Three source indicators beneath each word',
    date: '2026-12-21',
    status: 'proposed',
    issue: 'https://github.com/usmaanalii/personal-tools/issues/194',
    evidence: [],
    ...metadata,
  }
  const directory = join(
    root,
    'apps',
    'prototype',
    owner,
    'design-history',
    record.id,
  )
  const decision =
    '# Source availability circles\n\nCompare three markers with a source count.\n'
  mkdirSync(directory, { recursive: true })
  writeFileSync(join(directory, 'record.json'), JSON.stringify(record))
  writeFileSync(join(directory, 'decision.md'), decision)

  return { record, decision, directory }
}

test('loads a prototype decision with its metadata and Markdown', (t) => {
  const root = createRepository(t)
  const { record, decision } = writeRecord(root)

  const [loaded] = readDesignRecords(root)

  assert.deepEqual(loaded.metadata, record)
  assert.equal(loaded.decision, decision)
})

test('identifies the file and field when the record date is invalid', (t) => {
  const root = createRepository(t)
  writeRecord(root, { date: '2026-02-30' })

  assert.throws(
    () => readDesignRecords(root),
    /availability-circles\/record\.json: date: Invalid ISO date/,
  )
})

test('identifies both owners when records share an ID', (t) => {
  const root = createRepository(t)
  const { record } = writeRecord(root)
  writeRecord(root, {}, 'different-prototype')

  assert.throws(
    () => readDesignRecords(root),
    new RegExp(
      `Duplicate record ID "${record.id}".*different-prototype.*word-availability`,
    ),
  )
})

function buildScreenshot(file = 'evidence/baseline.png') {
  return {
    id: 'baseline-phone',
    kind: 'screenshot',
    phase: 'baseline',
    capturedAt: '2026-12-21T14:00:00Z',
    revision: 'a21accf1a0aaafd6d0bba9fc1c12973abf2e03a0',
    state: 'First verse with no selected word',
    viewport: '390 × 844',
    fixture: 'Local verse snapshot',
    alt: 'Three markers beneath each Arabic word',
    file,
  }
}

test('identifies missing screenshot evidence by path', (t) => {
  const root = createRepository(t)
  const screenshot = buildScreenshot()
  writeRecord(root, { evidence: [screenshot] })

  assert.throws(
    () => readDesignRecords(root),
    /availability-circles.*evidence\/baseline\.png.*does not exist/,
  )
})

test('rejects screenshot references that leave the record directory', (t) => {
  const root = createRepository(t)
  const screenshot = buildScreenshot('../outside.png')
  const { directory } = writeRecord(root, { evidence: [screenshot] })
  writeFileSync(join(directory, screenshot.file), '')

  assert.throws(
    () => readDesignRecords(root),
    /availability-circles.*\.\.\/outside\.png.*must stay inside the record directory/,
  )
})

test('rejects an evidence directory linked outside the record', (t) => {
  const root = createRepository(t)
  const screenshot = buildScreenshot()
  const { directory } = writeRecord(root, { evidence: [screenshot] })
  writeFileSync(join(root, 'baseline.png'), '')
  symlinkSync(root, join(directory, 'evidence'), 'dir')

  assert.throws(
    () => readDesignRecords(root),
    /availability-circles.*evidence\/baseline\.png.*must stay inside the record directory/,
  )
})

test('generates a stable Storybook page for an approved decision', (t) => {
  const root = createRepository(t)
  const { record, decision } = writeRecord(root, { publication: 'approved' })
  const output = join(root, 'catalogue')

  const [page] = generateDesignHistory(root, output)

  assert.equal(page, join(output, 'public', `${record.id}.mdx`))
  const source = readFileSync(page, 'utf8')
  assert.match(source, /id="design-history-availability-circles"/)
  assert.match(
    source,
    /Design History\/Quran\/Word availability\/2026-12-21 · Source availability circles/,
  )
  assert.ok(source.includes(JSON.stringify(decision)))
})

test('shows a screenshot explanation before its expandable capture details', (t) => {
  const root = createRepository(t)
  const screenshot = {
    ...buildScreenshot(),
    caption: 'The circles show which sources are available for each word.',
    publication: 'approved',
  }
  const { directory } = writeRecord(root, {
    publication: 'approved',
    evidence: [screenshot],
  })
  mkdirSync(join(directory, 'evidence'))
  writeFileSync(join(directory, screenshot.file), '')

  const [page] = generateDesignHistory(root, join(root, 'catalogue'))

  const source = readFileSync(page, 'utf8')
  const [caption] = source.match(/<figcaption\b[\s\S]*?<\/figcaption>/) ?? []

  assert.ok(caption)
  const [explanation, captureDetails] = caption.split('<details>')

  assert.ok(explanation.includes(JSON.stringify(screenshot.state)))
  assert.ok(explanation.includes(JSON.stringify(screenshot.caption)))
  assert.ok(explanation.includes(JSON.stringify(screenshot.viewport)))
  assert.match(captureDetails, /<summary>Capture details<\/summary>/)
  assert.ok(captureDetails.includes(JSON.stringify(screenshot.fixture)))
  assert.ok(captureDetails.includes(JSON.stringify(screenshot.capturedAt)))
})

test('shows baseline and alternative images together under their comparison heading', (t) => {
  const root = createRepository(t)
  const baseline = { ...buildScreenshot(), publication: 'approved' }
  const alternative = {
    ...buildScreenshot('evidence/compact.png'),
    id: 'compact-phone',
    phase: 'alternative',
    state: 'Compact lookup',
    publication: 'approved',
  }

  const { directory } = writeRecord(root, {
    publication: 'approved',
    evidence: [baseline, alternative],
  })

  mkdirSync(join(directory, 'evidence'))
  writeFileSync(join(directory, baseline.file), '')
  writeFileSync(join(directory, alternative.file), '')
  writeFileSync(
    join(directory, 'decision.md'),
    '## Compare lookup\n\n{{evidence: baseline-phone, compact-phone}}\n\n## Other findings\n',
  )

  const [page] = generateDesignHistory(root, join(root, 'catalogue'))

  const source = readFileSync(page, 'utf8')
  const comparison = source.slice(
    source.indexOf('## Compare lookup'),
    source.indexOf('## Other findings'),
  )

  assert.match(
    comparison,
    /<figure[^>]*>[\s\S]*?First verse with no selected word[\s\S]*?<\/figure>[\s\S]*?<figure[^>]*>[\s\S]*?Compact lookup[\s\S]*?<\/figure>/,
  )
  assert.equal(source.match(/<figure\b/g)?.length, 2)
})

test('identifies a comparison that references an unknown evidence ID', (t) => {
  const root = createRepository(t)
  const { directory } = writeRecord(root, { publication: 'approved' })
  writeFileSync(join(directory, 'decision.md'), '{{evidence: unknown-photo}}\n')

  assert.throws(
    () => generateDesignHistory(root, join(root, 'catalogue')),
    /availability-circles.*decision\.md.*Unknown evidence ID "unknown-photo"/,
  )
})

test('labels a mockup without opening its capture details', (t) => {
  const root = createRepository(t)
  const mockup = {
    ...buildScreenshot('evidence/concept.png'),
    kind: 'mockup',
    publication: 'approved',
  }
  const { directory } = writeRecord(root, {
    publication: 'approved',
    evidence: [mockup],
  })
  mkdirSync(join(directory, 'evidence'))
  writeFileSync(join(directory, mockup.file), '')

  const [page] = generateDesignHistory(root, join(root, 'catalogue'))

  const source = readFileSync(page, 'utf8')

  const [, visibleCaption] =
    source.match(/<figcaption\b[^>]*>([\s\S]*?)<details>/) ?? []

  assert.match(visibleCaption ?? '', /Concept mockup/)
})

test('includes the native audit score and keeps local evidence out of the catalogue', (t) => {
  const root = createRepository(t)
  const report = {
    id: 'review-1',
    kind: 'audit',
    phase: 'review',
    capturedAt: '2026-12-21T14:00:00Z',
    revision: 'a21accf1a0aaafd6d0bba9fc1c12973abf2e03a0',
    state: 'Read view',
    viewport: '390 × 844',
    fixture: 'Local verse snapshot',
    file: 'evidence/audit.md',
    command: '/impeccable audit',
    skillVersion: '4.13.16',
    publication: 'approved',
  }
  const localImage = { ...buildScreenshot(), publication: 'local' }
  const { directory } = writeRecord(root, {
    publication: 'approved',
    evidence: [report, localImage],
  })
  mkdirSync(join(directory, 'evidence'))
  writeFileSync(
    join(directory, report.file),
    '---\ntotal_score: 15\nmax_score: 20\n---\n## Findings\n\nSmall targets on phones.\n',
  )
  writeFileSync(join(directory, localImage.file), '')
  writeRecord(root, { id: 'private-decision' }, 'another-prototype')
  const output = join(root, 'catalogue')

  const pages = generateDesignHistory(root, output)

  assert.equal(pages.length, 1)
  const source = readFileSync(pages[0], 'utf8')
  assert.match(source, /15\/20/)
  assert.match(source, /Small targets on phones/)
  assert.doesNotMatch(source, /baseline\.png|private-decision/)
})

test('names both files when evidence entries in one decision share an ID', (t) => {
  const root = createRepository(t)
  const baseline = buildScreenshot()
  const final = { ...baseline, file: 'evidence/final.png' }
  const { directory } = writeRecord(root, { evidence: [baseline, final] })
  mkdirSync(join(directory, 'evidence'))
  writeFileSync(join(directory, baseline.file), '')
  writeFileSync(join(directory, final.file), '')

  assert.throws(
    () => readDesignRecords(root),
    /Duplicate evidence ID "baseline-phone".*baseline\.png.*final\.png/,
  )
})

test('shows a chronology for matching critiques and flags other scoring conditions', (t) => {
  const root = createRepository(t)
  const file = buildScreenshot()
  const { alt: _alt, ...scope } = file
  const baseline = {
    ...scope,
    id: 'critique-first',
    kind: 'critique',
    command: '/impeccable critique',
    skillVersion: '4.13.16',
    publication: 'approved',
    file: 'evidence/first.md',
  }
  const second = {
    ...baseline,
    id: 'critique-second',
    file: 'evidence/second.md',
    capturedAt: '2026-12-21T14:15:00Z',
  }
  const different = {
    ...baseline,
    id: 'critique-other',
    file: 'evidence/other.md',
    capturedAt: '2026-12-21T14:30:00Z',
    viewport: '1280 × 900',
  }
  const { directory } = writeRecord(root, {
    publication: 'approved',
    evidence: [different, second, baseline],
  })
  mkdirSync(join(directory, 'evidence'))

  for (const [entry, score] of [
    [baseline, 18],
    [second, 20],
    [different, 21],
  ]) {
    writeFileSync(
      join(directory, entry.file),
      `---\ntarget_identity: "url:http://127.0.0.1/example"\ntotal_score: ${score}\nmax_score: 32\nna_heuristics: "7,10"\n---\n## Findings\n`,
    )
  }

  const [page] = generateDesignHistory(root, join(root, 'catalogue'))

  const source = readFileSync(page, 'utf8')
  assert.match(source, /Critique scores · 18\/32 → 20\/32/)
  assert.doesNotMatch(source, /20\/32 → 21\/32/)
  assert.match(source, /Review conditions differ/)
})

test('identifies the screenshot that exceeds the catalogue size budget', (t) => {
  const root = createRepository(t)
  const screenshot = buildScreenshot()
  const { directory } = writeRecord(root, { evidence: [screenshot] })
  mkdirSync(join(directory, 'evidence'))
  writeFileSync(join(directory, screenshot.file), Buffer.alloc(512 * 1024 + 1))

  assert.throws(
    () => readDesignRecords(root),
    /availability-circles.*baseline\.png.*512 KiB/,
  )
})

test('rejects decision prose linked from outside the record', (t) => {
  const root = createRepository(t)
  const { directory } = writeRecord(root)
  const privateProse = join(root, 'local.md')
  writeFileSync(privateProse, 'Local notes')
  unlinkSync(join(directory, 'decision.md'))
  symlinkSync(privateProse, join(directory, 'decision.md'))

  assert.throws(
    () => readDesignRecords(root),
    /availability-circles.*decision\.md.*must stay inside the record directory/,
  )
})

test('requires an owner decision link before marking a record as accepted', (t) => {
  const root = createRepository(t)
  writeRecord(root, { status: 'accepted' })

  assert.throws(
    () => readDesignRecords(root),
    /availability-circles\/record\.json: approval: Link the owner decision/,
  )
})

test('identifies the record file when its JSON is malformed', (t) => {
  const root = createRepository(t)
  const { directory } = writeRecord(root)
  writeFileSync(join(directory, 'record.json'), '{')

  assert.throws(
    () => readDesignRecords(root),
    /availability-circles\/record\.json: Invalid JSON/,
  )
})

test('shows inline unapproved evidence only in the local preview', (t) => {
  const root = createRepository(t)
  const screenshot = buildScreenshot()
  const { directory } = writeRecord(root, {
    publication: 'approved',
    evidence: [screenshot],
  })
  mkdirSync(join(directory, 'evidence'))
  writeFileSync(join(directory, screenshot.file), '')
  writeFileSync(
    join(directory, 'decision.md'),
    `## Comparison\n\n{{evidence: ${screenshot.id}}}\n\n## Findings\n`,
  )
  const output = join(root, 'catalogue')
  const [publicPage] = generateDesignHistory(root, output)

  const [previewPage] = generateDesignHistory(root, output, { preview: true })

  const previewSource = readFileSync(previewPage, 'utf8')
  const comparison = previewSource.slice(
    previewSource.indexOf('## Comparison'),
    previewSource.indexOf('## Findings'),
  )

  assert.match(comparison, /<figure\b/)
  assert.doesNotMatch(
    readFileSync(publicPage, 'utf8'),
    /baseline\.png|<figure\b/,
  )
})

test('publishes a question with its approved screenshot linked to a selectable option', (t) => {
  const root = createRepository(t)
  const { directory } = writeRecord(root, {
    publication: 'approved',
    evidence: [
      {
        id: 'panel',
        kind: 'screenshot',
        phase: 'alternative',
        capturedAt: '2026-12-21T19:00:00Z',
        revision: 'a'.repeat(40),
        state: 'Word panel on a phone',
        viewport: '390 CSS px',
        fixture: 'Chromium with fixture data',
        file: 'panel.png',
        publication: 'approved',
        alt: 'Word panel below the selected verse',
      },
    ],
    review: [
      {
        id: 'lookup',
        title: 'Word lookup',
        question: 'Which lookup layout should ship?',
        evidence: ['panel'],
        options: [
          { id: 'bottom-sheet', label: 'Bottom sheet', evidence: 'panel' },
          { id: 'defer', label: 'Defer' },
        ],
      },
    ],
  })

  writeFileSync(join(directory, 'panel.png'), '')

  const [page] = generateDesignHistory(root, join(root, 'catalogue'))
  const source = readFileSync(page, 'utf8')

  assert.match(source, /<DesignReview /)
  assert.match(source, /Which lookup layout should ship\?/)
  assert.match(source, /Bottom sheet/)
  assert.match(
    source,
    /"id":"bottom-sheet","label":"Bottom sheet","evidence":"panel"/,
  )
  assert.match(
    source,
    /"id":"panel","alt":"Word panel below the selected verse"/,
  )
  assert.match(source, /Word panel below the selected verse/)
  assert.match(source, /panel\.png\?url/)
})
