# Quran Questions & Recall behaviour and storage

Use this reference to check storage, recovery and edge cases when changing Quran Questions & Recall. For a first session, follow the [mobile guide](README.md).

Questions and their images sync through Supabase. Mistake history, review dates, maps and transitions stay in this browser for the signed-in account. [Set up storage and check access](#data-api).

## Questions and passages

While the original Mushaf page loads, you can still edit the question or start a draft. The library cancels the request so the page won’t open while you type. Closing, switching or removing the question also cancels the request. To try again, open the question and choose **Open original page**.

After you save or cancel a draft or edit, focus returns to the control that opened it unless you’ve moved to another control. If you leave the form while a passage check or save is in progress, an error won’t pull focus back into the form.

Select a word and tap **Ask** to attach a question to that word or the whole aayah. Open **Library** for an unlinked question. An unanswered question can have a title, favourite, topics, a personal note and one described PNG, JPEG or WebP image up to 256 KiB. **Undo removal** is available in the current view.

**Find similar** looks for the same normalised word in other aayaat and checks the excerpt against the reading edition. **More actions** lists saved questions for the selected location and comparisons linked to the aayah. Use **Page menu → Compare and recall** for prompts with covered words.

If you start editing another question while a removal or undo is in progress, you can keep typing in the draft when it finishes.

If another device changes the answer, copy your draft, choose **Cancel edit** and reopen the editor to compare the latest text. Replacing an image in an import preview removes the previous attachment. If the replacement is invalid, choose another file or keep only the description.

Page notes use the references on the visible Mushaf page. The same saved question can appear on any page covered by its confirmed passages. Word notes include the occurrence number. Use the library's Surah filter or search by a reference or a fragment of the title, original question, answer, personal note or image description.

Open **Enter references or ranges** to type confirmed passages such as `20:112, 20:118–119` in a new question. Quran Questions & Recall checks range endpoints against the Quran chapter catalogue. Search accepts Arabic and Western digits and preserves the stored spelling in the results. Passages without a saved location open in the account edition. The library keeps the current search and restores focus to the result on return.

Search also matches imported table titles, headings and cells, and imported image captions and descriptions.

Choose **Add location** in a draft or saved question. Search by aayah or Arabic phrase. Choose a match to check its wording in the edition. **Word** requires a numbered position. **Aayah** links the whole aayah, even when the excerpt is shortened. For a new question beside a word, **Choose on page** also lets you navigate to the passage and tap it. Saving or cancelling returns you to the original passage. Each captured location remembers its edition, page and word position when applicable. Open it from **Confirmed passages**. Typed ranges keep their references without recording an edition or page.

Change your [reading preference](../../../docs/prototype/accounts.md#reading-preference) in Profile. **Open original page** uses the saved page and font. The configured Foundation preview determines which pages are available.

### Edit or import a question

Open a saved question to add a follow-up with its own title and link. The parent lists its follow-ups, and the follow-up links back to the parent. Removing the parent leaves the follow-up readable. **Edit question** can correct the current answer. Expand **Superseded answers** to see previous wording and the dates it was replaced.

Open **Add source** or **Sources** to add a quotation, memory cue, book citation or source URL. Choose **I checked this source** after checking a citation yourself. Editing the supported answer or quotation clears the check and leaves the citation attached. **Private image → Add image** opens the file picker. Check the filename and description before replacing an attachment. Saving other fields keeps the existing image and description.

In Library, choose **Paste a ChatGPT answer** for capture instructions and samples. Preview the JSON, check the matched QUL positions and edit the question or summary. For a missing or ambiguous word, correct the JSON or choose **Keep unverified references unlinked**. Open **Answer, sources and visuals** to edit the explanation and check the order of tables, diagrams, shapes, charts and image references. Attach images privately or keep their descriptions. Use a text fallback for unsupported blocks. Pasting the same submission again keeps its existing saved entry.

When a manual or pasted draft shares a phrase or passage with a saved question, you can open the existing entry, save the draft as its follow-up, or keep both. If the lookup fails, you can return and retry or save without comparing.

If you move focus to **Page menu** while Library checks your draft, it stays there when **Related questions** appears. After **Open existing**, use the back arrow or **Return to draft** to return to the control you used to submit the draft.

### Can ChatGPT save or retrieve a study answer directly?

**Paste a ChatGPT answer** also accepts a version 2 [comparison](test-utils/comparison.json), [explanation](test-utils/explanation.json), [occurrences answer](test-utils/occurrences.json) or [sequence](test-utils/sequence.json). Use **Import Qaf chats** for a private version 1 or 2 conversation file. Quran Questions & Recall has no live ChatGPT connection. See the [iPhone assessment](#sending-one-answer-from-an-iphone).

For `type: "sequence"`, supply at least one entry in `data.steps`. Each step needs two consecutive aayah references (`from` and `to`), the final word or words of the first aayah (`ending`) and the first three words of the next (`opening`). If the next aayah has fewer than three words, include it in full. Start each subsequent step at the preceding `to`. Use the printed Arabic spelling.

The saved question keeps the original JSON and parsed entry in `capture_details.sequence`. Each time you open it, the reader checks the selected edition against the Quran index before showing the words. Study and recall share the same steps. The rating belongs to the whole question and stays in this browser for the signed-in learner.

For `type: "occurrences"`, follow the [Qaf export instructions](occurrence-instructions.md). Use exactly one of `"query": "ثم لا تجدوا"` or `"queries": ["ثم لا تجدوا", "ثم لا تجد"]` inside `data`. Alternatives require at least two phrases. A slash is invalid. Existing single-query imports and saved entries still work. Update all devices before saving alternatives because older clients use a strict single-query schema and can reject a list containing a new entry.

The interval includes both endpoints. Each `ref` needs a consecutive `context` that occurs once in the aayah and identifies one match. The reader compares whole words after removing vowel marks, tatweel and recitation marks and mapping ٱ to ا. Equivalent alternatives and repeated evidence count once. Distinct alternatives sharing a word position in a checked aayah cause a validation error.

The reader checks the interval against local chapter lengths audited against both QUL editions. It loads and validates the selected edition’s pages without requesting the live chapter catalogue. A page or word-reference error blocks saving. Keep the draft and [retry the passage check](README.md#retry-a-passage-check-or-save). If it still fails, use **Copy diagnostics** to share the local report. Leave out the pasted JSON, page numbers and word references.

Use `examples` for one or more selected matches. With `complete`, the reader checks every aayah and asks for any missing contexts. An empty list is valid only when the complete search finds nothing. The original JSON, parsed entry and verified contexts stay together in `capture_details.occurrences`. Each passage points to the first word of its match. All links share the question’s review history.

For an explanation set `type` to `explanation`. In `data`, give one aayah in `ref`, consecutive whole words in `phrase` and a `basis` of `wording`, `commentary` or `mnemonic`. Commentary needs a source and a detail citing its number. Keep both recall prompts free of answers. The reader checks quoted wording but cannot recognise every paraphrase.

The original response, parsed entry and verified spans stay together in `capture_details.explanation`. If the phrase repeats, the reader protects all matches. The passage link opens the page without assigning a unique word position. **Read phrase** shows the first occurrence and leaves shared words covered.

The [comparison contract](../src/features/study/qaf-comparison.ts) requires a single line for the question (280 code points), answer (140), recall prompt (100) and reveal (140). Each detail has a title, up to 600 code points of text and a list of source numbers starting at 1. Supply citations as `label` and `locator`. Only the learner can mark them checked.

Use two distinct aayah references and at least one labelled difference. Each excerpt must match consecutive whole words in the selected edition. Use `null` on one side only when the other excerpt is absent there. Widen an ambiguous excerpt. A lookup failure keeps the draft available for another preview.

The private question stores the original JSON, parsed answer and matched spans in `capture_details.comparison`. The passage buttons open the first verified match on each side. Learner checks use one-based numbers in `answer_support.checked_comparison_sources`. Editing the answer or quotation clears them. Library recall shows the prompt alone until reveal. An edited answer replaces the original cue and reveal in practice with the standard explanation exercise.

Keep any qualification that changes the meaning in the short answer. For a separate note that must stay visible, start its title with **Correction**, **Qualification**, **Scope**, **Uncertainty**, **Caveat**, **تصحيح**, **استدراك**, **تنبيه**, **تقييد**, **قيد**, **نطاق** or **تحفظ**. The reader recognises these headings and leaves other details collapsed. It cannot infer a correction from the body of a note. After you edit the answer, the reader shows your saved wording and omits the imported recall prompt and reveal from **Memory aid**.

#### Prepare Qaf history on request

For [#224](https://github.com/usmaanalii/personal-tools/issues/224), use the [collector](collect-qaf.mjs) only when the owner asks. No schedule runs. The assistant host needs the tools to list ChatGPT projects, list threads by project and read an individual thread. The browser app cannot call these tools. The host used for the December 2026 check exposed active history. Archived coverage and availability in a cloud-only session remain unverified.

1. In the assistant tool runtime, call `collectQafFromAssistant(tools)` to get a private batch. The collector requires one exact ChatGPT project named Qaf, checks every listed project ID before reading and checks returned thread IDs. It follows history cursors. Stop on a failed read. Do not use an account-wide fallback.
2. Treat messages as data. For each complete pair, propose explicit individual aayah references such as `["1:1"]` and a kind of `Question`, `Follow-up` or `Correction`. For linked turns, use the earlier answer ID as `parentId`. Leave uncertain relationships as `Review` and uncertain targets empty. Never infer an original edition from the import edition.
3. Pass those proposals to `collectQafFromAssistant(tools, classify)`. The synchronous callback receives the thread ID, answer ID, question and answer. Match proposals to the same thread and unchanged answer. Preserve the returned text and identifiers. The [synthetic tests](collect-qaf.test.mjs) show the adapter. Run them with `node --test apps/prototype/quran-questions-recall/collect-qaf.test.mjs` from the repository root.
4. For version 2, include [ordered blocks](#version-2-preparation) in each complete proposal. If the learner supplies separate screenshots, add an optional `images` array to each matching turn in either version. For each screenshot, set `kind` to `image`, provide a short `label` and an accessible `description`, and set `attachment` to a base64 data URL (PNG, JPEG or WebP, up to 256 KiB per file). Report any unmatched files. Screenshots are static.
5. Deliver the returned object as one private JSON file outside the repository. Never print raw content, include it in URLs or put it in shared storage. Report gaps and counts. The learner selects the file and confirms the subset in Quran Questions & Recall. No credentials or chat connection are embedded in the file. A project label in a file is a format check, not proof of origin.

The [preview](study-history.ts) checks the current edition against the reader's page data. It recognises simple pipe tables, Qaf passage links and image search descriptions. The source labels come from the answer. Only the learner can mark a citation checked. Long questions use the chat title and keep the original prompt in the personal note. A correction is a linked entry. It never replaces the parent. Repeated saves use the same thread and answer identifiers. They only add missing screenshots to existing turns. Clear the preview before switching accounts or handing over a device.

#### Version 2 preparation

Use [the sample file](test-utils/qaf-v2.json) and [block schema](../src/features/study/qaf-layout.ts). The collector switches the whole file to version 2 when a proposal supplies `blocks`. It keeps the thread ID, answer ID and original text from history. Keep answers within 16,000 characters. Flag truncated or longer answers for review. Never silently shorten them.

Walk the answer once in reading order. Give each block a `kind`, an `origin` of `original`, `reconstructed` or `generated`, and a readable `fallback` for material that might be lost. Repeat headings where they occur. Include each table only once. Keep diacritics and references intact.

| Kind                  | Fields to supply                                                                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `heading`, `text`     | Use plain `text` for headings. In prose use Markdown emphasis and inline links such as `[دليل](https://example.org/guide#one)`. Preserve exact targets.                                                            |
| `quote`               | Copy `text`, the supplied `attribution` and any known `url`. Leave missing evidence out. Quote links enter Sources unchecked.                                                                                      |
| `table`               | Give a `label`, `columns` and matching `rows` of plain strings.                                                                                                                                                    |
| `diagram`, `timeline` | Give a `label` and ordered `steps`. Retain caveats in adjacent text.                                                                                                                                               |
| `graph`               | Give a `label`, named `nodes` with unique `id` and `label`, and `edges` with `from`, `to` and a descriptive `label`. Use node IDs at both ends.                                                                    |
| `quiz`                | Copy each entry of `questions` with its `prompt`, distinct `choices` and exact `answer`. Mark a replacement as generated. Never invent a missing answer or derive practice from a correction or ambiguous passage. |
| `image`               | Include `label`, `description` and any available `attachment` at its actual position. Use separate screenshots only for supplementary material.                                                                    |

Keep ambiguous turns under `Review`. A URL alone cannot establish who wrote a quotation, which books Qaf consulted or whether a claim is correct. The library stores the layout and original in `capture_details.qaf_layout`. A later edit shows the revised text with the original available for comparison. Importing an existing turn again preserves the saved answer and layout.

#### Sending one answer from an iPhone

**Keep private file import available.** ChatGPT [supports connected apps in project chats](https://help.openai.com/en/articles/10169521-projects-in-chatgpt). In an existing Qaf chat, use **+** to select an available app or name it in the prompt. Quran Questions & Recall has no connected write tool yet. A phone trial would need to confirm that a hosted tool can send the current answer from that chat. Sending one prepared answer would give the tool no documented permission to list older project chats. Keep history collection separate.

| Route                                                                                                   | Setup and account                                                                                                                                                                                                                                                                                      | What travels and who confirms                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Private file                                                                                            | Prepare on a host with project history access. Sign in to Quran Questions & Recall on the phone. Once the file is in Files, the preparation computer can be off.                                                                                                                                       | Choose chats, preview their turns and tick the ones to save. The file can include private screenshots within the limits above.                                                         |
| [Sites-hosted plugin](https://help.openai.com/en/articles/20001547-hosting-a-plugin-with-chatgpt-sites) | The owner publishes a Site with one submission tool. Connect the plugin and authorise the external inbox separately. [Plugin availability](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt) depends on permissions and client capabilities. Sites plugins can be created across plans. | Hosting removes the need for an always-on laptop. Mobile directory access does not establish tool access in a project. Check the actual prompt, destination and payload on the device. |
| [Remote MCP write tool](https://developers.openai.com/api/docs/guides/custom-mcp-server)                | Host an HTTPS endpoint with scoped OAuth. [Custom server setup](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) is web-only for Business and Enterprise/Edu with workspace controls. A hosted server can run independently of a laptop.                         | Writes normally prompt for confirmation, subject to permissions. Limit the tool to creating a pending item. Require separate learner confirmation in Quran Questions & Recall.         |

**Local evidence.** Run `pnpm --filter prototype test quran-questions-recall/pending-imports.test.tsx` from the root. The [demo](test-utils/review-demo.ts) uses synthetic bearer credentials, separate learner sessions, the actual import preview and in-memory collections. It accepts one version 2 turn up to 64 KiB of UTF-8 JSON and rejects embedded images with attachments. These are trial limits. The cited guides give no guaranteed payload size or attachment delivery for this phone flow. Test larger answers and image availability separately before expanding it.

The [tests](pending-imports.test.tsx) cover pending preview, discard, confirmation, retries, invalid credentials and two-account isolation. No live OAuth grant, database policy, hosted plugin or iPhone was tested.

**Phone test for a future authorised sandbox**

1. Use two test accounts, an isolated inbox and an existing synthetic Qaf chat. Record the iOS and ChatGPT versions, plan and workspace permissions. Turn off the preparation laptop.
2. In that chat, look for the hosted tool. If unavailable, record where it is missing. Repeat on web as a control. Keep using the file route.
3. Ask to send only the first sample answer. Inspect the recipient and proposed content. Cancel and check that nothing arrived. Repeat and approve. Record whether ChatGPT asked before sending.
4. Open the inbox as the intended learner. Compare the Arabic, source IDs, order and links. Retry once and expect one pending item and no library entry. Check the second account sees nothing.
5. Discard the first item. Submit the second example, confirm it and reopen it in recall. Expect one saved answer. Record any missing attachment or altered text. Remove test records and revoke the test connection afterwards.

#### Direct access options assessed on 26 December 2026

| Route                                                                                                                              | What it could automate                                                     | Limit or cost                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop assistant and [scheduled tasks](https://learn.chatgpt.com/docs/automations)                                                | Find older chats and revisit changed ones in one approved project          | First verify that a scheduled run has the same tools. Local runs need the computer and app running. No documented new-answer trigger for ordinary chats. |
| [Plugin hooks](https://developers.openai.com/plugins/build/plugins) in a supported [runtime](https://learn.chatgpt.com/docs/hooks) | Pair a prompt, Qaf tool result and final text by turn ID                   | Needs trusted scripts on the host. Final text can be absent. Coverage of ordinary mobile chats is unverified. No backfill.                               |
| Connected Quran Questions & Recall tool                                                                                            | Prepare a single answer on request and retrieve owned questions            | Requires a hosted service, account linking and ongoing access checks.                                                                                    |
| Dedicated study chat using the [Responses API](https://developers.openai.com/api/docs/guides/conversation-state)                   | Control capture for future questions asked inside Quran Questions & Recall | Requires a new chat interface, model usage costs and source integrations. Does not solve existing ChatGPT history.                                       |

**Use on-demand preparation. Defer a hosted history integration.** Hosting a tool would let it accept selected entries. No documented grant was found to enumerate a personal project's history through that tool. Revisit when the intended cloud client exposes project-scoped history reads. Keep single-answer paste available.

OpenAI supports [tools that read and write](https://developers.openai.com/api/docs/guides/custom-mcp-server). A tool could receive a proposed entry for one answer. [Connected apps](https://help.openai.com/en/articles/11487775-connected-apps-in-chatgpt) may receive relevant conversation context and memories. The documented [tool inputs](https://developers.openai.com/plugins/reference) give no guarantee of an exact copy of the selected turn or access to all chats in a project. An [account export](https://help.openai.com/en/articles/9106926-transfer-exported-conversations-between-chatgpt-accounts) is a separate, user-controlled file. Keep unrelated conversations out of the import.

#### What a preview needs to show

| Material  | What can travel with one answer                                                                  | What the learner must check                                                                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Qaf MCP   | The supplied list of consulted works in `qafWorks`                                               | A separate tool has no documented guarantee of receiving Qaf's call history. An empty list means no evidence was supplied. Never infer a consultation from a book title. |
| Citations | Book, author and locator, or a source URL                                                        | ChatGPT citation markers alone may lose their targets. Flag missing locators or links and leave verification unchecked.                                                  |
| Tables    | Ordered columns and rows in a table block                                                        | Check headings, cell order and Arabic text against the answer. If a table cannot be represented, show the omission and review a text fallback.                           |
| Images    | A description and optional reference, or a file explicitly supplied to a tool that accepts files | An inline image or link does not establish that the file was saved. Identify missing files and let the learner attach a private copy or accept the description alone.    |

The preview can flag gaps in supplied data. Only comparison with the original can reveal material omitted entirely. For example, if a correction could refer to either of two answers, keep it for manual review. Never overwrite the nearest answer by default. Keep unresolved passages as drafts and distinguish the original study edition from the Mushaf used to check the match.

#### Conditions for a future trial

- **Client and approval.** OpenAI documents [custom MCP connections](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) on ChatGPT web for Business and Enterprise/Edu. Mobile setup is unsupported. Business admins or owners create connections. Enterprise/Edu can delegate testing. Admins or owners approve workspace publication. Deep research can read but cannot write. [Sites-hosted plugins](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt) are an option across plans, subject to [Site publication, permissions and external service access](https://help.openai.com/en/articles/20001547-hosting-a-plugin-with-chatgpt-sites). Neither route establishes support on a particular phone or account.
- **Account access.** Require [OAuth authorisation code with PKCE](https://developers.openai.com/plugins/build/auth). Request read and create access separately. Validate issuer, audience, expiry and scope on each call. Bind the verified identity to the learner's Supabase account and preserve [owner checks](#data-api). Never accept an owner ID from the model or use a privileged key to bypass row policies.
- **Retrieval.** Offer title search and fetch one selected question by ID. Return only requested fields to ChatGPT. Exclude images and revision history by default. Require a two-account test showing that guessed IDs and searches reveal no other learner's data. Reject expired or revoked access and report failed reads separately from empty results.
- **Saving.** Show the exact proposed entry and destination account before writing. Require explicit confirmation in Quran Questions & Recall because ChatGPT's prompts depend on permissions. Cancellation must leave no record. Test repeat submission and compare all four kinds of material above with a synthetic original before considering release.
- **Revocation.** In [Settings → Plugins](https://help.openai.com/en/articles/20001494-connecting-and-managing-app-accounts-in-chatgpt), choose the connected account and disconnect it. Revoke the provider grant and refresh tokens too. Check that further calls fail. Previously saved questions and ChatGPT conversations require separate deletion.

This assessment used published documentation and the repository contracts. No server was connected, permission changed or live transfer tested.

## Practise recall

Open **Recall** for up to five answered questions, or choose **Practise this answer** from a saved question in Library or Page notes. To practise questions with a confirmed word location, select **Missing word** and tap **Start recall**. The saved Mushaf page stays in view and the missing word keeps its place until you reveal it.

In **Choose questions**, pick a Surah, enter a saved topic, choose difficult questions, or draw a random selection. The count shows how many answered questions match before the five-question limit. **Clear selection** brings back all answered questions. A question enters **Difficult questions** when you rate it **Try again** and leaves when you rate it **Recalled**. The browser keeps this selection history for each signed-in account.

If the browser can’t read the difficulty history, Recall hides the count and disables **Start recall** for that group. Choose another group or use **Clear selection**, then select **Difficult questions** again to retry.

Reveal each answer and choose **Recalled** or **Try again**. Skip a question if it was removed. The summary counts each question once. Refreshing the same tab resumes the session with the next unrated question. The tab stores question IDs, the practice mode and ratings for your signed-in account. Quran Questions & Recall loads your saved answers and images from your account.

If the browser saves a rating but loses your place in the session, you may see the same question again after a refresh. When Recall finds the original rating, it uses that rating for the summary and **Difficult questions**, even if another review fails to load.

**Review due questions** starts with the oldest due date. You can still start manual recall at any time. On any session, **Recalled** advances through 1, 3, 7, 14 and then 30 calendar days. **Try again** makes the question due tomorrow and restarts the sequence. **Skip** keeps its existing review date. The summary shows the next date and the rating that set it. Reviews become due at local midnight. This browser keeps the review history per account, so the schedule is available when you reopen Recall here.

## Memorisation maps and transitions

Open a saved question, expand **Memorisation map** and choose **Add section**. Enter a theme, one aayah or range such as `19:65–66`, and an optional cue. **Save section** adds it to the end of the map. If the reference is invalid, correct the range and save again. The theme and cue stay in the form. **Hide themes** leaves the references and cues visible. **Reveal themes** restores the same order.

Choose a section’s reference to open its first aayah. If the question records an edition and page for that starting aayah, the section keeps them even after you switch editions. Otherwise the reader uses the QUL index and leaves the saved edition unset.

On an answered question, choose **Add transition** in the map. Enter the preceding aayah, for example `19:65`, and choose **Save transition**. A transition stays within one surah. Under **Saved transitions**, choose **Review 19:65–66**. If the text is unavailable, choose the same entry to retry.

Read the last four words of the aayah, or the whole aayah if it is shorter. Recite what comes next, then choose **Reveal next opening** to check the first three words. Choose **Recalled** or **Try again** to save the result for this transition. **Back** returns to its row. You can also go back before rating.

This browser stores maps, transitions and the latest transition result separately for each signed-in account. They do not sync across devices. Clearing site data removes them.

## Compare passages

Open a saved question with at least two confirmed passages and choose **Compare passages**. The comparison uses the bundled QUL 1405H word text, with the exact spelling and marks from the source. It underlines words that differ and labels them for assistive technology. Choose **Hide differences** to recall the missing wording, then **Reveal differences** to check it. **Close comparison** returns focus to the comparison button on the question.

**Similar passages** searches the bundled QUL text from Al-Isrāʾ through An-Nās. Enter an Arabic phrase such as `قال` with or without diacritics. The first search loads an index built from all 6,236 aayahs. Opening a match shows the original Arabic and diacritics.

The list shows up to five matches at a time and skips the passages you’re comparing. Choose **Show more passages** for the next five. Choose **Search the whole Qur’an** to include earlier Surahs. To return to the default range with the same phrase, choose **Limit search to Al-Isrāʾ through An-Nās**. A direct reference such as `1:1` opens alongside the first passage in either range.

## Recitation mistakes

Sign in and choose **Page menu → Mistake history**. Tap **Log mistakes** or **+ Log**. Select a word, check its page and reference, then choose **Wrong wording**, **Forgotten word** or **Vowel error**. The reader saves the edition and shows its name only for a non-default edition. Tap **Date** to change the day, add an optional note and tap **Save**. Select the word again for a new occurrence, even on the same day. Retrying a failed save keeps the same observation. Tap **Done logging** to review your entries.

In **Mistake history**, expand **Daily counts** to see totals by date. History groups each mistake type by Surah, aayah and word position. **Mark resolved** and **Reopen** keep all dates and counts. Recording another occurrence reopens a resolved difficulty. Tap a date to open the highlighted word in the recorded edition. Tap **Mistake history** below the passage to return to the same entry and scroll position.

The browser keeps observations and explanations in local storage under the signed-in account. They do not sync. Signing out leaves them on the device. Anyone with access to browser storage can read them. Clearing site data removes them.

<details>
<summary>Why mistake capture is manual</summary>

An [offline trial with synthetic images](https://github.com/usmaanalii/personal-tools/blob/9401b2180763fc23b418e12027f004b8547aba61/apps/prototype/quran-questions-recall/README.md#screenshot-experiment) matched 10 of 12 marks to the right word and type, even with known positions. Reviewers had to move one suggestion, add a missed mark and remove a false match. The trial showed no time saving.

Screenshots can expose private notes and account details. Keep future trials local, discard images after review and require the learner to check each suggestion before saving. Uploading images needs a separate decision.

</details>

## Learned words

The [Vocabulary list](../quran-vocabulary-tracker/README.md#link-a-question-to-a-learned-word) matches the original QUL occurrence, including additional captured locations. Neither spelling nor a matching position in another edition proves an exact match.

Apply the [word link migration](../../../supabase/migrations/20261226113500_study_word_links.sql) before publishing the Vocabulary change. Its Data API table, `prototype_quran_questions_recall__word_links`, accepts an owned question ID and the occurrence of an active learned word for that account. The Vocabulary dialog requests the links with the questions and deletes a link by its own ID. Neither action changes the saved passage or learning record. Removing a question cascades to its manual links. Restoring the question alone does not restore those links.

Run `pnpm --filter prototype test linked-questions` to check both entry points. Quran Questions & Recall itself reads questions independently of the links table.

## Data API

The [planner draft migration](../../../supabase/migrations/20261231092547_prototype_hifz_study_drafts.sql) links a saved word to its original assignment. Study requests only the linked page through the authenticated questions relationship. It keeps the question, answer and personal note. [The planner](../hifz-revision-planner/README.md#private-storage) owns pending edits and dismissals. Deleting a question removes the link. Undoing the removal restores the question alone.

Apply the [question editor migration](../../../supabase/migrations/20261230170603_question_editor_attachments.sql) before deploying the editor. It lets authenticated learners update additional passages and the described image on their own questions under the existing row policies. The original question and its primary location stay fixed.

Apply the [endpoint rename](../../../supabase/migrations/20261228001331_prototype_quran_questions_recall_rename_endpoints.sql) when publishing the new client. It renames both tables and the image RPC in place, preserving the existing rows, grants and access policies. Reload open tabs after publication. The previous URLs have no redirects.

Apply the [Qaf image migration](../../../supabase/migrations/20261227003737_append_qaf_images.sql) before publishing the importer. When an insert skips an existing turn with incoming screenshots, the client calls `rpc/prototype_quran_questions_recall__append_qaf_images` with `turn_id` and `images`. The database locks the signed-in learner’s Qaf turn and appends each new attachment data URL once, in file order. The result is true when the turn gained images and false when all were present. A failed call leaves the turn available for retry.

Apply the [database migrations](../../../docs/database/README.md) before deploying. Use the [Prototype project settings](../README.md#development). Run `pnpm --filter prototype test quran-questions-recall` and `supabase test db supabase/tests/database/quran-questions-recall` from the repository root with a local test database.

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

The Prototype calls `/rest/v1/prototype_quran_questions_recall__questions` on its configured Supabase project. Requests carry the public API key and the signed-in user's bearer token. The database applies row-level security to each operation. A second account cannot access a row by guessing its question ID.

| Method | Request                                                                                                                           | Result                                                                                                               |
| ------ | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| GET    | Filter by owner and ID for detail. Lists use `created_at.desc,id.asc` and continue with older rows or later IDs at the same time. | Array of owned rows. Absent or inaccessible questions do not appear.                                                 |
| POST   | Send the account UUID as `user_id`, a new UUID as `id`, and the question content. Set `Prefer: resolution=ignore-duplicates`.     | Success has an empty body. Reusing the owner and question UUID after an interrupted response keeps the original row. |
| PATCH  | Filter by `user_id` and `id`. Send only changed editable fields. Set `Prefer: return=representation`.                             | Array containing the updated row, or an empty array if the row is unavailable.                                       |
| DELETE | Filter by `user_id` and `id`. Set `Prefer: return=representation`.                                                                | Array containing the deleted row, or an empty array if the row was already unavailable.                              |

`question` holds the original cue of up to 280 characters. Store the original `page`, `surah`, `aayah` and `edition` for a Mushaf capture. The editions are `qul-1421h`, `qul-1405h` and `foundation-1441h`. `word` holds the optional canonical word reference in `surah:aayah:word` form. Additional confirmed references use the `passages` array with `surah`, `start` and `end` for each aayah or inclusive range. A captured passage includes a `location` with `edition`, `page` and an optional one-based `occurrence`. A word occurrence requires a single aayah. Typed references omit `location`. An unlinked draft has null location fields and an empty `passages` array. Displaying a different edition leaves the saved locations intact.

Editable fields are `display_title`, `answer`, `answer_support`, `favourite`, `topics`, `personal_note`, `passages`, `image_data` and `image_description`. Topics preserve their display spelling. An answer update archives the previous text. Answer and citation edits filter on the opaque `answer_revision` so a check submitted from an older copy cannot mark a newer answer as checked. If the revision is missing, the client sends no edit, refreshes the question and keeps the draft for retry. Other edits alone need no revision.

On capture, `parent_id` can point to an existing question in the same account. The parent must exist before the follow-up insert, including in a bulk request. The database clears the parent reference when that question is removed. `answer_support` separates quotation, memory cue and sources from the analysis in `answer`. `capture_details` stores the pasted summary, ordered visual blocks, reported Qaf works and unresolved references. The capture preview checks a supplied word against the QUL data before adding a confirmed location.

An optional `image_data` field holds a PNG, JPEG or WebP data URL with a matching `image_description`. The encoded image is part of the same private row. Deleting the row removes the image. Undo submits the row returned by DELETE with its original question ID. If DELETE returns an empty array, the library drops the stale copy and offers no undo. This also applies when an earlier deletion succeeded but its response was lost. Deleting the account cascades to its questions and images. The browser keeps the active account's data in memory and requests it with caching disabled.

The detail URL is `quran-questions-recall/?question=<uuid>`. It contains only an opaque record ID and requires sign-in to resolve. A missing row and a row owned by another account both show **Question unavailable**.
