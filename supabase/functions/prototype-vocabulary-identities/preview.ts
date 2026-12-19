import { createVocabularyBatchHandler, loadVocabularyIndex } from './batch.ts'

const indexDirectory = new URL(
  '../../../apps/prototype/data/quran/vocabulary-private/v1/',
  import.meta.url,
)
const handler = createVocabularyBatchHandler(() =>
  loadVocabularyIndex((name) =>
    Deno.readTextFile(new URL(name, indexDirectory)),
  ),
)

// This standalone preview does not register a deployable Supabase function.
Deno.serve({ hostname: '127.0.0.1', port: 8787 }, (request) => {
  const url = new URL(request.url)
  if (url.host !== '127.0.0.1:8787' || url.pathname !== '/identities') {
    return new Response(null, { status: 404 })
  }
  return handler(request)
})
