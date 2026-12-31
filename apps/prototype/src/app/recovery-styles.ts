import type { getPrototypeTool } from './prototype-home'

const stacked = {
  frame: 'bg-ui-surface',
  header:
    'min-h-14 border-0 border-b border-solid border-ui-border px-4 py-1.5',
  brand: 'text-lg max-[366px]:text-base',
  logo: 'size-7.5',
  body: 'px-5 pt-7.5 pb-7',
  heading: 'text-[1.4375rem]',
  hint: 'mt-2.5 mb-5',
  actions: 'flex-col items-center',
  retry: 'w-full',
  back: 'text-ui-primary no-underline',
  report: 'mt-6 pt-5',
  reference: 'text-ui-primary',
  copy: 'mt-2.5 w-full border! border-solid border-ui-border bg-transparent! text-ui-primary!',
}

const inlineCopy = 'bg-transparent! px-0! text-ui-primary!'

const readingPanel = {
  ...stacked,
  body: 'mt-4.5 flex-1 rounded-t-ui-card border-0 border-t border-solid border-ui-border bg-ui-background px-4 py-6 text-ui-primary [--theme-border:color-mix(in_srgb,var(--theme-primary)_24%,var(--theme-background))] [--theme-muted:color-mix(in_srgb,var(--theme-primary)_85%,var(--theme-background))]',
  heading: 'text-xl',
  back: 'text-ui-primary underline underline-offset-3',
  report: 'mt-3.5 pt-5',
}

const compact = {
  ...stacked,
  actions: 'flex-wrap items-center gap-x-2.5',
  retry: 'px-3! py-2! max-[366px]:text-sm!',
  copy: inlineCopy,
}

