export function normalizeReferenceDigits(text: string) {
  return text.replace(/[٠-٩۰-۹]/gu, (digit) => String(digit.charCodeAt(0) & 15))
}

export function normalizeStudySearch(text: string) {
  return normalizeReferenceDigits(text)
    .normalize('NFD')
    .replace(/[\p{M}ـ]/gu, '')
    .toLowerCase()
    .replace(/\s+/gu, ' ')
    .trim()
}

export function normalizePassageText(text: string) {
  return normalizeStudySearch(text.replaceAll('ءَا', 'آ')).replaceAll('ٱ', 'ا')
}
