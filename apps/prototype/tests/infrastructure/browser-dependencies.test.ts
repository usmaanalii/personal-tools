import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { expect, it, vi } from 'vitest'

it.each([
  {
    dependency: 'edge-functions/quran-reader/morphology',
    diagnostic: /supabase\/functions/,
  },
  { dependency: 'node:fs', diagnostic: /__vite-browser-external/ },
])(
  'rejects a lazy $dependency import from the optional Pages Mushaf entry',
  async ({ dependency, diagnostic }) => {
    vi.stubEnv('VITE_QURAN_COM_MUSHAF_PREVIEW', 'true')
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
          name: 'optional-mushaf-browser-dependency-fixture',
          transformIndexHtml: {
            order: 'pre',
            handler(html, { path }) {
              if (!path.endsWith('/quran-com-mushaf/index.html')) return html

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
