import {
  VERSES_PER_PAGE,
  VersesRequestSchema,
  LaneRequestSchema,
  LaneResponseSchema,
  LanePageRequestSchema,
  LanePageResponseSchema,
  SearchResponseSchema,
} from '../../../packages/api-contracts/src/quran.ts'
import { ApiErrorSchema } from '../../../packages/api-contracts/src/error.ts'
import { englishTranslation, mapChapters, mapVerses } from './provider.ts'
import { enrichGrammar, type MorphologyReader } from './morphology.ts'
import {
  MufradatRequestSchema,
  MufradatResponseSchema,
  MufradatCompleteResponseSchema,
} from '../../../packages/api-contracts/src/quran.ts'
import {
  InvalidLaneCursor,
  type createBundledLaneReader,
} from './bundled-lane.ts'
import type { createBundledMufradatReader } from './bundled-mufradat.ts'
import { enrichDictionaryAvailability } from './word-availability.ts'
import {
  CoverageLookupRequestSchema,
  CoverageLookupResponseSchema,
} from '../../../packages/api-contracts/src/quran.ts'
import { InvalidCoverageCursor, type createCoverageLookup } from './coverage.ts'
import { z } from 'zod'

const ProviderNavigationHitSchema = z.object({
  result_type: z.string(),
  key: z.union([z.string(), z.number()]),
  arabic: z.string().optional().catch(undefined),
  name: z.string().optional().catch(undefined),
})
const ProviderSearchSchema = z.object({
  pagination: z.object({
    current_page: z.number().int().positive(),
    next_page: z.number().int().positive().nullable(),
    per_page: z.literal(VERSES_PER_PAGE).optional().catch(undefined),
    total_records: z.number().int().nonnegative().optional().catch(undefined),
  }),
  result: z.object({
    verses: z.array(z.object({ result_type: z.string(), key: z.string() })),
    navigation: z.unknown().optional(),
  }),
})
const ProviderSearchVerseSchema = z.object({
  verse: z.object({
    verse_number: z.number().int(),
    text_uthmani: z.string().trim().min(1),
    translations: z.array(
      z.object({ resource_id: z.number(), text: z.string().trim().min(1) }),
    ),
  }),
})

function getArabicMatches(
  canonical: string,
  providerArabic?: string,
  name?: string,
) {
  if (
    providerArabic !== canonical ||
    !name ||
    !/^[^<>]*(?:<em>[^<>]+<\/em>[^<>]*)+$/u.test(name)
  )
    return undefined
  if (name.replaceAll(/<\/?em>/gu, '') !== canonical) return undefined

  return Array.from(name.matchAll(/<em>([^<>]+)<\/em>/gu), (match, index) => {
    const start = match.index - index * '<em></em>'.length

    return { start, end: start + match[1].length }
  })
}

type Config = {
  clientId: string
  clientSecret: string
  environment: string
  origins: string[]
  timeoutMs?: number
  readMorphology?: MorphologyReader
  lane?: ReturnType<typeof createBundledLaneReader>
  mufradat?: ReturnType<typeof createBundledMufradatReader>
  lookupCoverage?: ReturnType<typeof createCoverageLookup>
}

