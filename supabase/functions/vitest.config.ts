import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['./tests/setup.ts'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: [
        'account-deletion/{authenticate,confirm,endpoint,handler}.ts',
        'hello/handler.ts',
        '_shared/quran-foundation/*.ts',
        'quran/environment.ts',
        'quran/handler.ts',
        'quran/quran-foundation.ts',
        'quran/provider.ts',
        'quran/search.ts',
        'quran/morphology.ts',
        'quran/morphology-data.ts',
        'quran/bundled-morphology.ts',
        'quran/bundled-lane.ts',
        'quran/bundled-mufradat.ts',
      ],
      reporter: ['text', 'lcov'],
    },
  },
})
