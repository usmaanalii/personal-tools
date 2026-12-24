# Study Library

Page notes use the references on the visible Mushaf page. The same saved question can appear on any page covered by its confirmed passages. Word notes include the occurrence number. Use the library's Surah filter or search by a reference or a fragment of the title, original question, answer, personal note or image description.

Enter confirmed references such as `20:112, 20:118–119` when saving a question. The Study Library checks range endpoints against the Quran chapter catalogue. Search accepts Arabic and Western digits and preserves the stored spelling in the results. Opening a confirmed passage with no saved edition uses the QUL page index. The library keeps the current search and restores focus to the result on return.

When writing a question from the Mushaf, choose **Add Mushaf location** to link another word or its whole aayah to the same draft. Switch editions or go to another page, then select the word. Each captured location remembers its own edition and page, including the occurrence for word links. Open it from the question's **Confirmed passages**. Typed references keep their aayah or range without recording an edition or page.

Study starts in QUL 1421H. The Mushaf source control can locate the passage in Quran Foundation 1441H using its own page assets. A matching canonical word reference and spelling keep the exact highlight. If only the aayah can be verified, the Study Library identifies it and explains why the word is unmarked. A failed switch leaves the current page visible and offers a retry. The configured Foundation preview determines which pages are available.

## Data API

The Prototype calls `/rest/v1/prototype_study_questions` on its configured Supabase project. Requests carry the public API key and the signed-in user's bearer token. The database applies row-level security to each operation. A second account cannot access a row by guessing its question ID.

| Method | Request                                                                                                                       | Result                                                                                                               |
| ------ | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| GET    | Order by `created_at.desc,id.asc`. Read batches with `limit` and `offset`.                                                    | Array of owned rows. Absent or inaccessible questions do not appear.                                                 |
| POST   | Send the account UUID as `user_id`, a new UUID as `id`, and the question content. Set `Prefer: resolution=ignore-duplicates`. | Success has an empty body. Reusing the owner and question UUID after an interrupted response keeps the original row. |
| PATCH  | Filter by `user_id` and `id`. Send only changed editable fields. Set `Prefer: return=representation`.                         | Array containing the updated row, or an empty array if the row is unavailable.                                       |
| DELETE | Filter by `user_id` and `id`. Set `Prefer: return=representation`.                                                            | Array containing the deleted row, or an empty array if the row was already unavailable.                              |

`question` holds the original cue of up to 280 characters. Store the original `page`, `surah`, `aayah` and `edition` for a Mushaf capture. The editions are `qul-1421h` and `foundation-1441h`. `word` holds the optional canonical word reference in `surah:aayah:word` form. Additional confirmed references use the `passages` array with `surah`, `start` and `end` for each aayah or inclusive range. A captured passage includes a `location` with `edition`, `page` and an optional one-based `occurrence`. A word occurrence requires a single aayah. Typed references omit `location`. An unlinked draft has null location fields and an empty `passages` array. Displaying a different edition leaves the saved locations intact.

Editable fields are `display_title`, `answer`, `favourite`, `topics` and `personal_note`. The database grants update access to those columns. Topics preserve their display spelling.

An optional `image_data` field holds a PNG, JPEG or WebP data URL with a matching `image_description`. The encoded image is part of the same private row. Deleting the row removes the image. Undo submits the deleted row with its original question ID from the current browser view. Deleting the account cascades to its questions and images. The browser keeps the active account's data in memory and requests it with caching disabled.

The detail URL is `study-library/?question=<uuid>`. It contains only an opaque record ID and requires sign-in to resolve. A missing row and a row owned by another account both show **Question unavailable**.
