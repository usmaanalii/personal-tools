// Keep recitation marks that may encode sound. Ignore only explicit layout and pause marks.
export function normalizeArabic(text: string) {
  return (
    text
      .replace(/[\u06d6-\u06dc\u06de\u06e9]/gu, '')
      // In the Mushaf tatweel also serves as a seat for a written hamzah.
      .replace(/ـ(?!\p{M}*[ٕٔ])/gu, '')
      .replaceAll('\u06e1', '\u0652')
      .trim()
      .normalize('NFC')
  )
}
