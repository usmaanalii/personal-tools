## Where labels help

The owner chose A for refinement on 25 December 2026. The labelled dock makes destinations easier to learn but takes a second row. The sheet adds a step to reach search. The single row keeps page numbers visible and gives the text more room.

{{evidence: directions, refinement}}

Use chevrons for paging and arrows for returning to a destination. Keep Vocabulary beside the books symbol because a book could also mean Read. Keep the wording for destructive actions, recovery instructions and unfamiliar study operations. A selected favourite changes shape as well as colour. Keep native buttons and links, an accessible name on each action, visible keyboard focus and 44 × 44 CSS pixel targets.

These ImageGen concepts use the owner's brief and the existing reader controls. They illustrate actions and spacing. The lines stand in for the original Mushaf, whose fonts and layout must stay intact. The tracker link is a search because this request has no dedicated issue.

## Local implementation

The project owner approved the refined toolbar and Lucide React 1.96.0 for local implementation in the 25 December 2026 session. Public sharing and a commit remain separate decisions.

{{evidence: baseline, reader390, reader320}}

The [focused reader](?path=/story/prototypes-quran-vocabulary-tracker-focused-reader--controls-open) uses the same page 19 fixture before and after migration. At 390 × 844 the open top panel dropped from 187 to 143 CSS pixels, leaving another 44 pixels of the original page visible. At 320px the Vocabulary label stays and the decorative books drop away. The top panel still carries account links and layout options, which were outside the concept crop.

{{evidence: icons, question, slate, book}}

Compare the [catalogue](?path=/story/foundations-iconography--catalogue), [study actions](?path=/story/controls-icon-button--quiet-toolbar) and [review screen](?path=/story/hifz-revision-planner--review-marks). The study sample starts unselected. The review screen keeps its ledger theme and the existing confirmation step. It does not introduce a second navigation bar.

The captures use Playwright Chromium at the stated viewport sizes with local fixtures after `pnpm --filter @scratch-pages/ui build:storybook`. They are browser emulations. The baseline includes the shared icon package before the reader adopted it. The recorded revision identifies the base for uncommitted work.

## Source of icons

On 25 December 2026 the shared Button already offered an icon size. The reader had nine hand-drawn SVGs and Vocabulary had separate drawings. Extending them would avoid a dependency but leave every new symbol and visual correction to the project. Native SVG supplies rendering and no common action vocabulary.

Use [Lucide React 1.96.0](https://registry.npmjs.org/lucide-react/1.96.0) inside shared UI. Its [individual components and adjustable strokes](https://lucide.dev/guide/react) fit the reader. [Heroicons 2.2.0](https://registry.npmjs.org/@heroicons/react/2.2.0) also supports React 19 and has a simpler MIT licence. Lucide offers finer stroke control across the chosen symbols. Preserve the [Lucide and Feather notices](https://lucide.dev/license). Neither package declares runtime dependencies or installation hooks. GitHub's advisory query returned no entries for either package on the review date.

The Lucide tarball matched the registry SHA-512 digest in the lockfile. Shared UI maintainers review pinned updates and advisories, check production bundles and replace the local mapping if licensing, compatibility or icon coverage changes. No hosted service or data migration is needed.

## Design references

Consulted local Impeccable 4.13.16 and UI UX Pro Max search with the [Vercel interface checklist](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/web-design-guidelines/references/command.md) and [accessibility guidance](https://github.com/addyosmani/web-quality-skills/blob/afa8da942115f2961fdbfa80807ea0b232ff6c00/skills/accessibility/SKILL.md). The boards are illustrative. Neither measures the space saved nor proves accessibility.
