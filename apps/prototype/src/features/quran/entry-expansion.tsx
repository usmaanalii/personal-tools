export function getEntryPreview(text: string) {
  return text.length > 320 ? `${text.slice(0, 320)}…` : text
}

export function EntryExpansion({
  expanded,
  onChange,
  identity,
}: {
  readonly expanded: boolean
  readonly onChange: (expanded: boolean) => void
  readonly identity?: string
}) {
  const label = expanded ? 'Show less' : 'Read more'

  return (
    <button
      type="button"
      aria-label={identity ? `${label} · ${identity}` : undefined}
      aria-expanded={expanded}
      onClick={() => onChange(!expanded)}
      className="inline-flex min-h-11 cursor-pointer items-center gap-2 border-0 bg-transparent px-0 font-ui-body text-sm font-semibold text-ui-primary underline-offset-4 hover:underline after:mb-1 after:size-2 after:rotate-45 after:border-r after:border-b after:border-current aria-expanded:after:mt-2 aria-expanded:after:-rotate-[135deg]"
    >
      {label}
    </button>
  )
}
