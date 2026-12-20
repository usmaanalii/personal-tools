/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly QURAN_COM_MUSHAF_PREVIEW?: boolean
  readonly VITE_QURAN_COM_MUSHAF_HOSTED_URL?: string
  readonly VITE_QURAN_VOCABULARY_LEARNING?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  readonly VITE_ACCOUNT_DELETION_ENABLED?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
