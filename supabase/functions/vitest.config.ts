import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['*/tests/**/*.test.ts'],
    setupFiles: ['./tests/setup.ts'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: [
        'account-deletion/{authenticate,confirm,endpoint,handler}.ts',
        '_shared/quran-foundation/*.ts',
        'quran-reader/environment.ts',
        'quran-reader/handler.ts',
        'quran-reader/reader-http.ts',
        'quran-reader/quran-foundation.ts',
        'quran-reader/provider.ts',
        'quran-reader/search.ts',
        'quran-reader/morphology.ts',
        'quran-reader/morphology-data.ts',
        'quran-reader/bundled-morphology.ts',
        'quran-reader/bundled-lane.ts',
        'quran-reader/bundled-mufradat.ts',
      ],
      reporter: ['text', 'lcov'],
    },
  },
})
