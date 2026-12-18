# HPA-1075 — Implementation plan

[Design spec](../specs/2026-12-17-hpa-1075-pr-preview-missing-fighter-design.md) · [Linear issue](https://linear.app/cwchanap/issue/HPA-1075/let-pr-previews-build-when-a-pr-adds-a-new-fighter)

**Goal:** allow Cloudflare Workers PR previews to build and run with the existing cast when a PR adds a new authored fighter whose `src/game/generated/<fighter>.json` does not exist in `main`'s R2 export yet.

**Delivery:** single PR on this branch (`jack65786656/hpa-1075-let-pr-previews-build-when-a-pr-adds-a`), documentation first and implementation/acceptance in the same PR. Do not merge the docs-only draft. No CI jobs, R2 changes, Cloudflare settings, or fighter art changes.

## 0. Baseline check

- [ ] Verify current `main` (`4ad54b72`) for `vite.config.ts`, `scripts/build.sh`, `scripts/fetch-generated.sh`, `src/game/characters.ts`, `src/viteConfig.test.ts`, `vitest.fast.config.ts`, and `src/instructions/Instructions.svelte`.
- [ ] Confirm `src/instructions/Instructions.svelte` and `src/instructions/moves.ts` iterate `ROSTER`/`GRID` (from `authored.ts`), so extra hand-written guide entries for an unexported fighter in a PR branch cannot crash the preview bundle.
- [ ] Ensure local checkout has exported assets (`bun run assets:pull` if needed, then `bun run assets`) for full validation.

## 1. Preview-only Vite stub plugin (test first)

Files: `src/build/previewGeneratedStub.ts` (new), `vite.config.ts`, `src/viteConfig.test.ts`, `vitest.fast.config.ts`.

- [ ] Add `src/build/previewGeneratedStub.ts` exporting:
  - `isWorkersPreviewBuild(env = process.env): boolean` (`Boolean(env.WORKERS_CI) && Boolean(env.WORKERS_CI_BRANCH) && env.WORKERS_CI_BRANCH !== 'main'`).
  - `previewGeneratedStubPlugin({ root, env, log } = {})` with `apply: 'build'` and `enforce: 'pre'`:
    - When `isWorkersPreviewBuild(env)` is `false`, `resolveId` returns `null`.
    - When `true`, resolve relative/direct `.json` imports from `importer`, match strictly direct children of `src/game/generated/` (`dirname(resolved) === generatedDir && resolved.endsWith('.json')`), return `null` if `existsSync(resolved)` is `true`, otherwise log the stubbed repo-relative path and return `\0preview-generated-stub:<basename>`.
    - In `load(id)`, return `'export default {};\n'` for `\0preview-generated-stub:*`.
- [ ] Register `previewGeneratedStubPlugin()` in `vite.config.ts` `plugins`.
- [ ] Add export-independent unit tests in `src/viteConfig.test.ts` (keeps `vitest.fast.config.ts` and `src/viteConfig.test.ts`'s explicit fast-list assertion in sync without adding a separate file, or add a dedicated fast test file and update both lists together):
  - `isWorkersPreviewBuild` truth table: local (unset), CI (`CI=true`, `WORKERS_CI` unset), `WORKERS_CI=1` with `WORKERS_CI_BRANCH` unset, `WORKERS_CI=1` with `WORKERS_CI_BRANCH=main`, and `WORKERS_CI=1` with `WORKERS_CI_BRANCH=feat/new-fighter`.
  - Plugin `resolveId` / `load` behavior: missing `src/game/generated/__missing__.json` stubs to `{}` and logs the filename in preview mode; existing `src/game/generated/*.json` returns `null`; missing JSON outside `src/game/generated/` (and nested `src/game/generated/demos/*.json`) returns `null`; non-preview modes always return `null`.
- [ ] Add a real Vite build integration test (using Vite's `build()` API against a temporary entry in a temp dir or temp import) verifying:
  - Build succeeds under `WORKERS_CI=1 WORKERS_CI_BRANCH=feat/new-fighter` when importing a missing `src/game/generated/__preview_missing__.json`, emits the stub log line, and bundles `{}`.
  - Build fails with an unresolved-import error under `WORKERS_CI=1 WORKERS_CI_BRANCH=main` and when `WORKERS_CI` is unset.
- [ ] Run `bun run test:fast`.

## 2. Roster filter in `src/game/characters.ts` (test first)

Files: `src/game/characters.ts`, `src/game/authored.test.ts` (or a small pure helper test).

- [ ] Export `isGeneratedStub(data: unknown): boolean` and `filterAvailableAuthored<T extends Record<string, unknown>>(entries: T): T` from `src/game/characters.ts` (or a tiny light helper module if helpful for `test:fast`).
- [ ] Build `export const AUTHORED = filterAvailableAuthored({ shuwa, toppa, delta });` so `CHARACTERS`, `twins`, `TWIN_ANIMATIONS`, `CPU_TABLES`, and `CPU_CONTROLS` automatically skip any stubbed fighter at runtime while preserving exact static `Authored` / `Who` TypeScript types.
- [ ] Add unit tests verifying:
  - Real fighter data objects pass through `filterAvailableAuthored` unchanged.
  - Empty stub `{}` entries are omitted from the returned object (and from keys).
  - Existing `authored.test.ts` assertions remain green when full exports are present.

## 3. Documentation

Files: `README.md`.

- [ ] Add one concise line in `README.md` under **Deploy to Cloudflare** (preview notes) stating that a pull request adding a new fighter previews without that fighter until it merges.

## 4. End-to-end acceptance (MCP)

All checks are automated via CLI and Playwright / Browser MCP tools (zero manual human QA steps; single desktop Chromium platform):

- [ ] **Preview vs. main/local build check (CLI):** temporarily simulate an added fighter import (matching PR #93's shape: `import __preview_test__ from './generated/__preview_test__.json'` added to `AUTHORED` in `src/game/characters.ts`, with no `__preview_test__.json` in `src/game/generated/`):
  - Run `WORKERS_CI=1 WORKERS_CI_BRANCH=feat/preview-smoke bunx vite build`: assert exit code `0` and assert build output names `src/game/generated/__preview_test__.json`.
  - Run `WORKERS_CI=1 WORKERS_CI_BRANCH=main bunx vite build`: assert non-zero exit code with unresolved import error.
  - Run `bunx vite build` (with `WORKERS_CI` unset): assert non-zero exit code with unresolved import error.
- [ ] **Simulated preview runtime & visual check (Browser MCP / Playwright on desktop Chromium):**
  - Serve the preview `dist/` built above and open it in desktop Chromium via Playwright / Browser MCP.
  - Assert zero `pageerror` and zero console errors.
  - Navigate from title to character select, open the pause Menu fighter list, visit the move guide, and play an active practice match with an existing cast fighter (e.g., Ryuko or SHUWA).
  - Capture and inspect screenshots of the select screen and active match (no Linear mockup exists on HPA-1075) confirming the existing cast renders cleanly with no broken tiles or runtime errors.
- [ ] **Clean up & full regression suite (CLI):**
  - Revert the temporary `__preview_test__` simulation edit.
  - Run `bun run test:fast`, `bun run validate` (`assets`, `format:check`, `lint`, `check`, `test`), and `bun run e2e` (Chromium). Assert all pass cleanly.
- [ ] Record command outputs and screenshot inspection summary in the PR description before marking ready for review.

## Acceptance checklist

- [ ] Missing `src/game/generated/*.json` resolves to `{}` and logs each stubbed file in Workers preview builds only (`WORKERS_CI` set, `WORKERS_CI_BRANCH` non-empty and not `main`).
- [ ] Present `src/game/generated/*.json` files are untouched in preview builds; production (`main`), CI, and local builds still fail on any missing generated file.
- [ ] `AUTHORED` in `src/game/characters.ts` skips stubbed fighters so select, Menu, guide, and matches stay consistent with `main`'s `authored.json`.
- [ ] Automated unit, Vite build, and simulated-preview Browser MCP checks (with screenshot verification) pass with zero console/page errors.
- [ ] `README.md` documents the preview behavior in one line; `bun run test:fast`, `bun run validate`, and `bun run e2e` pass.
- [ ] Single PR; no new CI jobs, secrets, Cloudflare settings, or non-fighter generated file stubs.