export function createQuranHandler(config: Config) {
  const { lane, mufradat } = config
  const authBase =
    config.environment === 'production'
      ? 'https://oauth2.quran.foundation'
      : 'https://prelive-oauth2.quran.foundation'
  const apiBase =
    config.environment === 'production'
      ? 'https://apis.quran.foundation'
      : 'https://apis-prelive.quran.foundation'
  let windowStart = Date.now()
  let requests = 0
  const cachedTokens: Partial<
    Record<'content' | 'search', { value: string; expiresAt: number }>
  > = {}
  const pendingTokens: Partial<Record<'content' | 'search', Promise<string>>> =
    {}
  async function fetchToken(scope: 'content' | 'search'): Promise<string> {
    const auth = await fetch(`${authBase}/oauth2/token`, {
      method: 'POST',
      signal: AbortSignal.timeout(config.timeoutMs ?? 8_000),
      redirect: 'error',
      headers: {
        Authorization: `Basic ${btoa(`${config.clientId}:${config.clientSecret}`)}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: `grant_type=client_credentials&scope=${scope}`,
    })
    const token: unknown = await auth.json()
    if (
      !auth.ok ||
      typeof token !== 'object' ||
      token === null ||
      !('access_token' in token) ||
      typeof token.access_token !== 'string' ||
      !token.access_token ||
      !('expires_in' in token) ||
      typeof token.expires_in !== 'number' ||
      !Number.isFinite(token.expires_in) ||
      token.expires_in <= 0
    )
      throw new Error('Token request failed.')
    cachedTokens[scope] = {
      value: token.access_token,
      expiresAt: Date.now() + token.expires_in * 1000,
    }
    return token.access_token
  }
  function getToken(scope: 'content' | 'search' = 'content'): Promise<string> {
    const cached = cachedTokens[scope]
    if (cached && cached.expiresAt > Date.now() + 30_000)
      return Promise.resolve(cached.value)
    pendingTokens[scope] ??= fetchToken(scope).finally(() => {
      pendingTokens[scope] = undefined
    })
    return pendingTokens[scope]
  }

  async function readContent(path: string): Promise<Response> {
    const read = (token: string) =>
      fetch(`${apiBase}/content/api/v4/${path}`, {
        signal: AbortSignal.timeout(config.timeoutMs ?? 8_000),
        redirect: 'error',
        headers: {
          'x-auth-token': token,
          'x-client-id': config.clientId,
          Accept: 'application/json',
        },
      })
    const token = await getToken()
    const response = await read(token)

    if (response.status !== 401) return response

    // Preserve any newer token acquired by a simultaneous request.
    if (cachedTokens.content?.value === token) delete cachedTokens.content

    return read(await getToken())
  }

  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin') ?? ''
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'apikey, content-type',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      Vary: 'Origin',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    }
    const error = (message: string, status: number) =>
      Response.json(ApiErrorSchema.parse({ error: message }), {
        status,
        headers,
      })
    if (!config.origins.includes(origin))
      return new Response(null, { status: 403 })
    if (request.method === 'OPTIONS')
      return new Response(null, { status: 204, headers })
    if (request.method !== 'GET') return error('Method not allowed.', 405)
    const url = new URL(request.url)
    const pathRoute = url.pathname.split('/quran/')[1] ?? ''
    const ownedContract = pathRoute.startsWith('v2/')
    const route = ownedContract ? pathRoute.slice(3) : pathRoute
    const chapter = url.searchParams.get('chapter') ?? ''
    const page = url.searchParams.get('page') ?? '1'
    const completeMufradat = ownedContract && route === 'mufradat/entries'
    const mufradatRoute =
      ownedContract && (route === 'mufradat' || completeMufradat)
    const dictionaryPage = ownedContract && route === 'dictionary/entries'
    const dictionary =
      ownedContract &&
      (route === 'dictionary' || dictionaryPage || mufradatRoute)
    const coverage = ownedContract && route === 'coverage/lookup'
    const search = ownedContract && route === 'search'
    const allowed = search
      ? ['query', 'language', 'page']
      : coverage
        ? ['mode', 'query', 'cursor']
        : dictionaryPage
          ? ['root', 'lemma', 'cursor']
          : dictionary
            ? ['root', 'lemma']
            : route === 'chapters'
              ? []
              : ['chapter', 'page']
    if (
      (!search &&
        !coverage &&
        !dictionary &&
        route !== 'chapters' &&
        route !== 'verses') ||
      [...url.searchParams.keys()].some(
        (key) =>
          !allowed.includes(key) || url.searchParams.getAll(key).length !== 1,
      )
    )
      return error('Invalid content request.', 400)
    if (
      route === 'verses' &&
      (!/^[1-9]\d{0,2}$/.test(chapter) ||
        !/^[1-9]\d?$/.test(page) ||
        !VersesRequestSchema.safeParse({
          chapter: Number(chapter),
          page: Number(page),
        }).success)
    )
      return error('Invalid chapter or page.', 400)
    if (
      !coverage &&
      !dictionary &&
      (!config.clientId ||
        !config.clientSecret ||
        !['prelive', 'production'].includes(config.environment))
    )
      return error('Quran content is not configured yet.', 503)
    if (Date.now() - windowStart >= 60_000) {
      windowStart = Date.now()
      requests = 0
    }
    // A bounded per-isolate budget, not a global or per-user rate limiter.
    if (++requests > 60)
      return Response.json(
        ApiErrorSchema.parse({
          error: 'Too many requests. Please try again shortly.',
        }),
        { status: 429, headers: { ...headers, 'Retry-After': '60' } },
      )
    if (search) {
      const query = url.searchParams.get('query')?.trim() ?? ''
      const language = url.searchParams.get('language')
      const requestedPage = url.searchParams.get('page') ?? '1'
      if (
        !query ||
        query.length > 100 ||
        !['arabic', 'english'].includes(language ?? '') ||
        !/^[1-9]\d{0,2}$/.test(requestedPage)
      )
        return error('Invalid search request.', 400)
      try {
        const pageNumber = Number(requestedPage)
        const params = new URLSearchParams(
          language === 'arabic'
            ? {
                mode: 'quick',
                query: query === 'ضيزا' ? 'ضيزى' : query,
                page: requestedPage,
                size: '20',
                versesResultsNumber: '20',
                indexes: 'quran',
                get_text: '1',
                highlight: '1',
              }
            : {
                mode: 'advanced',
                query,
                page: requestedPage,
                size: '20',
                translation_ids: String(englishTranslation.id),
                highlight: '0',
              },
        )
        const searchUrl = `${apiBase}/search/api/v1/search?${params}`
        const readSearch = (token: string) =>
          fetch(searchUrl, {
            signal: AbortSignal.timeout(config.timeoutMs ?? 8_000),
            redirect: 'error',
            headers: {
              'x-auth-token': token,
              'x-client-id': config.clientId,
              Accept: 'application/json',
            },
          })
        const searchToken = await getToken('search')
        let found = await readSearch(searchToken)
        if (found.status === 401) {
          if (cachedTokens.search?.value === searchToken)
            delete cachedTokens.search
          found = await readSearch(await getToken('search'))
        }
        if (!found.ok)
          return error(
            'Quran search is temporarily unavailable. Please try again.',
            found.status === 429 ? 429 : 502,
          )
        const provider = ProviderSearchSchema.parse(await found.json())
        if (
          provider.pagination.current_page !== pageNumber ||
          (provider.pagination.next_page !== null &&
            provider.pagination.next_page !== pageNumber + 1)
        )
          throw new Error('Unexpected search page')
        const catalogue = await readContent('chapters?language=en')
        if (!catalogue.ok)
          return error(
            'Quran search is temporarily unavailable. Please try again.',
            catalogue.status === 429 ? 429 : 502,
          )

        const { chapters } = mapChapters(await catalogue.json())
        const chaptersById = new Map(
          chapters.map((chapter) => [chapter.id, chapter]),
        )
        const hits: z.infer<typeof ProviderNavigationHitSchema>[] =
          language === 'arabic'
            ? z
                .array(ProviderNavigationHitSchema)
                .parse(provider.result.navigation)
            : provider.result.verses
        const matches = hits.flatMap((hit, index) => {
          if (
            hit.result_type !== 'ayah' ||
            typeof hit.key !== 'string' ||
            !/^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(hit.key)
          )
            return []
          if (
            hits.findIndex(
              (candidate) =>
                candidate.result_type === 'ayah' && candidate.key === hit.key,
            ) !== index
          )
            return []

          const [chapterId, verse] = hit.key.split(':').map(Number)
          const chapter = chaptersById.get(chapterId)
          if (!chapter || verse > chapter.verses) return []

          return [{ hit, chapter, verse }]
        })
        const results = await Promise.all(
          matches.map(async ({ hit, chapter, verse }) => {
            const content = await readContent(
              `verses/by_key/${hit.key}?fields=text_uthmani&translations=${englishTranslation.id}`,
            )
            if (content.status === 429) throw content
            if (!content.ok) throw new Error('Verse unavailable')
            const mapped = ProviderSearchVerseSchema.parse(
              await content.json(),
            ).verse
            if (mapped.verse_number !== verse)
              throw new Error('Verse identity mismatch')
            const translation = mapped.translations.find(
              (item) => item.resource_id === englishTranslation.id,
            )?.text
            const arabicMatches = getArabicMatches(
              mapped.text_uthmani,
              hit.arabic,
              hit.name,
            )

            return {
              chapter: chapter.id,
              verse,
              chapterName: chapter.name,
              arabic: mapped.text_uthmani,
              arabicMatches,
              translation,
              translationName: englishTranslation.name,
            }
          }),
        )
        const coverage = chapters.length === 114 ? 'complete' : 'limited'
        const {
          per_page: pageSize,
          total_records: total,
          next_page: nextPage,
        } = provider.pagination
        const offset = (pageNumber - 1) * VERSES_PER_PAGE
        const matchingAyahs =
          language === 'arabic' &&
          coverage === 'complete' &&
          pageSize &&
          total !== undefined &&
          total >= offset &&
          results.length === hits.length &&
          results.length === Math.min(pageSize, total - offset) &&
          Boolean(nextPage) === total > offset + pageSize
            ? total
            : undefined

        return Response.json(
          SearchResponseSchema.parse({
            status: 'ready',
            results,
            nextPage: nextPage?.toString() ?? null,
            coverage,
            matchingAyahs,
          }),
          { headers },
        )
      } catch (cause) {
        return error(
          'Quran search is temporarily unavailable. Please try again.',
          cause instanceof Response && cause.status === 429 ? 429 : 502,
        )
      }
    }
    if (coverage) {
      const query = CoverageLookupRequestSchema.safeParse(
        Object.fromEntries(url.searchParams),
      )
      if (!query.success) return error('Enter an Arabic word or root.', 400)
      if (!config.lookupCoverage)
        return error('Coverage lookup temporarily unavailable.', 503)
      try {
        const signal = AbortSignal.any([
          request.signal,
          AbortSignal.timeout(config.timeoutMs ?? 8_000),
        ])
        return Response.json(
          CoverageLookupResponseSchema.parse(
            await config.lookupCoverage(query.data, signal),
          ),
          { headers },
        )
      } catch (cause) {
        if (cause instanceof InvalidCoverageCursor)
          return error('Restart the lookup to see current results.', 400)
        return error('Coverage lookup temporarily unavailable.', 503)
      }
    }
    if (dictionaryPage) {
      const query = LanePageRequestSchema.safeParse(
        Object.fromEntries(url.searchParams),
      )
      if (!query.success) return error('Invalid dictionary request.', 400)
      if (!lane) return error('Dictionary temporarily unavailable.', 503)
      try {
        const signal = AbortSignal.any([
          request.signal,
          AbortSignal.timeout(config.timeoutMs ?? 8_000),
        ])
        return Response.json(
          LanePageResponseSchema.parse(await lane.page(query.data, signal)),
          { headers },
        )
      } catch (cause) {
        if (cause instanceof InvalidLaneCursor)
          return error('Invalid or expired dictionary continuation.', 400)
        return error('Dictionary temporarily unavailable.', 503)
      }
    }
    if (mufradatRoute) {
      const query = MufradatRequestSchema.safeParse(
        Object.fromEntries(url.searchParams),
      )
      if (!query.success) return error('Invalid Mufradat request.', 400)
      if (!mufradat) return error('Mufradat temporarily unavailable.', 503)
      try {
        const signal = AbortSignal.any([
          request.signal,
          AbortSignal.timeout(config.timeoutMs ?? 8_000),
        ])
        const content = completeMufradat
          ? MufradatCompleteResponseSchema.parse(
              await mufradat.all(query.data, signal),
            )
          : MufradatResponseSchema.parse(
              await mufradat.legacy(query.data, signal),
            )
        return Response.json(content, { headers })
      } catch {
        return error('Mufradat temporarily unavailable.', 503)
      }
    }
    if (dictionary) {
      const query = LaneRequestSchema.safeParse(
        Object.fromEntries(url.searchParams),
      )
      if (!query.success) return error('Invalid dictionary request.', 400)
      if (!lane) return error('Dictionary temporarily unavailable.', 503)
      try {
        const signal = AbortSignal.any([
          request.signal,
          AbortSignal.timeout(config.timeoutMs ?? 8_000),
        ])
        const content = LaneResponseSchema.parse(
          await lane.legacy(query.data, signal),
        )
        return Response.json(content, { headers })
      } catch {
        return error('Dictionary temporarily unavailable.', 503)
      }
    }
    const path =
      route === 'chapters'
        ? 'chapters?language=en'
        : `verses/by_chapter/${chapter}?fields=text_uthmani&translations=${englishTranslation.id}&per_page=${VERSES_PER_PAGE}&page=${page}${ownedContract ? '&words=true&word_fields=text_uthmani&language=en' : ''}`
    try {
      const response = await readContent(path)
      if (!response.ok)
        return error(
          'Quran content is temporarily unavailable. Please try again.',
          response.status === 429 ? 429 : 502,
        )
      const payload: unknown = await response.json()
      const content = ownedContract
        ? route === 'chapters'
          ? mapChapters(payload)
          : await enrichDictionaryAvailability(
              await enrichGrammar(
                mapVerses(payload, Number(page), Number(chapter)),
                Number(chapter),
                request.signal,
                config.readMorphology,
              ),
              lane,
              mufradat,
            )
        : payload
      return Response.json(content, { headers })
    } catch {
      return error(
        'Quran content is temporarily unavailable. Please try again.',
        502,
      )
    }
  }
}
