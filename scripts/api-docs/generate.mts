import { createDocument } from 'zod-openapi'
import { mushafPaths } from './mushaf.mts'
import { readerPaths } from './quran-reader.mts'
import { signedInPaths } from './signed-in.mts'

const [scope, ...extra] = process.argv.slice(2)

if (extra.length || (scope !== 'full' && scope !== 'public-candidate')) {
  console.error('Usage: pnpm --silent api:spec <full | public-candidate>')
  process.exit(1)
}

const full = scope === 'full'

const document = createDocument({
  openapi: '3.1.0',
  info: {
    title: 'Personal Tools Edge Functions',
    version: '1.0.0',
    description: full
      ? 'Full local reference, including signed-in operations.'
      : 'Proposed public read-only subset. Publication requires owner approval.',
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
