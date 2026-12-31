import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { isBuiltin } from 'node:module'
import { readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { relative, resolve, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { studyPassagesPlugin } from './scripts/study-passages-plugin'
import { hansWehrPlugin } from './scripts/hans-wehr'

const appRoot = fileURLToPath(new URL('.', import.meta.url))
const edgeFunctionsRoot = fileURLToPath(
  new URL('../../supabase/functions/', import.meta.url),
)
const policyEffectiveDate = process.env['VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE']
const hansWehrDatabase = process.env['HANS_WEHR_DATABASE']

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

if (process.env['VITE_MUSHAF_READER_HOSTED_URL'] && !policyContact) {
  throw new Error('The hosted Mushaf requires the public Prototype policies')
}

if (
  policyEffectiveDate &&
  !z.iso.date().safeParse(policyEffectiveDate).success
) {
  throw new Error('A public policy build requires a valid effective date')
}

export default defineConfig({
  optimizeDeps: { exclude: ['@digitalkhatt/text-component'] },
  base: process.env['VITE_BASE_PATH'] ?? '/personal-tools/',
  resolve: { tsconfigPaths: true },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'prototype-diagnostics',
      config({ build }, { command }) {
        const entries = Object.values(build?.rollupOptions?.input ?? {})
        const tools = entries.map((entry) =>
          relative(appRoot, entry).split(sep).slice(0, -1).join('/'),
        )
        const revision =
          process.env['VERCEL_GIT_COMMIT_SHA'] ??
          process.env['GITHUB_SHA'] ??
          spawnSync('git', ['rev-parse', 'HEAD'], {
            encoding: 'utf8',
          }).stdout?.trim()
        const deployment =
          process.env['VERCEL_ENV'] === 'preview' ? 'preview' : 'production'

        return {
          define: {
            __PROTOTYPE_ENVIRONMENT__: JSON.stringify(
              command === 'serve' ? 'development' : deployment,
            ),
            __PROTOTYPE_TOOLS__: JSON.stringify(tools),
            __PROTOTYPE_BUILD__: JSON.stringify(
              z
                .string()
                .regex(/^[a-f0-9]{40}$/)
                .catch('unversioned')
                .parse(revision),
            ),
          },
        }
      },
    },
    studyPassagesPlugin,
    {
      name: 'recitation-offline',
      apply: 'build',
      enforce: 'post',
      generateBundle(_, bundle) {
        const worker = readFileSync(
          resolve(appRoot, 'src/features/recitation/offline.js'),
          'utf8',
        )

        const sizes: { wasm?: number; worker?: number } = {}
        for (const [name, asset] of Object.entries(bundle)) {
          if (asset.type !== 'asset') continue
          const bytes = Buffer.byteLength(asset.source)
          if (name.startsWith('assets/recognition.worker-'))
            sizes.worker = bytes
          if (/^assets\/ort-wasm-simd-threaded-[^/]+\.wasm$/.test(name))
            sizes.wasm = bytes
        }
        if (!sizes.worker || !sizes.wasm)
          this.error('Missing trial asset sizes')
        this.emitFile({
          type: 'asset',
          fileName: 'recitation-trial/sizes.json',
          source: JSON.stringify(sizes),
        })

        for (const route of [
          'tilawa-lab',
          'hifdh-companion',
          'recitation-trial',
        ]) {
          const trial = route === 'recitation-trial'
          const entry = trial
            ? /^assets\/(trial-|supabase-auth-)/
            : route === 'tilawa-lab'
              ? /^assets\/(lab-|tilawa-)/
              : /^assets\/(companion-|surah-name-v[12]-)/
          const files = Object.keys(bundle).filter(
            (file) =>
              entry.test(file) ||
              /^assets\/(main-|Geist-Variable-|RobotoSlab-)/.test(file) ||
              (!trial &&
                /^assets\/(ort-wasm-simd-threaded\.jsep\.|amiri-arabic-)/.test(
                  file,
                )),
          )
          const shell = new Set(files)

          // Set iteration visits newly added imports, including shared chunks.
          for (const file of shell) {
            const chunk = bundle[file]

            if (chunk?.type !== 'chunk') continue

            for (const dependency of chunk.imports) {
              if (bundle[dependency]) shell.add(dependency)
            }
          }

          const assets = Array.from(shell, (file) => `../${file}`)
          if (trial) assets.push('../recitation-trial-notices.txt')
          const page = bundle[`${route}/index.html`]

          if (page?.type !== 'asset') this.error(`Missing ${route} page`)

          const html = Buffer.from(page.source).toString('utf8')

          this.emitFile({
            type: 'asset',
            fileName: `${route}/offline.js`,
            source: `self.route="${route}";\nself.assets=${JSON.stringify(assets)};\nself.pageHtml=${JSON.stringify(html)};\n${worker}`,
          })
        }
      },
    },
    hansWehrDatabase ? hansWehrPlugin(hansWehrDatabase) : false,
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
      output: {
        assetFileNames: (asset) =>
          asset.names.some((name) =>
            name.startsWith('ort-wasm-simd-threaded.jsep.'),
          )
            ? 'assets/[name][extname]'
            : 'assets/[name]-[hash][extname]',
      },
      input: {
        main: resolve(appRoot, 'index.html'),
        ...(policyContact && {
          privacy: resolve(appRoot, 'privacy/index.html'),
          terms: resolve(appRoot, 'terms/index.html'),
        }),
        hifzRevisionPlanner: resolve(
          appRoot,
          'hifz-revision-planner/index.html',
        ),
        recitationTrial: resolve(appRoot, 'recitation-trial/index.html'),
        recitationLibrary: resolve(appRoot, 'recitation-library/index.html'),
        quranQuestionsRecall: resolve(
          appRoot,
          'quran-questions-recall/index.html',
        ),
        mushafReader: resolve(appRoot, 'mushaf-reader/index.html'),
        digitalkhatt: resolve(appRoot, 'digitalkhatt/index.html'),
        quranComContentExplorer: resolve(
          appRoot,
          'quran-com-content-explorer/index.html',
        ),
        qulResourceBrowser: resolve(appRoot, 'qul-resource-browser/index.html'),
        tilawaLab: resolve(appRoot, 'tilawa-lab/index.html'),
        hifdhCompanion: resolve(appRoot, 'hifdh-companion/index.html'),
        quranTranslationGrammar: resolve(
          appRoot,
          'quran-translation-grammar/index.html',
        ),
        signIn: resolve(appRoot, 'sign-in/index.html'),
        profile: resolve(appRoot, 'profile/index.html'),
        quranVocabularyLibrary: resolve(
          appRoot,
          'quran-vocabulary-tracker/library/index.html',
        ),
        quranVocabularySurahs: resolve(
          appRoot,
          'quran-vocabulary-tracker/surahs/index.html',
        ),
        quranVocabularySearch: resolve(
          appRoot,
          'quran-vocabulary-tracker/search/index.html',
        ),
        quranVocabulary: resolve(
          appRoot,
          'quran-vocabulary-tracker/index.html',
        ),
        quranWordRootCoverage: resolve(
          appRoot,
          'quran-word-root-coverage/index.html',
        ),
      },
    },
  },
  test: {
    // Catalogue builds and jsdom compete for CPU during cold route loads.
    maxWorkers: Math.min(3, availableParallelism()),
    projects: [
      {
        extends: true,
        test: {
          name: 'ui',
          environment: 'jsdom',
          include: [
            'src/**/*.test.{ts,tsx}',
            'digitalkhatt/**/*.test.{ts,tsx}',
            'mushaf-reader/**/*.test.{ts,tsx}',
            'quran-com-content-explorer/**/*.test.{ts,tsx}',
            'qul-resource-browser/**/*.test.{ts,tsx}',
            'tilawa-lab/**/*.test.{ts,tsx}',
            'hifdh-companion/**/*.test.{ts,tsx}',
            'quran-word-root-coverage/**/*.test.{ts,tsx}',
            'quran/**/*.test.{ts,tsx}',
            'hifz-revision-planner/**/*.test.{ts,tsx}',
            'recitation-library/**/*.test.{ts,tsx}',
            'recitation-trial/**/*.test.{ts,tsx}',
            'quran-vocabulary-tracker/**/*.test.{ts,tsx}',
            'quran-questions-recall/**/*.test.{ts,tsx}',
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
