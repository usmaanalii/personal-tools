# Application architecture and promotion

Decide whether a tool belongs in Prototype, needs a standalone app or should stay an experiment. Check [workspace rules](../AGENTS.md), [Prototype](../apps/prototype/AGENTS.md) and [Next.js](../apps/next-vercel-supabase-app/AGENTS.md) before moving code. For Quran content, [choose and verify sources](architecture/quran-resource-sources.md).

## Lifecycle and framework choice

| Stage                  | Choose it when                                                                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Experiment             | A focused question fits the existing app. Keep dependencies, fixtures and data local.                                                               |
| Maintained prototype   | A defined audience needs a repeatable workflow and someone owns it. Add setup instructions, accessible states and risk-based tests.                 |
| Standalone application | Independent security, hosting, server capabilities, release cadence or ownership justify the cost. Plan data migration, support and recovery first. |

Prototype uses Vite and static HTML entries on GitHub Pages. Test each direct link and refresh. [Quran Vocabulary](../apps/prototype/quran-vocabulary-tracker/vocabulary-reader.tsx) already uses TanStack Router for client navigation. A router alone provides neither server capabilities nor a Pages fallback.

### Platform experiments

Use **Platform experiments** in the directory for work that tests a framework, backend or hosting choice. Examples include porting a Pages prototype to Vercel or Netlify, comparing Next.js with TanStack Start, or trying Hono in an Edge Function. Keep an experiment in the existing app when it can answer the question there. Link to a separate deployment when the experiment needs its own runtime or host.

The [Next.js connection lab](../apps/next-vercel-supabase-app/README.md) uses App Router on Vercel to request chapters from Supabase. Keep server-rendered pages and layouts separate from interactive client controls. Evaluate server rendering, secrets, callback handling and host support before choosing Next.js or TanStack Start for a new app. The diagram's dashed choices concern a future standalone app.

## Ownership

Apps own routes, configuration and screen composition. Keep feature state, presentation and tests together. Share a stable capability when multiple consumers need it. See [UI boundaries](component-development.md), [API contracts](../packages/api-contracts/README.md) and [database ownership](database/README.md). Validate provider data at the backend boundary. Both browser and server sessions require backend authorisation.

### Prototype failure recovery

Register the route's HTML entry in [Vite](../apps/prototype/vite.config.ts) and use [the shared entry](../apps/prototype/src/main.tsx). After the shell starts, [the recovery screen](../apps/prototype/src/app/tool-recovery.tsx) handles a failed lazy import, an uncaught React render error, an uncaught browser exception, an unhandled promise rejection or a failed app script or stylesheet under `assets/`. It cannot run if the shell itself never downloads.

Keep the recovery view independent of the failed download. The shell takes the title and logo from the [tool directory](../apps/prototype/src/app/prototype-home.tsx) and applies [the tool’s recovery styles](../apps/prototype/src/app/recovery-styles.ts). Vocabulary subpages share the tracker’s appearance. Pages outside the directory use a generic message. Test by blocking the tool’s JavaScript throughout the first load, then allow the request before retrying.

One failed import can trigger a Vite preload event, a resource error and a React error. Use the preload event to classify the eventual failure. Keep the first recovery screen in place even if account startup finishes later. **Try again** reloads the document so the browser can fetch the module again. If creating the summary fails, a crashed root still offers retry and navigation.

Keep handled failures beside the feature that understands them. A feature such as passage verification should distinguish invalid input from an unavailable service before it chooses a message. Handle cancellation, input mistakes, expected sign-out and ordinary conflicts there. Leave the guest fallback available when sign-in is unavailable. For a new diagnostic, agree a fixed operation and reason with the shell, then test the final copy with invented private values. Never rethrow a handled error just to reach a global handler.

#### What a local report contains

- [Diagnostics](../apps/prototype/src/app/diagnostics.ts) generates a fresh UUID and UTC time for each incident. The screen shows the first eight characters. The copy includes the full reference, a local-only label and fixed operation and reason names.
- Vite supplies the approved tool names from its HTML entries. An unknown path becomes `prototype`. The environment is `development` for the dev server, `preview` for Vercel previews and `production` for other builds. The build uses the Vercel or GitHub commit SHA, then local Git HEAD if neither is set. An invalid or missing revision appears as `unversioned`. A local SHA identifies the checkout base and excludes uncommitted edits.
- The shell builds the text from those fields alone. It never copies an exception, stack, URL, filter, header, credential, cookie, payload, account identifier, study reference, note, recording or page content. Weak references let overlapping handlers recognise the same error without keeping it alive.

