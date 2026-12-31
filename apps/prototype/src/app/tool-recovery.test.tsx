import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '../test-server'
import { installDiagnostics } from './diagnostics'
import { createPrototypeRoot, ToolRecovery } from './tool-recovery'

function renderFailures() {
  const hooks = installDiagnostics((failure) => {
    render(<ToolRecovery failure={failure} />)
  })

  onTestFinished(hooks.dispose)

  return hooks
}

function renderFailuresAt(path: string) {
  window.history.pushState({}, '', import.meta.env.BASE_URL + path)
  onTestFinished(() => window.history.pushState({}, '', '/'))

  return renderFailures()
}

function watchReports() {
  const show = vi.fn<Parameters<typeof installDiagnostics>[0]>()
  const hooks = installDiagnostics(show)
  onTestFinished(hooks.dispose)

  return { show, hooks }
}

it.each([
  ['hifz-revision-planner', 'Couldn’t load the planner'],
  ['recitation-library', 'Library unavailable'],
  ['recitation-trial', 'Couldn’t load the trial'],
  ['quran-questions-recall', 'Couldn’t load Questions & Recall'],
  ['mushaf-reader', 'Couldn’t load the reader'],
  ['quran-vocabulary-tracker', 'Couldn’t load the tracker'],
  ['hifdh-companion', 'Couldn’t load practice'],
  ['quran-translation-grammar', 'Couldn’t load Quran Word Sources'],
  ['qul-resource-browser', 'Couldn’t load the resource browser'],
  ['quran-com-content-explorer', 'Couldn’t load the explorer'],
  ['digitalkhatt', 'Couldn’t load DigitalKhatt'],
  ['tilawa-lab', 'Couldn’t load practice'],
  ['quran-word-root-coverage', 'Couldn’t load the coverage report'],
])('shows the download failure heading for %s', (path, heading) => {
  const hooks = renderFailuresAt(`${path}/`)
  const error = new Error('private-download')

  window.dispatchEvent(
    Object.assign(new Event('vite:preloadError'), { payload: error }),
  )
  hooks.onUncaughtError(error)

  expect(screen.getByRole('heading', { name: heading })).toBeVisible()
})

it('shows the tracker title and page menu when search stops working', () => {
  const hooks = renderFailuresAt('quran-vocabulary-tracker/search/index.html')

  hooks.onUncaughtError(new Error('private-render'))

  expect(screen.getByText('Quran Vocabulary Tracker')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Page menu' })).toBeVisible()
  expect(
    screen.getByRole('heading', { name: 'The tracker stopped working' }),
  ).toBeVisible()
})

it('names the library when it stops during use', () => {
  renderFailuresAt('recitation-library/')

  window.dispatchEvent(
    new ErrorEvent('error', { error: new Error('private-recording') }),
  )

  expect(
    screen.getByRole('heading', { name: 'Library stopped working' }),
  ).toBeVisible()
})

it('offers retry without a reference when cancellation stops rendering', () => {
  const hooks = renderFailures()

  hooks.onUncaughtError(new DOMException('Cancelled', 'AbortError'))

  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
  expect(screen.queryByText(/^Reference/)).not.toBeInTheDocument()
})

it('skips reporting a background rejection that cannot be classified', () => {
  const { show } = watchReports()
  const reason = {
    get status() {
      throw new Error('private-getter')
    },
  }

  window.dispatchEvent(
    Object.assign(new Event('unhandledrejection'), { reason }),
  )

  expect(show).not.toHaveBeenCalled()
})

it('keeps the first reference when account startup finishes after a failure', () => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createPrototypeRoot(container)
  onTestFinished(() => {
    act(() => root.unmount())
    container.remove()
  })

  act(() => root.render(<p>Loading account…</p>))
  expect(screen.getByText('Loading account…')).toBeVisible()

  act(() => {
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('first') }))
  })

  const reference = screen.getByText('Reference').textContent

  act(() => root.render(<p>Account ready</p>))

  expect(screen.getByText('Reference').textContent).toBe(reference)
  expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
})

