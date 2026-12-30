import type { MemorizationPassage, ReferenceAssetV6 } from '@tilawa/core'
import source from '@tilawa/core/assets/ref-v6-45.json?raw'
import { chapterNames as chapters } from '../mushaf/surah-names'

function isPackedReference(
  value: unknown,
): value is ReferenceAssetV6 &
  Required<Pick<ReferenceAssetV6, 'dict' | 'packedAyahs'>> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    value.version === 'ref-v6-45' &&
    'dict' in value &&
    Array.isArray(value.dict) &&
    'packedAyahs' in value &&
    Array.isArray(value.packedAyahs)
  )
}

function parseReference() {
  const data: unknown = JSON.parse(source)

  if (!isPackedReference(data)) throw new Error('Unsupported Tilawa reference')

  return data
}

export const reference = parseReference()

export { chapters }

export function getAayahs(surah: number) {
  return reference.packedAyahs.filter(([chapter]) => chapter === surah)
}

export function getPassageLabel(passage: MemorizationPassage | null) {
  if (!passage) return 'Free recitation'

  return `${chapters[passage.surah - 1]} ${passage.surah}:${passage.fromAyah}–${passage.toAyah}`
}
