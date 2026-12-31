# Which mistake do you want to revisit?

On 30 December the owner chose **A · By word** and approved the second round for implementation in the #284 conversation. The reader keeps the [D9 journey](https://github.com/usmaanalii/personal-tools/issues/257) for [#284](https://github.com/usmaanalii/personal-tools/issues/284). The first sheet listed every study day before the first word. The revised sheet puts daily counts behind one disclosure.

## Round two

Start with a forgotten word already recorded on 20 December. Log the same word on 21 December, open the older entry, then return to its date.

{{evidence: by-word-flow}}

### Implemented reader

Open the [Mistake History story](?path=/story/quran-questions-recall--mistake-history) without signing in. The story starts after both entries have been saved. Use Enter on 20 December and on the return action to see the focus ring. Reload the story to restore the sample dates.

{{evidence: refined-story-log, refined-story-history, refined-story-word}}

The 30 December captures show the first version of the approved flow. After QA, the logging sheet gained a single row of mistake types and a calendar in the reader’s colours. The sheet and return view now show the edition name only when it differs from the default. The saved edition still determines which page opens.

1. **Log a mistake.** Keep the word highlighted. Check the page and reference, choose a type and date, then tap **Save**. Keep Save visible while the sheet scrolls. **Add a note** reveals the optional field. **Cancel** on the sheet discards the draft without changing the counts.
2. **Find the word.** Choose **Done logging**. Expand **Forgotten word** at 1:3:2. The word and reference sit together, opposite the count and status. Tap anywhere on **20 Dec 2026** to open the recorded occurrence. **Mark resolved** applies to the whole group and keeps its history. **Reopen** or another slip restores the open status.
3. **Return to the passage.** Focus the second ٱلرَّحِيمِ on the recorded page in its original edition. Keep the date and mistake type below the reader controls. **Mistake history** restores the expanded group, scroll position and focus on 20 December. The outline in the middle panel shows where focus lands.

### Narrow phone and desktop

{{evidence: by-word-sizes}}

{{evidence: refined-320-word, refined-390-saved, refined-1440-history, refined-390-month}}

Confirm a successful save beside **Done logging** and announce it without moving focus. On a narrow phone, put the date beside **Mistake history** and place the type and location underneath. On desktop, keep the passage beside the panel. Preserve the reader’s existing navigation and printed lines at every width.

For repeated entries on the same date, label them by save order within that day. Show the newest first. Include the entry number in its accessible name and return to that exact row. The label describes the order of recording, which can differ from the order of recitation.

### Empty history and recovery

{{evidence: by-word-retry}}

{{evidence: refined-390-empty, refined-390-failed}}

**Log mistakes** starts selection from an empty history. If a save fails, keep every field editable and use the same Save button to retry. Keep the dated row in place until the page opens. If it fails, show **Retry** beside that date. A delayed error must respect any focus change the reader made in the meantime.

These ImageGen boards use synthetic entries and placeholder lines around an illustrative word. Impeccable’s simplification guidance informed the hierarchy. The UI UX Pro Max search for form feedback and recovery informed the save confirmation and retained note. The failure example shows the complete form with its editable date and choices.

Chromium and WebKit covered the reader at 320, 390 and 1440 px with synthetic sign-in. Chromium also covered 32 entries across 31 dates and a failed write. The oldest entry regained keyboard focus and the list returned to its previous scroll position. The local tests cover a change of edition, a delayed page request, cancellation and retry. Spoken VoiceOver output and a physical iPhone still need checking.

## Earlier reader

{{evidence: current}}

## Round one

Find the second occurrence of ٱلرَّحِيمِ on page 1. Open the entry for 20 December, check the highlighted word, then return to that same date. The pictures show the history panel only. The Arabic is illustrative. The reader must use the verified edition.

{{evidence: options}}

**A · By word.** Start with the repeated mistake. Expand the word and tap either date. Daily counts take one more tap. This suits a learner who remembers the word and wants to check when it happened.

**B · By day.** Start with a practice session. Show its count beside the date and list the words beneath. The By word tab groups repeated mistakes for resolution. The reader has to switch views to compare dates for one word.

**C · In the passage.** Start from a selected word. Move through its dates one at a time. This suits a quick check while reading. Finding an older entry takes more taps, and the larger word takes space away from the passage.

## Details to preserve

Keep the compact form, optional note and retry behaviour. Announce a successful save. Make the date row a single 44 px or taller target with an accessible name that gives the action, date, edition, page and reference. Return to the same row, scroll position and keyboard focus. Show that resolving a group keeps all dates. Keep errors near the action.

When reviewing the result, compare narrow and wide screens with a month of entries. Check empty and failed states, keyboard focus and spoken labels.

## How we compared the options

The route’s D9 record and the rendered Mistake History story supplied the baseline. The Hifz planner’s reading history separates readings from aayahs. Questions & Recall already uses disclosures in Review turns. The installed [Impeccable skill](https://github.com/pbakaus/impeccable/blob/2160106898cabc7f9ba307d0dc02f1facd055cd2/plugin/skills/impeccable/SKILL.md) guided the critique and simplification. The review used source and browser detection, alignment and optical alignment. The [UI UX Pro Max search](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/336a501bafa5d34c3d91f39b45d35636d410252b/.claude/skills/ui-ux-pro-max/SKILL.md) covered disclosure and touch targets. ImageGen rendered the comparison from the review brief.

{{evidence: assessment}}