it('offers a reload when a running tool stops on an unknown path', async () => {
  const user = userEvent.setup()
  window.history.pushState(
    {},
    '',
    '/private-folder/private-tool/?account=private',
  )
  onTestFinished(() => window.history.pushState({}, '', '/'))
  renderFailures()

  window.dispatchEvent(
    new ErrorEvent('error', { error: new Error('private-note') }),
  )

  expect(
    screen.getByRole('heading', { name: 'This tool stopped working' }),
  ).toBeVisible()
  expect(screen.getByText('Reload the page to try again.')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Copy diagnostics' }))

  const summary = await navigator.clipboard.readText()
  expect(summary).toContain('Tool prototype\n')
  expect(summary).not.toContain('private')
})

it('delivers the next failure once after a throwing reporter', () => {
  const { show, hooks } = watchReports()
  show.mockImplementationOnce(() => {
    throw new Error('private-reporter')
  })

  hooks.onUncaughtError(new Error('first'))
  hooks.onUncaughtError(new Error('second'))

  expect(show).toHaveBeenCalledTimes(2)
  expect(show.mock.calls[1]?.[0]?.summary).toContain('Reason render-failed')
})

it('withholds the summary when classification cannot read a thrown value', () => {
  const hooks = renderFailures()
  const error = {
    get name() {
      throw new Error('private-getter')
    },
  }

  hooks.onUncaughtError(error)

  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
  expect(screen.queryByText(/Reference/)).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Copy diagnostics' }),
  ).not.toBeInTheDocument()
})

it('keeps retry and navigation available when the reference generator throws', () => {
  const generate = vi.spyOn(crypto, 'randomUUID').mockImplementation(() => {
    throw new Error('private-crypto-error')
  })

  onTestFinished(() => generate.mockRestore())
  const hooks = renderFailures()

  hooks.onUncaughtError(new Error('private-render'))

  expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
  expect(screen.getByRole('link', { name: 'Back to tools' })).toHaveAttribute(
    'href',
    import.meta.env.BASE_URL,
  )
  expect(
    screen.queryByRole('button', { name: 'Copy diagnostics' }),
  ).not.toBeInTheDocument()
  expect(document.body).not.toHaveTextContent('private')
})

it('offers the same text for manual copy when the clipboard denies access', async () => {
  const user = userEvent.setup()
  const write = vi
    .spyOn(navigator.clipboard, 'writeText')
    .mockRejectedValue(new DOMException('private-denial', 'NotAllowedError'))

  onTestFinished(() => write.mockRestore())
  const hooks = renderFailures()
  hooks.onUncaughtError(new Error('private-render'))

  await user.click(screen.getByRole('button', { name: 'Copy diagnostics' }))

  const manual = screen.getByRole('textbox', {
    name: 'Copy the text below manually.',
  })
  expect(manual).toBeVisible()
  expect(manual).toHaveValue(write.mock.calls[0]?.[0])
  expect(manual).toHaveAttribute('readonly')
  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
})

it('reports each required app script and stylesheet once and ignores optional resources', () => {
  const { show } = watchReports()
  const assets = `${import.meta.env.BASE_URL}assets/`
  const script = document.createElement('script')
  script.src = `${assets}tool.js?private-token`
  const styles = document.createElement('link')
  styles.rel = 'stylesheet'
  styles.href = `${assets}tool.css`
  const font = document.createElement('link')
  font.rel = 'stylesheet'
  font.href = 'https://example.org/optional.css'
  const image = document.createElement('img')
  const resources = [script, styles, font, image]
  document.head.append(...resources)
  onTestFinished(() => {
    for (const resource of resources) resource.remove()
  })

  font.dispatchEvent(new Event('error'))
  image.dispatchEvent(new Event('error'))

  expect(show).not.toHaveBeenCalled()

  script.dispatchEvent(new Event('error'))
  script.dispatchEvent(new Event('error'))

  expect(show).toHaveBeenCalledOnce()

  styles.dispatchEvent(new Event('error'))

  expect(show.mock.calls.map(([failure]) => failure?.summary)).toEqual([
    expect.stringContaining('Reason resource-unavailable'),
    expect.stringContaining('Reason resource-unavailable'),
  ])
})

