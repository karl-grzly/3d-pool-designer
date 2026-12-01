# CRM synthetic verification runbook

Updated 2026-11-28. This is for the Sunkissed Vision CRM handoff only.

## Guardrails

- Keep the AI Studio project private and unpublished. Do not click `Publish` or `Submit request`.
- Use synthetic contacts only (`example.invalid`); never submit a real lead.
- Keep the existing payload keys and meaning unchanged: `firstName`, `lastName`, `email`, optional `phone`, optional `notes`, `consent`, `designSummary`, `selectedModel`, `idempotencyKey`.
- Keep the GHL token server-side. Do not send photos, composites, or photo URLs to GHL.
- Keep the `Pool Sales — New Lead Internal Follow-up` workflow Draft/off until routing is approved. A successful workflow test may send an internal email to its assigned contact owner; it must not message the customer.

## Current evidence

- The server handoff is documented as contact upsert by email, text-only opportunity notes, a five-minute idempotency window, and typed retryable/non-retryable results. The implementation source is in AI Studio, not this repository.
- The Pool Sales workflow's synthetic test skipped both actions for an unassigned contact. After temporarily assigning the reserved synthetic contact to Adam Moran, GHL reported the task and internal notification as successful. The task was deleted and the contact owner was restored to Unassigned.
- The contact's existing synthetic opportunity is in `Visualizer Test Leads`. Do not modify or delete that baseline opportunity during CRM verification.
- Tested the November 25 download `sunkissed-vision (1).zip` locally using Node 24, Zod 3.25.76 and a simulated HighLevel API. The test replaces every CRM request with an in-process response. The exported source may differ from the current private build.

## Local results (2026-11-27)

| Check | Result |
|---|---|
| First delivery and immediate sequential replay | One contact upsert, one opportunity create request, one text note and the same result on replay. The captured fixture requests contained no image data or URLs. |
| Five-minute expiry | The same key reached opportunity creation again after the window. Actual HighLevel duplicate settings were outside this test. |
| Concurrent replay | Failed. Two overlapping calls with the same key both issued an opportunity create request. |
| Retry after HTTP 503 and after timeout | Both failed. The initial responses were marked retryable, but a same-key replay returned the cached failure without calling the CRM again. |
| HTTP 400 validation | Returned a non-retryable error. |
| Form retry key | Code review showed Retry reopens the form and the next submission rebuilds the payload. The key generator test confirmed that unchanged email and design can receive a fresh key. |

The harness reported four passing checks and three failed expectations. The expiry and key generator checks describe observed behavior. They are not acceptance checks. Private preview behavior, HighLevel duplicate handling after an ambiguous timeout, and design preservation in the UI still need verification.

## Patch and rerun

The patch in `crm-retry-dedupe.patch` applies to the November 25 export. The quote card retains the original payload for Try again and suppresses double clicks during a send. The server shares an in-flight attempt for the same key within one process and caches successful results for the existing five-minute window. A transient failure can be retried immediately.

All eight synthetic tests passed after applying the patch to a fresh export. The suite covers submission and text-only CRM requests, sequential and concurrent replay, cache expiry, 503 and timeout recovery, a non-retryable 400, a timeout after a simulated opportunity was created, and the rendered quote card reusing its original payload on Retry.

## AI Studio verification (2026-11-28)

- Adapted the patch to the current private project. Comparing the November 28 before and after downloads (`sunkissed-vision (2).zip` and `sunkissed-vision (5).zip`) showed changes only in `src/lib/pool-crm.server.ts` and `src/components/pool/QuoteCard.tsx`. The validator schema, payload builder, and RPC wrapper were identical.
- Independently ran the local synthetic harness on the final AI Studio export. All eight checks passed, including a double click on initial submission, a changed design before retry, and a double click on Retry. All CRM requests were simulated. The private preview opened successfully.
- In the Sunkissed subaccount, Settings → Objects → Opportunities → Details showed **Allow more than one opportunity per contact in the same pipeline** unchecked. The Pool Sales workflow showed Draft/off.
- After cache expiry or across server instances, opportunity recovery relies on HighLevel returning `OPPORTUNITY_NO_DUPLICATE` for the same contact and pipeline. The test simulates that response.

## Design note recovery and Add-ons (2026-11-28)

- The final saved export `sunkissed-vision (7).zip` now checks for the exact submission marker on the opportunity before creating a design note. The code attaches a missing note on opportunity recovery, reuses a matching note, and fails closed on lookup errors or incomplete results. An ambiguous write is held for reconciliation by the current server process. Lookup and creation are separate HighLevel requests, so the synthetic tests do not establish duplicate protection across concurrent server instances or beyond the ambiguity cache.
- 16 synthetic checks passed against the saved export. Cases include a committed opportunity timeout, committed note timeout, missing note after ambiguous write, exact key matching, lookup failure, rate limiting, and unchanged retry payload. HighLevel requests were stubbed. Live Notes API behavior and the existing token's `notes.readonly` permission were not exercised.
- Corrected the Add-ons switch thumb anchor and stable accessible labels. Toggled Spa, Sun shelf, and Steps in the private preview and restored the original add-on state. Compared exports: changes limited to the Add-ons control, quote status UI, CRM server and note helper. Lead schema and payload builder unchanged. Project unpublished and Pool Sales workflow Draft/off.

