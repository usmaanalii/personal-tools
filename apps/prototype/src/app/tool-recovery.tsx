import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { AccountToolbar, Button, Icon } from '@scratch-pages/ui'
import dusk from '@prototype/src/features/recitation/dusk.svg'
import { PrototypeLogo } from './prototype-logo'
import { getRecoveryStyles } from './recovery-styles'
import { DiagnosticReport } from './diagnostic-report'
import { installDiagnostics, type ToolFailure } from './diagnostics'
import { getPrototypeTool } from './prototype-home'
import { PrototypeTitleRow } from './prototype-layout'
import { prototypeShellClassName } from './prototype-shell'

export function createPrototypeRoot(container: HTMLElement) {
  const diagnostics = installDiagnostics((failure) => {
    diagnostics.dispose()
    root.render(<ToolRecovery failure={failure} />)
  })
  const root = createRoot(container, {
    onUncaughtError: diagnostics.onUncaughtError,
  })

  return {
    render(app: ReactNode) {
      if (!diagnostics.signal.aborted) root.render(app)
    },
    unmount() {
      diagnostics.dispose()
      root.unmount()
    },
  }
}

function focusRetry(button: HTMLButtonElement | null) {
  button?.focus()
}

const subjects = {
  recitation: 'the planner',
  listening: 'Library',
  trial: 'the trial',
  library: 'Questions & Recall',
  page: 'the reader',
  vocabulary: 'the tracker',
  companion: 'practice',
  explorer: 'the explorer',
  digitalkhatt: 'DigitalKhatt',
  tilawa: 'practice',
  coverage: 'the coverage report',
}

function getFailureHeading(
  tool: ReturnType<typeof getPrototypeTool>,
  reason: ToolFailure['reason'] | undefined,
) {
  const downloadFailed = reason === 'resource-unavailable'

  if (!tool)
    return downloadFailed
      ? 'This tool couldn’t load'
      : 'This tool stopped working'
  if (downloadFailed && tool.logo === 'listening') return 'Library unavailable'

  const subject =
    tool.logo === 'translation' || tool.logo === 'qul'
      ? tool.title
      : subjects[tool.logo]

  return downloadFailed
    ? `Couldn’t load ${subject}`
    : `${subject.charAt(0).toUpperCase()}${subject.slice(1)} stopped working`
}

export function ToolRecovery({
  failure,
}: {
  readonly failure: ToolFailure | null
}) {
  const tool = getPrototypeTool(window.location.pathname)
  const styles = getRecoveryStyles(tool?.logo)
  const skyline = tool?.logo === 'listening'
  const bottomActions = tool?.logo === 'companion' || tool?.logo === 'tilawa'
  const downloadFailed = failure?.reason === 'resource-unavailable'

  const heading = (
    <h1
      className={`m-0 text-balance leading-tight font-bold tracking-tight ${styles.heading}`}
    >
      {getFailureHeading(tool, failure?.reason)}
    </h1>
  )

  const actions = (
    <div className={`flex gap-2 ${styles.actions}`}>
      <Button
        ref={focusRetry}
        icon="retry"
        className={`hover:enabled:brightness-90 ${styles.retry}`}
        onClick={() => window.location.reload()}
      >
        Try again
      </Button>

      <a
        href={import.meta.env.BASE_URL}
        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-ui-control px-1 text-[0.9375rem] font-semibold hover:underline focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ui-focus max-[366px]:text-sm ${styles.back}`}
      >
        <Icon name="home" />
        Back to tools
      </a>
    </div>
  )

  return (
    <main
      className={`${prototypeShellClassName} @container mx-auto flex min-h-dvh max-w-xl flex-col font-ui-body leading-normal wrap-anywhere text-ui-foreground [--theme-focus:var(--theme-primary)] [--theme-primary-hover:var(--theme-primary)] [&_svg]:size-4.5 ${styles.frame}`}
    >
      {tool && (
        <header
          className={`${styles.header} [&_button]:px-0.5! [&_button_span]:inline`}
          style={skyline ? { backgroundImage: `url("${dusk}")` } : undefined}
        >
          <PrototypeTitleRow
            links={<AccountToolbar homeHref={import.meta.env.BASE_URL} />}
          >
            <div
              className={`flex items-center gap-2 text-balance leading-[1.23] font-bold ${styles.brand}`}
            >
              <PrototypeLogo
                name={tool.logo}
                className={`shrink-0 ${styles.logo}`}
              />

              <span>{tool.title}</span>
            </div>
          </PrototypeTitleRow>

          {skyline && heading}
        </header>
      )}

      <div className={styles.body}>
        {!skyline && heading}

        <p className={`text-base text-pretty text-ui-muted ${styles.hint}`}>
          {downloadFailed
            ? 'Check your connection and try again.'
            : 'Reload the page to try again.'}
        </p>

        {!bottomActions && actions}

        {failure && (
          <DiagnosticReport
            diagnostic={failure}
            styles={styles}
            notice="Local only. Nothing was sent."
          />
        )}

        {bottomActions && actions}
      </div>
    </main>
  )
}
