import type { MemorizationPassage, ReferenceAssetV6 } from '@tilawa/core'
import source from '@tilawa/core/assets/ref-v6-45.json?raw'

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

export const chapters =
  'Al-Fatihah|Al-Baqarah|Ali Imran|An-Nisa|Al-Ma’idah|Al-An’am|Al-A’raf|Al-Anfal|At-Tawbah|Yunus|Hud|Yusuf|Ar-Ra’d|Ibrahim|Al-Hijr|An-Nahl|Al-Isra|Al-Kahf|Maryam|Ta-Ha|Al-Anbiya|Al-Hajj|Al-Mu’minun|An-Nur|Al-Furqan|Ash-Shu’ara|An-Naml|Al-Qasas|Al-Ankabut|Ar-Rum|Luqman|As-Sajdah|Al-Ahzab|Saba|Fatir|Ya-Sin|As-Saffat|Sad|Az-Zumar|Ghafir|Fussilat|Ash-Shura|Az-Zukhruf|Ad-Dukhan|Al-Jathiyah|Al-Ahqaf|Muhammad|Al-Fath|Al-Hujurat|Qaf|Adh-Dhariyat|At-Tur|An-Najm|Al-Qamar|Ar-Rahman|Al-Waqi’ah|Al-Hadid|Al-Mujadilah|Al-Hashr|Al-Mumtahanah|As-Saff|Al-Jumu’ah|Al-Munafiqun|At-Taghabun|At-Talaq|At-Tahrim|Al-Mulk|Al-Qalam|Al-Haqqah|Al-Ma’arij|Nuh|Al-Jinn|Al-Muzzammil|Al-Muddaththir|Al-Qiyamah|Al-Insan|Al-Mursalat|An-Naba|An-Nazi’at|Abasa|At-Takwir|Al-Infitar|Al-Mutaffifin|Al-Inshiqaq|Al-Buruj|At-Tariq|Al-A’la|Al-Ghashiyah|Al-Fajr|Al-Balad|Ash-Shams|Al-Layl|Ad-Duha|Ash-Sharh|At-Tin|Al-Alaq|Al-Qadr|Al-Bayyinah|Az-Zalzalah|Al-Adiyat|Al-Qari’ah|At-Takathur|Al-Asr|Al-Humazah|Al-Fil|Quraysh|Al-Ma’un|Al-Kawthar|Al-Kafirun|An-Nasr|Al-Masad|Al-Ikhlas|Al-Falaq|An-Nas'.split(
    '|',
  )

export function getAayahs(surah: number) {
  return reference.packedAyahs.filter(([chapter]) => chapter === surah)
}

export function getPassageLabel(passage: MemorizationPassage | null) {
  if (!passage) return 'Free recitation'

  return `${chapters[passage.surah - 1]} ${passage.surah}:${passage.fromAyah}–${passage.toAyah}`
}