To rerun, copy `src/lib/*.ts`, `src/components/pool/QuoteCard.tsx`, and `crm-verification.test.mjs` from the current export and workspace into one temporary directory. In that directory install `zod@3.25.76`, `react@19.2.3`, `react-test-renderer@19.2.3`, and `typescript@5.9.3`. Set package type to `module` and run `node --test crm-verification.test.mjs` with Node 24 or later.

## Shared note claims and permissions (2026-11-28)

- In Sunkissed → Settings → Private Integrations → GHL AI Studios → Scopes, the selected scopes were `contacts.write`, `opportunities.write`, `opportunities.readonly`, and `pipelines.readonly`. Neither `notes.readonly` nor `notes.write` was configured. No access was changed. HighLevel documents `notes.readonly` for note search and `notes.write` for its Notes create API. Live writes were not tested.
- AI Studio applied an additive Cloud Postgres migration for `public.crm_note_claims` and reported verifying the table and grants with read-only queries. The claim key hashes location, opportunity and submission key. The table stores ownership, state and creation time with RLS and service-role access only. The server must win the unique insert before posting a note. An uncertain POST stays pending without expiry. A search failure before a POST or a confirmed write rejection can release only the caller's own claim. If a process dies or the provider outcome remains permanently unknown, the pending claim requires reconciliation rather than automatic takeover.
- All 21 synthetic checks passed against the final AI Studio export, `sunkissed-vision (9).zip`. The suite applied the saved migration to temporary Postgres (PGlite), routed the Supabase client to a simulated REST layer, and stubbed HighLevel. It covered grant restrictions, two independent note writer modules racing for one claim, uncertain write recovery, storage failure and release after a pre-write search failure.
- To rerun the shared claim cases, also copy `src/integrations/supabase/client.server.ts` and `types.ts` under `integrations/supabase/` in the temporary test directory. Install `@electric-sql/pglite@0.3.16` and `@supabase/supabase-js@2.112.3` for the harness. Set `CRM_NOTE_MIGRATION` to the absolute path of the exported `*_add_durable_crm_note_claim_table.sql` file before running the command above.
- The lead builder, validator and RPC wrapper were byte-identical in the export comparison. The private preview opened and the Pool Sales workflow toggle showed Draft/off.

## Test matrix for an approved server-side test surface

Use a disposable synthetic email and a fixed payload fixture with the unchanged schema above. Keep the test in `Visualizer Test Leads`; do not change the visualizer's pipeline configuration as part of these checks.

| Case | Action | Expected result |
|---|---|---|
| First delivery | Send the fixture once with a new idempotency key. | One contact upsert and one opportunity; response contains a stable success/reference. No image data or URL appears in the CRM record. |
| Duplicate retry | Replay the exact same fixture and idempotency key within five minutes. | No second opportunity; response resolves to the original result/reference. |
| Delayed replay | Replay the same key after the documented dedupe window. | Record actual behavior. Do not assume or change the dedupe policy; escalate if it can create a duplicate unintentionally. |
| Retryable failure | In a server-side test adapter, simulate a timeout/5xx around opportunity creation, then retry the unchanged fixture with the same key. | Retry is offered; no lost design state; at most one opportunity even if the first attempt committed before timing out. |
| Non-retryable failure | In the test adapter, simulate a validation 4xx. | Clear non-retryable error; no repeated blind request and no opportunity created. |
| Privacy check | Inspect the synthetic contact and opportunity notes after success. | Only contact fields and text design summary are present; no photo, composite, or URL. |

Do not simulate failures by changing production secrets or the real API token. If AI Studio offers no isolated server-side test adapter, leave these cases blocked rather than clicking the preview's `Submit request` control.

## Workflow check before activation

- Decide the production lead owner/fallback. The current workflow skips its task and owner notification when the contact has no owner; this was observed in the first synthetic test.
- Before activation, use `Test workflow` with a synthetic contact assigned to the intended test owner. Confirm task title, next-business-day due date, and internal notification content/recipient. Expect one internal email during this test; verify the customer receives nothing.
- Keep the workflow Draft/off until the visualizer is signed off and routing from the test pipeline to Pool Sales is explicitly approved.

## Cleanup

- Delete only disposable test tasks and test opportunities created for this run; preserve the existing baseline synthetic opportunity.
- Restore any temporary synthetic contact owner assignment to Unassigned.
- Record execution log references, outcome counts, and any remaining failure mode in `.codex/project-context.md` and `.codex/continuity.md`.
