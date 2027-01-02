# Database schema

Generated from local Supabase migrations. See the [database guide](README.md).

## Foreign key relationships

Arrows point from the referencing relation to its target.

![Foreign key diagram. The table below lists each relationship.](relationships.png)

<details>
<summary>Mermaid diagram source</summary>

```mermaid
flowchart TB
  relation_0["account_deletion.audit"]
  relation_1["account_deletion.intents"]
  relation_2["auth.users"]
  relation_3["public.prototype_hifdh_companion__sessions"]
  relation_4["public.prototype_hifdh_companion__thresholds"]
  relation_5["public.prototype_hifz__drafts"]
  relation_6["public.prototype_hifz__repeats"]
  relation_7["public.prototype_hifz__research"]
  relation_8["public.prototype_hifz__salah"]
  relation_9["public.prototype_hifz__workers"]
  relation_10["public.prototype_hifz_completions"]
  relation_11["public.prototype_hifz_pages"]
  relation_12["public.prototype_quran_questions_recall__questions"]
  relation_13["public.prototype_quran_questions_recall__word_links"]
  relation_14["public.prototype_quran_vocabulary__known_words"]
  relation_15["public.prototype_workset__events"]
  relation_16["public.prototype_workset__staging"]
  relation_17["public.prototype_workset__sync"]
  relation_18["public.quran_reader_dictionary_flags"]
  relation_19["public.quran_reader_hans_wehr"]
  relation_1 -->|"intents_account_id_fkey"| relation_2
  relation_1 -->|"intents_audit_id_fkey"| relation_0
  relation_3 -->|"prototype_hifdh_companion__sessions_user_id_fkey"| relation_2
  relation_4 -->|"prototype_hifdh_companion__thresholds_user_id_fkey"| relation_2
  relation_5 -->|"draft_question"| relation_12
  relation_5 -->|"draft_reading"| relation_10
  relation_6 -->|"practice_page"| relation_11
  relation_6 -->|"source_reading"| relation_10
  relation_7 -->|"prototype_hifz__research_user_id_edition_page_first_aayah__fkey"| relation_10
  relation_7 -->|"prototype_hifz__research_user_id_fkey"| relation_9
  relation_8 -->|"source_reading"| relation_10
  relation_9 -->|"prototype_hifz__workers_user_id_fkey"| relation_2
  relation_10 -->|"enrolled_passage"| relation_11
  relation_11 -->|"prototype_hifz_pages_user_id_fkey"| relation_2
  relation_12 -->|"prototype_study_questions_user_id_fkey"| relation_2
  relation_12 -->|"study_question_parent"| relation_12
  relation_13 -->|"prototype_study_word_links_user_id_question_id_fkey"| relation_12
  relation_14 -->|"prototype_quran_vocabulary__known_words_user_id_fkey"| relation_2
  relation_15 -->|"prototype_workset__events_owner_id_fkey"| relation_16
  relation_16 -->|"prototype_workset__staging_owner_id_fkey"| relation_2
  relation_17 -->|"prototype_workset__sync_owner_id_fkey"| relation_2
  relation_18 -->|"quran_reader_dictionary_flags_owner_id_fkey"| relation_2
  relation_19 -->|"quran_reader_hans_wehr_owner_id_fkey"| relation_2
```

</details>

| Referencing relation | Target | Foreign key |
| --- | --- | --- |
| <code>account_deletion.intents</code> | <code>auth.users</code> | <code>intents_account_id_fkey</code> |
| <code>account_deletion.intents</code> | <code>account_deletion.audit</code> | <code>intents_audit_id_fkey</code> |
| <code>public.prototype_hifdh_companion__sessions</code> | <code>auth.users</code> | <code>prototype_hifdh_companion__sessions_user_id_fkey</code> |
| <code>public.prototype_hifdh_companion__thresholds</code> | <code>auth.users</code> | <code>prototype_hifdh_companion__thresholds_user_id_fkey</code> |
| <code>public.prototype_hifz__drafts</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>draft_question</code> |
| <code>public.prototype_hifz__drafts</code> | <code>public.prototype_hifz_completions</code> | <code>draft_reading</code> |
| <code>public.prototype_hifz__repeats</code> | <code>public.prototype_hifz_pages</code> | <code>practice_page</code> |
| <code>public.prototype_hifz__repeats</code> | <code>public.prototype_hifz_completions</code> | <code>source_reading</code> |
| <code>public.prototype_hifz__research</code> | <code>public.prototype_hifz_completions</code> | <code>prototype_hifz__research_user_id_edition_page_first_aayah__fkey</code> |
| <code>public.prototype_hifz__research</code> | <code>public.prototype_hifz__workers</code> | <code>prototype_hifz__research_user_id_fkey</code> |
| <code>public.prototype_hifz__salah</code> | <code>public.prototype_hifz_completions</code> | <code>source_reading</code> |
| <code>public.prototype_hifz__workers</code> | <code>auth.users</code> | <code>prototype_hifz__workers_user_id_fkey</code> |
| <code>public.prototype_hifz_completions</code> | <code>public.prototype_hifz_pages</code> | <code>enrolled_passage</code> |
| <code>public.prototype_hifz_pages</code> | <code>auth.users</code> | <code>prototype_hifz_pages_user_id_fkey</code> |
| <code>public.prototype_quran_questions_recall__questions</code> | <code>auth.users</code> | <code>prototype_study_questions_user_id_fkey</code> |
| <code>public.prototype_quran_questions_recall__questions</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>study_question_parent</code> |
| <code>public.prototype_quran_questions_recall__word_links</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>prototype_study_word_links_user_id_question_id_fkey</code> |
| <code>public.prototype_quran_vocabulary__known_words</code> | <code>auth.users</code> | <code>prototype_quran_vocabulary__known_words_user_id_fkey</code> |
| <code>public.prototype_workset__events</code> | <code>public.prototype_workset__staging</code> | <code>prototype_workset__events_owner_id_fkey</code> |
| <code>public.prototype_workset__staging</code> | <code>auth.users</code> | <code>prototype_workset__staging_owner_id_fkey</code> |
| <code>public.prototype_workset__sync</code> | <code>auth.users</code> | <code>prototype_workset__sync_owner_id_fkey</code> |
| <code>public.quran_reader_dictionary_flags</code> | <code>auth.users</code> | <code>quran_reader_dictionary_flags_owner_id_fkey</code> |
| <code>public.quran_reader_hans_wehr</code> | <code>auth.users</code> | <code>quran_reader_hans_wehr_owner_id_fkey</code> |

## <code>account_deletion.audit</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>id</code> | <code>bigint</code> | <code>GENERATED ALWAYS AS IDENTITY</code> | No |
| <code>claimed_at</code> | <code>timestamp with time zone</code> | — | No |
| <code>updated_at</code> | <code>timestamp with time zone</code> | — | No |
| <code>status</code> | <code>text</code> | — | No |

### Constraints

