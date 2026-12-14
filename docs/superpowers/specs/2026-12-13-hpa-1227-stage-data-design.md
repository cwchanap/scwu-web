# HPA-1227 — Stage metadata and per-stage arena width

- Linear: [HPA-1227](https://linear.app/cwchanap/issue/HPA-1227/stage-size-name-and-thumbnail-come-from-the-stage-data)
- Reviewed against main `6eac064dc31b51251309bd1c631501d633f808f4` (2026-12-13).
- Delivery: one draft PR, initially documentation only; implement and verify on this same branch.
- [Implementation plan](../plans/2026-12-13-hpa-1227-stage-data.md)

## Goal and boundaries

Make stage geometry and the stage picker's display data derive from the exported stage definition. All 18 recovered stages retain their appearance, order, geometry and behaviour. This unlocks the wide Z Carrier Deck and new B.R. stages in HPA-1236; HPA-1235 owns their art. Neither is implemented here. No new art, fighter work, stage pools, opening-seat offsets, AI tuning, new screen or deployment architecture. No compatibility layer for the old generated schema.

## Current architecture

- `scripts/export_assets.py`: ordered `STAGES` table, `export_stage`, `main` writes `generated/stages.json`; existing records contain names, images and simulation data. `write_json` preserves insertion order.
- `src/game/characters.ts`: exports full `STAGES` and `Stage`; `Match.story` maps one-based battle stage numbers to its keys. Animations, scene and pack exporter consume full stage records.
- `matchWorld.ts`: `STAGE_WIDTH = 1920` in canvas pixels (used by tests), fixed horizontal bounds in `inWorld`, `clampStageX` and `clampCamera`. `match.ts` has stage-wide right wall 1180 before adding the 50 inset; `matchCheats.ts:summon` calls `clampStageX`.
- `menu.ts:STAGE_LABELS` and `Menu.svelte:STAGE_THUMBNAILS` duplicate stage metadata; App also reads labels. The scene loads dynamically. The Vite `data` group chunks generated JSON into ~15 MiB chunks; only `authored.json` is excluded today.
- `dom_art()` scans literal PNG paths; `published_files()` adds packs and music. The R2 publisher mirrors `assets/` and publishes commit-stamped `generated.tar.gz`.

## Design

### 1. A single lightweight metadata catalog

In the existing exporter pass, keep `stages.json` unchanged as simulation/render data. Write a small generated `stage-catalog.json` beside it before pack/manifest generation: an ordered object keyed by stage with `{name, width, thumbnail}`. Reuse the exported stage's existing name and derive the explicit thumbnail path from the lowest-index exported image (0 today except Street Night's 4). The catalog is the sole runtime source of display metadata and geometry; do not duplicate width or thumbnail in the full records, or introduce a second authored name table. Keep the existing name in the full record unchanged. Width is 1280 **source pixels** for each original stage; document this as the recovered world width, not an image dimension. Example:

```json
{
  "court": {
    "name": "Sport Court",
    "width": 1280,
    "thumbnail": "stages/court/0.png"
  }
}
```

Following `authored.ts`, add a light `src/game/stages.ts` that imports only the catalog and exports `STAGE_CATALOG`, `Stage` (catalog key type) and `STAGE_ORDER` (ordered keys). Import/re-export the type from characters for its existing consumers. No runtime dependency from this module to characters. `Match.story` uses the shared order for its one-based mapping; keep the original order: court, train, sakuranight, trainnight, dojin, japan, park, parknight, sakura, greek, space, boss, office, office2, brboss, gi, spacenight, streetnight. Future stages append, never insert.

Explicitly exclude `stage-catalog.json` from the Vite `data` group in `vite.config.ts` alongside `authored.json`, using `/game\/generated\/(?!authored\.json|stage-catalog\.json).*\.json/`. Otherwise an eager Menu/App import would force a dependency on the large simulation-data chunk even with a light module. Update the comment and add a fast config test that rejects both light paths and accepts `stages.json` in the data group's predicate. Do not import full stage data in App/Menu.

There is no authored stage input in this ticket. No custom metadata validators, cross-file parity machinery or changes to `up_to_date()`. The exporter fingerprint changes and triggers a normal export; a missing catalog import fails the build. If an output was manually deleted while its stamp is still present, clear the generated `.inputs` stamp and rerun the export. HPA-1236 owns input validation for future authored stages (including an explicit cropped thumbnail when needed).

### 2. Geometry: preserve the coordinate systems

Set a public numeric `Match.stageWidth` in the constructor from `STAGE_CATALOG[stage].width`, before any setup. Runtime does not reassign it; a test can set the instance field before the first step/view to exercise a wide arena without modifying shared module data or adding a production override API. Default Match still uses court. All modes keep their existing stage argument. Viewport width, margins, vertical bounds and scale remain fixed: `WIDTH = 960` is the canvas viewport, not the arena; `ART_SCALE = 1.5`.

