import { createQuranFoundation } from './quran-foundation.ts'
import { createReaderHandler, type ReaderOptions } from './reader-http.ts'
import { readerTimeoutMs } from './wait-for-source.ts'

type Config = ReaderOptions &
  Omit<Parameters<typeof createQuranFoundation>[0], 'timeoutMs'>

export function createQuranHandler({
  clientId,
  clientSecret,
  environment,
  ...options
}: Config) {
  const foundation = createQuranFoundation({
    clientId,
    clientSecret,
    environment,
    timeoutMs: options.timeoutMs ?? readerTimeoutMs,
  })

  if (!foundation.isConfigured) return createReaderHandler(options)

  return createReaderHandler({
    ...options,
    readChapters: async (signal) =>
      (await foundation.readChapters(signal)).chapters,
    readAudio: foundation.readAudio,
    readStudy: foundation.readStudy,
    readDetails: foundation.readDetails,
    readSources: foundation.readSources,
    readTranslation: foundation.readTranslation,
    readVersePage: foundation.readVersePage,
    readWord: foundation.readWord,
    search: foundation.search,
  })
}
