import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => ({
  base: './',
  build: { assetsInlineLimit: 65536 },
  plugins: [
    react(),
    tailwindcss(),
    mode === 'workset-v3' && {
      name: 'synthetic-workset',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => html.replace('src="/app.tsx"', 'src="/v3/main.tsx"'),
      },
    },
  ],
  test: {
    include: ['**/*.test.{ts,tsx,js}'],
    exclude: ['node_modules/**', 'dist/**'],
  },
}))
