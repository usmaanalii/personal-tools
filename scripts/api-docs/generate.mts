import { createDocument } from 'zod-openapi'
import { mushafPaths } from './mushaf.mts'
import { readerPaths } from './quran-reader.mts'
import { signedInPaths } from './signed-in.mts'

const [scope, ...extra] = process.argv.slice(2)
const pages = scope === 'pages'
const [revision] = extra
const validScope = pages
  ? extra.length === 1 && /^[a-f0-9]{40}$/.test(revision)
  : extra.length === 0 && (scope === 'full' || scope === 'public-candidate')

if (!validScope) {
  console.error(
    'Usage: pnpm --silent api:spec <full | public-candidate | pages <revision>>',
  )
  process.exit(1)
}

const full = scope === 'full'
const localDescription = full
  ? 'Full local reference, including signed-in operations.'
  : 'Public read-only subset approved for GitHub Pages.'

const document = createDocument({
  openapi: '3.1.0',
  info: {
    title: 'Personal Tools Edge Functions',
    version: '1.0.0',
    description: pages
      ? `Public read-only reference. Source revision: ${revision}.`
      : localDescription,
  },
  tags: [
    { name: 'Quran Reader', description: 'Shared Quran reading and search' },
    {
      name: 'Dictionaries',
      description: 'Shared dictionary and coverage lookups',
    },
    { name: 'Quran.com Mushaf', description: 'Shared Mushaf page publication' },
    ...(full
      ? [
          { name: 'Account Deletion', description: 'Shared account deletion' },
          {
            name: 'Quran Vocabulary Learning',
            description: 'Prototype-owned learned vocabulary',
          },
        ]
      : []),
  ],
  paths: {
    ...readerPaths,
    ...mushafPaths,
    ...(full ? signedInPaths : {}),
  },
  ...(full && {
    components: {
      securitySchemes: {
        userBearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
  }),
})

process.stdout.write(`${JSON.stringify(document, null, 2)}\n`)
