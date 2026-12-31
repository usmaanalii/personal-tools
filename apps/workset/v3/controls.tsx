export const primary =
  'mt-auto min-h-13 w-full rounded-2xl bg-action px-4 text-lg font-semibold text-white hover:brightness-90 disabled:opacity-60'
export const shell =
  'mx-auto flex min-h-dvh max-w-md flex-col gap-3 bg-white px-5 py-4 text-ink tabular-nums'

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

export function Row({
  title,
  note,
  onClick,
}: {
  title: string
  note: string
  onClick?: () => void
}) {
  const label = (
    <span>
      <strong className="block text-lg tracking-tight">{title}</strong>

      <span className="text-sm text-muted">{note}</span>
    </span>
  )
  const style =
    'flex w-full items-center justify-between border-b border-line py-3 text-left'

  if (!onClick) return <div className={style}>{label}</div>

  return (
    <button
      type="button"
      className={style}
      aria-label={title}
      onClick={onClick}
    >
      {label}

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
    </button>
  )
}

const tabs = {
  Today: 'M3 11 12 3l9 8M5 10v11h5v-7h4v7h5V10',
  Plan: 'm2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
}

export function Navigation({
  page,
  go,
}: {
  page: string
  go: (page: keyof typeof tabs) => void
}) {
  return (
    <nav aria-label="Workset" className="mt-auto flex border-t border-line">
      {Object.entries(tabs).map(([name, path]) => (
        <button
          type="button"
          key={name}
          onClick={() => go(name === 'Today' ? 'Today' : 'Plan')}
          aria-current={name === page ? 'page' : undefined}
          className="flex flex-1 flex-col items-center gap-1 py-3 text-sm font-semibold text-muted aria-[current]:text-action"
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
            <path d={path} />
          </svg>

          {name}
        </button>
      ))}
    </nav>
  )
}
