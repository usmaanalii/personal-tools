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
  relation_3["public.prototype_quran_vocabulary__known_words"]
  relation_1 -->|"intents_account_id_fkey"| relation_2
  relation_1 -->|"intents_audit_id_fkey"| relation_0
  relation_3 -->|"prototype_quran_vocabulary__known_words_user_id_fkey"| relation_2
```

</details>

| Referencing relation | Target | Foreign key |
| --- | --- | --- |
| <code>account_deletion.intents</code> | <code>auth.users</code> | <code>intents_account_id_fkey</code> |
| <code>account_deletion.intents</code> | <code>account_deletion.audit</code> | <code>intents_audit_id_fkey</code> |
| <code>public.prototype_quran_vocabulary__known_words</code> | <code>auth.users</code> | <code>prototype_quran_vocabulary__known_words_user_id_fkey</code> |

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
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>authenticated</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>MAINTAIN</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>REFERENCES</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>TRIGGER</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>TRUNCATE</code> | No |
| <code>Relation</code> | <code>public.prototype_quran_vocabulary__known_words</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_edition</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_edition</code> | <code>service_role</code> | <code>postgres</code> | <code>UPDATE</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_page_one</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>DELETE</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>INSERT</code> | No |
| <code>Relation</code> | <code>public.quran_mushaf_pages</code> | <code>service_role</code> | <code>postgres</code> | <code>SELECT</code> | No |
| <code>Routine</code> | <code>account_deletion.claim_intent(intent uuid, account uuid, session uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>account_deletion.proof(operation text, intent uuid, account uuid, session uuid, verifier text)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>account_deletion.session_active(account uuid, session uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.account_deletion_proof(operation text, intent uuid, account uuid, session uuid, verifier text)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.account_deletion_session_active(account uuid, session uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.claim_account_deletion(intent uuid, account uuid, session uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__known_keys(candidates text[])</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__known_keys(candidates text[])</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__learn_word(owner_id uuid, word_key text, word_version integer, word_occurrence text)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__library_page(page_limit integer, after_key text)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__library_search(search jsonb)</code> | <code>authenticated</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__remove_word(owner_id uuid, word_key text)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.prototype_quran_vocabulary__undo_remove_word(owner_id uuid, word_key text, expected_removal_id uuid)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.quran_mushaf_publish_edition(expected_revision integer, next_checkpoint text, next_pages jsonb, next_unpublished jsonb)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.quran_mushaf_read_page(page_number integer)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Routine</code> | <code>public.reconcile_account_deletion(intent uuid, account uuid, session uuid, provider_rejected boolean)</code> | <code>service_role</code> | <code>postgres</code> | <code>EXECUTE</code> | No |
| <code>Schema</code> | <code>account_deletion</code> | <code>service_role</code> | <code>postgres</code> | <code>USAGE</code> | No |
| <code>Schema</code> | <code>public</code> | <code>PUBLIC</code> | <code>pg_database_owner</code> | <code>USAGE</code> | No |
| <code>Schema</code> | <code>public</code> | <code>anon</code> | <code>pg_database_owner</code> | <code>USAGE</code> | No |
| <code>Schema</code> | <code>public</code> | <code>authenticated</code> | <code>pg_database_owner</code> | <code>USAGE</code> | No |
| <code>Schema</code> | <code>public</code> | <code>postgres</code> | <code>pg_database_owner</code> | <code>USAGE</code> | No |
| <code>Schema</code> | <code>public</code> | <code>service_role</code> | <code>pg_database_owner</code> | <code>USAGE</code> | No |
