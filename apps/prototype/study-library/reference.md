# Study Library behaviour and storage

Use this reference to check storage, recovery and edge cases when changing Study Library. For a first session, follow the [mobile guide](README.md).

Questions and their images sync through Supabase. Mistake history, review dates, maps and transitions stay in this browser for the signed-in account. [Set up storage and check access](#data-api).

## Questions and passages

While the original Mushaf page loads, you can still edit the question or start a draft. The library cancels the request so the page won’t open while you type. Closing, switching or removing the question also cancels the request. To try again, open the question and choose **Open original Mushaf page**.

After you save or cancel a draft or edit, focus returns to the control that opened it unless you’ve moved to another control. If you leave the form while a passage check or save is in progress, an error won’t pull focus back into the form.

Select a word and choose whether to attach the question to that word or the whole aayah. Open **Library** for an unlinked question. An unanswered question can have a title, favourite, topics, a personal note and one described PNG, JPEG or WebP image up to 256 KiB. **Undo removal** is available in the current view.

If you start editing another question while a removal or undo is in progress, you can keep typing in the draft when it finishes.

If another device changes the answer, copy your draft, choose **Cancel edit** and reopen the editor to compare the latest text. Replacing an image in an import preview removes the previous attachment. If the replacement is invalid, choose another file or keep only the description.

Page notes use the references on the visible Mushaf page. The same saved question can appear on any page covered by its confirmed passages. Word notes include the occurrence number. Use the library's Surah filter or search by a reference or a fragment of the title, original question, answer, personal note or image description.

Enter confirmed references such as `20:112, 20:118–119` when saving a question. The Study Library checks range endpoints against the Quran chapter catalogue. Search accepts Arabic and Western digits and preserves the stored spelling in the results. Opening a confirmed passage with no saved edition uses the QUL page index. The library keeps the current search and restores focus to the result on return.

Search also matches imported table titles, headings and cells, and imported image captions and descriptions.

When writing a question from the Mushaf, choose **Add Mushaf location** to link another word or its whole aayah to the same draft. Switch editions or go to another page, then select the word. Each captured location remembers its own edition and page, including the occurrence for word links. Open it from the question's **Confirmed passages**. Typed references keep their aayah or range without recording an edition or page.

Study starts in QUL 1405H. The Mushaf source control can locate the passage in QUL 1421H or Quran Foundation 1441H using each edition’s own page assets. A matching canonical word reference and spelling keep the exact highlight. If only the aayah can be verified, the Study Library identifies it and explains why the word is unmarked. A failed switch leaves the current page visible and offers a retry. The configured Foundation preview determines which pages are available.

### Edit or import a question

Open a saved question to add a follow-up with its own title and link. The parent lists its follow-ups, and the follow-up links back to the parent. Removing the parent leaves the follow-up readable. **Edit question** can correct the current answer. Expand **Superseded answers** to see previous wording and the dates it was replaced.

Use **Edit question** to add a quotation, memory cue, book citation or source URL. Choose **I checked this source** after checking a citation yourself. Editing the supported answer or quotation clears the check and leaves the citation attached.

In Library, choose **Paste a ChatGPT answer** for the version 1 capture instruction and sample. Preview the JSON, check the matched QUL positions, and edit the question, summary or explanation before saving. A missing or ambiguous word stays unlinked. The preview keeps tables, diagrams, shapes, charts and image references in order. Attach images privately or keep their descriptions. Use a text fallback for unsupported blocks. Pasting the same submission again keeps its existing saved entry.

When a manual or pasted draft shares a phrase or passage with a saved question, you can open the existing entry, save the draft as its follow-up, or keep both. If the lookup fails, you can return and retry or save without comparing.

If you move to search while the library checks your draft, focus stays in search when **Related questions** appears. **Return to draft** takes you back to the control you used to submit the draft.

## Practise recall

Open **Recall** for up to five answered questions, or choose **Practise this answer** from a saved question in Library or Page notes. Use **Start missing-word recall** to practise questions with a confirmed word location. The saved Mushaf page stays in view and the missing word keeps its place until you reveal it.

In **Choose questions**, pick a Surah, enter a saved topic, choose difficult questions, or draw a random selection. The count shows how many answered questions match before the five-question limit. **Clear selection** brings back all answered questions. A question enters **Difficult questions** when you rate it **Try again** and leaves when you rate it **Recalled**. The browser keeps this selection history for each signed-in account.

If the browser can’t read the difficulty history, Recall hides the count and disables **Start recall** for that group. Choose another group or use **Clear selection**, then select **Difficult questions** again to retry.

Reveal each answer and choose **Recalled** or **Try again**. Skip a question if it was removed. The summary counts each question once. Refreshing the same tab resumes the session with the next unrated question. The tab stores question IDs, the practice mode and ratings for your signed-in account. Saved answers and images are loaded from the Study Library.

If the browser saves a rating but loses your place in the session, you may see the same question again after a refresh. When Recall finds the original rating, it uses that rating for the summary and **Difficult questions**, even if another review fails to load.

**Review due questions** starts with the oldest due date. You can still start manual recall at any time. On any session, **Recalled** advances through 1, 3, 7, 14 and then 30 calendar days. **Try again** makes the question due tomorrow and restarts the sequence. **Skip** keeps its existing review date. The summary shows the next date and the rating that set it. Reviews become due at local midnight. This browser keeps the review history per account, so the schedule is available when you reopen Recall here.

## Memorisation maps and transitions

Open a saved question and expand **Memorisation map**. Enter a theme, one aayah or range such as `19:65–66`, and an optional cue. **Save section** adds it to the end of the map for this question. Reopen the question to see the sections in the same order. **Hide themes** leaves the references and cues visible. Use **Reveal themes** to check your recall.

Choose a section’s reference to open its first aayah. If the question records an edition and page for that starting aayah, the section keeps them even after you switch editions. Otherwise the reader uses the QUL index and leaves the saved edition unset.

On an answered question, expand **Practise transitions**. Enter the preceding aayah, for example `19:65`, and choose **Save transition**. Choose **Review 19:65–66** to read the cue. Recite what comes next, then choose **Reveal next opening** to check the first three words. Choose **Recalled** or **Try again**, then **Return to explanation**. A transition stays within one Surah.

This browser stores maps, transitions and the latest transition result separately for each signed-in account. They do not sync across devices. Clearing site data removes them.

## Compare passages

Open a saved question with at least two confirmed passages and choose **Compare passages**. The comparison uses the bundled QUL 1405H word text, with the exact spelling and marks from the source. It underlines words that differ and labels them for assistive technology. Choose **Hide differences** to recall the missing wording, then **Reveal differences** to check it. **Close comparison** returns focus to the comparison button on the question.

**Similar passages** searches the bundled QUL text from Al-Isrāʾ through An-Nās. Enter an Arabic phrase such as `قال` with or without diacritics. The first search loads an index built from all 6,236 aayahs. Opening a match shows the original Arabic and diacritics.

The list shows up to five matches at a time and skips the passages you’re comparing. Choose **Show more passages** for the next five. Choose **Search the whole Qur’an** to include earlier Surahs. To return to the default range with the same phrase, choose **Limit search to Al-Isrāʾ through An-Nās**. A direct reference such as `1:1` opens alongside the first passage in either range.

## Recitation mistakes

Sign in, open **Mushaf** and turn on **Log mistakes**. Select the word, check the reference and edition, then choose red × **Wrong wording**, brown □ **Forgotten word** or orange △ **Vowel error**. Check the local date, add an optional explanation and choose **Save mistake**. Select the word again for a new occurrence, even on the same day. Retrying a failed save keeps the same observation. Turn off **Log mistakes** to resume question capture.

Below the page, the bars and table show total observations per day. History groups each mistake type by Surah, aayah and word position. **Resolve** and **Reopen** keep all dates and counts. Recording another occurrence reopens a resolved difficulty. Choose **Open word** beside a date to scroll to the highlighted word in the recorded edition. **Return to mistake history** restores focus and the original scroll position of that entry.

The browser keeps observations and explanations in local storage under the signed-in account. They do not sync. Signing out leaves them on the device. Anyone with access to browser storage can read them. Clearing site data removes them.

<details>
<summary>Why mistake capture is manual</summary>

An [offline trial with synthetic images](https://github.com/usmaanalii/personal-tools/blob/9401b2180763fc23b418e12027f004b8547aba61/apps/prototype/study-library/README.md#screenshot-experiment) matched 10 of 12 marks to the right word and type, even with known positions. Reviewers had to move one suggestion, add a missed mark and remove a false match. The trial showed no time saving.

Screenshots can expose private notes and account details. Keep future trials local, discard images after review and require the learner to check each suggestion before saving. Uploading images needs a separate decision.

</details>

## Reader and learned words

The [Reader](../quran/README.md#open-a-study-question) opens questions from confirmed aayahs and inclusive ranges. The [Vocabulary list](../quran-vocabulary/README.md#link-a-question-to-a-learned-word) matches the original QUL occurrence, including additional captured locations. Neither spelling nor a matching position in another edition proves an exact match.

Apply the [word link migration](../../../supabase/migrations/20261226113500_study_word_links.sql) before publishing the Vocabulary change. Its Data API table, `prototype_study_word_links`, accepts an owned question ID and the occurrence of an active learned word for that account. The Vocabulary dialog requests the links with the questions and deletes a link by its own ID. Neither action changes the saved passage or learning record. Removing a question cascades to its manual links. Restoring the question alone does not restore those links.

Run `pnpm --filter prototype test linked-questions` to check both entry points. Study Library itself reads questions independently of the links table.

## Data API

Apply the [database migrations](../../../docs/database/README.md) before deploying. Use the [Prototype project settings](../README.md#development). Run `pnpm --filter prototype test study-library` and `supabase test db supabase/tests/database/study-library` from the repository root with a local test database.

Create a [Study client](../src/features/study/study-question-client.ts) for the signed-in account. A prototype that only needs a question picker can load titles and fetch the selected answer separately.

```ts
const study = createStudyQuestionClient(accountId, () =>
  getAccountAccessToken(accountId),
)
const page = await study.listSummaries(signal)
const question = await study.getQuestion(selectedId, signal)
```

`listSummaries` returns up to 100 `{ id, title }` items. Pass a non-null `page.next` unchanged to `study.listSummaries(signal, page.next)` when the user asks for more. A full final page can be followed by an empty page. The title query excludes answers, images and edit history. `getQuestion` returns one full question or `null` when no row is visible. A failed read rejects.

The existing Study screen uses `study.list(signal)` to search answer text and visual descriptions, link questions and run recall across the full library. Both list operations continue from the last creation timestamp and question ID, preserving the database timestamp precision.

The Prototype calls `/rest/v1/prototype_study_questions` on its configured Supabase project. Requests carry the public API key and the signed-in user's bearer token. The database applies row-level security to each operation. A second account cannot access a row by guessing its question ID.

| Method | Request                                                                                                                           | Result                                                                                                               |
| ------ | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| GET    | Filter by owner and ID for detail. Lists use `created_at.desc,id.asc` and continue with older rows or later IDs at the same time. | Array of owned rows. Absent or inaccessible questions do not appear.                                                 |
| POST   | Send the account UUID as `user_id`, a new UUID as `id`, and the question content. Set `Prefer: resolution=ignore-duplicates`.     | Success has an empty body. Reusing the owner and question UUID after an interrupted response keeps the original row. |
| PATCH  | Filter by `user_id` and `id`. Send only changed editable fields. Set `Prefer: return=representation`.                             | Array containing the updated row, or an empty array if the row is unavailable.                                       |
| DELETE | Filter by `user_id` and `id`. Set `Prefer: return=representation`.                                                                | Array containing the deleted row, or an empty array if the row was already unavailable.                              |

`question` holds the original cue of up to 280 characters. Store the original `page`, `surah`, `aayah` and `edition` for a Mushaf capture. The editions are `qul-1421h`, `qul-1405h` and `foundation-1441h`. `word` holds the optional canonical word reference in `surah:aayah:word` form. Additional confirmed references use the `passages` array with `surah`, `start` and `end` for each aayah or inclusive range. A captured passage includes a `location` with `edition`, `page` and an optional one-based `occurrence`. A word occurrence requires a single aayah. Typed references omit `location`. An unlinked draft has null location fields and an empty `passages` array. Displaying a different edition leaves the saved locations intact.

Editable fields are `display_title`, `answer`, `answer_support`, `favourite`, `topics` and `personal_note`. Topics preserve their display spelling. An answer update archives the previous text. Answer and citation edits filter on the opaque `answer_revision` so a check submitted from an older copy cannot mark a newer answer as checked. If the revision is missing, the client sends no edit, refreshes the question and keeps the draft for retry. Edits to the title, favourite, topics or note alone need no revision.

On capture, `parent_id` can point to an existing question in the same account. The parent must exist before the follow-up insert, including in a bulk request. The database clears the parent reference when that question is removed. `answer_support` separates quotation, memory cue and sources from the analysis in `answer`. `capture_details` stores the pasted summary, ordered visual blocks, reported Qaf works and unresolved references. The capture preview checks a supplied word against the QUL data before adding a confirmed location.

An optional `image_data` field holds a PNG, JPEG or WebP data URL with a matching `image_description`. The encoded image is part of the same private row. Deleting the row removes the image. Undo submits the row returned by DELETE with its original question ID. If DELETE returns an empty array, the library drops the stale copy and offers no undo. This also applies when an earlier deletion succeeded but its response was lost. Deleting the account cascades to its questions and images. The browser keeps the active account's data in memory and requests it with caching disabled.

The detail URL is `study-library/?question=<uuid>`. It contains only an opaque record ID and requires sign-in to resolve. A missing row and a row owned by another account both show **Question unavailable**.
