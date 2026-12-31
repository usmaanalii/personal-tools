# Project UX/UI skill catalogue

Impeccable leads design work in Personal Tools, from the first proposal through implementation and review. Read the installed skill, its personal notes and the relevant playbook. The links below point to upstream sources. Obtain separate approval before copying, installing, pinning or changing a skill.

## Impeccable workflow

For Prototype, run Impeccable from `apps/prototype` and target the route, for example `context --target 'hifz-revision-planner'`. Check the [product principles](../../apps/prototype/PRODUCT.md) and [design language](../../apps/prototype/DESIGN.md) alongside any route brief. The repository root alone can miss the app context.

1. **Understand the task.** Load Impeccable `context` for the target route. Check the product, existing decisions and rendered baseline. If the loader fails or describes a different tool, read the route guidance directly and report the gap. For a new app or redesign, [offer a choice of design direction](review.md#choose-the-direction).
2. **Review and plan.** For an existing screen, start with `critique`. Identify the user's next action and where the current layout gets in the way. Use `shape` for open design decisions and `distill` for crowded screens. Use UI UX Pro Max to research specific questions, such as touch targets or focus behaviour.
3. **Present the proposal.** [Review the screen](review.md#review-the-screen) for each new feature, refinement or critique. Show the affected states with realistic sample content, stable identifiers and the intended interaction. Distinguish proposals from the current UI. Get approval before implementing a design. For new prototypes and substantial redesigns, follow [image-led exploration](#image-led-exploration).
4. **Verify the approved design.** Compare the implementation with the approved mockups at mobile and desktop widths. Use `audit` for technical checks and `polish` for final refinements within scope. Check accessibility, rerun affected journeys and record remaining differences.

For a small refinement, apply the relevant Impeccable guidance to the affected states and show the change in context. Keep the existing identity. A review request ends with findings and proposals unless the owner also requested implementation.

### Evidence for proposals and UI pull requests

Record the target, Impeccable playbooks used, the finding that drove each decision, and what remains open. Distinguish a manual review from commands that ran. Include the baseline and proposed states, then add matching implementation captures and verification results when available. Label sample data and any missing checks. Link the evidence from the UI pull request. Follow [Storybook Design History](history.md) for requested Impeccable reviews and substantial explorations.

## Selection principles

- Add only the supporting perspectives the task needs. Apply the same workflow when investigating a problem or drafting a design ticket.
- Record the upstream repository, exact file path, and commit SHA used in each substantial design investigation or issue handoff; the links below follow default branches and are **not pinned**.
- Evaluate popularity and adoption as discovery signals, not as evidence of design quality. Recheck live metrics before making quantitative claims.
- Respect `AGENTS.md`, existing design decisions, and Quran-specific font, glyph, and canonical line-layout constraints.
- If an upstream file is unavailable, disclose this and continue with verified references; never imply that an unread skill was applied.

## Core perspectives

| Perspective             | Skill                           | Upstream source                                                                                         | Use when                                                                          |
| ----------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Primary design workflow | Impeccable                      | https://github.com/pbakaus/impeccable/blob/main/plugin/skills/impeccable/SKILL.md                       | Planning, design direction, critique, simplification, technical review and polish |
| Visual direction        | Anthropic `frontend-design`     | https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md                          | Exploring distinctive layouts, typography and aesthetics                          |
| UI quality review       | Vercel `web-design-guidelines`  | https://github.com/vercel-labs/agent-skills/blob/main/skills/web-design-guidelines/SKILL.md             | Auditing UI patterns and interface quality; follow any linked current guidelines  |
| Design references       | `ui-ux-pro-max`                 | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/.claude/skills/ui-ux-pro-max/SKILL.md | Researching patterns, design systems and alternative directions                   |
| Interaction polish      | Emil Kowalski `emil-design-eng` | https://github.com/emilkowalski/skills/blob/main/skills/emil-design-eng/SKILL.md                        | Reviewing transitions, microinteractions and component behaviour                  |
| Accessibility           | Addy Osmani `accessibility`     | https://github.com/addyosmani/web-quality-skills/blob/main/skills/accessibility/SKILL.md                | Checking WCAG, keyboard, screen reader and touch usability                        |

## Supporting references for Impeccable

- For reader layouts, check mobile interactions with UI UX Pro Max and use Accessibility to verify them.
- For navigation and motion, consult Emil Design Engineering for transitions and control behaviour.
- For audits, use Vercel Web Design Guidelines and Accessibility to check the rendered interface.
- For shared components, compare relevant UI UX Pro Max patterns with existing tokens and controls.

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
5. In the proposed GitHub issue, include skill URLs and **resolved commit SHAs** when available, research findings, prototype scope, acceptance criteria, dependencies and verification. Follow [issue conventions](../../AGENTS.md#issue-categorisation).
6. Follow the repository's existing approval, issue-label and commit/push rules.

## Maintenance

This is an intentionally small, project-local catalogue. Reassess adoption, upstream activity, licensing, security and overlap before expanding or vendoring skills. Do not silently change references to unreviewed alternatives.