| Name | Definition |
| --- | --- |
| <code>audit_pkey</code> | <code>PRIMARY KEY (id)</code> |
| <code>audit_status_check</code> | <code>CHECK ((status = ANY (ARRAY[&#x27;pending&#x27;::text, &#x27;needs_review&#x27;::text, &#x27;deleted&#x27;::text, &#x27;rejected&#x27;::text])))</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>account_deletion_pending_audit</code> | <code>CREATE INDEX account_deletion_pending_audit ON account_deletion.audit USING btree (claimed_at) WHERE (status = &#x27;pending&#x27;::text)</code> |
| <code>audit_pkey</code> | <code>CREATE UNIQUE INDEX audit_pkey ON account_deletion.audit USING btree (id)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

No policies.

## <code>account_deletion.intents</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>id</code> | <code>uuid</code> | — | No |
| <code>account_id</code> | <code>uuid</code> | — | No |
| <code>session_id</code> | <code>uuid</code> | — | No |
| <code>expires_at</code> | <code>timestamp with time zone</code> | — | No |
| <code>verified_at</code> | <code>timestamp with time zone</code> | — | Yes |
| <code>claimed_at</code> | <code>timestamp with time zone</code> | — | Yes |
| <code>created_at</code> | <code>timestamp with time zone</code> | <code>statement_timestamp()</code> | No |
| <code>verifier</code> | <code>text</code> | — | Yes |
| <code>exchange_started_at</code> | <code>timestamp with time zone</code> | — | Yes |
| <code>audit_id</code> | <code>bigint</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>intents_account_id_fkey</code> | <code>FOREIGN KEY (account_id) REFERENCES auth.users(id) ON DELETE CASCADE</code> |
| <code>intents_audit_id_fkey</code> | <code>FOREIGN KEY (audit_id) REFERENCES account_deletion.audit(id)</code> |
| <code>intents_pkey</code> | <code>PRIMARY KEY (id)</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>account_deletion_unclaimed_expiry</code> | <code>CREATE INDEX account_deletion_unclaimed_expiry ON account_deletion.intents USING btree (expires_at) WHERE (claimed_at IS NULL)</code> |
| <code>deletion_intents_by_account</code> | <code>CREATE INDEX deletion_intents_by_account ON account_deletion.intents USING btree (account_id)</code> |
| <code>intents_pkey</code> | <code>CREATE UNIQUE INDEX intents_pkey ON account_deletion.intents USING btree (id)</code> |
| <code>one_claim_per_account</code> | <code>CREATE UNIQUE INDEX one_claim_per_account ON account_deletion.intents USING btree (account_id) WHERE (claimed_at IS NOT NULL)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

No policies.

## <code>public.design_history__decisions</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>id</code> | <code>uuid</code> | — | No |
| <code>record_id</code> | <code>text</code> | — | No |
| <code>question_id</code> | <code>text</code> | — | No |
| <code>answer_id</code> | <code>text</code> | — | No |
| <code>answer_label</code> | <code>text</code> | — | No |
| <code>rationale</code> | <code>text</code> | — | No |
| <code>evidence_revisions</code> | <code>text[]</code> | — | No |
| <code>decided_at</code> | <code>timestamp with time zone</code> | <code>clock_timestamp()</code> | No |

### Constraints

| Name | Definition |
| --- | --- |
| <code>design_history__decisions_answer_id_check</code> | <code>CHECK (((answer_id ~ &#x27;^[a-z0-9]+(-[a-z0-9]+)*$&#x27;::text) AND (length(answer_id) &lt;= 120)))</code> |
| <code>design_history__decisions_answer_label_check</code> | <code>CHECK (((length(btrim(answer_label)) &gt;= 1) AND (length(btrim(answer_label)) &lt;= 240)))</code> |
| <code>design_history__decisions_evidence_revisions_check</code> | <code>CHECK (((array_ndims(evidence_revisions) = 1) AND ((cardinality(evidence_revisions) &gt;= 1) AND (cardinality(evidence_revisions) &lt;= 20)) AND (array_to_string(evidence_revisions, &#x27;,&#x27;::text, &#x27;!&#x27;::text) ~ &#x27;^[0-9a-f]{40}(,[0-9a-f]{40})*$&#x27;::text)))</code> |
| <code>design_history__decisions_pkey</code> | <code>PRIMARY KEY (id)</code> |
| <code>design_history__decisions_question_id_check</code> | <code>CHECK (((question_id ~ &#x27;^[a-z0-9]+(-[a-z0-9]+)*$&#x27;::text) AND (length(question_id) &lt;= 120)))</code> |
| <code>design_history__decisions_rationale_check</code> | <code>CHECK ((length(rationale) &lt;= 2000))</code> |
| <code>design_history__decisions_record_id_check</code> | <code>CHECK (((record_id ~ &#x27;^[a-z0-9]+(-[a-z0-9]+)*$&#x27;::text) AND (length(record_id) &lt;= 120)))</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>design_history__decisions_pkey</code> | <code>CREATE UNIQUE INDEX design_history__decisions_pkey ON public.design_history__decisions USING btree (id)</code> |
| <code>design_history_decisions_record_history</code> | <code>CREATE INDEX design_history_decisions_record_history ON public.design_history__decisions USING btree (record_id, decided_at DESC, id DESC)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>design_history_decisions_owner_publish</code> | <code>PERMISSIVE</code> | <code>INSERT</code> | <code>authenticated</code> | — | <code>(((( SELECT auth.jwt() AS jwt) -&gt; &#x27;app_metadata&#x27;::text) -&gt; &#x27;design_review_owner&#x27;::text) = &#x27;true&#x27;::jsonb)</code> |
| <code>design_history_decisions_public_read</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>anon, authenticated</code> | <code>true</code> | — |

## <code>public.prototype_hifdh_companion__sessions</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>user_id</code> | <code>uuid</code> | — | No |
| <code>id</code> | <code>uuid</code> | — | No |
| <code>edition</code> | <code>text</code> | — | No |
| <code>started_at</code> | <code>timestamp with time zone</code> | — | No |
| <code>ended_at</code> | <code>timestamp with time zone</code> | — | No |
| <code>active_ms</code> | <code>bigint</code> | — | No |
| <code>reads</code> | <code>jsonb</code> | — | No |
| <code>hints</code> | <code>text[]</code> | <code>&#x27;{}&#x27;::text[]</code> | No |
| <code>mistakes</code> | <code>text[]</code> | <code>&#x27;{}&#x27;::text[]</code> | No |
| <code>deleted_at</code> | <code>timestamp with time zone</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>prototype_hifdh_companion__sessions_active_ms_check</code> | <code>CHECK ((active_ms &gt;= 0))</code> |
| <code>prototype_hifdh_companion__sessions_check</code> | <code>CHECK (((active_ms)::numeric &lt;= (EXTRACT(epoch FROM (ended_at - started_at)) * (1000)::numeric)))</code> |
| <code>prototype_hifdh_companion__sessions_check1</code> | <code>CHECK ((mistakes &lt;@ hints))</code> |
| <code>prototype_hifdh_companion__sessions_edition_check</code> | <code>CHECK ((edition = ANY (ARRAY[&#x27;qul-1405h&#x27;::text, &#x27;qul-1421h&#x27;::text, &#x27;foundation-1441h&#x27;::text])))</code> |
| <code>prototype_hifdh_companion__sessions_pkey</code> | <code>PRIMARY KEY (user_id, id)</code> |
| <code>prototype_hifdh_companion__sessions_reads_check</code> | <code>CHECK (((jsonb_typeof(reads) = &#x27;array&#x27;::text) AND (jsonb_array_length(reads) &lt;= 114)))</code> |
| <code>prototype_hifdh_companion__sessions_user_id_fkey</code> | <code>FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>hifdh_session_history</code> | <code>CREATE INDEX hifdh_session_history ON public.prototype_hifdh_companion__sessions USING btree (user_id, edition, ended_at DESC, id)</code> |
| <code>prototype_hifdh_companion__sessions_pkey</code> | <code>CREATE UNIQUE INDEX prototype_hifdh_companion__sessions_pkey ON public.prototype_hifdh_companion__sessions USING btree (user_id, id)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>own_sessions</code> | <code>PERMISSIVE</code> | <code>ALL</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> |

## <code>public.prototype_hifdh_companion__thresholds</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>user_id</code> | <code>uuid</code> | — | No |
| <code>surah</code> | <code>smallint</code> | — | No |
| <code>threshold</code> | <code>smallint</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>prototype_hifdh_companion__thresholds_check</code> | <code>CHECK (((surah &lt;&gt; 0) OR (threshold IS NOT NULL)))</code> |
| <code>prototype_hifdh_companion__thresholds_pkey</code> | <code>PRIMARY KEY (user_id, surah)</code> |
| <code>prototype_hifdh_companion__thresholds_surah_check</code> | <code>CHECK (((surah &gt;= 0) AND (surah &lt;= 114)))</code> |
| <code>prototype_hifdh_companion__thresholds_threshold_check</code> | <code>CHECK (((threshold &gt;= 0) AND (threshold &lt;= 999)))</code> |
| <code>prototype_hifdh_companion__thresholds_user_id_fkey</code> | <code>FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_hifdh_companion__thresholds_pkey</code> | <code>CREATE UNIQUE INDEX prototype_hifdh_companion__thresholds_pkey ON public.prototype_hifdh_companion__thresholds USING btree (user_id, surah)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>own_thresholds</code> | <code>PERMISSIVE</code> | <code>ALL</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> |

## <code>public.prototype_hifz__drafts</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>user_id</code> | <code>uuid</code> | — | No |
| <code>edition</code> | <code>text</code> | — | No |
| <code>page</code> | <code>integer</code> | — | No |
| <code>first_aayah</code> | <code>integer[]</code> | — | No |
| <code>last_aayah</code> | <code>integer[]</code> | — | No |
| <code>start_date</code> | <code>date</code> | — | No |
| <code>scheduled_date</code> | <code>date</code> | — | No |
| <code>ref</code> | <code>text</code> | — | No |
| <code>id</code> | <code>uuid</code> | <code>gen_random_uuid()</code> | No |
| <code>edits</code> | <code>jsonb</code> | — | Yes |
| <code>question_id</code> | <code>uuid</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>accepted_draft</code> | <code>CHECK (((question_id IS NULL) OR ((question_id = id) AND (edits IS NULL))))</code> |
| <code>draft_question</code> | <code>FOREIGN KEY (user_id, question_id) REFERENCES public.prototype_quran_questions_recall__questions(user_id, id) ON DELETE CASCADE</code> |
| <code>draft_reading</code> | <code>FOREIGN KEY (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date) REFERENCES public.prototype_hifz_completions(user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date) ON DELETE CASCADE</code> |
| <code>prototype_hifz__drafts_pkey</code> | <code>PRIMARY KEY (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref)</code> |
| <code>prototype_hifz__drafts_user_id_id_key</code> | <code>UNIQUE (user_id, id)</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_hifz__drafts_pkey</code> | <code>CREATE UNIQUE INDEX prototype_hifz__drafts_pkey ON public.prototype_hifz__drafts USING btree (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref)</code> |
| <code>prototype_hifz__drafts_user_id_id_key</code> | <code>CREATE UNIQUE INDEX prototype_hifz__drafts_user_id_id_key ON public.prototype_hifz__drafts USING btree (user_id, id)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>Learners keep their own drafts</code> | <code>PERMISSIVE</code> | <code>INSERT</code> | <code>authenticated</code> | — | <code>(user_id = ( SELECT auth.uid() AS uid))</code> |
| <code>Learners read their own drafts</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | — |
| <code>Learners revise their own drafts</code> | <code>PERMISSIVE</code> | <code>UPDATE</code> | <code>authenticated</code> | <code>((user_id = ( SELECT auth.uid() AS uid)) AND (question_id IS NULL))</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> |
| <code>Only marked words can be kept</code> | <code>RESTRICTIVE</code> | <code>ALL</code> | <code>authenticated</code> | <code>true</code> | <code>(EXISTS ( SELECT 1<br>   FROM public.prototype_hifz_completions c<br>  WHERE (((c.user_id = prototype_hifz__drafts.user_id) AND (c.edition = prototype_hifz__drafts.edition) AND (c.page = prototype_hifz__drafts.page) AND (c.first_aayah = prototype_hifz__drafts.first_aayah) AND (c.last_aayah = prototype_hifz__drafts.last_aayah) AND (c.start_date = prototype_hifz__drafts.start_date) AND (c.scheduled_date = prototype_hifz__drafts.scheduled_date)) AND (c.marks @&gt; jsonb_build_array(jsonb_build_object(&#x27;ref&#x27;, prototype_hifz__drafts.ref))))))</code> |

## <code>public.prototype_hifz__repeats</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>user_id</code> | <code>uuid</code> | — | No |
| <code>edition</code> | <code>text</code> | — | No |
| <code>page</code> | <code>integer</code> | — | No |
| <code>first_aayah</code> | <code>integer[]</code> | — | No |
| <code>last_aayah</code> | <code>integer[]</code> | — | No |
| <code>start_date</code> | <code>date</code> | — | No |
| <code>scheduled_date</code> | <code>date</code> | — | Yes |
| <code>recited_date</code> | <code>date</code> | — | No |
| <code>from_aayah</code> | <code>integer[]</code> | — | No |
| <code>to_aayah</code> | <code>integer[]</code> | — | No |
| <code>recorded_at</code> | <code>timestamp with time zone</code> | <code>clock_timestamp()</code> | No |
| <code>attempt_id</code> | <code>uuid</code> | <code>gen_random_uuid()</code> | No |
| <code>marks</code> | <code>jsonb</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>assigned_portion</code> | <code>CHECK ((public.hifz_valid_aayah(from_aayah) AND public.hifz_valid_aayah(to_aayah) AND (first_aayah &lt;= from_aayah) AND (from_aayah &lt;= to_aayah) AND (to_aayah &lt;= last_aayah)))</code> |
| <code>practice_page</code> | <code>FOREIGN KEY (user_id, edition, page, first_aayah, last_aayah, start_date) REFERENCES public.prototype_hifz_pages(user_id, edition, page, first_aayah, last_aayah, start_date) ON DELETE CASCADE</code> |
| <code>prototype_hifz__repeats_marks_check</code> | <code>CHECK ((jsonb_typeof(marks) = &#x27;array&#x27;::text))</code> |
| <code>prototype_hifz__repeats_pkey</code> | <code>PRIMARY KEY (user_id, edition, page, first_aayah, last_aayah, start_date, recited_date, from_aayah, to_aayah, attempt_id)</code> |
| <code>source_reading</code> | <code>FOREIGN KEY (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date) REFERENCES public.prototype_hifz_completions(user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date) ON DELETE CASCADE</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_hifz__repeats_pkey</code> | <code>CREATE UNIQUE INDEX prototype_hifz__repeats_pkey ON public.prototype_hifz__repeats USING btree (user_id, edition, page, first_aayah, last_aayah, start_date, recited_date, from_aayah, to_aayah, attempt_id)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>Learners practise their own pages without a reading</code> | <code>PERMISSIVE</code> | <code>INSERT</code> | <code>authenticated</code> | — | <code>((user_id = ( SELECT auth.uid() AS uid)) AND (scheduled_date IS NULL))</code> |
| <code>Learners record their own repeats passages</code> | <code>PERMISSIVE</code> | <code>INSERT</code> | <code>authenticated</code> | — | <code>((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1<br>   FROM public.prototype_hifz_completions c<br>  WHERE (((c.user_id = prototype_hifz__repeats.user_id) AND (c.edition = prototype_hifz__repeats.edition) AND (c.page = prototype_hifz__repeats.page) AND (c.first_aayah = prototype_hifz__repeats.first_aayah) AND (c.last_aayah = prototype_hifz__repeats.last_aayah) AND (c.start_date = prototype_hifz__repeats.start_date) AND (c.scheduled_date = prototype_hifz__repeats.scheduled_date)) AND (prototype_hifz__repeats.recited_date &gt;= c.completed_date)))))</code> |
| <code>Learners see their own repeats passages</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | — |
| <code>Learners undo their own repeats passages</code> | <code>PERMISSIVE</code> | <code>DELETE</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | — |

## <code>public.prototype_hifz__research</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>user_id</code> | <code>uuid</code> | <code>auth.uid()</code> | No |
| <code>edition</code> | <code>text</code> | — | No |
| <code>page</code> | <code>integer</code> | — | No |
| <code>first_aayah</code> | <code>integer[]</code> | — | No |
| <code>last_aayah</code> | <code>integer[]</code> | — | No |
| <code>start_date</code> | <code>date</code> | — | No |
| <code>scheduled_date</code> | <code>date</code> | — | No |
| <code>ref</code> | <code>text</code> | — | No |
| <code>word</code> | <code>text</code> | — | No |
| <code>job</code> | <code>uuid</code> | <code>gen_random_uuid()</code> | No |
| <code>deadline</code> | <code>timestamp with time zone</code> | <code>(now() + &#x27;02:00:00&#x27;::interval)</code> | No |
| <code>suggestion</code> | <code>jsonb</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>prototype_hifz__research_pkey</code> | <code>PRIMARY KEY (job)</code> |
| <code>prototype_hifz__research_ref_check</code> | <code>CHECK ((ref ~ &#x27;^[0-9]{1,3}:[0-9]{1,3}:[0-9]{1,3}$&#x27;::text))</code> |
| <code>prototype_hifz__research_user_id_edition_page_first_aayah__fkey</code> | <code>FOREIGN KEY (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date) REFERENCES public.prototype_hifz_completions(user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date) ON DELETE CASCADE</code> |
| <code>prototype_hifz__research_user_id_edition_page_first_aayah_l_key</code> | <code>UNIQUE (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref)</code> |
| <code>prototype_hifz__research_user_id_fkey</code> | <code>FOREIGN KEY (user_id) REFERENCES public.prototype_hifz__workers(user_id) ON DELETE CASCADE</code> |
| <code>prototype_hifz__research_word_check</code> | <code>CHECK ((((length(word) &gt;= 1) AND (length(word) &lt;= 100)) AND (word ~ &#x27;^[؀-ۿࢠ-ࣿ]+$&#x27;::text)))</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_hifz__research_pkey</code> | <code>CREATE UNIQUE INDEX prototype_hifz__research_pkey ON public.prototype_hifz__research USING btree (job)</code> |
| <code>prototype_hifz__research_user_id_edition_page_first_aayah_l_key</code> | <code>CREATE UNIQUE INDEX prototype_hifz__research_user_id_edition_page_first_aayah_l_key ON public.prototype_hifz__research USING btree (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>Cancel own research</code> | <code>PERMISSIVE</code> | <code>DELETE</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | — |
| <code>Read own research</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | — |
| <code>Request only untouched marked words</code> | <code>PERMISSIVE</code> | <code>INSERT</code> | <code>authenticated</code> | — | <code>((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT<br>   FROM public.prototype_hifz__workers<br>  WHERE (prototype_hifz__workers.user_id = ( SELECT auth.uid() AS uid)))) AND (EXISTS ( SELECT 1<br>   FROM (public.prototype_hifz_completions c<br>     LEFT JOIN public.prototype_hifz__drafts d USING (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date))<br>  WHERE (((c.user_id = prototype_hifz__research.user_id) AND (c.edition = prototype_hifz__research.edition) AND (c.page = prototype_hifz__research.page) AND (c.first_aayah = prototype_hifz__research.first_aayah) AND (c.last_aayah = prototype_hifz__research.last_aayah) AND (c.start_date = prototype_hifz__research.start_date) AND (c.scheduled_date = prototype_hifz__research.scheduled_date)) AND (c.marks @&gt; jsonb_build_array(jsonb_build_object(&#x27;ref&#x27;, prototype_hifz__research.ref))))<br>  GROUP BY c.user_id<br> HAVING (NOT bool_or(COALESCE((d.ref = prototype_hifz__research.ref), false))))))</code> |

## <code>public.prototype_hifz__salah</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>user_id</code> | <code>uuid</code> | — | No |
| <code>edition</code> | <code>text</code> | — | No |
| <code>page</code> | <code>integer</code> | — | No |
| <code>first_aayah</code> | <code>integer[]</code> | — | No |
| <code>last_aayah</code> | <code>integer[]</code> | — | No |
| <code>start_date</code> | <code>date</code> | — | No |
| <code>scheduled_date</code> | <code>date</code> | — | No |
| <code>recited_date</code> | <code>date</code> | — | No |
| <code>from_aayah</code> | <code>integer[]</code> | — | No |
| <code>to_aayah</code> | <code>integer[]</code> | — | No |
| <code>recorded_at</code> | <code>timestamp with time zone</code> | <code>clock_timestamp()</code> | No |

### Constraints

| Name | Definition |
| --- | --- |
| <code>assigned_portion</code> | <code>CHECK ((public.hifz_valid_aayah(from_aayah) AND public.hifz_valid_aayah(to_aayah) AND (first_aayah &lt;= from_aayah) AND (from_aayah &lt;= to_aayah) AND (to_aayah &lt;= last_aayah)))</code> |
| <code>prototype_hifz__salah_pkey</code> | <code>PRIMARY KEY (user_id, edition, page, first_aayah, last_aayah, start_date, recited_date, from_aayah, to_aayah)</code> |
| <code>source_reading</code> | <code>FOREIGN KEY (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date) REFERENCES public.prototype_hifz_completions(user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date) ON DELETE CASCADE</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_hifz__salah_pkey</code> | <code>CREATE UNIQUE INDEX prototype_hifz__salah_pkey ON public.prototype_hifz__salah USING btree (user_id, edition, page, first_aayah, last_aayah, start_date, recited_date, from_aayah, to_aayah)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>Learners record their own salah passages</code> | <code>PERMISSIVE</code> | <code>INSERT</code> | <code>authenticated</code> | — | <code>((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1<br>   FROM public.prototype_hifz_completions c<br>  WHERE (((c.user_id = prototype_hifz__salah.user_id) AND (c.edition = prototype_hifz__salah.edition) AND (c.page = prototype_hifz__salah.page) AND (c.first_aayah = prototype_hifz__salah.first_aayah) AND (c.last_aayah = prototype_hifz__salah.last_aayah) AND (c.start_date = prototype_hifz__salah.start_date) AND (c.scheduled_date = prototype_hifz__salah.scheduled_date)) AND (prototype_hifz__salah.recited_date &gt;= c.completed_date)))))</code> |
| <code>Learners see their own salah passages</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | — |
| <code>Learners undo their own salah passages</code> | <code>PERMISSIVE</code> | <code>DELETE</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | — |

## <code>public.prototype_hifz__workers</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>user_id</code> | <code>uuid</code> | — | No |
| <code>expires</code> | <code>timestamp with time zone</code> | — | No |

### Constraints

| Name | Definition |
| --- | --- |
| <code>prototype_hifz__workers_pkey</code> | <code>PRIMARY KEY (user_id)</code> |
| <code>prototype_hifz__workers_user_id_fkey</code> | <code>FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_hifz__workers_pkey</code> | <code>CREATE UNIQUE INDEX prototype_hifz__workers_pkey ON public.prototype_hifz__workers USING btree (user_id)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>Check own connection</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>authenticated</code> | <code>((user_id = ( SELECT auth.uid() AS uid)) AND (expires &gt; now()))</code> | — |

## <code>public.prototype_hifz_completions</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>user_id</code> | <code>uuid</code> | — | No |
| <code>edition</code> | <code>text</code> | — | No |
| <code>page</code> | <code>integer</code> | — | No |
| <code>first_aayah</code> | <code>integer[]</code> | — | No |
| <code>last_aayah</code> | <code>integer[]</code> | — | No |
| <code>start_date</code> | <code>date</code> | — | No |
| <code>scheduled_date</code> | <code>date</code> | — | No |
| <code>completed_date</code> | <code>date</code> | — | No |
| <code>mistakes</code> | <code>integer</code> | — | Yes |
| <code>marks</code> | <code>jsonb</code> | <code>&#x27;[]&#x27;::jsonb</code> | No |
| <code>repetitions</code> | <code>integer</code> | <code>0</code> | No |
| <code>recorded_at</code> | <code>timestamp with time zone</code> | <code>clock_timestamp()</code> | Yes |
| <code>image_added_at</code> | <code>timestamp with time zone</code> | — | Yes |
| <code>recited_at</code> | <code>timestamp with time zone</code> | — | Yes |
| <code>recited_timezone</code> | <code>text</code> | — | Yes |
| <code>recited_period</code> | <code>text</code> | — | Yes |
| <code>time_source</code> | <code>text</code> | — | Yes |
| <code>full_page</code> | <code>boolean</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>completion_order</code> | <code>CHECK ((completed_date &gt;= scheduled_date))</code> |
| <code>enrolled_passage</code> | <code>FOREIGN KEY (user_id, edition, page, first_aayah, last_aayah, start_date) REFERENCES public.prototype_hifz_pages(user_id, edition, page, first_aayah, last_aayah, start_date) ON DELETE CASCADE</code> |
| <code>nonnegative_mistakes</code> | <code>CHECK ((mistakes &gt;= 0))</code> |
| <code>prototype_hifz_completions_marks_check</code> | <code>CHECK ((jsonb_typeof(marks) = &#x27;array&#x27;::text))</code> |
| <code>prototype_hifz_completions_pkey</code> | <code>PRIMARY KEY (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date)</code> |
| <code>prototype_hifz_completions_repetitions_check</code> | <code>CHECK (((repetitions &gt;= 0) AND (repetitions &lt;= 3)))</code> |
| <code>recital_time</code> | <code>CHECK (<br>CASE<br>    WHEN (time_source IS NULL) THEN ((recited_at IS NULL) AND (recited_period IS NULL) AND (recited_timezone IS NULL))<br>    WHEN (time_source = &#x27;approximate&#x27;::text) THEN ((recited_at IS NULL) AND (recited_period IS NOT NULL) AND (recited_period = ANY (ARRAY[&#x27;Morning&#x27;::text, &#x27;Afternoon&#x27;::text, &#x27;Evening&#x27;::text, &#x27;Night&#x27;::text])) AND (recited_timezone IS NOT NULL))<br>    WHEN (time_source = ANY (ARRAY[&#x27;manual&#x27;::text, &#x27;just_now&#x27;::text])) THEN ((recited_at IS NOT NULL) AND (recited_period IS NULL) AND (recited_timezone IS NOT NULL) AND (((recited_at AT TIME ZONE recited_timezone))::date = completed_date))<br>    ELSE false<br>END)</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_hifz_completions_pkey</code> | <code>CREATE UNIQUE INDEX prototype_hifz_completions_pkey ON public.prototype_hifz_completions USING btree (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>Learners complete their recitations</code> | <code>PERMISSIVE</code> | <code>INSERT</code> | <code>authenticated</code> | — | <code>(user_id = ( SELECT auth.uid() AS uid))</code> |
| <code>Learners correct their own readings</code> | <code>PERMISSIVE</code> | <code>UPDATE</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> |
| <code>Learners read their completions</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | — |

## <code>public.prototype_hifz_pages</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>user_id</code> | <code>uuid</code> | — | No |
| <code>edition</code> | <code>text</code> | — | No |
| <code>page</code> | <code>integer</code> | — | No |
| <code>first_aayah</code> | <code>integer[]</code> | — | No |
| <code>last_aayah</code> | <code>integer[]</code> | — | No |
| <code>start_date</code> | <code>date</code> | — | No |

### Constraints

| Name | Definition |
| --- | --- |
| <code>known_edition</code> | <code>CHECK ((edition = ANY (ARRAY[&#x27;qul-1421h&#x27;::text, &#x27;qul-1405h&#x27;::text, &#x27;foundation-1441h&#x27;::text])))</code> |
| <code>ordered_passage</code> | <code>CHECK ((first_aayah &lt;= last_aayah))</code> |
| <code>prototype_hifz_pages_pkey</code> | <code>PRIMARY KEY (user_id, edition, page, first_aayah, last_aayah, start_date)</code> |
| <code>prototype_hifz_pages_user_id_fkey</code> | <code>FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE</code> |
| <code>valid_page</code> | <code>CHECK (((page &gt;= 1) AND (page &lt;= 604)))</code> |
| <code>valid_passage</code> | <code>CHECK ((public.hifz_valid_aayah(first_aayah) AND public.hifz_valid_aayah(last_aayah)))</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_hifz_pages_pkey</code> | <code>CREATE UNIQUE INDEX prototype_hifz_pages_pkey ON public.prototype_hifz_pages USING btree (user_id, edition, page, first_aayah, last_aayah, start_date)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>Learners read their pages</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | — |
| <code>Learners start their pages</code> | <code>PERMISSIVE</code> | <code>INSERT</code> | <code>authenticated</code> | — | <code>(user_id = ( SELECT auth.uid() AS uid))</code> |

## <code>public.prototype_quran_questions_recall__questions</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>user_id</code> | <code>uuid</code> | — | No |
| <code>id</code> | <code>uuid</code> | — | No |
| <code>question</code> | <code>text</code> | — | No |
| <code>answer</code> | <code>text</code> | — | Yes |
| <code>edition</code> | <code>text</code> | — | Yes |
| <code>page</code> | <code>integer</code> | — | Yes |
| <code>surah</code> | <code>integer</code> | — | Yes |
| <code>aayah</code> | <code>integer</code> | — | Yes |
| <code>word</code> | <code>text</code> | — | Yes |
| <code>image_data</code> | <code>text</code> | — | Yes |
| <code>image_description</code> | <code>text</code> | — | Yes |
| <code>created_at</code> | <code>timestamp with time zone</code> | <code>clock_timestamp()</code> | No |
| <code>display_title</code> | <code>text</code> | — | Yes |
| <code>favourite</code> | <code>boolean</code> | <code>false</code> | No |
| <code>personal_note</code> | <code>text</code> | — | Yes |
| <code>topics</code> | <code>text[]</code> | <code>&#x27;{}&#x27;::text[]</code> | No |
| <code>passages</code> | <code>jsonb</code> | <code>&#x27;[]&#x27;::jsonb</code> | No |
| <code>parent_id</code> | <code>uuid</code> | — | Yes |
| <code>archived_answers</code> | <code>jsonb</code> | <code>&#x27;[]&#x27;::jsonb</code> | No |
| <code>answer_support</code> | <code>jsonb</code> | — | Yes |
| <code>answer_revision</code> | <code>uuid</code> | <code>gen_random_uuid()</code> | No |
| <code>capture_details</code> | <code>jsonb</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>prototype_study_questions_answer_check</code> | <code>CHECK ((char_length(answer) &lt;= 16000))</code> |
| <code>prototype_study_questions_display_title_check</code> | <code>CHECK (((char_length(btrim(display_title)) &gt;= 1) AND (char_length(btrim(display_title)) &lt;= 280)))</code> |
| <code>prototype_study_questions_personal_note_check</code> | <code>CHECK ((char_length(personal_note) &lt;= 16000))</code> |
| <code>prototype_study_questions_pkey</code> | <code>PRIMARY KEY (user_id, id)</code> |
| <code>prototype_study_questions_question_check</code> | <code>CHECK (((char_length(btrim(question)) &gt;= 1) AND (char_length(btrim(question)) &lt;= 280)))</code> |
| <code>prototype_study_questions_topics_check</code> | <code>CHECK (((COALESCE(array_ndims(topics), 1) = 1) AND (cardinality(topics) &lt;= 10) AND (array_position(topics, NULL::text) IS NULL) AND (array_position(topics, &#x27;&#x27;::text) IS NULL) AND (topics = ((topics)::character varying(80)[])::text[])))</code> |
| <code>prototype_study_questions_user_id_fkey</code> | <code>FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE</code> |
| <code>study_question_answer_support</code> | <code>CHECK (((answer_support IS NULL) OR extensions.jsonb_matches_schema(&#x27;<br>      {<br>        &quot;type&quot;: &quot;object&quot;,<br>        &quot;required&quot;: [&quot;quotation&quot;, &quot;memory_cue&quot;, &quot;sources&quot;],<br>        &quot;properties&quot;: {<br>          &quot;quotation&quot;: { &quot;type&quot;: &quot;string&quot;, &quot;maxLength&quot;: 16000 },<br>          &quot;memory_cue&quot;: { &quot;type&quot;: &quot;string&quot;, &quot;maxLength&quot;: 16000 },<br>          &quot;sources&quot;: {<br>            &quot;type&quot;: &quot;array&quot;,<br>            &quot;items&quot;: {<br>              &quot;type&quot;: &quot;object&quot;,<br>              &quot;required&quot;: [&quot;id&quot;, &quot;kind&quot;],<br>              &quot;properties&quot;: {<br>                &quot;id&quot;: { &quot;type&quot;: &quot;string&quot;, &quot;format&quot;: &quot;uuid&quot; },<br>                &quot;checked&quot;: { &quot;type&quot;: &quot;boolean&quot; },<br>                &quot;book&quot;: { &quot;type&quot;: &quot;string&quot;, &quot;minLength&quot;: 1, &quot;maxLength&quot;: 280 },<br>                &quot;author&quot;: { &quot;type&quot;: &quot;string&quot;, &quot;minLength&quot;: 1, &quot;maxLength&quot;: 280 },<br>                &quot;locator&quot;: { &quot;type&quot;: &quot;string&quot;, &quot;minLength&quot;: 1, &quot;maxLength&quot;: 280 },<br>                &quot;url&quot;: {<br>                  &quot;type&quot;: &quot;string&quot;,<br>                  &quot;maxLength&quot;: 2048,<br>                  &quot;format&quot;: &quot;uri&quot;,<br>                  &quot;pattern&quot;: &quot;^https?://[^\\s/@?#\\\\]+([/?#]&#124;$)&quot;<br>                }<br>              },<br>              &quot;oneOf&quot;: [<br>                { &quot;properties&quot;: { &quot;kind&quot;: { &quot;const&quot;: &quot;book&quot; } }, &quot;required&quot;: [&quot;book&quot;, &quot;author&quot;, &quot;locator&quot;] },<br>                { &quot;properties&quot;: { &quot;kind&quot;: { &quot;const&quot;: &quot;web&quot; } }, &quot;required&quot;: [&quot;url&quot;] }<br>              ]<br>            }<br>          }<br>        }<br>      }<br>      &#x27;::json, answer_support)))</code> |
| <code>study_question_capture_details</code> | <code>CHECK (((capture_details IS NULL) OR extensions.jsonb_matches_schema(&#x27;{<br>        &quot;type&quot;: &quot;object&quot;,<br>        &quot;required&quot;: [&quot;summary&quot;, &quot;qaf_works&quot;],<br>        &quot;properties&quot;: {<br>          &quot;summary&quot;: { &quot;type&quot;: &quot;string&quot;, &quot;maxLength&quot;: 16000 },<br>          &quot;qaf_works&quot;: {<br>            &quot;type&quot;: &quot;array&quot;,<br>            &quot;items&quot;: { &quot;type&quot;: &quot;string&quot;, &quot;minLength&quot;: 1, &quot;maxLength&quot;: 280 }<br>          }<br>        }<br>      }&#x27;::json, capture_details)))</code> |
| <code>study_question_image</code> | <code>CHECK ((((image_data IS NULL) AND (image_description IS NULL)) OR ((image_data IS NOT NULL) AND (image_description IS NOT NULL) AND ((char_length(btrim(image_description)) &gt;= 1) AND (char_length(btrim(image_description)) &lt;= 280)) AND (char_length(image_data) &lt;= 349554) AND (image_data ~ &#x27;^data:image/(png&#124;jpeg&#124;webp);base64,[A-Za-z0-9+/]+={0,2}$&#x27;::text))))</code> |
| <code>study_question_location</code> | <code>CHECK (((num_nonnulls(edition, page, surah, aayah, word) = 0) OR ((num_nonnulls(edition, page, surah, aayah) = 4) AND (edition = ANY (ARRAY[&#x27;qul-1421h&#x27;::text, &#x27;qul-1405h&#x27;::text, &#x27;foundation-1441h&#x27;::text])) AND ((page &gt;= 1) AND (page &lt;= 604)) AND ((surah &gt;= 1) AND (surah &lt;= 114)) AND ((aayah &gt;= 1) AND (aayah &lt;= 286)) AND ((word IS NULL) OR (word ~ ((((&#x27;^&#x27;::text &#124;&#124; surah) &#124;&#124; &#x27;:&#x27;::text) &#124;&#124; aayah) &#124;&#124; &#x27;:[1-9][0-9]*$&#x27;::text))))))</code> |
| <code>study_question_parent</code> | <code>FOREIGN KEY (user_id, parent_id) REFERENCES public.prototype_quran_questions_recall__questions(user_id, id) ON DELETE SET NULL (parent_id)</code> |
| <code>study_question_passage_locations</code> | <code>CHECK ((NOT jsonb_path_exists(passages, &#x27;$[*]?(exists (@.&quot;location&quot;) &amp;&amp; (((((((((@.&quot;location&quot;.type() != &quot;object&quot; &#124;&#124; !(exists (@.&quot;location&quot;.&quot;edition&quot;))) &#124;&#124; !(exists (@.&quot;location&quot;.&quot;page&quot;))) &#124;&#124; @.&quot;location&quot;.&quot;edition&quot;.type() != &quot;string&quot;) &#124;&#124; (@.&quot;location&quot;.&quot;edition&quot; != &quot;qul-1421h&quot; &amp;&amp; @.&quot;location&quot;.&quot;edition&quot; != &quot;qul-1405h&quot;) &amp;&amp; @.&quot;location&quot;.&quot;edition&quot; != &quot;foundation-1441h&quot;) &#124;&#124; @.&quot;location&quot;.&quot;page&quot;.type() != &quot;number&quot;) &#124;&#124; @.&quot;location&quot;.&quot;page&quot; % 1 != 0) &#124;&#124; @.&quot;location&quot;.&quot;page&quot; &lt; 1) &#124;&#124; @.&quot;location&quot;.&quot;page&quot; &gt; 604) &#124;&#124; exists (@.&quot;location&quot;.&quot;occurrence&quot;) &amp;&amp; ((((@.&quot;location&quot;.&quot;occurrence&quot;.type() != &quot;number&quot; &#124;&#124; @.&quot;location&quot;.&quot;occurrence&quot; % 1 != 0) &#124;&#124; @.&quot;location&quot;.&quot;occurrence&quot; &lt; 1) &#124;&#124; @.&quot;location&quot;.&quot;occurrence&quot; &gt; 9007199254740991) &#124;&#124; @.&quot;start&quot; != @.&quot;end&quot;)))&#x27;::jsonpath, &#x27;{}&#x27;::jsonb, true)))</code> |
| <code>study_question_passages</code> | <code>CHECK (((jsonb_typeof(passages) = &#x27;array&#x27;::text) AND (NOT jsonb_path_exists(passages, &#x27;strict $[*]?((((((((((((((@.type() != &quot;object&quot; &#124;&#124; !(exists (@.&quot;surah&quot;))) &#124;&#124; !(exists (@.&quot;start&quot;))) &#124;&#124; !(exists (@.&quot;end&quot;))) &#124;&#124; @.&quot;surah&quot;.type() != &quot;number&quot;) &#124;&#124; @.&quot;start&quot;.type() != &quot;number&quot;) &#124;&#124; @.&quot;end&quot;.type() != &quot;number&quot;) &#124;&#124; @.&quot;surah&quot; % 1 != 0) &#124;&#124; @.&quot;start&quot; % 1 != 0) &#124;&#124; @.&quot;end&quot; % 1 != 0) &#124;&#124; @.&quot;surah&quot; &lt; 1) &#124;&#124; @.&quot;surah&quot; &gt; 114) &#124;&#124; @.&quot;start&quot; &lt; 1) &#124;&#124; @.&quot;end&quot; &gt; 286) &#124;&#124; @.&quot;start&quot; &gt; @.&quot;end&quot;)&#x27;::jsonpath, &#x27;{}&#x27;::jsonb, true))))</code> |
| <code>study_question_visual_blocks</code> | <code>CHECK ((((capture_details -&gt; &#x27;blocks&#x27;::text) IS NULL) OR extensions.jsonb_matches_schema(&#x27;<br>      {<br>        &quot;$defs&quot;: {<br>          &quot;text&quot;: { &quot;type&quot;: &quot;string&quot;, &quot;minLength&quot;: 1, &quot;maxLength&quot;: 16000 },<br>          &quot;lines&quot;: { &quot;type&quot;: &quot;array&quot;, &quot;minItems&quot;: 1, &quot;items&quot;: { &quot;$ref&quot;: &quot;#/$defs/text&quot; } }<br>        },<br>        &quot;type&quot;: &quot;array&quot;,<br>        &quot;items&quot;: {<br>          &quot;type&quot;: &quot;object&quot;,<br>          &quot;required&quot;: [&quot;kind&quot;],<br>          &quot;properties&quot;: {<br>            &quot;label&quot;: { &quot;$ref&quot;: &quot;#/$defs/text&quot; },<br>            &quot;text&quot;: { &quot;$ref&quot;: &quot;#/$defs/text&quot; },<br>            &quot;steps&quot;: { &quot;$ref&quot;: &quot;#/$defs/lines&quot; },<br>            &quot;columns&quot;: { &quot;$ref&quot;: &quot;#/$defs/lines&quot; },<br>            &quot;rows&quot;: {<br>              &quot;type&quot;: &quot;array&quot;, &quot;minItems&quot;: 1,<br>              &quot;items&quot;: { &quot;type&quot;: &quot;array&quot;, &quot;items&quot;: { &quot;type&quot;: &quot;string&quot;, &quot;maxLength&quot;: 16000 } }<br>            },<br>            &quot;shape&quot;: { &quot;enum&quot;: [&quot;circle&quot;, &quot;square&quot;, &quot;triangle&quot;] },<br>            &quot;points&quot;: {<br>              &quot;type&quot;: &quot;array&quot;, &quot;minItems&quot;: 1,<br>              &quot;items&quot;: {<br>                &quot;type&quot;: &quot;object&quot;,<br>                &quot;required&quot;: [&quot;label&quot;, &quot;value&quot;],<br>                &quot;properties&quot;: { &quot;label&quot;: { &quot;$ref&quot;: &quot;#/$defs/text&quot; }, &quot;value&quot;: { &quot;type&quot;: &quot;number&quot; } }<br>              }<br>            },<br>            &quot;description&quot;: { &quot;$ref&quot;: &quot;#/$defs/text&quot; },<br>            &quot;reference&quot;: {<br>              &quot;type&quot;: &quot;string&quot;, &quot;format&quot;: &quot;uri&quot;, &quot;maxLength&quot;: 2048,<br>              &quot;pattern&quot;: &quot;^https?://[^\\s/@?#\\\\]+([/?#]&#124;$)&quot;<br>            },<br>            &quot;attachment&quot;: {<br>              &quot;type&quot;: &quot;string&quot;, &quot;maxLength&quot;: 349554,<br>              &quot;pattern&quot;: &quot;^data:image/(png&#124;jpeg&#124;webp);base64,[A-Za-z0-9+/]+={0,2}$&quot;<br>            }<br>          },<br>          &quot;oneOf&quot;: [<br>            { &quot;properties&quot;: { &quot;kind&quot;: { &quot;const&quot;: &quot;table&quot; } }, &quot;required&quot;: [&quot;label&quot;, &quot;columns&quot;, &quot;rows&quot;] },<br>            { &quot;properties&quot;: { &quot;kind&quot;: { &quot;const&quot;: &quot;diagram&quot; } }, &quot;required&quot;: [&quot;label&quot;, &quot;steps&quot;] },<br>            { &quot;properties&quot;: { &quot;kind&quot;: { &quot;const&quot;: &quot;shape&quot; } }, &quot;required&quot;: [&quot;label&quot;, &quot;shape&quot;] },<br>            { &quot;properties&quot;: { &quot;kind&quot;: { &quot;const&quot;: &quot;chart&quot; } }, &quot;required&quot;: [&quot;label&quot;, &quot;points&quot;] },<br>            { &quot;properties&quot;: { &quot;kind&quot;: { &quot;const&quot;: &quot;image&quot; } }, &quot;required&quot;: [&quot;label&quot;, &quot;description&quot;] },<br>            { &quot;properties&quot;: { &quot;kind&quot;: { &quot;const&quot;: &quot;text&quot; } }, &quot;required&quot;: [&quot;text&quot;] }<br>          ]<br>        }<br>      }<br>      &#x27;::json, (capture_details -&gt; &#x27;blocks&#x27;::text))))</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_study_questions_library</code> | <code>CREATE INDEX prototype_study_questions_library ON public.prototype_quran_questions_recall__questions USING btree (user_id, created_at DESC, id)</code> |
| <code>prototype_study_questions_parent</code> | <code>CREATE INDEX prototype_study_questions_parent ON public.prototype_quran_questions_recall__questions USING btree (user_id, parent_id) WHERE (parent_id IS NOT NULL)</code> |
| <code>prototype_study_questions_pkey</code> | <code>CREATE UNIQUE INDEX prototype_study_questions_pkey ON public.prototype_quran_questions_recall__questions USING btree (user_id, id)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>study_questions_owner_create</code> | <code>PERMISSIVE</code> | <code>INSERT</code> | <code>authenticated</code> | — | <code>(( SELECT auth.uid() AS uid) = user_id)</code> |
| <code>study_questions_owner_edit</code> | <code>PERMISSIVE</code> | <code>UPDATE</code> | <code>authenticated</code> | <code>(( SELECT auth.uid() AS uid) = user_id)</code> | <code>(( SELECT auth.uid() AS uid) = user_id)</code> |
| <code>study_questions_owner_read</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>authenticated</code> | <code>(( SELECT auth.uid() AS uid) = user_id)</code> | — |
| <code>study_questions_owner_remove</code> | <code>PERMISSIVE</code> | <code>DELETE</code> | <code>authenticated</code> | <code>(( SELECT auth.uid() AS uid) = user_id)</code> | — |

## <code>public.prototype_quran_questions_recall__word_links</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>id</code> | <code>uuid</code> | <code>gen_random_uuid()</code> | No |
| <code>user_id</code> | <code>uuid</code> | — | No |
| <code>question_id</code> | <code>uuid</code> | — | No |
| <code>occurrence</code> | <code>text</code> | — | No |

### Constraints

| Name | Definition |
| --- | --- |
| <code>prototype_study_word_links_pkey</code> | <code>PRIMARY KEY (id)</code> |
| <code>prototype_study_word_links_user_id_question_id_fkey</code> | <code>FOREIGN KEY (user_id, question_id) REFERENCES public.prototype_quran_questions_recall__questions(user_id, id) ON DELETE CASCADE</code> |
| <code>prototype_study_word_links_user_id_question_id_occurrence_key</code> | <code>UNIQUE (user_id, question_id, occurrence)</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_study_word_links_pkey</code> | <code>CREATE UNIQUE INDEX prototype_study_word_links_pkey ON public.prototype_quran_questions_recall__word_links USING btree (id)</code> |
| <code>prototype_study_word_links_user_id_question_id_occurrence_key</code> | <code>CREATE UNIQUE INDEX prototype_study_word_links_user_id_question_id_occurrence_key ON public.prototype_quran_questions_recall__word_links USING btree (user_id, question_id, occurrence)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>study_word_links_create</code> | <code>PERMISSIVE</code> | <code>INSERT</code> | <code>authenticated</code> | — | <code>((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT<br>   FROM public.prototype_quran_vocabulary__known_words known<br>  WHERE ((known.user_id = ( SELECT auth.uid() AS uid)) AND (known.occurrence = prototype_quran_questions_recall__word_links.occurrence) AND (known.removal_id IS NULL)))))</code> |
| <code>study_word_links_read</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | — |
| <code>study_word_links_remove</code> | <code>PERMISSIVE</code> | <code>DELETE</code> | <code>authenticated</code> | <code>(user_id = ( SELECT auth.uid() AS uid))</code> | — |

## <code>public.prototype_quran_vocabulary__known_words</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>user_id</code> | <code>uuid</code> | — | No |
| <code>identity_key</code> | <code>text</code> | — | No |
| <code>identity_version</code> | <code>integer</code> | — | No |
| <code>occurrence</code> | <code>text</code> | — | No |
| <code>learned_at</code> | <code>timestamp with time zone</code> | <code>clock_timestamp()</code> | No |
| <code>removal_id</code> | <code>uuid</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>prototype_quran_vocabulary__known_words_pkey</code> | <code>PRIMARY KEY (user_id, identity_key)</code> |
| <code>prototype_quran_vocabulary__known_words_user_id_fkey</code> | <code>FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_quran_vocabulary__known_words_pkey</code> | <code>CREATE UNIQUE INDEX prototype_quran_vocabulary__known_words_pkey ON public.prototype_quran_vocabulary__known_words USING btree (user_id, identity_key)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>known_words_owner_read</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>authenticated</code> | <code>((( SELECT auth.uid() AS uid) = user_id) AND (removal_id IS NULL))</code> | — |

## <code>public.prototype_workset__events</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>owner_id</code> | <code>uuid</code> | — | No |
| <code>cursor_id</code> | <code>bigint</code> | — | No |
| <code>operation</code> | <code>jsonb</code> | — | No |
| <code>operation_id</code> | <code>text</code> | <code>GENERATED ALWAYS AS ((operation -&gt;&gt; &#x27;id&#x27;::text))</code> | No |

### Constraints

| Name | Definition |
| --- | --- |
| <code>prototype_workset__events_operation_id_key</code> | <code>UNIQUE (operation_id)</code> |
| <code>prototype_workset__events_owner_id_fkey</code> | <code>FOREIGN KEY (owner_id) REFERENCES public.prototype_workset__staging(owner_id) ON DELETE CASCADE</code> |
| <code>prototype_workset__events_pkey</code> | <code>PRIMARY KEY (cursor_id)</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_workset__events_operation_id_key</code> | <code>CREATE UNIQUE INDEX prototype_workset__events_operation_id_key ON public.prototype_workset__events USING btree (operation_id)</code> |
| <code>prototype_workset__events_pkey</code> | <code>CREATE UNIQUE INDEX prototype_workset__events_pkey ON public.prototype_workset__events USING btree (cursor_id)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

No policies.

## <code>public.prototype_workset__staging</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>singleton</code> | <code>boolean</code> | <code>true</code> | No |
| <code>owner_id</code> | <code>uuid</code> | — | No |
| <code>validator_digest</code> | <code>bytea</code> | — | No |
| <code>site_digest</code> | <code>bytea</code> | — | No |

### Constraints

| Name | Definition |
| --- | --- |
| <code>prototype_workset__staging_check</code> | <code>CHECK (((octet_length(site_digest) = 32) AND (site_digest &lt;&gt; validator_digest)))</code> |
| <code>prototype_workset__staging_owner_id_fkey</code> | <code>FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE</code> |
| <code>prototype_workset__staging_owner_id_key</code> | <code>UNIQUE (owner_id)</code> |
| <code>prototype_workset__staging_pkey</code> | <code>PRIMARY KEY (singleton)</code> |
| <code>prototype_workset__staging_singleton_check</code> | <code>CHECK (singleton)</code> |
| <code>prototype_workset__staging_validator_digest_check</code> | <code>CHECK ((octet_length(validator_digest) = 32))</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_workset__staging_owner_id_key</code> | <code>CREATE UNIQUE INDEX prototype_workset__staging_owner_id_key ON public.prototype_workset__staging USING btree (owner_id)</code> |
| <code>prototype_workset__staging_pkey</code> | <code>CREATE UNIQUE INDEX prototype_workset__staging_pkey ON public.prototype_workset__staging USING btree (singleton)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

No policies.

## <code>public.prototype_workset__sync</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>singleton</code> | <code>boolean</code> | <code>true</code> | No |
| <code>key_digest</code> | <code>text</code> | — | No |
| <code>revision</code> | <code>bigint</code> | <code>0</code> | No |
| <code>settings</code> | <code>jsonb</code> | <code>&#x27;{}&#x27;::jsonb</code> | No |
| <code>updated_at</code> | <code>timestamp with time zone</code> | <code>now()</code> | No |
| <code>owner_id</code> | <code>uuid</code> | — | Yes |
| <code>seed_gzip_base64</code> | <code>text</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>prototype_workset__sync_key_digest_check</code> | <code>CHECK ((key_digest ~ &#x27;^[0-9a-f]{64}$&#x27;::text))</code> |
| <code>prototype_workset__sync_owner_id_fkey</code> | <code>FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE SET NULL</code> |
| <code>prototype_workset__sync_pkey</code> | <code>PRIMARY KEY (singleton)</code> |
| <code>prototype_workset__sync_revision_check</code> | <code>CHECK ((revision &gt;= 0))</code> |
| <code>prototype_workset__sync_settings_check</code> | <code>CHECK ((jsonb_typeof(settings) = &#x27;object&#x27;::text))</code> |
| <code>prototype_workset__sync_singleton_check</code> | <code>CHECK (singleton)</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_workset__sync_pkey</code> | <code>CREATE UNIQUE INDEX prototype_workset__sync_pkey ON public.prototype_workset__sync USING btree (singleton)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>workset_owner</code> | <code>PERMISSIVE</code> | <code>ALL</code> | <code>authenticated</code> | <code>(owner_id = ( SELECT auth.uid() AS uid))</code> | <code>(owner_id = ( SELECT auth.uid() AS uid))</code> |
| <code>workset_server</code> | <code>PERMISSIVE</code> | <code>ALL</code> | <code>anon</code> | <code>(key_digest = ( SELECT encode(sha256(convert_to(NULLIF(((NULLIF(current_setting(&#x27;request.headers&#x27;::text, true), &#x27;&#x27;::text))::jsonb -&gt;&gt; &#x27;x-workset-key&#x27;::text), &#x27;&#x27;::text), &#x27;UTF8&#x27;::name)), &#x27;hex&#x27;::text) AS encode))</code> | <code>(key_digest = ( SELECT encode(sha256(convert_to(NULLIF(((NULLIF(current_setting(&#x27;request.headers&#x27;::text, true), &#x27;&#x27;::text))::jsonb -&gt;&gt; &#x27;x-workset-key&#x27;::text), &#x27;&#x27;::text), &#x27;UTF8&#x27;::name)), &#x27;hex&#x27;::text) AS encode))</code> |

## <code>public.prototype_workset__workouts</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>id</code> | <code>text</code> | — | No |
| <code>source</code> | <code>text</code> | — | No |
| <code>record</code> | <code>jsonb</code> | — | No |
| <code>workout_date</code> | <code>text</code> | <code>GENERATED ALWAYS AS ((record -&gt;&gt; &#x27;date&#x27;::text))</code> | No |
| <code>title</code> | <code>text</code> | <code>GENERATED ALWAYS AS ((record -&gt;&gt; &#x27;title&#x27;::text))</code> | No |
| <code>purpose</code> | <code>text</code> | <code>GENERATED ALWAYS AS ((record -&gt;&gt; &#x27;purpose&#x27;::text))</code> | Yes |
| <code>gym_id</code> | <code>text</code> | <code>GENERATED ALWAYS AS (NULLIF((record -&gt;&gt; &#x27;gymId&#x27;::text), &#x27;&#x27;::text))</code> | Yes |
| <code>exercise_count</code> | <code>integer</code> | <code>GENERATED ALWAYS AS (jsonb_array_length((record -&gt; &#x27;exercises&#x27;::text)))</code> | Yes |
| <code>position</code> | <code>integer</code> | <code>0</code> | No |
| <code>updated_at</code> | <code>timestamp with time zone</code> | <code>now()</code> | No |

### Constraints

| Name | Definition |
| --- | --- |
| <code>prototype_workset__workouts_check</code> | <code>CHECK (((jsonb_typeof(record) = &#x27;object&#x27;::text) AND (record ?&amp; ARRAY[&#x27;id&#x27;::text, &#x27;source&#x27;::text, &#x27;date&#x27;::text, &#x27;title&#x27;::text, &#x27;exercises&#x27;::text]) AND ((record -&gt; &#x27;id&#x27;::text) = to_jsonb(id)) AND ((record -&gt; &#x27;source&#x27;::text) = to_jsonb(source)) AND (jsonb_typeof((record -&gt; &#x27;exercises&#x27;::text)) = &#x27;array&#x27;::text)))</code> |
| <code>prototype_workset__workouts_id_check</code> | <code>CHECK (((length(id) &gt;= 1) AND (length(id) &lt;= 256)))</code> |
| <code>prototype_workset__workouts_pkey</code> | <code>PRIMARY KEY (id)</code> |
| <code>prototype_workset__workouts_source_check</code> | <code>CHECK ((source = ANY (ARRAY[&#x27;local&#x27;::text, &#x27;imported&#x27;::text])))</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>prototype_workset__workouts_pkey</code> | <code>CREATE UNIQUE INDEX prototype_workset__workouts_pkey ON public.prototype_workset__workouts USING btree (id)</code> |
| <code>prototype_workset_workouts_by_date</code> | <code>CREATE INDEX prototype_workset_workouts_by_date ON public.prototype_workset__workouts USING btree (source, workout_date DESC)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>workset_add</code> | <code>PERMISSIVE</code> | <code>INSERT</code> | <code>anon, authenticated</code> | — | <code>((source = &#x27;local&#x27;::text) AND (EXISTS ( SELECT 1<br>   FROM public.prototype_workset__sync<br>  WHERE prototype_workset__sync.singleton)))</code> |
| <code>workset_edit</code> | <code>PERMISSIVE</code> | <code>UPDATE</code> | <code>anon, authenticated</code> | <code>((source = &#x27;local&#x27;::text) AND (EXISTS ( SELECT 1<br>   FROM public.prototype_workset__sync<br>  WHERE prototype_workset__sync.singleton)))</code> | <code>((source = &#x27;local&#x27;::text) AND (EXISTS ( SELECT 1<br>   FROM public.prototype_workset__sync<br>  WHERE prototype_workset__sync.singleton)))</code> |
| <code>workset_read</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>anon, authenticated</code> | <code>(EXISTS ( SELECT 1<br>   FROM public.prototype_workset__sync<br>  WHERE prototype_workset__sync.singleton))</code> | — |
| <code>workset_restore</code> | <code>PERMISSIVE</code> | <code>DELETE</code> | <code>anon, authenticated</code> | <code>((source = &#x27;local&#x27;::text) AND (EXISTS ( SELECT 1<br>   FROM public.prototype_workset__sync<br>  WHERE prototype_workset__sync.singleton)))</code> | — |

## <code>public.quran_mushaf_edition</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>singleton</code> | <code>boolean</code> | <code>true</code> | No |
| <code>revision</code> | <code>integer</code> | <code>0</code> | No |
| <code>checkpoint</code> | <code>text</code> | — | Yes |
| <code>unpublished</code> | <code>jsonb</code> | <code>&#x27;[]&#x27;::jsonb</code> | No |
| <code>last_synced_at</code> | <code>timestamp with time zone</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>quran_mushaf_edition_pkey</code> | <code>PRIMARY KEY (singleton)</code> |
| <code>quran_mushaf_edition_singleton_check</code> | <code>CHECK (singleton)</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>quran_mushaf_edition_pkey</code> | <code>CREATE UNIQUE INDEX quran_mushaf_edition_pkey ON public.quran_mushaf_edition USING btree (singleton)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

No policies.

## <code>public.quran_mushaf_page_one</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>singleton</code> | <code>boolean</code> | <code>true</code> | No |
| <code>revision</code> | <code>integer</code> | <code>0</code> | No |
| <code>retained</code> | <code>jsonb</code> | — | Yes |
| <code>last_synced_at</code> | <code>timestamp with time zone</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>quran_mushaf_page_one_pkey</code> | <code>PRIMARY KEY (singleton)</code> |
| <code>quran_mushaf_page_one_singleton_check</code> | <code>CHECK (singleton)</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>quran_mushaf_page_one_pkey</code> | <code>CREATE UNIQUE INDEX quran_mushaf_page_one_pkey ON public.quran_mushaf_page_one USING btree (singleton)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

No policies.

## <code>public.quran_mushaf_pages</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>number</code> | <code>integer</code> | — | No |
| <code>projection</code> | <code>jsonb</code> | — | No |

### Constraints

| Name | Definition |
| --- | --- |
| <code>quran_mushaf_pages_number_check</code> | <code>CHECK (((number &gt;= 1) AND (number &lt;= 604)))</code> |
| <code>quran_mushaf_pages_pkey</code> | <code>PRIMARY KEY (number)</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>quran_mushaf_pages_pkey</code> | <code>CREATE UNIQUE INDEX quran_mushaf_pages_pkey ON public.quran_mushaf_pages USING btree (number)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

No policies.

## <code>public.quran_reader_dictionary_flags</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>owner_id</code> | <code>uuid</code> | <code>auth.uid()</code> | No |
| <code>dictionary</code> | <code>text</code> | — | No |
| <code>position</code> | <code>text</code> | — | No |
| <code>arabic</code> | <code>text</code> | — | No |
| <code>lookups</code> | <code>jsonb</code> | — | No |
| <code>articles</code> | <code>jsonb</code> | — | No |
| <code>status</code> | <code>text</code> | — | No |
| <code>note</code> | <code>text</code> | — | No |
| <code>resolved</code> | <code>boolean</code> | <code>false</code> | No |
| <code>created_at</code> | <code>timestamp with time zone</code> | <code>now()</code> | No |

### Constraints

| Name | Definition |
| --- | --- |
| <code>quran_reader_dictionary_flags_articles_check</code> | <code>CHECK ((jsonb_typeof(articles) = &#x27;array&#x27;::text))</code> |
| <code>quran_reader_dictionary_flags_dictionary_check</code> | <code>CHECK ((dictionary = ANY (ARRAY[&#x27;hans-wehr&#x27;::text, &#x27;lane&#x27;::text, &#x27;mufradat&#x27;::text])))</code> |
| <code>quran_reader_dictionary_flags_lookups_check</code> | <code>CHECK ((jsonb_typeof(lookups) = &#x27;array&#x27;::text))</code> |
| <code>quran_reader_dictionary_flags_owner_id_fkey</code> | <code>FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE</code> |
| <code>quran_reader_dictionary_flags_pkey</code> | <code>PRIMARY KEY (owner_id, dictionary, &quot;position&quot;)</code> |
| <code>quran_reader_dictionary_flags_position_check</code> | <code>CHECK ((&quot;position&quot; ~ &#x27;^[1-9][0-9]*:[1-9][0-9]*:[1-9][0-9]*$&#x27;::text))</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>quran_reader_dictionary_flags_pkey</code> | <code>CREATE UNIQUE INDEX quran_reader_dictionary_flags_pkey ON public.quran_reader_dictionary_flags USING btree (owner_id, dictionary, &quot;position&quot;)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>Readers manage their own dictionary flags</code> | <code>PERMISSIVE</code> | <code>ALL</code> | <code>authenticated</code> | <code>(( SELECT auth.uid() AS uid) = owner_id)</code> | <code>(( SELECT auth.uid() AS uid) = owner_id)</code> |

## <code>public.quran_reader_hans_wehr</code>

Table

| Column | Type | Default or generation | Nullable |
| --- | --- | --- | --- |
| <code>owner_id</code> | <code>uuid</code> | — | No |
| <code>id</code> | <code>integer</code> | — | No |
| <code>word</code> | <code>text</code> | — | No |
| <code>definition</code> | <code>text</code> | — | No |
| <code>spelling</code> | <code>text</code> | — | No |
| <code>family</code> | <code>text</code> | — | Yes |

### Constraints

| Name | Definition |
| --- | --- |
| <code>quran_reader_hans_wehr_id_check</code> | <code>CHECK ((id &gt; 0))</code> |
| <code>quran_reader_hans_wehr_owner_id_fkey</code> | <code>FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE</code> |
| <code>quran_reader_hans_wehr_pkey</code> | <code>PRIMARY KEY (owner_id, id)</code> |

### Indexes

| Name | Definition |
| --- | --- |
| <code>quran_reader_hans_wehr_owner_id_family_idx</code> | <code>CREATE INDEX quran_reader_hans_wehr_owner_id_family_idx ON public.quran_reader_hans_wehr USING btree (owner_id, family)</code> |
| <code>quran_reader_hans_wehr_owner_id_spelling_idx</code> | <code>CREATE INDEX quran_reader_hans_wehr_owner_id_spelling_idx ON public.quran_reader_hans_wehr USING btree (owner_id, spelling)</code> |
| <code>quran_reader_hans_wehr_pkey</code> | <code>CREATE UNIQUE INDEX quran_reader_hans_wehr_pkey ON public.quran_reader_hans_wehr USING btree (owner_id, id)</code> |

### Row level security

Enabled: Yes. Forced for owner: No.

| Policy | Mode | Command | Roles | Using | With check |
| --- | --- | --- | --- | --- | --- |
| <code>read_own_dictionary</code> | <code>PERMISSIVE</code> | <code>SELECT</code> | <code>authenticated</code> | <code>(owner_id = ( SELECT auth.uid() AS uid))</code> | — |

## Grants

Direct grants to roles other than the object owner, including defaults for PUBLIC.

| Object kind | Object | Grantee | Grantor | Privilege | Grantable |
| --- | --- | --- | --- | --- | --- |
| <code>Column</code> | <code>public.design_history__decisions.answer_id</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.design_history__decisions.answer_label</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.design_history__decisions.evidence_revisions</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.design_history__decisions.id</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.design_history__decisions.question_id</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.design_history__decisions.rationale</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.design_history__decisions.record_id</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.edition</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.edition</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.edits</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.edits</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.first_aayah</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.first_aayah</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.last_aayah</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.last_aayah</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.page</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.page</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.question_id</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.ref</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.ref</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.scheduled_date</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.scheduled_date</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.start_date</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.start_date</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.user_id</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__drafts.user_id</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__research.edition</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__research.first_aayah</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__research.last_aayah</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__research.page</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__research.ref</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__research.scheduled_date</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__research.start_date</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__research.suggestion</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz__research.word</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_hifz_completions.completed_date</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz_completions.image_added_at</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz_completions.marks</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz_completions.mistakes</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz_completions.recited_at</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz_completions.recited_period</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz_completions.recited_timezone</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz_completions.repetitions</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_hifz_completions.time_source</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.aayah</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.answer</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.answer</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.answer_support</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.answer_support</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.archived_answers</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.capture_details</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.display_title</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.display_title</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.edition</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.favourite</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.favourite</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.id</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.image_data</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.image_data</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.image_description</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.image_description</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.page</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.parent_id</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.passages</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.passages</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.personal_note</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.personal_note</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.question</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.surah</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.topics</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.topics</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.user_id</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__questions.word</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__word_links.occurrence</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__word_links.question_id</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_quran_questions_recall__word_links.user_id</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.revision</code> | <code>anon</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.revision</code> | <code>anon</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.revision</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.revision</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.seed_gzip_base64</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.settings</code> | <code>anon</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.settings</code> | <code>anon</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.settings</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.settings</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.singleton</code> | <code>anon</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.singleton</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.updated_at</code> | <code>anon</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.updated_at</code> | <code>anon</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.updated_at</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__sync.updated_at</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.&quot;position&quot;</code> | <code>anon</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.&quot;position&quot;</code> | <code>anon</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.&quot;position&quot;</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.&quot;position&quot;</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.id</code> | <code>anon</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.id</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.record</code> | <code>anon</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.record</code> | <code>anon</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.record</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.record</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.source</code> | <code>anon</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.source</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.updated_at</code> | <code>anon</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.prototype_workset__workouts.updated_at</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.quran_mushaf_page_one.retained</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Column</code> | <code>public.quran_mushaf_page_one.revision</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.design_history__decisions</code> | <code>anon</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.design_history__decisions</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.design_history__decisions</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.design_history__decisions</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.design_history__decisions</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.design_history__decisions</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.design_history__decisions</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.design_history__decisions</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.design_history__decisions</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.design_history__decisions</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__sessions</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__sessions</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__sessions</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__sessions</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__sessions</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__sessions</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__sessions</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__sessions</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__sessions</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__sessions</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__sessions</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__thresholds</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__thresholds</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__thresholds</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__thresholds</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__thresholds</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__thresholds</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__thresholds</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__thresholds</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__thresholds</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__thresholds</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifdh_companion__thresholds</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__drafts</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__drafts</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__drafts</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__drafts</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__drafts</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__drafts</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__drafts</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__drafts</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__drafts</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__repeats</code> | <code>authenticated</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__repeats</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__repeats</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__repeats</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__repeats</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__repeats</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__repeats</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__repeats</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__repeats</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__repeats</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__repeats</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__research</code> | <code>authenticated</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__research</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__research</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__salah</code> | <code>authenticated</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__salah</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__salah</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__salah</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__salah</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__salah</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__salah</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__salah</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__salah</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__salah</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__salah</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__workers</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__workers</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__workers</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__workers</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__workers</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__workers</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__workers</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__workers</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz__workers</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_completions</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_completions</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_completions</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_completions</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_completions</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_completions</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_completions</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_completions</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_completions</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_completions</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_pages</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_pages</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_hifz_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>authenticated</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__questions</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__word_links</code> | <code>authenticated</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__word_links</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__word_links</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__word_links</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__word_links</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__word_links</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__word_links</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__word_links</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__word_links</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_questions_recall__word_links</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__events</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__events</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__events</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__events</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__events</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__events</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__events</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__events</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__staging</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__staging</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__staging</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__staging</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__staging</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__staging</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__staging</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__staging</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__sync</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__sync</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__sync</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__sync</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__sync</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__sync</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__sync</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__sync</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>anon</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>anon</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>authenticated</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_workset__workouts</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_edition</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_edition</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_page_one</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>authenticated</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>authenticated</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>authenticated</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.quran_reader_dictionary_flags</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.quran_reader_hans_wehr</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.quran_reader_hans_wehr</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.quran_reader_hans_wehr</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.quran_reader_hans_wehr</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.quran_reader_hans_wehr</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.quran_reader_hans_wehr</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.quran_reader_hans_wehr</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.quran_reader_hans_wehr</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.quran_reader_hans_wehr</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Routine</code> | <code>account_deletion.claim_intent(intent uuid, account uuid, session uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>account_deletion.proof(operation text, intent uuid, account uuid, session uuid, verifier text)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>account_deletion.session_active(account uuid, session uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.account_deletion_proof(operation text, intent uuid, account uuid, session uuid, verifier text)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.account_deletion_session_active(account uuid, session uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.archive_study_question_answer()</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.claim_account_deletion(intent uuid, account uuid, session uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.hifz_valid_aayah(reference integer[])</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.hifz_valid_aayah(reference integer[])</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_hifz__guard_delivery()</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_hifz__invalidate_research()</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_hifz__link_question()</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_questions_recall__append_qaf_images(turn_id uuid, images jsonb)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__add_review_word(word text)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__add_review_word(word text)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__end_review(round_id uuid)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__end_review(round_id uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__known_keys(candidates text[])</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__known_keys(candidates text[])</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__learn_word(owner_id uuid, word_key text, word_version integer, word_occurrence text)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__library_page(page_limit integer, after_key text)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__library_search(search jsonb)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__rate_review(round_id uuid, word text, rating text, hinted boolean)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__rate_review(round_id uuid, word text, rating text, hinted boolean)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__remove_word(owner_id uuid, word_key text)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__review_state()</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__review_state()</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__start_review(round_id uuid, selection text[], practice_mode text, time_zone text, retry_of uuid)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__start_review(round_id uuid, selection text[], practice_mode text, time_zone text, retry_of uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__undo_remove_word(owner_id uuid, word_key text, expected_removal_id uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_workset__read()</code> | <code>anon</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_workset__read()</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_workset__read()</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_workset__save(expected_revision bigint, payload jsonb)</code> | <code>anon</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_workset__save(expected_revision bigint, payload jsonb)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_workset__save(expected_revision bigint, payload jsonb)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_workset__stage(since bigint, request jsonb)</code> | <code>anon</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_workset__stage(since bigint, request jsonb)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_workset__stage(since bigint, request jsonb)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.quran_mushaf_publish_edition(expected_revision integer, next_checkpoint text, next_pages jsonb, next_unpublished jsonb)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.quran_mushaf_read_page(page_number integer)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.quran_reader_hans_wehr_lookup(lemma text, root text)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.quran_reader_hans_wehr_lookup(lemma text, root text)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.reconcile_account_deletion(intent uuid, account uuid, session uuid, provider_rejected boolean)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.refresh_study_question_answer_revision()</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.require_existing_study_question_parent()</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.reset_study_question_source_checks()</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.validate_study_question_answer_history()</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Schema</code> | <code>account_deletion</code> | <code>service_role</code> | <code>postgres</code> | <code>USAGE</code> | No |
| <code>Schema</code> | <code>public</code> | <code>PUBLIC</code> | <code>pg_database_owner</code> | <code>USAGE</code> | No |
| <code>Schema</code> | <code>public</code> | <code>anon</code> | <code>pg_database_owner</code> | <code>USAGE</code> | No |
| <code>Schema</code> | <code>public</code> | <code>authenticated</code> | <code>pg_database_owner</code> | <code>USAGE</code> | No |
| <code>Schema</code> | <code>public</code> | <code>postgres</code> | <code>pg_database_owner</code> | <code>USAGE</code> | No |
| <code>Schema</code> | <code>public</code> | <code>service_role</code> | <code>pg_database_owner</code> | <code>USAGE</code> | No |
