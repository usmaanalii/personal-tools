import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const includeQuranComMushafPreview =
  process.env.VITE_QURAN_COM_MUSHAF_PREVIEW === 'true'
const appRoot = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/personal-tools/',
  plugins: [react(), tailwindcss()],
  define: {
    'import.meta.env.QURAN_COM_MUSHAF_PREVIEW': includeQuranComMushafPreview,
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(appRoot, 'index.html'),
        mushaf: resolve(appRoot, 'mushaf/index.html'),
        mushafInteraction: resolve(appRoot, 'mushaf-interaction/index.html'),
        ...(includeQuranComMushafPreview && {
          quranComMushaf: resolve(appRoot, 'quran-com-mushaf/index.html'),
        }),
        quran: resolve(appRoot, 'quran/index.html'),
        quranWordAvailability: resolve(
          appRoot,
          'quran-word-availability/index.html',
        ),
        quranDataCoverage: resolve(appRoot, 'quran-data-coverage/index.html'),
        supabase: resolve(appRoot, 'supabase/index.html'),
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
          include: ['src/**/*.test.{ts,tsx}'],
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
