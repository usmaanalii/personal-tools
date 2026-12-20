export function buildProviderChapter(
  id: number,
  name: string,
  { verseCount }: { verseCount: number },
) {
  return {
    id,
    name_simple: name,
    name_arabic: 'سورة',
    translated_name: { name },
    verses_count: verseCount,
    revelation_place: 'makkah',
  }
}
