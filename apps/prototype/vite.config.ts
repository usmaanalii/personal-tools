import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { isBuiltin } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { readMushaf } from './scripts/vocabulary/mushaf-alignment'
import { normalizePassageText } from './study-library/study-search-text'

const appRoot = fileURLToPath(new URL('.', import.meta.url))
const edgeFunctionsRoot = fileURLToPath(
  new URL('../../supabase/functions/', import.meta.url),
)
const policyEffectiveDate = process.env['VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE']

const policyContactSchema = z.object({
  operator: z.string().trim().min(1),
  email: z.email(),
  address: z.string().trim().min(1),
})

function getPolicyContact() {
  try {
    return policyContactSchema.parse(
      JSON.parse(process.env['PROTOTYPE_POLICY_CONTACT'] ?? ''),
    )
  } catch {
    throw new Error(
      'A public policy build requires valid policy contact details',
    )
  }
}

function escapePolicyText(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

const policyContact = policyEffectiveDate ? getPolicyContact() : null

if (process.env['VITE_QURAN_COM_MUSHAF_HOSTED_URL'] && !policyContact) {
  throw new Error('The hosted Mushaf requires the public Prototype policies')
}

if (
  policyEffectiveDate &&
  !z.iso.date().safeParse(policyEffectiveDate).success
) {
  throw new Error('A public policy build requires a valid effective date')
}

export default defineConfig({
  base: process.env['VITE_BASE_PATH'] ?? '/personal-tools/',
  resolve: { tsconfigPaths: true },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'study-passage-text',
      resolveId(id) {
        return id === 'virtual:study-passages'
          ? '\0virtual:study-passages'
          : null
      },
      async load(id) {
        if (id !== '\0virtual:study-passages') return

        const { words, wordCountsByVerse } = await readMushaf()
        const passages = Array.from(wordCountsByVerse, ([ref, count]) => {
          const text = Array.from({ length: count }, (_, index) =>
            words.get(`${ref}:${index + 1}`),
          ).join(' ')

          return [ref, normalizePassageText(text)]
        })

        return `export default ${JSON.stringify(passages)}`
      },
    },
    {
      name: 'prototype-browser-dependencies',
      apply: 'build',
      generateBundle() {
        if (this.environment.config.consumer !== 'client') return

        for (const id of this.getModuleIds()) {
          const external = id.replace(/^\0?__vite-browser-external:/u, '')
          if (id.startsWith(edgeFunctionsRoot) || isBuiltin(external))
            this.error(`Prototype browser build cannot import ${id}`)
        }
      },
    },
    {
      name: 'prototype-policy-contact',
      transformIndexHtml(html) {
        if (!policyContact) return html

        const email = encodeURIComponent(policyContact.email).replace(
          '%40',
          '@',
        )

        return html
          .replace('<!-- policy-operator -->', () =>
            escapePolicyText(policyContact.operator),
          )
          .replace(
            '<!-- policy-email -->',
            () =>
              `<a href="mailto:${email}">${escapePolicyText(policyContact.email)}</a>`,
          )
          .replace('<!-- policy-postal-address -->', () =>
            escapePolicyText(policyContact.address),
          )
      },
    },
  ],
  build: {
    rollupOptions: {
      input: {
        main: resolve(appRoot, 'index.html'),
        ...(policyContact && {
          privacy: resolve(appRoot, 'privacy/index.html'),
          terms: resolve(appRoot, 'terms/index.html'),
        }),
        quranHifz: resolve(appRoot, 'quran-hifz/index.html'),
        studyLibrary: resolve(appRoot, 'study-library/index.html'),
        mushaf: resolve(appRoot, 'mushaf/index.html'),
        quran: resolve(appRoot, 'quran/index.html'),
        signIn: resolve(appRoot, 'sign-in/index.html'),
        profile: resolve(appRoot, 'profile/index.html'),
        quranVocabularyLibrary: resolve(
          appRoot,
          'quran-vocabulary/library/index.html',
        ),
        quranVocabularySurahs: resolve(
          appRoot,
          'quran-vocabulary/surahs/index.html',
        ),
        quranVocabularySearch: resolve(
          appRoot,
          'quran-vocabulary/search/index.html',
        ),
        quranVocabulary: resolve(appRoot, 'quran-vocabulary/index.html'),
        quranDataCoverage: resolve(appRoot, 'quran-data-coverage/index.html'),
      },
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'ui',
          environment: 'jsdom',
          include: [
            'src/**/*.test.{ts,tsx}',
            'mushaf/**/*.test.{ts,tsx}',
            'quran-data-coverage/**/*.test.{ts,tsx}',
            'quran/**/*.test.{ts,tsx}',
            'quran-hifz/**/*.test.{ts,tsx}',
            'quran-vocabulary/**/*.test.{ts,tsx}',
            'study-library/**/*.test.{ts,tsx}',
          ],
          setupFiles: ['./src/test-setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'infrastructure',
          environment: 'node',
          include: ['tests/infrastructure/**/*.test.ts'],
        },
      },
    ],
    clearMocks: true,
  },
})
