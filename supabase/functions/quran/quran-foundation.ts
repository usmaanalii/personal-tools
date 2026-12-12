import { VERSES_PER_PAGE } from '../../../packages/api-contracts/src/quran.ts'
import { readProviderToken } from '../_shared/quran-foundation/token.ts'
import { englishTranslation, mapChapters, mapVerses } from './provider.ts'
import { searchVerses } from './search.ts'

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

  async function readProvider(scope: ProviderScope, path: string) {
    const read = (token: string) =>
      fetch(`${apiBase}/${path}`, {
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'error',
        headers: {
          'x-auth-token': token,
          'x-client-id': clientId,
          Accept: 'application/json',
        },
      })
    const token = await getToken(scope)
    const response = await read(token)

    if (response.status !== 401) return response

    // Preserve any newer token acquired by a simultaneous request.
    if (cachedTokens[scope]?.value === token) delete cachedTokens[scope]

    return read(await getToken(scope))
  }

  async function readJson(
    scope: ProviderScope,
    path: string,
  ): Promise<unknown> {
    const response = await readProvider(scope, path)

    if (!response.ok) throw new QuranFoundationRequestError(response.status)

    return response.json()
  }

  function readContent(path: string) {
    return readJson('content', `content/api/v4/${path}`)
  }

  function readLegacyChapters() {
    return readContent('chapters?language=en')
  }

  async function readChapters() {
    return mapChapters(await readLegacyChapters())
  }

  function readVerses(chapter: number, page: number, includeWords: boolean) {
    return readContent(
      `verses/by_chapter/${chapter}?fields=text_uthmani&translations=${englishTranslation.id}&per_page=${VERSES_PER_PAGE}&page=${page}${includeWords ? '&words=true&word_fields=text_uthmani&language=en' : ''}`,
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
    async readVersePage(chapter: number, page: number) {
      return mapVerses(await readVerses(chapter, page, true), page, chapter)
    },
    search: (input: Parameters<typeof searchVerses>[0]) =>
      searchVerses(input, {
        readSearch: (path) => readJson('search', path),
        readContent,
        readChapters,
      }),
  }
}