export function getRecoveryStyles(
  logo: NonNullable<ReturnType<typeof getPrototypeTool>>['logo'] | undefined,
) {
  switch (logo) {
    case 'recitation':
      return {
        ...stacked,
        frame:
          'recitation-book relative bg-book-paper bg-[image:linear-gradient(var(--color-book-square)_1px,transparent_1px),linear-gradient(90deg,var(--color-book-square)_1px,transparent_1px)] bg-size-[0.75rem_0.75rem] pt-5.5 pr-3 pb-6 pl-7 before:absolute before:inset-y-0 before:left-2.5 before:border-0 before:border-l-4 before:border-double before:border-book-margin [--theme-foreground:var(--color-book-ink)] [--theme-primary:var(--color-book-ink)] [--theme-muted:var(--color-book-muted)] [--theme-border:var(--color-book-ink)] [--theme-radius-control:0.35rem]',
        header: 'mb-4 min-h-11 font-book-slab [&_button]:gap-1',
        brand: 'text-[clamp(0.96875rem,4.5vw,1.25rem)]',
        logo: 'size-9 max-[366px]:size-7.5',
        body: 'border-0 border-b border-solid border-book-ink bg-book-paper',
        heading:
          '-mx-2.5 bg-book-ink px-2.5 py-3.5 font-book-slab text-[1.1875rem] tracking-normal text-book-paper',
        hint: 'my-0 border-0 border-b border-solid border-book-ink py-4',
        actions: 'flex-wrap items-stretch py-4 font-book-slab',
        retry:
          'grow px-1.5! py-2! font-book-slab! text-sm! max-[366px]:px-0.5!',
        back: 'grow border border-solid border-book-ink px-1.5 text-sm! font-bold! text-book-ink no-underline max-[366px]:px-0.5',
        report: 'my-0 py-4 [&_strong]:font-book-slab',
        reference: 'text-book-mark',
        copy: 'bg-transparent! px-0! text-base! font-normal! text-book-mark!',
      }
    case 'listening':
      return {
        ...stacked,
        frame:
          'bg-[#432048] [--theme-background:#f7edfa] [--theme-foreground:#36173f] [--theme-muted:#66446d] [--theme-primary:#502256] [--theme-border:#d4c0d8] [--theme-radius-control:1.75rem]',
        header:
          'relative isolate h-[82.56cqw] max-h-[24rem] bg-cover bg-bottom px-4 pt-3 text-white before:absolute before:inset-x-0 before:top-0 before:-z-10 before:h-28 before:bg-linear-to-b before:from-black/15 before:to-transparent [--theme-focus:white] min-[366px]:[&_button]:text-base',
        brand:
          'text-base font-semibold! max-[366px]:text-sm [&_span]:absolute [&_span]:left-[47%] [&_span]:-translate-x-1/2 [&_span]:whitespace-nowrap',
        logo: 'size-11 max-[366px]:size-9',
        body: 'relative -mt-5 flex-1 rounded-t-3xl bg-ui-background px-4 py-4.5',
        heading:
          'absolute top-[20cqw] left-[14%] w-[72%] text-center font-[Georgia,serif] text-[min(9.2cqw,3rem)] leading-[1.1]! text-white',
        hint: 'mt-0 mb-4.5',
        report: 'mt-4 pt-5',
        copy: 'mt-2.5 w-full border! border-solid border-ui-border bg-white! text-ui-primary!',
      }
    case 'library':
      return {
        ...compact,
        frame:
          'bg-[#fdf7eb] p-4 [--theme-foreground:#191410] [--theme-muted:#66564b] [--theme-primary:#893615] [--theme-border:#cdbba7]',
        header: 'min-h-14',
        brand: 'text-2xl max-[366px]:text-[1.3125rem]',
        logo: 'size-9',
        body: 'mt-6 rounded-ui-card border border-solid border-ui-border px-4 py-5',
        heading: 'text-[1.1875rem]',
        hint: 'mt-2 mb-4 text-ui-foreground!',
        back: 'text-ui-muted no-underline',
      }
    case 'page':
      return {
        ...readingPanel,
        frame:
          'bg-ui-surface [--theme-primary:#14564c] [--theme-background:#e7f3ee]',
      }
    case 'qul':
      return {
        ...readingPanel,
        frame:
          'bg-ui-surface [--theme-primary:#403563] [--theme-background:#f0ecf8]',
      }
    case 'explorer':
      return {
        ...readingPanel,
        frame:
          'bg-ui-surface [--theme-primary:#124d51] [--theme-background:#fffaeb]',
      }
    case 'vocabulary':
      return {
        ...stacked,
        frame:
          'vocabulary-type bg-[#f8faf5] [--theme-font-body:Geist,system-ui,sans-serif] [--theme-foreground:#152821] [--theme-primary:var(--theme-foreground)] [--theme-muted:#506154] [--theme-radius-control:1.5rem]',
        header:
          'min-h-13 border-0 border-b border-solid border-ui-border px-4 py-1',
        brand: 'text-base font-semibold! max-[366px]:text-sm',
        body: 'px-5 py-4.5',
        heading: 'text-2xl font-semibold!',
        back: 'text-ui-muted no-underline',
        reference: 'rounded-sm bg-[#d9ed9e] px-1 text-ui-primary',
        copy: inlineCopy,
      }
    case 'companion':
    case 'tilawa':
      return {
        ...stacked,
        frame:
          'bg-[#fcfdf9] [--theme-primary:#10542f] [--theme-foreground:#122d20] [--theme-muted:#3c5948] [--theme-border:#bbd1be]',
        brand: 'text-[1.0625rem] text-ui-primary',
        logo: 'size-8.5',
        body: 'flex flex-1 flex-col px-3.5 pt-12 pb-4',
        heading:
          'text-center font-[Georgia,serif] text-[1.5625rem] leading-[1.15]!',
        hint: 'mt-2.5 mb-5 px-2.5 text-center text-balance',
        actions:
          'mt-auto flex-col items-center border-0 border-t border-solid border-ui-border pt-3',
        report: 'mt-2.5 mb-8 pt-5',
      }
    case 'translation':
      return {
        ...compact,
        header: 'mx-3 border-0 border-b border-solid border-ui-border py-3',
        brand: 'text-xl',
        body: 'px-3 py-5',
        heading: 'text-lg',
      }
    case 'digitalkhatt':
      return {
        ...stacked,
        brand: 'text-2xl text-ui-primary',
        logo: 'size-9',
        actions: 'flex-wrap',
        retry: 'grow',
        back: 'min-h-12 grow border border-solid border-ui-border px-2 text-ui-primary no-underline',
      }
    case 'coverage':
      return {
        ...stacked,
        frame: 'bg-ui-background px-3 py-12',
        header: 'min-h-14',
        brand: 'text-[1.8125rem] tracking-tight max-[366px]:text-[1.5625rem]',
        logo: 'size-9',
        body: 'px-1 pt-5',
        heading: 'text-xl',
        report: 'mt-6 pt-3 [&_strong]:justify-between',
        copy: inlineCopy,
      }
    default:
      return {
        ...stacked,
        frame: 'justify-center bg-ui-background',
        body: 'mx-auto w-full max-w-sm px-6 py-12',
        heading: 'text-3xl',
      }
  }
}
