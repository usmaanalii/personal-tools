import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { expect, it } from 'vitest'

it.each([
  {
    dependency: 'edge-functions/quran-reader/morphology',
    diagnostic: /supabase\/functions/,
  },
  { dependency: 'node:fs', diagnostic: /__vite-browser-external/ },
])(
  'rejects a lazy $dependency import from the Pages Mushaf entry',
  async ({ dependency, diagnostic }) => {
    const root = fileURLToPath(new URL('../../', import.meta.url))

    const browserBuild = build({
      root,
      configFile: fileURLToPath(
        new URL('../../vite.config.ts', import.meta.url),
      ),
      configLoader: 'runner',
      logLevel: 'silent',
      build: { write: false, minify: false },
      plugins: [
        {
          name: 'mushaf-browser-dependency-fixture',
          transformIndexHtml: {
            order: 'pre',
            handler(html, { path }) {
              if (!path.endsWith('/mushaf-reader/index.html')) return html

              return html.replace(
                '</body>',
                `<script type="module">import('${dependency}').then(console.log)</script></body>`,
              )
            },
          },
        },
      ],
    })

    await expect(browserBuild).rejects.toThrow(
      new RegExp(`Prototype browser build.*${diagnostic.source}`),
    )
  },
)
