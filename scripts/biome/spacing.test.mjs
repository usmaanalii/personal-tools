import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

function createFixture(t, filename, source) {
  const directory = mkdtempSync('spacing-')
  t.after(() => rmSync(directory, { recursive: true }))

  const path = join(directory, filename)
  writeFileSync(path, source)

  return {
    read: () => readFileSync(path, 'utf8'),
    run: (...args) =>
      spawnSync('./node_modules/.bin/biome', [...args, path], {
        encoding: 'utf8',
      }),
  }
}

test('lint rejects consecutive JSX elements on adjacent lines', (t) => {
  const file = createFixture(
    t,
    'example.jsx',
    'export const view = <>\n  <Header />\n  <main />\n</>',
  )

  const result = file.run('lint')

  assert.equal(result.status, 1, result.stderr)
  assert.match(result.stderr, /Add a blank line between siblings/)
})

test('safe fixes separate nested TSX siblings and expressions once across repeated formatting', (t) => {
  const expected = `export const view = (
  <>
    <Header />

    {loading && <Spinner />}

    <section>
      <h2>Results</h2>

      {items.map((item) => (
        <Row key={item.id} item={item} />
      ))}
    </section>
  </>
)
`

  const file = createFixture(
    t,
    'example.tsx',
    expected.replaceAll('\n\n', '\n'),
  )

  const fixed = file.run('lint', '--write')

  assert.equal(fixed.status, 0, fixed.stderr)
  assert.equal(file.read(), expected)

  for (const command of ['format', 'lint', 'format']) {
    const result = file.run(command, '--write')

    assert.equal(result.status, 0, result.stderr)
    assert.equal(file.read(), expected)
  }

  assert.equal(file.run('lint').status, 0)
})

test('safe fixes keep leading comments with the following element and trailing comments with the previous one', (t) => {
  const source = `<Layout>
  <A />
  {/* Details */}
  {/* More detail */}
  <B />
  {/* End */}
</Layout>`

  const file = createFixture(t, 'comments.jsx', source)

  const result = file.run('lint', '--write')

  assert.equal(result.status, 0, result.stderr)
  assert.equal(file.read(), source.replace('<A />', '<A />\n'))
})

test('lint accepts inline text, literal and explicit spaces and preformatted content', (t) => {
  const source = `export const words = <p>Read the <a href="/docs">documentation</a> first.</p>
export const literal = <p>
  <A /> <B />
  <C />
</p>
export const explicit = <p>
  <A />
  {' '}
  <B />
</p>
export const example = <pre>
  <code>
    <A />
    <B />
  </code>
  <C />
</pre>
export const input = <textarea>
  {first}
  {second}
</textarea>`

  const file = createFixture(t, 'inline.tsx', source)

  const result = file.run('lint')

  assert.equal(result.status, 0, result.stderr)
})

test('lint accepts adjacent lines within a sentence that Biome formats as inline text', (t) => {
  const file = createFixture(
    t,
    'sentence.jsx',
    `export const sentence = (
  <p>
    Read <Link />
    {more && <More />} now.
  </p>
)
`,
  )

  const result = file.run('lint')

  assert.equal(result.status, 0, result.stderr)
})

test('formatting then fixing compact JSX separates fragment siblings', (t) => {
  const file = createFixture(
    t,
    'compact.jsx',
    'export const view = <><A/><B/></>',
  )

  const formatted = file.run('format', '--write')

  assert.equal(formatted.status, 0, formatted.stderr)

  const fixed = file.run('lint', '--write')

  assert.equal(fixed.status, 0, fixed.stderr)
  assert.match(file.read(), /<A \/>\n\n {4}<B \/>/)
})
