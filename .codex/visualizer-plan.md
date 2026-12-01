# Visualizer completion plan (PRD v0.1, visualizer scope only)

Written 2026-11-25. Covers only the visualizer requirements in PRD.md. CRM/GHL delivery, admin, retention, analytics and quotas are out of scope here.
Progress and hand-off notes live in `.codex/continuity.md`. Update that file at the end of every phase.

## Standing rules (apply to every phase)
- The AI Studio project "Sunkissed Vision" (ID 1795031299472336158) stays private and unpublished. Never click Publish or Submit request.
- Do not touch CRM work, send real leads, or put any GHL/OpenAI token in browser code.
- Edits go through the AI Studio chat. Verify each change in the private preview (https://preview-1795031299472336158.vibepreview.app/), then reload the AI Studio preview pane.
- After any rendering change, re-check that the editor, the Preview popup and the downloaded PNG match.

## Audit of the live app (2026-11-25)
| PRD item | Status | Evidence |
|---|---|---|
| FR-04 drag / scale / rotate / reset (desktop) | Done | Smaller/Larger, Rotate, Turn on lawn, Flip, Fit to lawn (4-corner pin), Reset |
| FR-04 touch | Done (Phase 2) | One-finger drag, pinch to resize, twist to rotate, bigger handles on touch. Real-phone test pending |
| FR-04 transforms saved | Done (Phase 2) | Photo in IndexedDB, design in localStorage; reload restores exactly; this browser only |
| Undo (PRD 5) | Done (Phase 2) | Undo/Redo buttons and shortcuts |
| FR-05 / US-01 deterministic composite | Done | One shared renderer; editor, popup and PNG match (0-1 px, PNG overlay lines up) |
| FR-07 concept-only labels | Done | Badge on editor, popup and PNG, plus a disclaimer panel |
| FR-13 before/after + download | Done | Preview button opens the comparison; Download composite. Mobile viewing not tested |
| FR-02 upload validation | Done (Phase 1, 2026-11-25) | JPEG/PNG/WebP by magic bytes, 10 MB cap, min 640 px short side, downscale over 4096 px, EXIF orientation applied |
| Accessibility (PRD 9) | Done (Phase 3, 2026-11-25) | Exact values number inputs (incl. corners), specific screen-reader announcements, visible focus, focus returns from Preview, all controls named, high-contrast badges |
| FR-03 / US-02 real model catalog | Structure done (Phase 4); real models blocked | Data catalog with license status and published flag; generic pools only. Needs Imagine Pools asset permission and model list |
| FR-06 / US-03 AI enhancement | Blocked | Not built. Needs an OpenAI key in server-side secrets, a budget cap and a go-ahead |
| Launch fidelity test (20 photos) | Not started | Needs real assets first |

## Phases
### Phase 1 - Upload hardening (no decisions needed)
- Accept WebP as well as JPEG/PNG; check the file's magic bytes, not only the MIME type or extension.
- Reject images under 640 px on the short side, with a clear message. Downscale anything over 4096 px on the long side before editing, keeping the original aspect ratio.
- Verify EXIF orientation with a rotated phone-style JPEG. The editor, popup and PNG must all show it upright.
- Done when: fake, oversize, tiny, WebP and rotated test files behave as expected, and editor/popup/PNG still match.

### Phase 2 - Placement completeness
- Undo and Redo, covering moves, size, rotation, turn, flip, shape and corner drags; Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z.
- Keep the design in this browser (photo in IndexedDB, design in localStorage) so a reload restores it. Add a clear "Start over" action. Nothing leaves the device.
- Touch: pinch to resize and two-finger twist to rotate. Handles at least 24 px on touch screens.
- Done when: undo/redo and a reload restore the exact design, and the phone layout works at 390 px wide.

### Phase 3 - Accessibility
- Numeric inputs as an alternative to gestures: position, size, rotation and turn (and corner coordinates in Fit to lawn).
- Screen-reader labels and live announcements for changes, visible focus, and WCAG AA contrast on labels and badges.
- Done when: the whole flow can be completed with a keyboard only, and an automated a11y check shows no serious issues.

### Phase 4 - Catalog structure (prepares for real models; assets still blocked)
- Move the pool shapes into a configurable catalog (model, variant, size, finish, attribution, source URL, license status, published flag).
- Show only published entries. If a model has no approved asset, show an explicit "preview not available" state; never invent exact-model artwork.
- Done when: adding or hiding a model is a data change only, and the generic sample pools still work.
- Needs Karl: the 3-5 models and written asset permission before any real model is shown.

### Phase 5 - AI concept view (blocked)
- Server-side function with an adapter for OpenAI image edit, a per-session cap and a monthly budget guard. The composite stays the authoritative image, and the AI image is labelled "AI concept".
- Needs Karl: approval to spend, the budget figure, and an API key stored in AI Studio secrets (never in browser code).

### Phase 6 - Fidelity check (after Phase 4 assets)
- Run 20+ representative backyard photos per supported model/angle, record shape discrepancies, and block unacceptable cases.

### Phase 7 - Improvements beyond the PRD (Karl approved 2026-11-27)
Order: 7.1 occlusion brush (paint trees/fences/furniture back in front of the pool), 7.2 real-world scale from a known length (pool size in feet, fit warning), 7.3 deck/coping surround, 7.4 light matching (shadow direction, water tint, soft edge), 7.5 add-ons (spa, sun shelf, steps), 7.6 save and compare 2-3 designs, 7.7 phone camera capture + angle tip, 7.8 night view with pool lights.
- Each item: editor, popup and PNG must still match; no CRM payload changes; keep project private.
