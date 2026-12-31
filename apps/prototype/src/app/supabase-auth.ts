import {
  type AccountDeletionCommand,
  AccountDeletionCancelledSchema,
  AccountDeletionIntentParamsSchema,
  AccountDeletionSentSchema,
  readDeletionVerification,
  buildAccountDeletionRequest,
} from '@scratch-pages/api-contracts/account-deletion'
import { AuthClient } from '@supabase/auth-js'
import {
  getSignInHref,
  getSignInReturn,
  getPrototypePathname,
} from './account-location'
import {
  layoutSchema,
  type ReadingLayout,
} from '../features/mushaf/reading-layout'
import {
  defaultQulEdition,
  editionSchema,
  type MushafSource,
} from '../features/mushaf/mushaf-source'
import {
  type Auth,
  createAuthenticatedSession,
  type EmailLinkAuth,
  type Session,
} from '@scratch-pages/auth'
import { z } from 'zod'
import {
  studyDefaultsSchema,
  type StudyDefaults,
} from '../features/quran/study-works'
import {
  type AuthCallback,
  type CallbackResult,
  takeAuthCallback,
} from './auth-callback'
import type { AccountDeletion } from '@scratch-pages/ui'
import type { DeletionCallbackResult } from './reader-account'

class AccountSessionRequiredError extends Error {}

function getVerificationFailure(error: unknown): DeletionCallbackResult {
  if (error instanceof AccountSessionRequiredError)
    return { status: 'session-required' }

  return { status: 'unavailable' }
}

const sessionSchema = z.object({
  expires_at: z.number().int().positive(),
  user: z.object({
    id: z.uuid(),
    email: z.email().optional(),
  }),
})

export function createSupabaseSessionClient({
  supabaseUrl,
  supabasePublishableKey,
}: {
  readonly supabaseUrl: string
  readonly supabasePublishableKey: string
}) {
  const endpoint = new URL('/auth/v1', supabaseUrl)

  return new AuthClient({
    url: endpoint.href,
    headers: { apikey: supabasePublishableKey },
    storageKey: `playground-auth:${endpoint.origin}`,
    flowType: 'pkce',
    detectSessionInUrl: false,
  })
}

