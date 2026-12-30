export const field =
  'grid gap-1 min-w-0 [&_input]:ui-field-size [&_input]:rounded-sm [&_input]:border [&_input]:border-solid [&_input]:border-book-rule [&_input]:bg-book-paper [&_input]:font-book-mono [&_input]:text-book-ink [&_input]:placeholder:text-book-muted [&_input]:placeholder:opacity-100'

const button =
  'min-h-11 cursor-pointer border-0 aria-disabled:cursor-default aria-disabled:opacity-[0.72]'

const textButton = `${button} bg-transparent font-[family-name:inherit] text-[length:inherit] leading-[inherit] hover:bg-book-wash`

export const primaryButton = `${button} inline-flex items-center justify-center gap-2 rounded-[0.35rem] bg-book-ink px-3 py-2 font-book-slab text-base/[1.4] font-bold text-book-paper hover:bg-book-muted`

export const backButton = `${textButton} mt-[0.65rem] inline-flex items-center gap-2 px-[0.4rem] text-book-mark`

export const tabButton = `${button} border-b-3 border-solid border-transparent bg-transparent px-[0.15rem] py-[0.35rem] font-book-slab text-[0.88rem]/[1.3] font-bold text-inherit hover:bg-book-wash aria-[current=page]:border-book-mark aria-[current=page]:text-book-mark`

export const gridButton = `${textButton} w-full min-w-11 rounded-[0.3rem] p-[0.1rem] font-bold text-inherit aria-pressed:shadow-[inset_0_0_0_2px_var(--color-book-mark)] focus-visible:-outline-offset-3`

const heading = 'm-0 wrap-anywhere font-book-slab leading-[1.15] font-extrabold'

export const bookTitle = `${heading} text-[clamp(1.65rem,5vw,2.35rem)] tracking-tight`
export const subheading = `${heading} text-[1.25rem]`

export const viewHeading = `${heading} mt-[1.45rem] text-[clamp(1.55rem,5vw,2rem)] tracking-tight`

export const paragraph = 'mt-[0.45rem] mb-[0.9rem] max-w-[65ch]'
export const meta = `${paragraph} font-book-mono text-book-muted`

export const detail =
  'mt-[1.3rem] border-0 border-t border-solid border-book-ink pt-[0.95rem] pb-1'

export const tableScroller =
  'relative mt-[0.8rem] max-w-full overflow-x-auto [scrollbar-color:var(--color-book-rule)_var(--color-book-paper)]'

export const ledgerTable =
  'w-full border-separate border-spacing-0 text-center font-book-mono text-[0.92rem]/[1.4] [&_:is(th,td)]:border-0 [&_:is(th,td)]:border-b [&_:is(th,td)]:border-solid [&_:is(th,td)]:border-book-rule [&_:is(th,td)]:p-1 [&_thead_th]:border-t [&_thead_th]:border-t-book-ink [&_thead_th]:border-b-book-ink [&_thead_th]:font-bold'

export const scrollTable = `${ledgerTable} [&_:is(th,td)+:is(th,td)]:border-s [&_tr>:first-child]:sticky [&_tr>:first-child]:start-0 [&_tr>:first-child]:z-1 [&_tr>:first-child]:min-w-[3.7rem] [&_tr>:first-child]:bg-(--book-row) [&_tr>:first-child]:shadow-[1px_0_var(--color-book-rule)] [--book-row:var(--color-book-paper)]`

export const markSymbol =
  'font-[system-ui,sans-serif] text-[1.35em]/none font-extrabold'

export const outlineButton =
  'min-h-11 inline-flex justify-center items-center gap-1 rounded-md border border-solid border-book-ink text-book-ink bg-book-paper cursor-pointer font-book-slab text-sm font-bold hover:bg-book-wash aria-pressed:bg-book-wash px-2'
export const panel =
  'border-0 border-y border-s-3 border-solid border-book-ink border-s-book-mark bg-book-paper px-3 py-3'

// Only the immediate summary reflects an open disclosure. An open ancestor
// must never flip a descendant's chevron or change its heading colour.
const summary =
  'relative flex list-none cursor-pointer items-center gap-2 wrap-anywhere before:order-last before:ms-auto before:me-1 before:shrink-0 before:-translate-y-px before:rotate-45 before:border-0 before:border-e-2 before:border-b-2 before:border-solid before:border-book-mark [details[open]>&]:before:translate-y-px [details[open]>&]:before:rotate-225 has-[>small]:before:ms-1'

export const bookSection =
  'border-0 border-t border-solid border-book-ink open:mb-3 open:-mx-2.5 open:border-b open:bg-book-paper open:px-2.5'

export const sectionSummary = `${summary} before:size-2 min-h-[3.375rem] max-[350px]:text-[1.0625rem] py-2 font-book-slab text-[1.1875rem]/tight font-extrabold tracking-tight [details[open]>&]:-mx-2.5 [details[open]>&]:bg-book-ink [details[open]>&]:px-2.5 [details[open]>&]:text-book-paper [details[open]>&]:before:border-current`

export const summaryCount =
  'ms-auto max-w-[48%] text-end font-sans text-sm font-normal tracking-normal tabular-nums'

// Paint the tick from the existing double margin. Only the background
// extends beyond the text column, so opening a row never moves its label.
export const bookRow =
  'border-0 border-t border-solid border-book-rule/50 open:[&>summary]:bg-book-wash open:[&>summary]:text-book-mark open:[&>summary]:after:h-[3px] open:[&>summary]:after:bg-book-mark open:[&>summary>small]:font-semibold open:[&>summary>small]:text-book-ink'

export const rowSummary = `${summary} before:size-2 -mx-2.5 min-h-12 px-2.5 py-2 font-sans text-base/snug font-semibold after:absolute after:end-[calc(100%-0.25rem)] after:h-px after:w-[calc(var(--book-start)-var(--book-line)-0.5rem)] after:bg-book-margin [&>small]:text-book-muted`

export const disclosure = `${summary} min-h-11 border-0 border-t border-dashed border-book-rule py-2 text-[0.9375rem]/snug font-semibold text-book-mark before:size-1.5`

export const dialogSummary = `${summary} before:size-2 min-h-12 py-2 font-book-slab text-base font-bold [details[open]>&]:bg-book-wash [details[open]>&]:text-book-mark`
