import { readExplorerAudio } from './explorer-audio.ts'
import { readExplorerStudy } from './explorer-study.ts'
import { readExplorerDetails } from './explorer-details.ts'
import { readExplorerSources } from './explorer-sources.ts'
import {
  TranslationFieldsSchema,
  TranslationSchema,
} from '../../../packages/api-contracts/src/quran-explorer.ts'
import { readTranslationText } from './translation-text.ts'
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
import {
  ReaderContentNotFound,
  ReaderHttpError,
  ReaderRateLimited,
} from './reader-content.ts'

type Config = {
  clientId: string
  clientSecret: string
  environment: string
  timeoutMs: number
}

type ProviderScope = 'content' | 'search'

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
  const pendingTokens: Partial<
    Record<ProviderScope, Promise<string> | undefined>
  > = {}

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

    if (!auth.ok) throw new ReaderHttpError(auth.status)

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

    if (response.status === 429)
      throw new ReaderRateLimited(response.headers.get('Retry-After'))
    if (response.status === 404) throw new ReaderContentNotFound()
    if (!response.ok) throw new ReaderHttpError(response.status)

    return response.json()
  }

  function readContent(path: string, signal?: AbortSignal) {
    return readJson('content', `content/api/v4/${path}`, signal)
  }

  let catalogue:
    | { expires: number; rows: ReturnType<typeof readExplorerSources> }
    | undefined

  function readSources(signal: AbortSignal) {
    if (catalogue && catalogue.expires > Date.now())
      return waitForSource(catalogue.rows, signal)

    const deadline = AbortSignal.timeout(timeoutMs)
    const rows = readExplorerSources((path) =>
      readContent(path, deadline),
    ).catch((error: unknown) => {
      catalogue = undefined
      throw error
    })
    catalogue = { expires: Date.now() + 300_000, rows }

    return waitForSource(rows, signal)
  }

  async function readChapters(signal?: AbortSignal) {
    return mapChapters(await readContent('chapters?language=en', signal))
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
    readAudio: (
      query: Parameters<typeof readExplorerAudio>[0],
      signal: AbortSignal,
    ) =>
      readExplorerAudio(query, environment, (path) =>
        readContent(path, signal),
      ),
    readStudy: (
      query: Parameters<typeof readExplorerStudy>[0],
      signal: AbortSignal,
    ) =>
      readExplorerStudy(query, environment, (path) =>
        readContent(path, signal),
      ),
    readDetails: (
      query: Parameters<typeof readExplorerDetails>[0],
      signal: AbortSignal,
    ) =>
      readExplorerDetails(query, environment, (path) =>
        readContent(path, signal),
      ),
    readSources,
    async readTranslation(ayah: string, signal: AbortSignal) {
      const result = TranslationFieldsSchema.refine(
        ({ translations }) => translations[0]?.verse_key === ayah,
      ).parse(
        await readContent(
          `translations/20/by_ayah/${ayah}?fields=verse_key,resource_id,resource_name`,
          signal,
        ),
      )

      return TranslationSchema.parse({
        environment,
        translations: result.translations.map((row) => ({
          ...row,
          text: readTranslationText(row.text),
        })),
      })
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
    search: (input: Parameters<typeof searchVerses>[0], signal: AbortSignal) =>
      searchVerses(input, {
        readSearch: (path) => readJson('search', path, signal),
        readContent: (path) => readContent(path, signal),
        readChapters: () => readChapters(signal),
      }),
  }
}
