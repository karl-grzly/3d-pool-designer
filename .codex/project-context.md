# Imagine Pools Backyard Visualizer

## GHL location
https://app.gohighlevel.com/v2/location/wBBs75rji8J5XKWV5PRq/dashboard

## Current direction
- Build the first prototype in this GHL subaccount's AI Studio.
- Use the current AI model to create the app; paid AI image enhancement is out of scope for this milestone.
- Prototype flow: upload a backyard photo, place and adjust one clearly labeled sample pool, compare/download a concept preview, and send a synthetic test quote to an isolated GHL pipeline.
- Keep the prototype private while testing. Do not use manufacturer pool imagery or branding until approved assets and usage permission are confirmed.
- Keep photos local during editing; send no image, composite, or image URL to the CRM.

## Prototype acceptance checks
- JPEG/PNG upload up to 10 MB; desktop and mobile placement, proportional resize, rotation, reset, before/after, and download.
- Concept-only disclosure is visible.
- Synthetic quote reaches the isolated pipeline with design details and preview reference; repeated submission does not create duplicate opportunities.
- Failed CRM delivery does not lose the design. Verify test workflows cannot contact customers.
- Record platform limits, storage and CRM findings, costs, and next recommendation here as the work progresses.

## Status
- Repository contains the progress notes and a synthetic test fixture; the implementation itself is stored in the GHL AI Studio project.

## Access checkpoint (historical, 2026-11-19)
- Initial access attempt redirected to GHL sign-in; a later signed-in Chrome session successfully opened the requested subaccount and AI Studio project. Do not store credentials in this file.

## GHL prototype (2026-11-19)
- Signed-in Chrome session had access to the target Sunkissed Pools subaccount and AI Studio.
- Created a new AI Studio project named `Sunkissed Vision` (project ID: `1795031299472336158`). Project URL: https://app.gohighlevel.com/v2/location/wBBs75rji8J5XKWV5PRq/vibe/projects/1795031299472336158
- Submitted the prototype brief to AI Studio. It requests browser-local photo handling, a generic SVG pool overlay, placement controls, before/after comparison and download, a quote form, and an unpublished prototype.
- The first long generation stalled; it was cancelled and a shorter equivalent brief generated the app. Project: `Sunkissed Vision`, project ID `1795031299472336158`.
- Fixed the Concept-only disclosure bullet layout in AI Studio: marker remains decorative, and each full sentence including emphasized words is in a single flow wrapper. AI Studio confirmed the wording and styling were preserved.
- Uploaded `.codex/test-fixtures/synthetic-backyard.png` into the static preview. Verified image metadata (1536×1024), original/proposed toggle, resize, rotation, reset, and composite download. The composite download completed. The synthetic photo was used only in the local preview; it was not sent to GHL.
- The quote form remains gated until an image is loaded and consent is checked.

