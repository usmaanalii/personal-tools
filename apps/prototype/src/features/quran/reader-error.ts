export function getReaderErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Unable to load Quran content.'
}
