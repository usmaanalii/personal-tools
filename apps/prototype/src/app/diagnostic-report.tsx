import { useId, useState } from 'react'
import { Button, Icon } from '@scratch-pages/ui'
import type { ToolFailure } from './diagnostics'
import type { getRecoveryStyles } from './recovery-styles'

export function DiagnosticReport({
  diagnostic,
  styles,
  notice,
}: {
  readonly diagnostic: Pick<ToolFailure, 'reference' | 'summary'>
  readonly styles: Pick<
    ReturnType<typeof getRecoveryStyles>,
    'report' | 'reference' | 'copy'
  >
  readonly notice: string
}) {
  const statusId = useId()
  const [copy, setCopy] = useState<'idle' | 'copied' | 'manual'>('idle')

  async function copyDiagnostics() {
    try {
      await navigator.clipboard.writeText(diagnostic.summary)
      setCopy('copied')
    } catch {
      setCopy('manual')
    }
  }

  return (
    <section
      className={`border-0 border-t border-solid border-ui-border ${styles.report}`}
    >
      <strong className="flex items-baseline gap-2">
        Reference{' '}
        <code
          className={`font-mono text-base font-semibold ${styles.reference}`}
        >
          {diagnostic.reference}
        </code>
      </strong>

      <p className="mt-1 mb-1.5 text-sm text-ui-muted">{notice}</p>

      <Button
        icon="copy"
        className={`min-h-11.5! py-2! text-[0.9375rem]! font-semibold! hover:enabled:underline ${styles.copy}`}
        variant="ghost"
        onClick={copyDiagnostics}
      >
        Copy diagnostics
      </Button>

      <p
        id={statusId}
        role="status"
        className="mt-4 mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ui-primary empty:m-0"
      >
        {copy === 'copied' && (
          <>
            <Icon name="check" />
            Diagnostics copied.
          </>
        )}

        {copy === 'manual' && 'Copy the text below manually.'}
      </p>

      {copy === 'manual' && (
        <textarea
          className="block w-full rounded-lg border border-solid border-ui-border bg-white/40 p-2.5 font-mono text-base text-ui-foreground focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ui-focus"
          aria-labelledby={statusId}
          value={diagnostic.summary}
          rows={6}
          readOnly
        />
      )}
    </section>
  )
}
