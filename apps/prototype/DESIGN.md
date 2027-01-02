---

name: Personal Tools Prototype
description: Mobile-first tools with quiet controls and a distinct identity for each task.
colors: {"background": "#f7f8f5", "surface": "#fbfcf9", "foreground": "#24312d", "muted": "#526158", "border": "#c6d4c7", "primary": "#355c48", "primary-hover": "#294a39", "on-primary": "#fff", "focus": "#355c48", "error": "#8c2f32"}
typography: {"body": {"fontFamily": "system-ui, sans-serif"}, "heading": {"fontFamily": "system-ui, sans-serif"}, "button": {"fontFamily": "system-ui, sans-serif", "fontSize": "1rem", "fontWeight": 700, "lineHeight": 1.5}}
rounded: {"sm": "0.5rem", "lg": "1rem"}
spacing: {"1": "0.25rem", "2": "0.5rem", "3": "0.75rem", "4": "1rem", "6": "1.5rem"}
components: {"button-primary": {"backgroundColor": "{colors.primary}", "textColor": "{colors.on-primary}", "typography": "{typography.button}", "rounded": "{rounded.sm}", "padding": "0.75rem 1rem"}, "button-primary-hover": {"backgroundColor": "{colors.primary-hover}"}, "button-outline": {"backgroundColor": "{colors.surface}", "textColor": "{colors.foreground}", "rounded": "{rounded.sm}"}, "button-ghost": {"textColor": "{colors.muted}", "rounded": "{rounded.sm}"}, "icon-button": {"size": "2.75rem", "rounded": "{rounded.sm}"}, "input": {"height": "2.75rem", "rounded": "{rounded.sm}", "backgroundColor": "{colors.surface}", "textColor": "{colors.foreground}"}}
---

# Personal Tools design language

## Overview

**Content first, quiet controls. Let each tool have its own character.**

A reader sees the passage. A lifter sees the current exercise and today's sets. A learner sees what to practise next. Keep the information needed to act in view, with a clear way to reach the rest. A blank screen with the work hidden behind a menu misses the point just as much as a crowded one.

For a new tool or redesign, [choose an independent design, selected principles or a direct match](../../docs/design/review.md#choose-the-direction). An existing tool keeps its approved identity through every state. The tokens above describe the [shared light theme](../../packages/design-tokens/src/styles.css). They are a starting point when no local direction exists.

Before a tool opens, use the [shared opening screen](README.md#opening-a-tool). Centre the Prototypes mark above a short moving line. Show **Opening…** in place of motion for reduced motion and forced colours. Once the tool appears, keep its content in place while individual sections load.

**Key characteristics**

- Recognisable content at first glance.
- Compact actions with comfortable touch targets.
- Stable positions through loading, selection and return.
- A visual identity that carries through to the smallest sheet or error.

## Colors

Use the shared green for actions, focus and selection on the light theme. Keep secondary text readable. Pair colour with a change in shape, text or emphasis. An error needs a reason and a way forward.

Take colours from the host tool, including in portalled menus and file pickers. Compare the [planner's squared paper and navy type](hifz-revision-planner/screenshots/today.png), [plum library](recitation-library/screenshots/words.png) and [ivory and sienna reader](quran-questions-recall/screenshots/selected-word.png). A generic white sheet or the default green over a different palette breaks that continuity.

## Typography

The shared controls use system type. Keep field text at 1rem and the compact button label at 0.875rem. Use weight and spacing to separate a result, its context and its source. Let a long name wrap before sacrificing a control or page number. Reserve expressive type for the places the tool's identity calls for it.

Give Arabic its own direction and room for marks. Keep the selected edition's shaping and line geometry in print. Distinguish a match with a restrained local cue. Keep the ink legible under selection. Underlining every word or washing the whole page in red makes the useful mark harder to find.

## Layout

Start with a real phone journey. Put the frequent action beside its object. Group related items by alignment and space. Use the shared quarter-rem scale, for example a half-rem between adjacent controls and a larger break between groups. At wider widths, show supporting detail alongside the task when both need to be read together.

A full-page reader gives the page the available space. Overlay the controls or reserve a stable strip. Toggling them must leave the words in place. A short lookup can share the view. Give a long list or a complex editor its own space and a reliable way back.

## Elevation & Depth

Separate rows with spacing or a fine rule. Use the shared card shadow only when the raised surface conveys grouping or depth. Avoid a card inside a card for each property. A sheet should clearly belong to the current screen and leave the relevant context visible when possible.

## Shapes

Shared fields and buttons use the small radius. Larger grouped surfaces use the large radius. Align fields, selects and adjacent actions. Fill the selected tab across its padded area so the state is visible beyond the text.

## Components

Use the [shared controls](../../packages/ui/README.md#compose-controls) for common behaviour. Keep these choices consistent within the host theme.

- **Actions.** Reserve the filled button for the next decision. Use outline for an alternative and ghost for a quiet action. Use a link for navigation and a disclosure for more of the same content. The [quiet toolbar](../../packages/ui/src/design-history/quiet-toolbar/decision.md) shows when a label earns its space.
  Avoid clusters of chunky, bold, boxed buttons. Use lightweight selectors, understated secondary actions and compact typography. Preserve generous touch targets without giving every control a large visual footprint. Review the combined appearance of controls in every state.
- **Fields.** Match the shared 2.75rem field height and 0.75rem horizontal inset. Keep a visible label, a clear focus outline and the error beside the field. Style the file trigger to fit the tool and retain the native picker.
- **States.** Darken the primary action on hover. Keep the focus outline visible and distinguish pressed, busy and disabled states. The shared colour transition takes 150ms and drops to zero for reduced motion. Reserve the incoming content's space during a wait.

## Do's and Don'ts

### Do

- **Do** put a 20px search icon in a 44px target beside its field and give it an accessible name.
- **Do** review controls together in every state, keeping selectors light, secondary actions understated, labels compact and touch targets at least 44px.
- **Do** show the matching words with enough surrounding text to recognise the result.
- **Do** keep choices people compare one tap away. Label the route to infrequent options.
- **Do** check the [screen review](../../docs/design/review.md#review-the-screen) with real content and a return journey.

### Don't

- **Don't** give every secondary action a full-width filled button or hide the main action in More.
- **Don't** cluster chunky, bold, boxed buttons or give a selected option as much visual weight as the primary action.
- **Don't** make a person decode a record number, raw payload or unexplained stage code.
- **Don't** let a status message move a drag handle, cover the selected word or replace the whole task.
- **Don't** reuse another tool's colours simply because its components are shared.
