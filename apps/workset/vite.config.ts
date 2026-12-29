import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  build: { assetsInlineLimit: 65536 },
  plugins: [react(), tailwindcss()],
  test: {
    include: ['**/*.test.{ts,tsx,js}'],
    exclude: ['node_modules/**', 'dist/**'],
  },
})
