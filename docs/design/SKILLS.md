# Project UX/UI skill catalogue

Scope: `usmaanalii/personal-tools` only. This catalogue is a set of external research references, **not** an installed skill registry. ChatGPT and coding agents should fetch the relevant upstream instructions at task time. Do not copy, install, pin, or modify skills without separate approval.

Use the [Design History workflow](../component-development.md#design-history) to capture evidence as part of a manually requested Impeccable run.

## Selection principles

- Choose 1–3 complementary perspectives for a task, rather than loading every skill.
- Use design skills in **investigation and ticket drafting**, not only implementation.
- Record the upstream repository, exact file path, and commit SHA used in each substantial design investigation or issue handoff; the links below follow default branches and are **not pinned**.
- Evaluate popularity and adoption as discovery signals, not as evidence of design quality. Recheck live metrics before making quantitative claims.
- Respect `AGENTS.md`, existing design decisions, and Quran-specific font, glyph, and canonical line-layout constraints.
- If an upstream file is unavailable, disclose this and continue with verified references; never imply that an unread skill was applied.

## Core perspectives

| Perspective                 | Skill                           | Upstream source                                                                                         | Use when                                                                                                 |
| --------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Visual direction            | Anthropic `frontend-design`     | https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md                          | Exploring distinctive layouts, typography and aesthetics                                                 |
| UI quality review           | Vercel `web-design-guidelines`  | https://github.com/vercel-labs/agent-skills/blob/main/skills/web-design-guidelines/SKILL.md             | Auditing UI patterns and interface quality; follow any linked current guidelines                         |
| Design references           | `ui-ux-pro-max`                 | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/.claude/skills/ui-ux-pro-max/SKILL.md | Researching patterns, design systems and alternative directions                                          |
| Interaction polish          | Emil Kowalski `emil-design-eng` | https://github.com/emilkowalski/skills/blob/main/skills/emil-design-eng/SKILL.md                        | Reviewing transitions, microinteractions and component behaviour                                         |
| Accessibility               | Addy Osmani `accessibility`     | https://github.com/addyosmani/web-quality-skills/blob/main/skills/accessibility/SKILL.md                | Checking WCAG, keyboard, screen reader and touch usability                                               |
| Simplification and critique | Impeccable                      | https://github.com/pbakaus/impeccable/blob/main/plugin/skills/impeccable/SKILL.md                       | Critiquing density and removing distracting interface elements; inspect available subcommands before use |

## Suggested combinations

- **Reader-first mobile redesign:** UI UX Pro Max + Anthropic Frontend Design + Impeccable; then Vercel and Accessibility for validation.
- **Navigation and interaction prototype:** UI UX Pro Max + Emil Design Engineering; then Accessibility.
- **Existing UI audit:** Vercel Web Design Guidelines + Accessibility; add Impeccable for information-density critique.
- **Shared design system:** UI UX Pro Max + Vercel guidelines; respect existing shared tokens and components.

## Image-led exploration

For new prototypes and substantial redesigns, start with the user's task, real-world references and constraints. Inspect the current app to understand behaviour and capture a baseline where one exists. Keep canonical Quran layout, accessibility and any explicit brand requirements intact. Let existing components inform feasibility without making their styling the default for every concept.

1. Map key journeys and states. Use Impeccable's new-work guidance and a complementary perspective to write a concrete brief for each direction. Name the intended hierarchy, typography, materials, colours and interaction model.
2. Generate high-fidelity images for at least three independent directions before building UI. Use comparable tasks, synthetic content and viewport targets. Vary composition and interaction as well as styling. Explain trade-offs in reading space, navigation, accessibility, consistency and complexity. If image generation is unavailable, disclose the limitation and agree an alternative with the owner.
3. Ask which direction to develop. Explore that preference in a second round, then show the chosen identity across the key journeys. Obtain owner approval before implementation. Record which guidance was read, which tool rendered the images and which commands actually ran.
4. Save the rounds, rationale and approval link in [Design History](../component-development.md#design-history). Link the record from the implementation ticket. Treat the approved images as visual references. Verify example data, Arabic text, dates and behaviour independently.
5. Reuse engineering infrastructure and scope new visual tokens to the owning surface until shared adoption is agreed. Build interactive Storybook examples and compare rendered captures with the references. Use Impeccable critique, audit and polish on the working UI. Document differences and recheck the outcome.

## Investigation-to-ticket handoff

For meaningful design work:

1. Inspect the current UI, relevant app `AGENTS.md`, and existing design decisions.
2. Read the selected upstream `SKILL.md` content and only necessary supporting references.
3. Follow [image-led exploration](#image-led-exploration) for new prototypes and substantial redesigns. For narrower investigations compare alternatives where useful and explain accessibility impact.
4. Identify a preferred approach, open questions, and what requires user approval before implementation.
5. In the proposed GitHub issue, include skill URLs and **resolved commit SHAs** when available, research findings, prototype scope, acceptance criteria, dependencies, verification, and Codex model/effort/escalation guidance.
6. Follow the repository's existing approval, issue-label and commit/push rules.

## Maintenance

This is an intentionally small, project-local catalogue. Reassess adoption, upstream activity, licensing, security and overlap before expanding or vendoring skills. Do not silently change references to unreviewed alternatives.
