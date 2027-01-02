import { useId } from 'react'
import type { Setup } from './equipment.ts'

export function EquipmentIcon({ setup }: { setup: Setup }) {
  const rack = setup.station === 'rack'

  if (!rack && setup.attachment !== 'parallel') return <Bar />

  return (
    <svg
      aria-hidden="true"
      className="w-14 shrink-0"
      viewBox="0 0 104 48"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      fill="none"
    >
      {rack ? (
        <>
          <path d="M4 21h12m8 0h56m8 0h12M4 27h12m8 0h56m8 0h12M16 6h8v36h-8zM80 6h8v36h-8z" />

          <path
            className="text-action"
            strokeWidth="6"
            d="M10 19v10m84-10v10"
          />
        </>
      ) : (
        <>
          <circle cx="52" cy="7" r="5" />

          <path d="M20 36 52 12 84 36" />

          <path
            className="text-action"
            strokeWidth="7"
            d="M17 39 34 26m36 0 17 13"
          />
        </>
      )}
    </svg>
  )
}

export const primary =
  'mt-auto min-h-13 w-full rounded-2xl bg-action px-4 text-lg font-semibold text-white hover:brightness-90 disabled:opacity-60'
export const shell =
  'mx-auto flex min-h-dvh max-w-md flex-col gap-1.5 bg-white px-4 py-3 text-ink tabular-nums min-[360px]:gap-3 min-[360px]:px-5 min-[360px]:py-4'

export function Bar({ large = false }) {
  return (
    <svg
      aria-hidden="true"
      className={large ? 'w-24' : 'w-14'}
      viewBox="0 0 104 42"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    >
      <path d="M52 2v6m0 7v6M3 30l15-9h68l15 9M8 36l12-7h64l12 7M20 21v8m16-8v8m32-8v8m16-8v8" />

      <circle cx="52" cy="11.5" r="3.5" />

      <path d="M7 23v15m90-15v15" className="text-action" strokeWidth="6" />
    </svg>
  )
}

export function focusElement(element: HTMLElement | null) {
  element?.focus()
}

export function Row({
  restoreFocus = false,
  title,
  note,
  onClick,
}: {
  title: string
  restoreFocus?: boolean
  note: string
  onClick?: () => void
}) {
  const description = useId()

  return (
    <div className="relative flex w-full items-center justify-between border-b border-line py-2 min-[360px]:py-3 has-focus-visible:outline-2 has-focus-visible:outline-action">
      <div>
        <strong className="block text-lg tracking-tight">
          {onClick ? (
            <button
              type="button"
              ref={restoreFocus ? focusElement : undefined}
              aria-describedby={description}
              onClick={onClick}
              className="text-left after:absolute after:inset-0 focus-visible:outline-none"
            >
              {title}
            </button>
          ) : (
            title
          )}
        </strong>

        <span id={description} className="text-sm text-muted">
          {note}
        </span>
      </div>

      {onClick && (
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          className="text-muted"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="m7 4 6 6-6 6" />
        </svg>
      )}
    </div>
  )
}

const tabs = {
  Today: 'M3 11 12 3l9 8M5 10v11h5v-7h4v7h5V10',
  Plan: 'm2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  History: 'M3 12a9 9 0 1 1 3 7M3 5v7h7m2-5v5l4 2',
  Progress: 'M2 20h20M3 15l6-7 4 4 8-9m-7 0h7v7',
}

const roots: (keyof typeof tabs)[] = ['Today', 'Plan', 'History', 'Progress']

export function Navigation({
  page,
  go,
}: {
  page: string
  go: (page: keyof typeof tabs) => void
}) {
  return (
    <nav aria-label="Workset" className="mt-auto flex border-t border-line">
      {roots.map((name) => (
        <button
          type="button"
          key={name}
          onClick={() => go(name)}
          aria-current={name === page ? 'page' : undefined}
          className="relative flex flex-1 flex-col items-center gap-1 py-3 text-sm font-semibold text-muted aria-[current]:text-action aria-[current]:before:absolute aria-[current]:before:top-0 aria-[current]:before:h-0.75 aria-[current]:before:w-9 aria-[current]:before:rounded-full aria-[current]:before:bg-action"
        >
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          >
            <path d={tabs[name]} />
          </svg>

          {name}
        </button>
      ))}
    </nav>
  )
}
