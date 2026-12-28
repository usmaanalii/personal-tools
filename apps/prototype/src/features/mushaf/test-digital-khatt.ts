import { vi } from 'vitest'

// jsdom cannot lay out the canvas. Playwright exercises the real shaper.
vi.mock('@digitalkhatt/text-component', () => {
  customElements.define(
    'dk-text',
    class extends HTMLElement {
      async drawText() {}
    },
  )

  return {}
})
