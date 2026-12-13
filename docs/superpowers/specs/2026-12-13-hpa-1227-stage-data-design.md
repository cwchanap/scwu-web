# HPA-1227 — Stage metadata and per-stage arena width

- Linear: [HPA-1227](https://linear.app/cwchanap/issue/HPA-1227/stage-size-name-and-thumbnail-come-from-the-stage-data)
- Baseline: main `3e637dbc5615815da9dea847baab42016dd9555c` (2026-12-13).
- Delivery: one draft PR, initially documentation only; implement and verify on this same branch.
- [Implementation plan](../plans/2026-12-13-hpa-1227-stage-data.md)

## Goal and boundaries

Make stage geometry and the stage picker's display data derive from the exported stage definition. All 18 recovered stages retain their current appearance, order, geometry and behaviour. This unlocks the wide Z Carrier Deck and new B.R. stages in HPA-1236; HPA-1235 owns their art. Neither is implemented here. No new art, fighter work, stage pools, opening-seat offsets, AI tuning, new screen or deployment architecture. No compatibility layer for the old generated schema: regenerate it with this change.

HPA-1227 has no blocker and blocks HPA-1236. HPA-1223 remains separate: its original 1,232-line corpse-search spec is gone from main; the current `br-chaos.spec.ts` is a 258-line pack-stall test. Its remaining scope needs revalidation rather than implementing the stale acceptance literally. HPA-1068 still waits for HPA-1067's sign art. At planning time open PRs #92 and #93 are fighter work and #94 is Codecov configuration; none implements this ticket.

## Current architecture

- `scripts/export_assets.py`: ordered `STAGES` table, `export_stage`, `main` writes `generated/stages.json`; stage records already have `name`, image indices and filenames. `scripts/export_io.py:write_json` preserves insertion order.
- `src/game/characters.ts`: exports full `STAGES` and `Stage`; `Match.story` maps one-based battle stage numbers to keys in that order. `animations.ts`, `scene.ts` and the pack exporter consume full stage records.
- `src/game/matchWorld.ts`: global canvas `STAGE_WIDTH = 1920`, fixed horizontal bounds in `inWorld`, `clampStageX` and `clampCamera`. `src/game/match.ts` has stage-wide right wall 1180 before adding the 50 inset, plus initial and tick camera clamps. `src/game/matchCheats.ts:summon` calls `clampStageX`.
- `src/menu.ts:STAGE_LABELS` duplicates names and order. `src/Menu.svelte:STAGE_THUMBNAILS` duplicates paths; the card cycles through the label keys. `App.svelte` uses the labels in the loading overlay. App dynamically loads the game scene; importing `characters.ts` at runtime from the menu would eagerly pull all fighters and stage scripts into the UI path.
- `dom_art()` scans literal PNG paths in source files. `published_files()` unions that set with packs and music. Thumbnails must stay individually published after the literal table is deleted, including Street Night's frame 4. The current R2 deployment mirrors `assets/` and publishes commit-stamped `generated.tar.gz`, not the older version-prefixed layout.

## Design

### 1. One export source, lightweight client projection

Extend each stage record with `width` (integer **source pixels**, 1280 for all current stages) and `thumbnail` (relative asset path). Keep the existing `name`. Derive the thumbnail from the lowest-index exported image (0 today, except `streetnight` 4); do not infer the stage width from a background image, because artwork/layers are not geometry. The exporter declares the recovered width once as a default on the stage export path, allowing an explicit different width in the future. Validate width is an integer at least 640 and thumbnail references an exported image; fail the export with the stage key on invalid metadata.

In the same pass, write a small generated `stage-catalog.json`, an ordered object keyed by stage key containing only `{name, width, thumbnail}`, projected from the full records rather than separately authored. For example:

```json
{
  "court": {
    "name": "Sport Court",
    "width": 1280,
    "thumbnail": "stages/court/0.png"
  }
}
```

Add a lightweight `src/game/stages.ts` that imports only this catalog and exports typed `STAGE_CATALOG`, `Stage` (derived from the catalog keys) and `STAGE_ORDER` (ordered keys). Re-export the type from characters if needed for existing imports; there must be no runtime dependency from the light module to characters. Keep full `STAGES` for simulation and render data; use a test to assert exact order, key and metadata parity with the catalog. `Match.story` uses the shared order for its one-based mapping; no indices change. Existing 18 keys retain insertion order: court, train, sakuranight, trainnight, dojin, japan, park, parknight, sakura, greek, space, boss, office, office2, brboss, gi, spacenight, streetnight. Future stages append, never insert among these.

### 2. Geometry: preserve the two coordinate systems

Store the chosen stage's source width on each Match at construction (e.g. readonly `stageWidth`); expose a derived canvas width if it makes tests clearer. Default Match still uses court. All modes and reset paths get geometry from their existing stage argument; no new constructor override or scene state. Constants such as viewport width, 50-pixel fighter margin, 50-pixel world padding, vertical bounds and scale remain fixed. In particular, `WIDTH = 960` is the canvas viewport, not arena width; `ART_SCALE = 1.5`.

| Quantity | Formula (source pixels) | Existing 1280 | Test stage 1920 |
| --- | --- | ---: | ---: |
| Camera x | clamp to 0 .. width - 640 | 0 .. 640 | 0 .. 1280 |
| Stage-end fighter walls | 50 .. width - 50 | 50 .. 1230 | 50 .. 1870 |
| Object cull x (inclusive) | -50 .. width + 50 | -50 .. 1330 | -50 .. 1970 |
| Summon seat x | clamp to 50 .. width - 50 | 50 .. 1230 | 50 .. 1870 |

Canvas positions are these values multiplied by 1.5; e.g. wide-stage right wall 2805, camera max 1920, object cull edge 2955. Camera helpers accept source-space x/y and source width; actor/object helpers accept canvas positions and convert bounds once. Keep source camera x and canvas `cameraX` distinct.

Pass width explicitly to `inWorld`, `clampCamera`, `clampStageX` and the existing `wallsOf` / `wallX` / `placeX` chain. Update every caller, including the mark-exit path, motion, camera initialization and tick update, object cleanup and summon. Remove `STAGE_WIDTH`; do not add a mutable module-level stage width. Keep the recovered per-tick camera wall context and stopped-distance calculation unchanged; the stage-end right-wall base becomes width - 100 (the existing code adds 50 afterwards). VS and story wall handlers still use camera-local 50..590 and the original stop transfer, not full-stage walls. Vertical culling/camera, screen-space conversion and follow-parent exemptions stay unchanged. Summon clamps to the full arena even in VS as today, not the visible window. Do not change spawn placement, seat offsets, stage scripts, camera-follow rules, or rendering.

### 3. Menu and publication

Use `STAGE_ORDER` for previous/next/wrap, `STAGE_CATALOG[stage].name` for menu and App loading text, and `ASSET_BASE + STAGE_CATALOG[stage].thumbnail` for card art. Remove the hand-kept tables; preserve current CSS, dimensions, alt text, labels, keyboard/gamepad interaction and order. Do not introduce a fetch to load the catalog or import full stage data into the menu.

Add thumbnails from generated stage records explicitly to `published_files()` (already loads stages for music); leave `dom_art()` as a pure source scanner so `inputs()` works on a clean checkout before generated files exist. Existing missing-file validation covers the new paths. Export writes both JSON outputs before pack/manifest generation. Extend `up_to_date()` to reject missing or inconsistent catalog/stage metadata so a missing generated output cannot be mistaken for a valid export. The exporter code fingerprint changes; the asset content version need not change if the published bytes and keys are unchanged. Generated files are ignored and shipped by existing CI/R2 bundle generation; no CI changes, new R2 keys outside the current contract, DVC pointer changes or manual upload.

## Test strategy and acceptance

- Export tests assert 18 pinned ordered keys, names and width; each thumbnail matches the lowest-index image, exists, and is in the manifest, with explicit Street Night frame 4. Catalog matches full export; source scanner still discovers literal EN digits; tests no longer expect thumbnail literals in Menu.svelte. Verify clean export and missing-catalog rebuild, plus a subsequent no-op export. No new generated files committed.
- Unit tests exercise a Match using a 1920-wide test-only stage definition (scoped override of court metadata in a test with guaranteed restoration; no real stage or production hook). Verify both camera endpoints and motion/update clamps; stage-wall left/right in a story without letterings bit 2; camera-relative wall behaviour in VS/handler case; objects survive exactly on the edge and are removed just beyond both horizontal edges, including an actual effect cleanup; summon near both ends including the new right wall. Construct a normal and wide match together to prove widths cannot leak between matches. Assert exact source/canvas values above and preserve existing vertical, parent and screen-object behaviours.
- Replace tests that derive arena limits from the global width with match/stage width (including match, Yo, Yinan and Shuwa); keep independently asserted recovered 1280-stage values and exact simulation/trace expectations, do not loosen them. Assert all original numbered story stages map to their old keys and every Match constructor path resolves the stage.
- End-to-end: run full existing Playwright suite in both configured and unconfigured projects. Extend the published-art and menu flow checks to assert every stage's actual thumbnail URL returns PNG, menu cycles in original order and wraps, and selected stage name and image update in a real browser. On the ordinary 1280-stage build use the existing Menu to change stage and enter practice and VS; exercise a real STORY/B.R. stage through normal input or existing helpers, verifying camera/controls and asset loading without errors. No test globals or injected game state for browser acceptance.
- No Linear mockup because this is a no-visual-change refactor. Use browser MCP to drive the same menu/stage-card and representative match views on baseline and implementation at the same desktop Chromium viewport, capture screenshots for Court and Street Night (special thumbnail) and compare stage-card size, position, text, image, and match framing; allow only live animation differences. Record evidence and any differences in the PR; screenshots need not be committed. Browser MCP acceptance is required in addition to automated Playwright; a single browser platform suffices. Do not substitute a human sign-off.
- `bun run test:fast`, `bun run validate`, `bun run e2e`, and build/CI pass; no regressions or relaxed test expectations. Validate against the repo's coverage policy (including the 90% project/patch targets if #94 lands). Existing CI publishes the new generated bundle on merge; preview uses exported assets and must have no missing thumbnails. No production deployment or upload is required to open this draft.
