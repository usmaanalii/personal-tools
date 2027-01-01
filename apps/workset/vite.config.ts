import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => ({
  base: './',
  build: { assetsInlineLimit: 65536 },
  plugins: [
    react(),
    tailwindcss(),
    (mode === 'workset-v3' || mode === 'workset-rehearsal') && {
      name: 'synthetic-workset',
      enforce: 'post',
      generateBundle(_, bundle) {
        const assets = Object.keys(bundle).filter((path) =>
          /^assets\/.*\.(js|css)$/.test(path),
        )
        const worker = readFileSync(
          new URL('./v3/offline.js', import.meta.url),
          'utf8',
        )

        this.emitFile({
          type: 'asset',
          fileName: 'offline.js',
          source: worker.replace("'ASSET_LIST'", JSON.stringify(assets)),
        })
      },
      transformIndexHtml: {
        order: 'pre',
        handler: (html) =>
          html.replace(
            'src="/app.tsx"',
            mode === 'workset-rehearsal'
              ? 'src="/v3/rehearsal/main.tsx"'
              : 'src="/v3/main.tsx"',
          ),
      },
    },
  ],
  test: {
    include: ['**/*.test.{ts,tsx,js}'],
    exclude: ['node_modules/**', 'dist/**'],
  },
}))