export function createSupabaseAuth({
  supabaseUrl,
  supabasePublishableKey,
  redirectTo,
  navigate = (url) => window.location.assign(url),
  incoming = takeAuthCallback(),
  accountDeletionEnabled = false,
}: {
  readonly supabaseUrl: string
  readonly supabasePublishableKey: string
  readonly redirectTo: string
  readonly navigate?: (url: string) => void
  readonly incoming?: AuthCallback | null | undefined
  readonly accountDeletionEnabled?: boolean
}) {
  const endpoint = new URL('/auth/v1/', supabaseUrl)
  const client = createSupabaseSessionClient({
    supabaseUrl,
    supabasePublishableKey,
  })

  async function requestDeletion(
    command: AccountDeletionCommand,
    expectedAccount?: string,
  ) {
    const { data, error } = await client.getSession()

    if (error) throw error
    if (!data.session)
      throw new AccountSessionRequiredError('Account session unavailable.')

    const accountId = data.session.user.id
    if (expectedAccount && accountId !== expectedAccount)
      throw new Error('Account session changed.')
    const headers = new Headers({
      apikey: supabasePublishableKey,
      authorization: `Bearer ${data.session.access_token}`,
    })
    const { path, body } = buildAccountDeletionRequest(command)
    if (body !== undefined) headers.set('content-type', 'application/json')

    const response = await fetch(new URL(path, endpoint), {
      method: 'POST',
      headers,
      ...(body === undefined ? {} : { body }),
    })

    return { response, accountId }
  }

  async function verifyDeletion(
    intent: string,
    code: string,
  ): Promise<DeletionCallbackResult> {
    if (!AccountDeletionIntentParamsSchema.shape.id.safeParse(intent).success)
      return { status: 'invalid' }

    const { response, accountId } = await requestDeletion({
      action: 'verify',
      intent,
      code,
    })

    if (response.status === 401) return { status: 'session-required' }

    const status = await readDeletionVerification(response)

    if (status !== 'verified') return { status }

    return { status: 'verified', intent, accountId }
  }

  async function beginDeletion() {
    const { response } = await requestDeletion({
      action: 'begin',
      app: 'prototype',
    })
    if (response.status === 429) return { status: 'rate-limited' } as const
    if (response.status !== 201)
      throw new Error('Could not send a verification link.')
    return AccountDeletionSentSchema.parse(await response.json())
  }

  async function confirmDeletion(intent: string, accountId: string) {
    const { response } = await requestDeletion(
      { action: 'confirm', intent },
      accountId,
    )
    if (response.status === 202) return 'pending' as const
    if (response.status === 409) return 'invalid' as const
    if (response.status !== 204)
      throw new Error('Could not confirm account deletion.')
    const { data } = await client.getSession()
    if (data.session?.user.id === accountId)
      await client.signOut({ scope: 'local' })
    return 'deleted' as const
  }

  async function cancelDeletion(intent: string, accountId: string) {
    const { response } = await requestDeletion(
      { action: 'cancel', intent },
      accountId,
    )
    if (response.status === 202) return 'pending' as const
    if (response.status === 409) return 'invalid' as const
    if (response.status !== 200)
      throw new Error('Could not cancel account deletion.')
    return AccountDeletionCancelledSchema.parse(await response.json()).status
  }

  function resolveCallback(): {
    readonly callback?: Promise<CallbackResult>
    readonly deletionCallback?: Promise<DeletionCallbackResult>
  } {
    switch (incoming?.kind) {
      case 'code':
        return {
          callback: client.exchangeCodeForSession(incoming.code).then(
            ({ error }) => (error ? 'failed' : 'complete'),
            () => 'failed',
          ),
        }
      case 'error':
        return { callback: Promise.resolve(incoming.result) }
      case 'deletion': {
        const { proof } = incoming
        return {
          deletionCallback:
            accountDeletionEnabled && proof
              ? verifyDeletion(proof.intent, proof.code).catch(
                  getVerificationFailure,
                )
              : Promise.resolve({ status: 'invalid' }),
        }
      }
      default:
        return {}
    }
  }

  const { callback, deletionCallback } = resolveCallback()

  async function getAccountAccessToken(accountId: string) {
    const { data, error } = await client.getSession()

    if (error || data.session?.user.id !== accountId) {
      throw new Error('Account session changed.')
    }

    return data.session.access_token
  }

  const reading = {
    async load(accountId: string) {
      const token = await getAccountAccessToken(accountId)
      const { data, error } = await client.getUser(token)

      if (error || data.user.id !== accountId)
        throw new Error('Could not load reading settings.')

      const edition = editionSchema
        .default(defaultQulEdition)
        .parse(data.user.user_metadata?.['reading_edition'])
      const layout = layoutSchema
        .default('strict')
        .parse(data.user.user_metadata?.['reading_layout'])

      const sources = studyDefaultsSchema
        .optional()
        .catch(undefined)
        .parse(data.user.user_metadata?.['reading_word_sources'])

      return { edition, layout, ...(sources && { sources }) }
    },
    async save(
      accountId: string,
      edition: MushafSource['edition'],
      layout: ReadingLayout,
      sources?: StudyDefaults,
    ) {
      const token = await getAccountAccessToken(accountId)
      const response = await fetch(new URL('user', endpoint), {
        method: 'PUT',
        headers: {
          apikey: supabasePublishableKey,
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          data: {
            reading_edition: editionSchema.parse(edition),
            reading_layout: layoutSchema.parse(layout),
            reading_word_sources: studyDefaultsSchema.optional().parse(sources),
          },
        }),
      })

      if (!response.ok) throw new Error('Could not save reading settings.')

      z.object({
        id: z.literal(accountId),
        user_metadata: z.object({
          reading_edition: z.literal(edition),
          reading_layout: z.literal(layout),
          ...(sources && {
            reading_word_sources: studyDefaultsSchema.refine(
              (saved) =>
                saved.translation === sources.translation &&
                saved.tafsir === sources.tafsir,
            ),
          }),
        }),
      }).parse(await response.json())
    },
  }

  return {
    callback,
    reading,
    getAccountAccessToken,
    deletionCallback,
    deletion: accountDeletionEnabled
      ? {
          begin: beginDeletion,
          confirm: confirmDeletion,
          cancel: cancelDeletion,
        }
      : undefined,
    observeSession(listener: (session: Session) => void) {
      let expiryTimer: number | undefined
      const {
        data: { subscription },
      } = client.onAuthStateChange((_event, session) => {
        window.clearTimeout(expiryTimer)
        const current = sessionSchema.safeParse(session)
        const remainingMs = current.success
          ? current.data.expires_at * 1000 - Date.now()
          : 0

        if (!current.success || remainingMs <= 0) {
          listener({ status: 'guest' })
          return
        }

        expiryTimer = window.setTimeout(
          () => listener({ status: 'guest' }),
          remainingMs,
        )
        listener(createAuthenticatedSession(current.data.user))
      })

      return () => {
        subscription.unsubscribe()
        window.clearTimeout(expiryTimer)
      }
    },
    async tryPreviewSignIn(location: URL) {
      if (import.meta.env.BASE_URL !== '/') return false

      try {
        if (!window.navigator.onLine || !window.crypto?.subtle) return false

        if (
          redirectTo !==
          `${location.origin}${import.meta.env.BASE_URL}quran-translation-grammar/`
        )
          return false

        if (
          endpoint.origin !== 'https://bponobzvbmaxxawybiac.supabase.co' ||
          !/^https:\/\/personal-tools-preview-git-[a-z0-9-]+-usyyys-projects\.vercel\.app$/.test(
            location.origin,
          )
        )
          return false

        const returnKey = 'prototype-qa-google-return'
        const pending = sessionStorage.getItem(returnKey)
        sessionStorage.removeItem(returnKey)

        if (callback && pending !== null) {
          await callback
          navigate(getSignInReturn(pending) ?? import.meta.env.BASE_URL)
          return true
        }

        const attempted = 'prototype-qa-google-attempted'
        const pathname = getPrototypePathname(location.pathname)

        if (incoming || pathname === '/sign-in/') {
          localStorage.setItem(attempted, 'yes')
          return false
        }

        const search = new URL(getSignInHref(location), location).search
        const destination = getSignInReturn(search)

        if (pathname !== '/' && !destination) return false

        if (localStorage.getItem(attempted)) return false

        const session = await client.getSession()

        if (session.error) return false

        if (session.data.session) {
          localStorage.setItem(attempted, 'yes')
          return false
        }

        const response = await fetch(
          new URL('/functions/v1/quran-reader/v3/chapters', endpoint),
          {
            method: 'OPTIONS',
            redirect: 'error',
            signal: AbortSignal.timeout(4000),
          },
        )

        if (response.status !== 204) return false

        if (localStorage.getItem(attempted)) return false

        localStorage.setItem(attempted, 'yes')

        const { data, error } = await client.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo,
            skipBrowserRedirect: true,
            queryParams: { prompt: 'none' },
          },
        })

        if (error || !data.url) return false

        sessionStorage.setItem(
          returnKey,
          new URLSearchParams({ returnTo: destination ?? '/' }).toString(),
        )
        navigate(data.url)

        return true
      } catch {
        return false
      }
    },
    async signIn() {
      if (!window.navigator.onLine || !window.crypto?.subtle)
        throw new Error('Could not start sign-in.')
      const { data, error } = await client.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true },
      })
      if (error || !data.url) throw new Error('Could not start sign-in.')
      navigate(data.url)
    },
    async requestEmailLink(email) {
      if (!window.crypto?.subtle)
        throw new Error('Could not request an email sign-in link.')
      const { error } = await client.signInWithOtp({
        email,
        options: { emailRedirectTo: redirectTo },
      })
      if (error?.status === 429) return 'rate-limited'
      if (error) throw new Error('Could not request an email sign-in link.')
      return 'accepted'
    },
    async signOut() {
      const { error } = await client.signOut({ scope: 'local' })
      if (error) throw new Error('Could not sign out.')
    },
  } satisfies Auth &
    EmailLinkAuth & {
      readonly tryPreviewSignIn: (location: URL) => Promise<boolean>
      readonly reading: typeof reading
      readonly callback: Promise<CallbackResult> | undefined
      readonly deletionCallback: Promise<DeletionCallbackResult> | undefined
      readonly deletion: AccountDeletion | undefined
      readonly getAccountAccessToken: (accountId: string) => Promise<string>
    }
}
