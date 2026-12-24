# Study Library data API

The Prototype calls `/rest/v1/prototype_study_questions` on its configured Supabase project. Requests carry the public API key and the signed-in user's bearer token. The database applies row-level security to each operation. A second account cannot access a row by guessing its question ID.

| Method | Request                                                                                                                       | Result                                                                                                               |
| ------ | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| GET    | Order by `created_at.desc,id.asc`.                                                                                            | Array of owned rows. Absent or inaccessible questions do not appear.                                                 |
| POST   | Send the account UUID as `user_id`, a new UUID as `id`, and the question content. Set `Prefer: resolution=ignore-duplicates`. | Success has an empty body. Reusing the owner and question UUID after an interrupted response keeps the original row. |
| PATCH  | Filter by `user_id` and `id`. Send only changed editable fields. Set `Prefer: return=representation`.                         | Array containing the updated row, or an empty array if the row is unavailable.                                       |
| DELETE | Filter by `user_id` and `id`. Set `Prefer: return=representation`.                                                            | Array containing the deleted row, or an empty array if the row was already unavailable.                              |

`question` holds the original cue of up to 280 characters. The passage is fixed at save time. Set `edition` to `qul-1421h` and supply the original `page`, `surah` and `aayah`. `word` holds the optional canonical word reference in `surah:aayah:word` form. An unlinked draft has null passage fields.

Editable fields are `display_title`, `answer`, `favourite`, `topics` and `personal_note`. The database grants update access to those columns. Topics preserve their display spelling.

An optional `image_data` field holds a PNG, JPEG or WebP data URL with a matching `image_description`. The encoded image is part of the same private row. Deleting the row removes the image. Undo submits the deleted row with its original question ID from the current browser view. Deleting the account cascades to its questions and images. The browser keeps the active account's data in memory and requests it with caching disabled.

The detail URL is `study-library/?question=<uuid>`. It contains only an opaque record ID and requires sign-in to resolve. A missing row and a row owned by another account both show **Question unavailable**.
