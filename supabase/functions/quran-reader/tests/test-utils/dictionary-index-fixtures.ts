import { vi } from 'vitest'
import { createHash } from 'node:crypto'

export function buildIndexAssetReader<T>(filename: string, data: T) {
  const index = Buffer.from(JSON.stringify(data))
  const manifest = Buffer.from(
    JSON.stringify({
      files: { [filename]: createHash('sha256').update(index).digest('hex') },
    }),
  )
  return vi.fn(async (path: URL) => {
    if (path.pathname.endsWith('/manifest.json')) return manifest
    if (path.pathname.endsWith(`/${filename}`)) return index
    throw new Error('Article assets are unavailable')
  })
}
