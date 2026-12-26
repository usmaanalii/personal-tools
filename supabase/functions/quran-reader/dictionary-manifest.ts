import { z } from 'zod'

const ManifestSchema = z.object({
  files: z.record(z.string(), z.string().regex(/^[a-f0-9]{64}$/)),
})

export function createDictionaryManifestReader(
  readFile: (path: URL) => Promise<Uint8Array>,
  directory: URL,
) {
  let manifest: z.infer<typeof ManifestSchema> | undefined

  return async () => {
    if (manifest) return manifest

    const raw = await readFile(new URL('manifest.json', directory))
    // A retry can finish while an earlier read is still pending.
    manifest ??= ManifestSchema.parse(JSON.parse(new TextDecoder().decode(raw)))

    return manifest
  }
}
