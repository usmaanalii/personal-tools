'use client'

import { type ReactNode, useId, useRef, useState } from 'react'
import { Button } from './button'
import { Input } from './input'

export function EmailLinkForm({
  requestLink,
  disabled,
  presentation = 'disclosure',
  confirmation,
}: {
  readonly requestLink: (email: string) => Promise<'accepted' | 'rate-limited'>
  readonly disabled?: boolean
  readonly presentation?: 'disclosure' | 'inline'
  readonly confirmation?:
    | {
        readonly context?: ReactNode
        readonly onChange: (confirmed: boolean) => void
      }
    | undefined
}) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const focusEmail = useRef(false)
  const [open, setOpen] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [confirmedEmail, setConfirmedEmail] = useState<string>()
  const [phase, setPhase] = useState<
    'idle' | 'sending' | 'accepted' | 'failed' | 'rate-limited' | 'offline'
  >('idle')
  const pending = phase === 'sending'
  const inline = presentation !== 'disclosure'
  const emailDescription = invalid
    ? `${id}-invalid ${id}-identity`
    : `${id}-identity`

  async function send(email: string) {
    if (!navigator.onLine) {
      setPhase('offline')
      return
    }
    setPhase('sending')
    try {
      const result = await requestLink(email)

      if (result === 'accepted' && confirmation) {
        setConfirmedEmail(email)
        confirmation.onChange(true)
      }

      setPhase(result)
    } catch {
      setPhase('failed')
    }
  }

  function close() {
    setOpen(false)
    setPhase('idle')
    trigger.current?.focus()
  }

  return (
    <div className={confirmedEmail ? undefined : 'mt-2'}>
      {inline ? (
        !confirmedEmail && (
          <p className="my-4 flex items-center gap-3 text-sm text-ui-muted before:h-px before:flex-1 before:bg-ui-border after:h-px after:flex-1 after:bg-ui-border">
            or
          </p>
        )
      ) : (
        <Button
          type="button"
          ref={trigger}
          variant="outline"
          aria-expanded={open}
          disabled={disabled || pending}
          onClick={() => {
            if (open) return close()

            focusEmail.current = true
            setOpen(true)
          }}
        >
          Sign in with email
        </Button>
      )}

      {(inline || open) && (
        <form
          className={`grid max-w-sm gap-3${confirmedEmail ? '' : ' mt-3'}`}
          onSubmit={(event) => {
            event.preventDefault()
            const email =
              confirmedEmail ?? new FormData(event.currentTarget).get('email')
            if (typeof email === 'string' && !pending && !disabled)
              void send(email)
          }}
        >
          {confirmedEmail ? (
            <>
              <div role="status" className="grid gap-2">
                <h1
                  className="m-0 text-2xl font-semibold"
                  tabIndex={-1}
                  ref={focusConfirmation}
                >
                  Check your email
                </h1>

                <p className="m-0 wrap-anywhere">
                  If a link can be sent, open it in this browser.{' '}
                  <strong>{confirmedEmail}</strong>
                </p>
              </div>

              {confirmation?.context}
            </>
          ) : (
            <>
              <label htmlFor={id}>Email address</label>

              <Input
                id={id}
                name="email"
                type="email"
                autoComplete="email"
                aria-invalid={invalid || undefined}
                aria-describedby={emailDescription}
                required
                readOnly={pending || disabled}
                onChange={() => {
                  setInvalid(false)

                  if (phase === 'accepted') setPhase('idle')
                }}
                onInvalid={(event) => {
                  if (!confirmation) return

                  event.preventDefault()
                  setInvalid(true)
                  event.currentTarget.focus()
                }}
                ref={(input) => {
                  if (!input || !focusEmail.current) return

                  focusEmail.current = false
                  input.focus()
                }}
              />

              {invalid && (
                <p
                  id={`${id}-invalid`}
                  role="alert"
                  className="m-0 text-sm text-ui-error"
                >
                  Enter a valid email address.
                </p>
              )}

              <p id={`${id}-identity`} className="m-0 text-sm text-pretty">
                If you use the same verified address for Google and email, both
                methods may sign you into the same account.
              </p>
            </>
          )}

          <div
            className={confirmedEmail ? 'flex flex-wrap gap-2' : 'grid gap-2'}
          >
            <Button
              key={confirmedEmail ? 'resend' : 'send'}
              type="submit"
              variant={confirmedEmail ? 'ghost' : 'primary'}
              disabled={disabled || pending}
            >
              {phase === 'accepted' || confirmedEmail
                ? 'Resend sign-in link'
                : 'Send sign-in link'}
            </Button>

            {confirmedEmail && (
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  focusEmail.current = true
                  setConfirmedEmail(undefined)
                  setPhase('idle')
                  confirmation?.onChange(false)
                }}
              >
                Change email
              </Button>
            )}

            {!inline && (
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={close}
              >
                Cancel
              </Button>
            )}
          </div>

          {pending && <p role="status">Sending sign-in link…</p>}

          {phase === 'accepted' && !confirmedEmail && (
            <p role="status">
              If a link can be sent, check your email and open it in this
              browser.
            </p>
          )}

          {phase === 'failed' && (
            <p role="alert">Could not send a sign-in link. Try again.</p>
          )}

          {phase === 'rate-limited' && (
            <p role="alert">Too many requests. Wait a minute and try again.</p>
          )}

          {phase === 'offline' && (
            <p role="alert">You’re offline. Reconnect and try again.</p>
          )}
        </form>
      )}
    </div>
  )
}

function focusConfirmation(heading: HTMLHeadingElement | null) {
  heading?.focus()
}