## GHL setup and CRM handoff (2026-11-19)
- Created the `Visualizer Test Leads` pipeline with one stage, `New Request`.
- Checked Automation > Workflows: the page showed the workflow setup empty state; no customer-facing workflows were present at that time.
- Checked Settings > External Tracking > Settings: zero domains were configured. Did not enable account-wide External Tracking.
- The original `pool-tracking.ts` helper used GHL's account-wide External Tracking event endpoint. Replaced that path in AI Studio with a server-side handoff scaffold using the Contacts/Opportunities API.
- AI Studio reports these changes: new `src/lib/pool-crm.server.ts` (server only, contact upsert by email, text-only opportunity notes, 5-minute deduplication key, typed success/retryable/non-retryable outcomes), `src/lib/pool-crm.functions.ts` (validated server-function wrapper), a client-safe `pool-tracking.ts`, and QuoteCard success/retry UI with retry button. No image or image URL is sent.
- CRM configuration: On 2026-11-25, the user added the `GHL_API_TOKEN` secret in AI Studio; its value is intentionally not recorded here. The user supplied the HighLevel pipelines API response, confirming pipeline `Visualizer Test Leads` ID `eiYDSQuimtpQ6iVBlOhc`, stage `New Request` ID `9e9e05b7-9c07-4213-b517-7bf786435284`, and location ID `wBBs75rji8J5XKWV5PRq`. AI Studio's Secrets panel was verified to list all four expected keys. The stage secret initially contained placeholder text and was replaced with the real stage ID. Keep the token server-side; do not record its value here.
- CRM handoff debugging: the initial opportunity request had an invalid body (HTTP 400); after correcting it, another request returned HTTP 404 because the opportunity-create URL omitted its required trailing slash. AI Studio corrected the endpoint to `/opportunities/` and reported a clean build/dev server. The successful retry used synthetic contact `Codex CRM Integration Test` and reserved email `codex-pool-test-20261125@example.invalid`; it returned reference `bpv-1h428sf-oc6qig`.
- Verified in the GHL UI that the `Visualizer Test Leads` pipeline's `New Request` stage contains exactly 1 opportunity, titled `Pool Visualizer — Codex CRM Integration Test`. The matching synthetic contact was also present. The submitted backyard photo was not sent to GHL.
- Updated privacy copy in the AI Studio prototype to clarify that photos/composites stay local, while consented quote submissions send only contact details and a text-only design summary to Sunkissed Pools. The latest private preview was visibly checked. AI Studio reports a clean build. Project remains private/unpublished; External Tracking was not enabled.

## Visualizer editor polish

- Added Rectangle, Kidney, and Freeform to the private AI Studio editor. Rectangle is the default. Switching shapes keeps the position, width, and rotation. Reset restores the default placement for the current shape.
- Added pointer and keyboard placement and a full-width Before/After wipe. The editor and download share the selected shape geometry. The photo and image processing stay in the browser.
- Verified in the hosted preview with a 1536 × 1024 landscape PNG on desktop and a 682 × 1024 portrait JPEG using Chrome's iPhone 16 Pro Max emulation. Shape switching kept the changed width and rotation. Reset kept Freeform selected. Arrow keys moved the desktop pool. Touch dragging moved the pool, and switching from 440 × 956 to 956 × 440 preserved its new position. The touch and keyboard comparison slider moved independently from the pool.
- A corrupt PNG produced a message asking for a different JPEG or PNG. The file picker disabled the unsupported text fixture.
- Exported and inspected landscape and portrait PNGs at their original resolutions. Both contained the full proposed pool with the comparison set to Before. Fixed a missing export disclaimer and reopened a fresh portrait PNG from preview v4. It showed the full Kidney pool rotated 15° and a horizontal `CONCEPT ONLY · NOT TO SCALE` label, without editor controls.
- Verified preview: https://preview-1795031299472336158.vibepreview.app/?_v=4

## Perspective and blending

- Added Perspective and Shadow controls in the private AI Studio visualizer. The shared pool renderer draws opaque water, highlights and ripples, warm coping, a darker inner edge, and a configurable contact shadow. The PNG retains its concept disclaimer.
- In Chrome, checked keyboard settings at angle 0 and 100 and shadow 0, then checked angle 60 and shadow 30. Changing shape preserved placement and appearance. Reset restored angle 28 and shadow 34 while keeping the selected shape. Downloading while the wipe showed Before still exported the full proposed design.
- The initial export revealed a broad shadow and insufficient taper. Corrected both by projecting the outline per point and using the same outline for the coping, water, and shadow. Opened a fresh full-size PNG at angle 60 and shadow 30 and verified a visibly narrower far edge, a shadow close to the pool, and the concept watermark. The pool stayed at the matched image coordinates. The quote design summary displays both settings.
- Verified realism preview: https://preview-1795031299472336158.vibepreview.app/?_v=12

## Current next steps

