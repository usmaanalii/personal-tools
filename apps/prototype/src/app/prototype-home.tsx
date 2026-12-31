import { Icon } from '@scratch-pages/ui'
import { getPrototypePathname } from './account-location'
import { PrototypeTitleRow } from './prototype-layout'
import { PrototypeLogo } from './prototype-logo'
import { prototypeShellClassName } from './prototype-shell'

const basePath = import.meta.env.BASE_URL
const destinations = [
  {
    path: 'mushaf-reader/',
    logo: 'page',
    title: 'Mushaf Reader',
    description:
      'Read the Quran page by page and select a word to see its reference.',
  },
  {
    path: 'quran-vocabulary-tracker/',
    logo: 'vocabulary',
    title: 'Quran Vocabulary Tracker',
    description: 'Look up words as you read and review your vocabulary.',
  },
  {
    path: 'hifdh-companion/',
    logo: 'companion',
    title: 'Hifdh Companion',
    description:
      'Recite from memory with timed hints and review where you needed help.',
  },
  {
    path: 'hifz-revision-planner/',
    logo: 'recitation',
    title: 'Hifz Revision Planner',
    description:
      'Schedule revision, record recitation mistakes and practise difficult passages.',
  },
  {
    path: 'recitation-library/',
    logo: 'listening',
    title: 'Recitation Library',
    description: 'Find recordings by aayah and listen to the full sample.',
  },
  {
    path: 'quran-questions-recall/',
    logo: 'library',
    title: 'Quran Questions & Recall',
    description:
      'Save private questions and revisit them on the original page.',
  },
] as const

const investigations = [
  {
    path: 'quran-translation-grammar/',
    logo: 'translation',
    title: 'Quran Word Sources',
    description:
      'Look up an Arabic word and compare grammar, dictionaries, translations and tafsir.',
  },
  {
    path: 'recitation-trial/',
    logo: 'trial',
    title: 'Recitation Trial',
    description: 'Try offline passage suggestions on one Voice Memo.',
  },
  {
    path: 'tilawa-lab/',
    logo: 'tilawa',
    title: 'Tilawa Lab',
    description:
      'Recite from memory and watch the blank Mushaf fill in as you go.',
  },
  {
    path: 'digitalkhatt/',
    logo: 'digitalkhatt',
    title: 'DigitalKhatt',
    description:
      'Compare printed Mushaf lines with Arabic text that reflows as you zoom.',
  },
  {
    path: 'quran-com-content-explorer/',
    logo: 'explorer',
    title: 'Quran.com Explorer',
    description:
      'Compare translations, tafsir and recitations powered by Quran Foundation APIs.',
  },
  {
    path: 'qul-resource-browser/',
    logo: 'qul',
    title: 'QUL Explorer',
    description: 'Explore Arabic and English QUL resources from a Mushaf page.',
  },
  {
    path: 'quran-word-root-coverage/',
    logo: 'coverage',
    title: 'Quran Word & Root Coverage',
    description:
      'Look up Arabic words and roots and compare dictionary matches.',
  },
] as const

const platformExperiments = [
  {
    href: 'https://next-vercel-supabase-app.vercel.app/',
    logo: 'connection',
    title: 'Next.js connection lab',
    description: 'Check the connection from Next.js on Vercel to Supabase.',
  },
] as const

const developerResources = [
  {
    path: 'storybook/',
    logo: 'storybook',
    title: 'Storybook',
    description: 'Explore components, themes and design decisions.',
  },
  {
    path: 'api-docs/',
    logo: 'apiDocs',
    title: 'API documentation',
    description: 'Browse API endpoints, requests and responses.',
  },
] as const

export function getPrototypeTool(pathname: string) {
  const path = getPrototypePathname(pathname)

  return [...destinations, ...investigations].find((entry) =>
    path.startsWith(basePath + entry.path),
  )
}

export function PrototypeHome() {
  return (
    <main
      className={`${prototypeShellClassName} grid min-h-dvh content-start bg-ui-background px-3 py-12 font-ui-body text-ui-foreground sm:content-center sm:px-6`}
    >
      <div className="mx-auto w-full max-w-[40rem]">
        <p className="m-0 mb-3 text-xs font-bold tracking-widest text-ui-muted">
          PERSONAL TOOLS
        </p>

        <PrototypeTitleRow>
          <h1 className="m-0 flex items-center gap-2 font-ui-heading text-4xl leading-tight font-bold sm:gap-3 sm:text-5xl">
            <PrototypeLogo name="home" className="size-9 shrink-0 sm:size-12" />
            Prototypes
          </h1>
        </PrototypeTitleRow>

        <p className="mt-4 mb-6 max-w-[32rem] text-base leading-relaxed text-ui-muted">
          A small collection of ideas and experiments. Choose a page to explore.
        </p>

        {[
          { name: 'Prototypes', links: destinations },
          { name: 'Technology investigations', links: investigations },
          { name: 'Platform experiments', links: platformExperiments },
          { name: 'Developer resources', links: developerResources },
        ].map(({ name, links }) => (
          <nav className="grid gap-4" key={name} aria-label={name}>
            {name !== 'Prototypes' && (
              <h2 className="mt-8 font-ui-heading text-2xl font-bold">
                {name}
              </h2>
            )}

            {links.map((destination) => (
              <a
                key={destination.title}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-ui-card border border-solid border-ui-border bg-ui-surface p-6 text-ui-foreground no-underline shadow-ui-card transition-colors hover:border-ui-primary hover:bg-ui-background focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ui-focus max-sm:gap-2 max-sm:p-4.5"
                href={
                  'path' in destination
                    ? `${basePath}${destination.path}`
                    : destination.href
                }
              >
                <span className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-y-2">
                  <PrototypeLogo
                    name={destination.logo}
                    className="me-2.5 size-9 sm:row-span-2 sm:me-4 sm:size-13"
                  />

                  <strong className="col-start-2 text-sm font-semibold sm:text-base">
                    {destination.title}
                  </strong>

                  <small className="col-span-full text-sm leading-relaxed text-ui-muted sm:col-start-2">
                    {destination.description}
                  </small>
                </span>

                <span className="text-xl text-ui-primary" aria-hidden="true">
                  <Icon name="forward" />
                </span>
              </a>
            ))}
          </nav>
        ))}

        {import.meta.env.VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE && (
          <nav
            className="mt-8 flex flex-wrap gap-x-6 gap-y-2 *:inline-flex *:min-h-11 *:items-center *:text-ui-foreground *:underline *:focus-visible:outline-3 *:focus-visible:outline-offset-3 *:focus-visible:outline-ui-focus"
            aria-label="Policies"
          >
            <a href={`${basePath}privacy/`}>Privacy Policy</a>

            <a href={`${basePath}terms/`}>Terms of Use</a>
          </nav>
        )}
      </div>
    </main>
  )
}
