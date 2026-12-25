/// <reference types="vite/client" />

interface ViteTypeOptions {
  strictImportMetaEnv: unknown
}

interface ImportMetaEnv {
  readonly STORYBOOK_PROTOTYPE_BASE_URL: string
  readonly STORYBOOK_QUL_ASSETS: string
  readonly VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE?: string
  readonly VITE_QURAN_COM_MUSHAF_HOSTED_URL?: string
  readonly VITE_QURAN_VOCABULARY_LEARNING?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  readonly VITE_ACCOUNT_DELETION_ENABLED?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
