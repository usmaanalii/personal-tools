import type { ReactNode } from 'react'
import { primary } from './controls.tsx'

export const chevron = 'mr-1 size-2.5 shrink-0 -rotate-45 border-r-2 border-b-2'

export function SelectionRow({
  children,
  name,
  checked,
  onChange,
}: {
  children: ReactNode
  name: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="relative flex min-h-12 cursor-pointer items-center gap-3">
      {children}

      <input
        type="checkbox"
        aria-label={name}
        className="size-6 shrink-0 cursor-pointer appearance-none rounded-full border border-muted checked:border-action checked:bg-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action forced-colors:appearance-auto"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />

      {checked && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute right-0 size-6 text-white forced-colors:hidden"
          viewBox="0 0 24 24"
        >
          <path
            d="m6 12 4 4 8-8"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      )}
    </label>
  )
}

export function DisclosureRow({
  label,
  count,
  initiallyOpen,
  children,
}: {
  label: string
  count: string
  initiallyOpen: boolean
  children: ReactNode
}) {
  return (
    <details
      open={initiallyOpen}
      className="group open:border-b open:border-line last:border-none"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 focus-visible:outline-2 focus-visible:outline-action [&::-webkit-details-marker]:hidden">
        <span className="flex-1 text-sm font-semibold">{label}</span>

        <span className="text-sm text-muted">{count}</span>

        <span
          aria-hidden="true"
          className={chevron + ' border-muted group-open:rotate-45'}
        />
      </summary>

      {children}
    </details>
  )
}

export function SaveConfirmation({
  children,
  disabled,
  onUndo,
  compact = false,
}: {
  children: ReactNode
  disabled: boolean
  onUndo: () => void
  compact?: boolean
}) {
  return (
    <div
      className={
        compact
          ? 'flex items-center gap-3 text-muted'
          : 'flex w-full min-h-12 items-center gap-3 text-left justify-between'
      }
    >
      <span aria-hidden="true">✓</span>

      <span className={compact ? undefined : 'flex-1'} role="status">
        {children}
      </span>

      <button
        type="button"
        disabled={disabled}
        className="min-h-11 text-left text-action"
        onClick={onUndo}
      >
        Undo
      </button>
    </div>
  )
}

export function PrimaryAction({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={
        primary + ' disabled:bg-line disabled:text-muted disabled:opacity-100'
      }
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
