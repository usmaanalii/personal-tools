import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function writePublication(
  directory: string,
  permissionEvidence: string | null,
) {
  const path = join(directory, 'publication.json')
  await writeFile(path, JSON.stringify({ permissionEvidence }))
  return path
}
