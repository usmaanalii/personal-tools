import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { z } from 'zod'

const storyIndexSchema = z.object({
  entries: z.record(
    z.string(),
    z.object({ id: z.string(), type: z.enum(['story', 'docs']) }),
  ),
})

const indexPath = resolve(
  __dirname,
  '../../../../packages/ui/storybook-static/index.json',
)
const index = storyIndexSchema.parse(
  JSON.parse(readFileSync(indexPath, 'utf8')),
)
const stories = Object.values(index.entries).filter(
  ({ type }) => type === 'story',
)

if (stories.length === 0) {
  throw new Error('The built Storybook index contains no stories to audit.')
}

declare global {
  interface Window {
    __STORYBOOK_ADDONS_CHANNEL__?: {
      last(event: 'storyFinished'):
        | readonly {
            storyId: string
            status: 'success' | 'error'
          }[]
        | undefined
    }
  }
}

for (const { id } of stories) {
  test(`${id} has no automated WCAG A or AA violations`, async ({ page }) => {
    await page.goto(`iframe.html?viewMode=story&id=${encodeURIComponent(id)}`)

    // Storybook finishes its loaders and play function before emitting this event.
    const finished = await page.waitForFunction((storyId) => {
      const [result] =
        window.__STORYBOOK_ADDONS_CHANNEL__?.last('storyFinished') ?? []

      return result?.storyId === storyId && result
    }, id)
    expect(await finished.jsonValue()).toMatchObject({ status: 'success' })
    await page.evaluate(() => document.fonts.ready)

    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()

    expect(
      violations.map(({ id, help, helpUrl, nodes }) => ({
        id,
        help,
        helpUrl,
        targets: nodes.map(({ target }) => target),
      })),
    ).toEqual([])
  })
}