it('skips cancelled requests, invalid input, expected sign-out and conflicts before a server failure', () => {
  const { show } = watchReports()
  const outcomes = [
    new DOMException('cancelled', 'AbortError'),
    { name: 'ZodError', issues: [{ input: 'private-answer' }] },
    { status: 400 },
    { status: 422 },
    { status: 401 },
    { code: 'SIGNED_OUT' },
    { status: 409 },
  ]

  for (const reason of outcomes) {
    window.dispatchEvent(
      Object.assign(new Event('unhandledrejection'), { reason }),
    )
  }

  expect(show).not.toHaveBeenCalled()

  window.dispatchEvent(new ErrorEvent('error', { error: { status: 500 } }))

  expect(show).toHaveBeenCalledOnce()
})

it('distinguishes separate render, script and promise failures by operation and reference', () => {
  const { show, hooks } = watchReports()
  const error = new Error('private-script')
  const rejection = Object.assign(new Event('unhandledrejection'), {
    reason: new Error('private-promise'),
  })

  hooks.onUncaughtError(new Error('private-render'))
  window.dispatchEvent(new ErrorEvent('error', { error }))
  window.dispatchEvent(rejection)
  window.dispatchEvent(new ErrorEvent('error', { error: rejection.reason }))

  expect(show.mock.calls.map(([failure]) => failure?.summary)).toEqual([
    expect.stringContaining('Operation render-tool\nReason render-failed'),
    expect.stringContaining('Operation run-tool\nReason uncaught-exception'),
    expect.stringContaining('Operation run-tool\nReason unhandled-rejection'),
  ])
  expect(
    new Set(show.mock.calls.map(([failure]) => failure?.reference)).size,
  ).toBe(3)
})

it('copies one local summary when a failed tool download reaches several handlers', async () => {
  const user = userEvent.setup()
  const requests = vi.fn()
  server.events.on('request:start', requests)
  onTestFinished(() => server.events.removeListener('request:start', requests))

  const cookie = vi
    .spyOn(document, 'cookie', 'get')
    .mockReturnValue('session=private-cookie')

  onTestFinished(() => cookie.mockRestore())

  const error = Object.assign(
    new Error('private-message', {
      cause: { issues: [{ input: 'private-paste', message: 'private-note' }] },
    }),
    { headers: { authorization: 'private-key' }, accountId: 'private-id' },
  )

  const hooks = renderFailuresAt(
    'quran-vocabulary-tracker/search/?q=private-filter#token',
  )

  window.dispatchEvent(
    Object.assign(new Event('vite:preloadError'), { payload: error }),
  )
  hooks.onUncaughtError(error)
  window.dispatchEvent(new ErrorEvent('error', { error }))
  window.dispatchEvent(
    Object.assign(new Event('unhandledrejection'), { reason: error }),
  )
  await user.click(screen.getByRole('button', { name: 'Copy diagnostics' }))

  const summary = await navigator.clipboard.readText()
  const reference = summary.split('\n')[1]?.slice('Reference '.length)
  expect(summary.split('\n')).toEqual([
    'Local only',
    expect.stringMatching(
      /^Reference [\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/,
    ),
    expect.stringMatching(/^UTC \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
    'Tool quran-vocabulary-tracker-search',
    'Operation load-tool',
    'Reason resource-unavailable',
    'Environment development',
    `Build ${__PROTOTYPE_BUILD__}`,
  ])
  const displayed = screen.getByText('Reference')
  expect(displayed).toBeVisible()
  expect(displayed).toHaveTextContent(`Reference ${reference?.slice(0, 8)}`)
  expect(screen.getByText('Local only. Nothing was sent.')).toBeVisible()
  expect(requests).not.toHaveBeenCalled()
})
