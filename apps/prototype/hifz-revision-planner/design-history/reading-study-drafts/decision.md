# Study questions from a saved reading

**Proposed on 30 December 2026.** The learner chose a quiet entry after recitation, grouped review and a preview of any draft. The updated planner can host all three. [PR #314](https://github.com/usmaanalii/personal-tools/pull/314) tracks the proposed work. This record does not grant public Storybook or release approval.

[Phone walkthrough](https://github.com/usmaanalii/personal-tools/blob/99957b97666a65c26795c935a165ed00fa189c53/apps/prototype/hifz-revision-planner/design-history/reading-study-drafts/Planner-walkthrough.pdf) · [Side-by-side designs](https://github.com/usmaanalii/personal-tools/blob/99957b97666a65c26795c935a165ed00fa189c53/apps/prototype/hifz-revision-planner/design-history/reading-study-drafts/Planner-to-Study.pdf) · [Study Library v2 comparison](https://github.com/usmaanalii/personal-tools/blob/99957b97666a65c26795c935a165ed00fa189c53/apps/prototype/hifz-revision-planner/design-history/reading-study-drafts/Al-Isra-90-91.json)

## Where should the learner start?

After saving a reading, the next page can already be visible. In the Today example, the confirmation refers to page 295 while the next assignment is page 289. A question button beside the next page would leave its target unclear. An automatic dialog would interrupt the next recitation. Sending the learner straight to Study would also lose the context of the marks.

Keep the save confirmation and next assignment intact. Add **Study questions** under **Marked words** in the saved result. Use the whole saved assignment even when the learner shortens the passage for salah. The single-mark layout also needs an entry point. Let Today collect outstanding drafts below **Completed today**, grouped by reading.

{{evidence: reading}}

## What is worth asking?

On page 291 the learner marked **تَفۡجُرَ** at 17:90:6 on 17 and 24 December. The history tells us where they marked the page. It cannot tell us what they said. Offer a comparison with **فَتُفَجِّرَ** at 17:91:8 as a possibility. The other marks are a peek at 17:92:8 and a mistake at 17:95:5. Each supports a short word prompt without waiting for research.

In the Ḥafṣ reading, compare the light jīm with one spring and the doubled jīm with rivers. [Al-Baghawī, Maʿālim al-Tanzīl, vol. 3, p. 161](https://qaf.ai/ar/passages/5f2d5290-4d1f-529c-b368-4d6d015e6267) discusses the readings and the reason for the distinction. Preserve the cited wording separately from the answer and personal memory aid. The learner checks sources in Study.

{{evidence: preview}}

Close or go back to the same draft and restore focus. Preview has no effect on the reading, schedule, practice log or recall grade. Hide all occurrences of unanswered words, including accessible text, hints, notes and citations. After reveal, keep other prompts covered. The example is a visual reference. Apply the current Study concealment rules to the rendered text and accessibility tree.

## Where should accepted questions live?

The planner owns the reading and draft review. Study owns each saved question, its sources and subsequent recall. Match by stable word references and question intent. Count distinct readings, even if a word appears in several marks. Offer a matching saved question before creating another. Returning from Study should restore the reading and scroll position.

{{evidence: return}}

## How should Qaf help?

Prepare short word prompts from confirmed marks immediately. To research a comparison, send only selected references, wording and reading tradition to the Qaf project. Qaf MCP can retrieve passages from classical works for a draft question and answer. Preserve the locator, original text and attribution. If the source does not support a claim, omit that claim. Keep personal notes, history, identifiers and screenshots out of the request.

The illustrated fallback copies a request and imports the resulting structured answers. Study currently previews a single comparison via **Library → Paste a ChatGPT answer**. A planner batch and automatic transport still need implementation. Do not assume access to private ChatGPT projects from the browser. Keep draft edits when research arrives late. Retain accepted questions if a reading is corrected. Retry a partial save only for outstanding drafts.

{{evidence: research}}

## Evidence and limits

The baseline comes from the [planner mobile guide](https://github.com/usmaanalii/personal-tools/blob/452c93af89560c846fe6c4373de0a36ff23c02c4/apps/prototype/hifz-revision-planner/README.md#review-mistakes-and-log-practice) and its sample captures. The [Study guide](https://github.com/usmaanalii/personal-tools/blob/452c93af89560c846fe6c4373de0a36ff23c02c4/apps/prototype/quran-questions-recall/README.md#import-one-qaf-comparison) describes the current single-answer flow. The scope is the planner. Hifdh Companion and live speech tracking are separate.

The manual review used [critique and simplification guidance](https://github.com/pbakaus/impeccable/blob/2160106898cabc7f9ba307d0dc02f1facd055cd2/plugin/skills/impeccable/SKILL.md) and [mobile interaction guidance](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/336a501bafa5d34c3d91f39b45d35636d410252b/.claude/skills/ui-ux-pro-max/SKILL.md). The sample uses the existing planner palette, exercise-book layout, dialogs and QUL page positions. ReportLab composed the screens and Poppler rendered boards at 1638 × 1390, except board 3 at 1456 × 1236. The PDFs simulate a journey. No live learner data, native audit score, signed-in device test or implemented UI is represented.

Before release, compare the real screens at 320 and 390 px, larger Arabic text and desktop widths. Include empty and pending states, source failure, an edited reading, a partial save and a retry. Check keyboard and screen reader use, touch targets, exact scroll restoration and the first frame before reveal. Add matched implementation captures as separate evidence.
