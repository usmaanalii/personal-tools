/// <reference types="vite/client" />

declare const __PROTOTYPE_TOOLS__: readonly string[]
declare const __PROTOTYPE_BUILD__: string
declare const __PROTOTYPE_ENVIRONMENT__:
  | 'development'
  | 'preview'
  | 'production'

declare module 'virtual:study-passages' {
  const passages: readonly (readonly [string, string])[]
  export default passages
}

interface ViteTypeOptions {
  strictImportMetaEnv: unknown
}

interface ImportMetaEnv {
  readonly VITE_HANS_WEHR?: string
  readonly STORYBOOK_PROTOTYPE_BASE_URL: string
  readonly STORYBOOK_QUL_ASSETS: string
  readonly VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE?: string
  readonly VITE_MUSHAF_READER_HOSTED_URL?: string
  readonly VITE_QURAN_VOCABULARY_LEARNING?: string
  readonly VITE_HIFZ_EVENTS?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  readonly VITE_ACCOUNT_DELETION_ENABLED?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
