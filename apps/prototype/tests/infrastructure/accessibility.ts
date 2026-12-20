import AxeBuilder from '@axe-core/playwright'
import { expect, test as base } from '@playwright/test'

export const test = base.extend<{
  expectNoAxeViolations: (tags?: string[]) => Promise<void>
}>({
  expectNoAxeViolations: async ({ page }, use) => {
    await use(async (tags) => {
      const scan = new AxeBuilder({ page })

      if (tags) {
        scan.withTags(tags)
      }

      const { violations } = await scan.analyze()

      expect(
        violations.map(({ id, help, helpUrl, nodes }) => ({
          id,
          help,
          helpUrl,
          targets: nodes.map(({ target }) => target),
        })),
      ).toEqual([])
    })
  },
})

export { expect }
