import type { BookPage } from '../enrolment'

export function buildBookPage(overrides: Partial<BookPage> = {}): BookPage {
  return {
    edition: 'qul-1421h',
    page: 2,
    first_aayah: [2, 1],
    last_aayah: [2, 5],
    start_date: '2026-12-20',
    completions: [],
    ...overrides,
  }
}
