import { createVocabularyLearningEndpoint } from './endpoint.ts'
import { createPrivateVocabularySources } from './private-sources.ts'

const supabaseUrl = Deno.env.get('SUPABASE_URL')
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const bucket = Deno.env.get('QURAN_VOCABULARY_PRIVATE_BUCKET')
const allowedOrigins = (Deno.env.get('QURAN_VOCABULARY_ORIGINS') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

if (
  !supabaseUrl ||
  !publicKey ||
  !serviceRoleKey ||
  !bucket ||
  !allowedOrigins.length
) {
  throw new Error(
    'Vocabulary learning requires private storage and reader origins',
  )
}

Deno.serve(
  createVocabularyLearningEndpoint({
    supabaseUrl,
    publicKey,
    serviceRoleKey,
    allowedOrigins,
    ...createPrivateVocabularySources({ supabaseUrl, serviceRoleKey, bucket }),
  }),
)