The owner approved local processing only for [#316](https://github.com/usmaanalii/personal-tools/issues/316). All environments keep the report in page memory with no telemetry, queue or persistent identifier. **Copy diagnostics** writes plain text to the system clipboard only on request. If that fails, the same text is selectable. A clipboard copy can outlive the page. There is no server lookup by reference.

[Chapter loading](../apps/prototype/src/features/quran/chapter-failure.ts) has one local reference per attempt. A failed attempt keeps the reason, status (or `unknown`) and the milestones reached in order (`started`, `requested`, `responded`, `decoded`). The only response values it can add are a UUID v4 from `X-Request-Id` and a recognised problem code matching the HTTP status. The server generates that separate [request ID](architecture/edge-function-contracts.md#chapters-and-verses). The client never sends the local reference. Retry clears the previous report. Caller cancellation leaves no incident.

When chapter loading fails in Vocabulary’s Surahs, Search or Find views, the Reader panel or Recitation Library, choose **Copy diagnostics** before retrying. If clipboard access fails, select the text below the button. The short reference identifies the local report. Only the full `Request` field can [match a Reader failure](../supabase/functions/quran-reader/README.md#trace-a-chapter-failure). A 503 alone cannot tell you whether Reader is misconfigured. Optional background lookups stay silent.

The [privacy policy](../apps/prototype/privacy/index.html) describes hosting and operational logs separately. No change to that notice or to consent is proposed for local copy. Before introducing any external reporting, obtain separate owner approval and review the provider, fields, retention, notice and consent, including the existing commitment on sensitive information.

### Prototype route structure

Keep each directly addressable page beside its HTML entry in `apps/prototype/`. A directory such as `quran-vocabulary-tracker/library/` has its own URL and Vite input. A directory that groups related code within a page needs neither.

The [Hifz Revision Planner](../apps/prototype/hifz-revision-planner/) illustrates how to divide a growing route.

| Location                            | Responsibility                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------ |
| `recitation-book.tsx`               | Compose the route and choose the guest or account experience.                        |
| `account-book.tsx`                  | Load the account's pages, save changes and select the active page.                   |
| `enrolment/new-page.tsx`            | Choose an edition, load the page and validate the passage before saving.             |
| `calendar/weekly-calendar.tsx`      | Show the selected week, distinguish repeated passages and restore row focus.         |
| `calendar/weekly-calendar.test.tsx` | Exercise the calendar through the page, including overdue readings and week changes. |
| `test-utils/`                       | Provide the route's render setup, HTTP fixtures and page factory.                    |

Group files by the behaviour they support. Keep a rule used by several capabilities in their nearest common directory. For example, the account calendar and guest experience both use the route's `schedule.ts`. Keep scenario inputs and assertions in the spec. Split a large spec when its cases describe independently named behaviours.

For reuse across prototypes, put application routing and session integration in `src/app/`, shared domain code in `src/features/` and app-wide presentation that only takes props in `src/components/`. Keep design system primitives in `packages/ui/`. Create a directory when it has a consumer.

### Prototype audit, 26 December 2026

The first splits kept the existing entry points. Hifz Revision Planner separates enrolment from the weekly calendar. Reader and Vocabulary share chapter loading and search. Vocabulary Library separates filtering, pagination and removal tests. Quran Questions & Recall groups question details, recall and Mushaf scenarios by task.

After the follow-up work, the largest files in the scan were two 494-line test suites. Counts use `wc -l` on tracked TypeScript, JavaScript and CSS under `apps/` and `packages/`. Use size to find files worth reading. Split when responsibilities or test journeys can change independently.

| Component                                                                                            | Before | After | Ownership                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------- | -----: | ----: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Quran Questions & Recall](../apps/prototype/quran-questions-recall/quran-questions-recall-page.tsx) |  1,432 |   390 | [Questions](../apps/prototype/quran-questions-recall/questions/) handles details, drafts, comparison and the account cache. The [study reader](../apps/prototype/quran-questions-recall/mushaf/study-reader.tsx) handles location capture and mistake history.                                     |
| [Vocabulary Reader](../apps/prototype/quran-vocabulary-tracker/vocabulary-reader.tsx)                |    993 |   486 | [Word navigation](../apps/prototype/quran-vocabulary-tracker/use-word-navigation.ts) handles linked words, scrolling and focus. [Reading preferences](../apps/prototype/quran-vocabulary-tracker/use-reading-preferences.ts) preserves the saved page during searches and visits from the library. |
| [Mushaf page](../apps/prototype/src/features/mushaf/mushaf-page.tsx)                                 |    548 |   435 | [Layout](../apps/prototype/src/features/mushaf/mushaf-layout.ts) handles typography and spacing. [Swipe detection](../apps/prototype/src/features/mushaf/use-page-swipe.ts) handles touch gestures. Glyph placement and concealed-word rendering stay together.                                    |

The import review found no prototype importing another prototype directly. The app shell composes routes and uses Vocabulary paths for sign-in returns. Keep this integration in `src/app/`. The shared [route render helper](../apps/prototype/src/app/test-utils/render-at-path.tsx) belongs there too.

The five large test suites now group cases by journey. In Vocabulary, reference lookup and the Find dialog have separate suites, and page recovery tests cover interrupted navigation. In the app shell, account navigation has its own suite. In [browser tests](../apps/prototype/tests/prototypes/quran/), the calendar, mistake review and saved vocabulary journeys share a sign-in fixture. Touch and layout checks run separately from word navigation.

Before moving tests, record their names and run the affected suites. Compare the names afterwards and run the new suites independently and in shuffled order. A test that depends on another test installing a font mock needs its own setup. Check TypeScript coverage for new directories and run browser checks for changes involving focus, scrolling or layout.

## State and navigation

Put shareable, reloadable navigation state in the URL, such as a selected view or filter. Parse and validate path and search parameters at the boundary; supply safe defaults or an explicit error for invalid values. Use history push for meaningful navigations users should revisit and replace for corrections or transient edits that should not fill the Back stack. Test direct links, refresh, Back and Forward. Do not put secrets or private content in URLs.

Keep temporary interaction state, such as an open menu or an unfinished form, close to its owner. Persist only when a user needs recovery, and handle stale or invalid stored values. Server state is a snapshot: define cache keys from all inputs, freshness, invalidation after mutations, loading and error behaviour. A cache library is optional, not a requirement.

Prototype uses TanStack Query for account data in Vocabulary, Quran Questions & Recall and the Hifz Revision Planner. Each screen owns a query client inside a component keyed by account. Include the account and the inputs that select the data in each query key. Pass the query signal to the request. Keep retry and refresh decisions with the feature. Inactive queries expire immediately and the cache stays in memory.

Private data must be isolated by authenticated identity and relevant tenant or scope in cache keys. Clear or replace private caches on sign-out, account or tenant changes; prevent in-flight responses from a prior identity repopulating the new session. On a server, use request-scoped private caches and never place personalised responses in a public shared cache. Backend authentication and authorisation remain mandatory even with client-side isolation.

## Current system

This diagram describes the code. Check [deployment instructions](../README.md#change-the-project) for hosted settings.

![Architecture diagram showing current apps, shared packages, Supabase and external providers, with possible future choices separated.](images/application-architecture.png)

<details>
<summary>Editable Mermaid source</summary>

```mermaid
flowchart LR
  subgraph Current[Current repository]
    P[Prototype: Vite] --> UI[Shared UI and design tokens]
    N[Next.js connection lab] --> UI
    P --> C[API contracts and auth contract]
    N --> C
    F[Supabase Edge Functions] --> C
    P --> S[Supabase Auth and Edge Functions]
    N --> S
    S --> F
    F --> D[(Supabase database)]
    F --> Q[Quran Foundation API]
    S --> G[Google sign-in provider]
  end
  subgraph Planned[Possible future architecture]
    A[Standalone product app] -. if justified .-> S
    T[TanStack Router or Start] -. possible choice .-> A
  end
```

</details>

Keep the Mermaid and [Graphviz source](images/application-architecture.dot) in sync when changing this diagram. Regenerate the image with `dot -Tpng -Gdpi=140 docs/images/application-architecture.dot -o docs/images/application-architecture.png` from the repository root.

The diagram groups services for readability; it does not imply every function accesses the database or every app calls every function. Prototype is built for GitHub Pages and the Next.js app for Vercel. See [function setup](../supabase/functions/README.md) for service details and [UI documentation](../packages/ui/README.md) for shared components.

## Promotion checklist

Apply this before moving an experiment to a maintained prototype or standalone app. Record decisions and evidence on the owning issue; mark a criterion inapplicable with a reason.

- [ ] **Functionality:** identify users, supported journeys, accessibility, empty/loading/error states, data provenance and ownership; document known limits and recovery.
- [ ] **Architecture:** choose the lifecycle stage, framework and host using the criteria above; identify feature, shared UI, contract and backend owners. Review URLs and session boundaries. Avoid speculative packages.
- [ ] **State:** validate URL and persisted inputs; check history and direct links. Specify cache freshness, invalidation and identity isolation for private data.
- [ ] **Tests:** cover meaningful behaviour at the owning boundary, then direct loading, refresh and distinct browser risks in Playwright. Follow the root test allocation and app instructions; distinguish fixtures from live evidence.
- [ ] **Security:** keep secrets server-side, validate inputs and external responses, enforce authentication and authorisation at the backend, and review RLS, least privilege, data retention and provider permissions where applicable.
- [ ] **Deployment:** document environment variables, runtime, build, route handling, callbacks, release order, rollback and operational owner. Verify a production build and the applicable deployment checks; record the deployed revision and any unverified live behaviour. Follow the repository's approval rules before publishing.
- [ ] **Documentation:** update the app README, root overview and Quick access when affected. Check links, configuration and diagrams against the implementation.
