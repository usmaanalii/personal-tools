import { getPrototypePathname } from './account-location'

const operations = {
  'resource-unavailable': 'load-tool',
  'render-failed': 'render-tool',
  'uncaught-exception': 'run-tool',
  'unhandled-rejection': 'run-tool',
}

type Reason = keyof typeof operations

function getTool() {
  const path = getPrototypePathname(window.location.pathname)
  const tool = __PROTOTYPE_TOOLS__.find(
    (entry) => path === `${import.meta.env.BASE_URL}${entry}/`,
  )

  return tool?.replaceAll('/', '-') || 'prototype'
}

export function startDiagnostic() {
  try {
    const reference = crypto.randomUUID()
    const tool = getTool()

    return {
      reference: reference.slice(0, 8),
      header: [
        'Local only',
        `Reference ${reference}`,
        `UTC ${new Date().toISOString()}`,
        `Tool ${tool}`,
      ],
      footer: [
        `Environment ${__PROTOTYPE_ENVIRONMENT__}`,
        `Build ${__PROTOTYPE_BUILD__}`,
      ],
    }
  } catch {
    return undefined
  }
}

function buildFailure(reason: Reason) {
  const context = startDiagnostic()

  if (!context) return null

  const summary = [
    ...context.header,
    `Operation ${operations[reason]}`,
    `Reason ${reason}`,
    ...context.footer,
  ].join('\n')

  return { reason, reference: context.reference, summary }
}

export type ToolFailure = NonNullable<ReturnType<typeof buildFailure>>

function isExpected(error: object) {
  if (
    'name' in error &&
    (error.name === 'AbortError' || error.name === 'ZodError')
  )
    return true
  if ('code' in error && error.code === 'SIGNED_OUT') return true

  return (
    'status' in error &&
    typeof error.status === 'number' &&
    [400, 401, 409, 422].includes(error.status)
  )
}

function isRequiredAsset(target: EventTarget | null) {
  const assets = new URL(
    `${import.meta.env.BASE_URL}assets/`,
    window.location.origin,
  )

  if (target instanceof HTMLScriptElement)
    return target.src.startsWith(assets.href)

  return (
    target instanceof HTMLLinkElement &&
    target.rel === 'stylesheet' &&
    target.href.startsWith(assets.href)
  )
}

export function installDiagnostics(
  show: (failure: ToolFailure | null) => void,
) {
  const reported = new WeakSet<object>()
  const preloads = new WeakSet<Error>()
  const controller = new AbortController()
  const { signal } = controller

  function getFailure(error: unknown, reason: Reason) {
    const identity = typeof error === 'object' ? error : null
    const fallback = reason === 'render-failed' ? null : undefined

    if (identity && reported.has(identity)) return

    try {
      if (identity && isExpected(identity)) return fallback
      if (identity) reported.add(identity)

      const failedDownload = error instanceof Error && preloads.has(error)

      return buildFailure(failedDownload ? 'resource-unavailable' : reason)
    } catch {
      return fallback
    }
  }

  function report(error: unknown, reason: Reason) {
    if (signal.aborted) return

    const failure = getFailure(error, reason)

    if (failure === undefined) return

    try {
      show(failure)
    } catch {
      // A reporter failure must not re-enter the window error handler.
      return
    }
  }

  window.addEventListener(
    'vite:preloadError',
    (event) => {
      preloads.add(event.payload)
    },
    { signal },
  )
  window.addEventListener(
    'error',
    (event) => {
      if (isRequiredAsset(event.target))
        return report(event.target, 'resource-unavailable')
      if (event instanceof ErrorEvent) report(event.error, 'uncaught-exception')
    },
    { capture: true, signal },
  )
  window.addEventListener(
    'unhandledrejection',
    (event) => report(event.reason, 'unhandled-rejection'),
    { signal },
  )

  return {
    signal,
    onUncaughtError: (error: unknown) => report(error, 'render-failed'),
    dispose: () => controller.abort(),
  }
}
