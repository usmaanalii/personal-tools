import { VERSES_PER_PAGE } from '../../../packages/api-contracts/src/quran-reading.ts'
import { readProviderToken } from '../_shared/quran-foundation/token.ts'
import {
  englishTranslation,
  mapChapters,
  mapVerses,
  mapWordDetails,
} from './provider.ts'
import { searchVerses } from './search.ts'
import { waitForSource } from './wait-for-source.ts'

type Config = {
  clientId: string
  clientSecret: string
  environment: string
  timeoutMs: number
}

type ProviderScope = 'content' | 'search'

export class QuranFoundationRequestError extends Error {
  constructor(readonly status: number) {
    super('Quran Foundation request failed.')
  }
}

export function createQuranFoundation({
  clientId,
  clientSecret,
  environment,
  timeoutMs,
}: Config) {
  const authBase =
    environment === 'production'
      ? 'https://oauth2.quran.foundation'
      : 'https://prelive-oauth2.quran.foundation'
  const apiBase =
    environment === 'production'
      ? 'https://apis.quran.foundation'
      : 'https://apis-prelive.quran.foundation'
  const cachedTokens: Partial<
    Record<ProviderScope, { value: string; expiresAt: number }>
  > = {}
  const pendingTokens: Partial<Record<ProviderScope, Promise<string>>> = {}

  async function fetchToken(scope: ProviderScope): Promise<string> {
    const auth = await fetch(`${authBase}/oauth2/token`, {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'error',
      headers: {
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: `grant_type=client_credentials&scope=${scope}`,
    })
    const token = await readProviderToken(auth)

    cachedTokens[scope] = {
      value: token.value,
      expiresAt: Date.now() + token.expiresInSeconds * 1000,
    }

    return token.value
  }

  function getToken(scope: ProviderScope): Promise<string> {
    const cached = cachedTokens[scope]
    if (cached && cached.expiresAt > Date.now() + 30_000)
      return Promise.resolve(cached.value)
    pendingTokens[scope] ??= fetchToken(scope).finally(() => {
      pendingTokens[scope] = undefined
    })
    return pendingTokens[scope]
  }

  async function readProvider(
    scope: ProviderScope,
    path: string,
    requestSignal?: AbortSignal,
  ) {
    const read = (token: string) =>
      fetch(`${apiBase}/${path}`, {
        signal: requestSignal ?? AbortSignal.timeout(timeoutMs),
        redirect: 'error',
        headers: {
          'x-auth-token': token,
          'x-client-id': clientId,
          Accept: 'application/json',
        },
      })
    const readToken = () => {
      requestSignal?.throwIfAborted()
      return waitForSource(getToken(scope), requestSignal)
    }
    const token = await readToken()
    const response = await read(token)

    if (response.status !== 401) return response

    // Preserve any newer token acquired by a simultaneous request.
    if (cachedTokens[scope]?.value === token) delete cachedTokens[scope]

    return read(await readToken())
  }

  async function readJson(
    scope: ProviderScope,
    path: string,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const response = await readProvider(scope, path, signal)

    if (!response.ok) throw new QuranFoundationRequestError(response.status)

    return response.json()
  }

  function readContent(path: string, signal?: AbortSignal) {
    return readJson('content', `content/api/v4/${path}`, signal)
  }

  function readLegacyChapters() {
    return readContent('chapters?language=en')
  }

  async function readChapters() {
    return mapChapters(await readLegacyChapters())
  }

  function readVerses(
    chapter: number,
    page: number,
    includeWords: boolean,
    signal?: AbortSignal,
  ) {
    return readContent(
      `verses/by_chapter/${chapter}?fields=text_uthmani&translations=${englishTranslation.id}&per_page=${VERSES_PER_PAGE}&page=${page}${includeWords ? '&words=true&word_fields=text_uthmani&language=en' : ''}`,
      signal,
    )
  }

  return {
    isConfigured: Boolean(
      clientId &&
        clientSecret &&
        ['prelive', 'production'].includes(environment),
    ),
    readChapters,
    readLegacyChapters,
    readLegacyVerses: (chapter: number, page: number) =>
      readVerses(chapter, page, false),
    async readVersePage(
      chapter: number,
      page: number,
      signal: AbortSignal,
      includeWords = true,
    ) {
      return mapVerses(
        await readVerses(chapter, page, includeWords, signal),
        page,
        chapter,
      )
    },
    async readWord(
      input: Parameters<typeof mapWordDetails>[1],
      signal: AbortSignal,
    ) {
      return mapWordDetails(
        await readContent(
          `verses/by_key/${input.chapter}:${input.verse}?words=true&word_fields=text_uthmani&language=en`,
          signal,
        ),
        input,
      )
    },
    search: (input: Parameters<typeof searchVerses>[0]) =>
      searchVerses(input, {
        readSearch: (path) => readJson('search', path),
        readContent,
        readChapters,
      }),
  }
}