| Quantity                        | Formula (source pixels)   | Existing 1280 | Test stage 1920 |
| ------------------------------- | ------------------------- | ------------: | --------------: |
| Camera x                        | clamp to 0 .. width - 640 |      0 .. 640 |       0 .. 1280 |
| Stage-end fighter walls         | 50 .. width - 50          |    50 .. 1230 |      50 .. 1870 |
| World-object cull x (inclusive) | -50 .. width + 50         |   -50 .. 1330 |     -50 .. 1970 |
| Summon seat x                   | clamp to 50 .. width - 50 |    50 .. 1230 |      50 .. 1870 |

Canvas positions are these values multiplied by 1.5; wide right wall 2805, camera max 1920, object cull edge 2955. Camera helpers use source coordinates; actor/object helpers use canvas coordinates and convert bounds once. Keep source camera x and canvas `cameraX` distinct. Screen-space object culling stays on the recovered fixed -50..1330 edge: a viewport x does not widen with the arena.

Pass width explicitly to `inWorld`, `clampCamera`, `clampStageX` and `wallsOf` / `wallX` / `placeX`. Update all callers, including markExit, motion, initial and tick camera clamps, object cleanup and summon. Remove `STAGE_WIDTH`; no new module global. Keep the existing per-tick wall context and stopped-distance calculation: the stage-end right-wall base becomes width - 100 (the code adds 50 later). VS and story wall handlers still use camera-local 50..590. Vertical bounds, screen-space conversion, follow-parent exemptions, spawning, seats, camera follow and rendering stay unchanged. Summons still clamp to the full arena.

Keep comments citing recovered constants and addresses: camera 0..640 (0x40b2cc–0x40b314), story walls 50..1230 (0x40fac3), object cull -50..1330 (0x4124c9). Record in `docs/evidence.md` that width-dependent formulas reproduce these values at 1280 and are authored generalizations beyond it.

### 3. Menu, publication and build

Use `STAGE_ORDER` for previous/next/wrap (a small pure stage-step helper in `menu.ts` for unit tests), `STAGE_CATALOG[stage].name` in Menu/App, and `ASSET_BASE + STAGE_CATALOG[stage].thumbnail` for card art. Delete the hand-kept tables; preserve CSS, dimensions, labels, input and focus behaviour. No catalog fetch.

Add thumbnails from the catalog explicitly to `published_files()`, leaving music on `stages.json`; existing missing-file validation applies. Leave `dom_art()` and `inputs()` unchanged so clean checkout export needs no prior generated data. Asset content version may stay the same if published keys and bytes do; code fingerprint changes. Generated data remains ignored and included in the current archive; no CI, DVC or R2 changes.

Deployment constraint: `scripts/build.sh` and `fetch-generated.sh` use main's latest generated archive for Cloudflare PR previews. Once the implementation imports the new catalog, that preview can fail before main publishes it; do not add a fallback schema, manually upload PR data or change the pipeline. Validate the actual PR's locally exported, production-like Playwright build instead, and note this expected preview limitation in the PR. Production waits for its own commit-stamped archive after merge.

## Acceptance

- Pin the 18 original stage keys in order and their 1280 widths; exported thumbnail paths match the original first images, including Street Night frame 4, and are in the published manifest. Keep the literal EN-digit scan test; replace obsolete thumbnail-literal assertions.
- One focused wide-stage Match regression uses a Court instance with `stageWidth = 1920` before first view/step. Verify camera 0..1280, story stage walls 50..1870, actual effect culling past 1970, and summon clamp at 1870 (source units; canvas values above). Preserve camera-relative walls, existing motion/cull rules and all exact recovered test expectations. Replace global width test references with the actual instance width times scale.
- Unit-test stage stepping and wrapping. Extend `published-art.spec.ts` to fetch every catalog thumbnail and retain EN-digit checks. The fast Vite config test proves catalog and authored metadata stay out of the data group while full stage JSON remains in it.
- Run `bun run validate` and `bun run e2e` (both existing projects); run `bun run test:fast` for the export-independent Vite regression. Follow the repository's active CI/coverage requirements, without adding a separate coverage gate.
- Browser MCP E2E on the PR's exported desktop Chromium build: use normal Menu controls to step to Street Night, check the name and visible thumbnail/card layout against existing UI, and capture one screenshot as visual evidence (no Linear mockup). One platform; no dedicated baseline worktree, extra gameplay journeys or human acceptance. Record evidence in this PR, not tracked screenshots.
- All 18 stages play and look as before; adding a stage requires no menu code edits. No new art, stages, fighter work or production mutations in this PR.
