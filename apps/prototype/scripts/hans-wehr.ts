import type { DatabaseSync } from 'node:sqlite'
import type { Plugin } from 'vite'
import type { HansWehrLookup, HansWehrEntry } from '../quran/hans-wehr-data'
import { z } from 'zod'
import { getSpelling } from '../quran/hans-wehr-data.ts'

export function hansWehrPlugin(path: string): Plugin {
  return {
    name: 'local-hans-wehr',
    apply: 'serve',
    config: () => ({ define: { 'import.meta.env.VITE_HANS_WEHR': '"local"' } }),
    async configureServer(server) {
      const { DatabaseSync } = await import('node:sqlite')
      const database = new DatabaseSync(path, { readOnly: true })
      const lookup = createHansWehrLookup(database)
      database.close()

      server.middlewares.use('/__hans-wehr', (request, response) => {
        const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1']

        if (
          !local.includes(request.socket.remoteAddress ?? '') ||
          !/^(?:localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/u.test(
            request.headers.host ?? '',
          ) ||
          request.headers['sec-fetch-site'] !== 'same-origin'
        ) {
          response.writeHead(403).end()
          return
        }

        const params = new URL(request.url ?? '/', 'http://localhost')
          .searchParams
        const root = params.get('root') ?? undefined
        const lemma = params.get('lemma') ?? undefined

        response.setHeader('Cache-Control', 'no-store')
        response.setHeader('Content-Type', 'application/json')
        response.end(JSON.stringify(lookup({ root, lemma })))
      })
    },
  }
}

const rowSchema = z.object({
  id: z.int().positive(),
  word: z.string().min(1),
  definition: z.string().min(1),
  is_root: z.literal([0, 1]),
  parent_id: z.int(),
})

function getDictionaryRows(database: DatabaseSync) {
  const rows = rowSchema
    .array()
    .min(1)
    .parse(
      database
        .prepare(
          'SELECT id, word, definition, is_root, parent_id FROM dictionary ORDER BY id',
        )
        .all(),
    )
  const roots = new Map(
    rows
      .filter((row) => row.is_root)
      .map((row) => [row.id, getSpelling(row.word)]),
  )
  return rows.map((row) => ({
    spelling: getSpelling(row.word),
    root: roots.get(row.parent_id),
    entry: {
      id: row.id,
      word: row.word,
      definition: row.definition.replace(/<\/?b>/gu, ''),
    },
  }))
}

export function buildHansWehrCopy(database: DatabaseSync, owner: string) {
  const account = z.uuid().parse(owner)

  return getDictionaryRows(database)
    .map(
      ({ entry, spelling, root }) =>
        [
          account,
          String(entry.id),
          entry.word,
          entry.definition,
          spelling,
          root,
        ]
          .map(
            (value) =>
              value
                ?.replaceAll('\\', '\\\\')
                .replaceAll('\t', '\\t')
                .replaceAll('\n', '\\n')
                .replaceAll('\r', '\\r') ?? '\\N',
          )
          .join('\t') + '\n',
    )
    .join('')
}

export function createHansWehrLookup(database: DatabaseSync) {
  const entries = getDictionaryRows(database)

  return ({ lemma, root }: HansWehrLookup): HansWehrEntry[] => {
    const headword = lemma && getSpelling(lemma)
    const family = root && getSpelling(root)
    const matches = entries.filter((item) => item.spelling === headword)
    const related = entries.filter(
      (item) => family && item.root === family && item.spelling !== headword,
    )

    return [
      ...matches.map<HansWehrEntry>(({ entry }) => ({
        ...entry,
        match: 'headword',
      })),
      ...related.map<HansWehrEntry>(({ entry }) => ({
        ...entry,
        match: 'root',
      })),
    ]
  }
}