1. Visualizer: Claude completes the remaining Phase 6a photo matrix and Phase 7.8 work in the private preview; keep the project unpublished.
2. CRM: the retry and overlapping submission patch passed eight synthetic checks against the current AI Studio export on November 28. HighLevel's same-pipeline duplicate opportunity setting was confirmed off. Choose a default owner or fallback before activating the Pool Sales workflow and changing routing. See `.codex/crm-verification.md`.

## CRM baseline review (2026-11-26)

- Working on the CRM separately while Claude fixes the visualizer; do not submit AI Studio changes concurrently.
- Verified Opportunities > Pipelines lists exactly one pipeline, `Visualizer Test Leads`, with one stage. Its opportunity board still shows exactly one open opportunity in `New Request`: `Pool Visualizer — Codex CRM Integration Test` ($0).
- Automation > Workflows shows the initial workflow setup/template screen; no existing follow-up workflow was listed.
- This was a read-only baseline review. No quote was submitted, no workflow was created or activated, and no customer communication was sent. Duplicate/retry behavior remains unverified.

## Sales pipeline setup (2026-11-26)

- User approved starting with the proposed sales pipeline. Created `Pool Sales`, ID `7cL7KO3tpz8x2as5uvdm`, separately from `Visualizer Test Leads`.
- Reopened its saved settings and verified five stages in order: `New lead`, `Contacted`, `Site visit`, `Quote sent`, `Decision`.
- GHL stage-probability defaults were retained (20%, 40%, 60%, 80%, 80%); these are not calibrated conversion estimates.
- No leads were moved, no workflows activated, and no customer messages sent. The visualizer still targets the isolated test pipeline; AI Studio was not edited.
- Pipeline settings: https://app.gohighlevel.com/v2/location/wBBs75rji8J5XKWV5PRq/opportunities/pipeline/7cL7KO3tpz8x2as5uvdm?tab=stages

## CRM follow-up workflow (2026-11-27)

- Created and saved the draft workflow `Pool Sales — New Lead Internal Follow-up` (workflow ID `01462a43-4d49-49df-bb4c-7f4d612e9e84`). Trigger: `Opportunity Created`, filtered to the `Pool Sales` pipeline. The workflow remains Draft/off; it is not active while the visualizer is still pointed at the test pipeline.
- Actions: add a task titled `Follow up on new pool inquiry`, assigned to the contact owner, due at 9:00 AM on the next business day (skip weekends), with instructions to review the opportunity notes; email an internal notification to the contact owner with contact and opportunity details. No customer email, SMS, or WhatsApp action is configured.
- Synthetic validation: the first run skipped the task and notification because the test contact had no owner. For the second run, temporarily assigned the reserved synthetic contact `Codex CRM Integration Test` (`codex-pool-test-20261125@example.invalid`) to Adam Moran. GHL execution logs reported the task and internal notification as Executed/Success, then Finished. The task appeared due Nov 30, 2026 at 9:00 AM CST and was deleted afterward; the refreshed task list showed 0 tasks. GHL reported the internal notification action as successful; its recipient mailbox was not independently checked.
- Cleanup: deleted the synthetic task (refreshed task list showed 0) and restored the synthetic contact's owner from Adam Moran to its original Unassigned state.
- Owner-routing blocker: GHL skipped both actions when the contact was unassigned. Decide the default lead owner or fallback path before activating the workflow; no fallback recipient has been chosen.
- The contact owner change was only for the synthetic test. No real lead was added or moved; no customer message was sent; no photo or photo URL was sent; the CRM payload and `GHL_API_TOKEN` were not changed. Duplicate/retry behavior remains unverified. Keep the workflow Draft/off until visualizer signoff and an explicit cutover decision.

## Resize and Before/After fix (2026-11-25)

- Cause 1 (Size looked broken): `buildPoolSvg` writes fixed `width`/`height` attributes and `PoolOverlaySvg` called it at width 100, so the editor SVG always rendered at 100×62.5 CSS px at the left edge of its draggable box. Size clicks changed `transform.width` (and the PNG) but the visible editor pool never changed. It was also about half the size and left of the composite's position. `PoolOverlaySvg` also had its own aspect table instead of `shapeAspect()`.
- Cause 2 (After view mismatch): the Before/After wipe showed `compositeUrl`, a PNG re-rendered on a 180 ms debounce, so it lagged edits and stayed stale if the image element wasn't ready (the effect returned without retrying). Download reused that cached PNG.
- Fix (via AI Studio): `poolBoxSize()` in `src/lib/pool.ts`; `PoolOverlaySvg` takes the image-pixel pool box and fills it; shared `PoolLayer` (data-pool-layer="editor"/"after") positions the pool by % of the photo for both the editor and the After layer; the After layer is now the live photo + PoolLayer + concept badge (no PNG); Download builds a fresh PNG from current state on click (`renderCompositeFromSrc`); debounced composite state removed from `src/routes/index.tsx`. Size controls are now visible "Smaller" / "Larger" pill buttons (×1.15, disabled at limits) with a "Size N%" readout. A first pass double-positioned the editor pool inside the old wrapper; corrected in a follow-up.
- Verified in the private preview (Chrome, 1536×1024 synthetic PNG and a 768×1024 portrait JPEG): repeated Larger/Smaller (center unchanged), drag, rotation, Rectangle/Kidney/Freeform, perspective 0/100, shadow 0/100, reset, min/max limits, rapid real clicks followed by immediate download. At every step the editor and After pool outlines matched exactly (0 px), and the PNG's painted pool matched within 1–5 px (coping stroke), 8 px at shadow 100 (shadow offset). Downloads were captured in the page for inspection rather than saved to disk. Project left unpublished; CRM untouched; no quote submitted.

## Preview button, Turn on lawn and Flip (2026-11-25, afternoon)

- Karl's "After is misplaced" screenshot came from AI Studio's preview pane, which hadn't been reloaded since the fix. Reload the pane (↻ in the preview toolbar) after each AI Studio change.
- The always-visible Before/After section was replaced by a "Preview before & after" button that opens a dialog (comparison slider, Back to editing, Download). Verified at Size 102%, perspective ~90, shadow 100: editor vs popup 0 px.
- Added "Turn on lawn" (-90..90°, turns the outline in ground space before perspective) and a "Flip" mirror toggle. Both are in the appearance state, reset to 0/off, kept on shape switch, and listed in the quote summary. Verified: editor vs popup 0–1 px, PNG within 3–8 px (coping/shadow) across turn ±, kidney/freeform, flip, rotate, resize, drag, reset. Flip has no visible effect on Kidney because that outline is left-right symmetric.
- Reset is clickable only on its round icon, not the "Reset" text (pre-existing).

## Ground-plane perspective and Fit to lawn (2026-11-25, evening)
- Turned pools now use a true ground-plane projection (flattened outline, perspective foreshortening, sunken wall) instead of a flat rotated sticker.
- New "Fit to lawn" toggle: four draggable corner handles (far-left, far-right, near-right, near-left, stored in image pixels in appearance.corners). The pool outline is mapped onto that quad with a square-to-quad homography (src/lib/pool-homography.ts squareToQuad, src/lib/pool-fit.ts fitPoolGeometry).
- Bugs fixed during testing: corner labels were swapped; squareToQuad used a wrong formula (pool exploded off the photo); u,v normalisation included ripple lines so the pool sat inset from the handles; the toggle could not be turned off.
- In fit mode Rotate, Perspective and Turn on lawn are disabled; Shadow, Flip, body drag and Reset still work (Reset clears the corners). Handles never appear in the popup or PNG.
- Verified: editor vs popup 0-1 px; PNG overlaid on the editor lines up exactly. Quote design summary includes the corners in fit mode.
