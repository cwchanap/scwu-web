# HPA-1075 — Implementation plan

[Design spec](../specs/2026-12-17-hpa-1075-pr-preview-missing-fighter-design.md) · [Linear issue](https://linear.app/cwchanap/issue/HPA-1075/let-pr-previews-build-when-a-pr-adds-a-new-fighter) · [Design review](https://github.com/cwchanap/scwu-web/pull/105#pullrequestreview-6404914496)

**Goal:** allow Cloudflare Workers PR previews to build and run cleanly with the existing cast when a PR adds a new authored fighter (including story-enabled fighters and guide pages) whose `src/game/generated/<key>.json` does not exist in `main`'s R2 export yet.

**Delivery:** single PR on this branch (`jack65786656/hpa-1075-let-pr-previews-build-when-a-pr-adds-a`), documentation first and implementation/acceptance in the same PR. Do not merge the docs-only draft. No CI jobs, R2 changes, Cloudflare settings, or fighter art changes.

## 0. Baseline check

- [ ] Inspect `vite.config.ts` (including `json` settings), `scripts/build.sh`, `scripts/fetch-generated.sh`, `src/game/characters.ts`, `src/game/authored.ts`, `src/game/story.ts`, `src/game/br-lineups.ts`, `src/game/br-another.ts`, `src/game/br-chaos.ts`, `src/instructions/Instructions.svelte`, `src/viteConfig.test.ts`, `vitest.fast.config.ts`, `src/game/authored.test.ts`, `src/game/br-another.test.ts`, and `e2e/unconfigured/smoke.spec.ts`.
- [ ] Ensure local checkout has exported assets (`bun run assets:pull` if needed, then `bun run assets`) for full validation.

## 1. Scoped preview-only Vite stub plugin (test first)

Files: `src/build/previewGeneratedStub.ts` (new), `vite.config.ts`, `src/viteConfig.test.ts`.

- [ ] Add `src/build/previewGeneratedStub.ts` exporting:
  - `isWorkersPreviewBuild(env = process.env): boolean`: `Boolean(env.WORKERS_CI) && Boolean(env.WORKERS_CI_BRANCH) && env.WORKERS_CI_BRANCH !== 'main'`.
  - `previewGeneratedStubPlugin({ root, env, log } = {})` with `apply: 'build'` and `enforce: 'pre'`:
    - Return `null` immediately when `isWorkersPreviewBuild(env)` is `false`.
    - In `resolveId(source, importer)`:
      - Require `importer` to resolve to `src/game/characters.ts` and target to resolve to a direct child `src/game/generated/<key>.json` with a plain non-dot fighter key `<key>`.
      - If `existsSync(resolved)` is `true`, return `null` (real export untouched).
      - Require `existsSync(join(root, 'art', key, 'game', 'spec.json'))` to be `true`.
      - Read `join(root, 'src/game/generated/authored.json')`; if missing, invalid JSON, or `Object.hasOwn(authored, key)` is `true`, return `null` (fail hard).
      - Otherwise log one line naming `src/game/generated/<key>.json` and return `\0preview-generated-stub:<key>.json`.
    - In `load(id)`:
      - For `\0preview-generated-stub:*`, return raw JSON `'{}'` (not JS `export default {};`) so Vite 8's `builtin:vite-json` transforms it cleanly under `vite.config.ts`'s `json` settings.
- [ ] Register `previewGeneratedStubPlugin()` in `vite.config.ts` `plugins`.
- [ ] Extend `src/viteConfig.test.ts` (keeping `vitest.fast.config.ts` export-independent and in sync) with:
  - Unit tests for `isWorkersPreviewBuild` across local, CI, `WORKERS_CI` without branch, `WORKERS_CI_BRANCH=main`, and non-`main` preview branch.
  - Real Vite `build({ write: false })` integration matrix using `vite.config.ts`'s `json` settings and consuming the default import from a temp workspace mirroring `src/game/characters.ts`, `src/game/generated/authored.json`, and `art/<key>/game/spec.json`:
    - Positive preview build: missing `src/game/generated/<new>.json` with `art/<new>/game/spec.json` and absent from `authored.json` bundles cleanly, emits the stub log line, and evaluates the default import to `{}`.
    - Present `src/game/generated/<existing>.json` in preview mode bundles its real JSON untouched without logging a stub.
    - Missing `src/game/generated/stages.json` fails to bundle even in preview mode.
    - Missing original fighter (e.g. `src/game/generated/zoma.json`, no `art/zoma/game/spec.json`) fails to bundle even in preview mode.
    - Missing already-listed authored fighter (present in `authored.json`) fails to bundle even in preview mode.
    - Missing new authored fighter fails to bundle under `WORKERS_CI=1 WORKERS_CI_BRANCH=main` and with `WORKERS_CI` unset.
- [ ] Run `bun run test:fast`.

## 2. Roster filter and story / B.R. guards (test first)

Files: `src/game/characters.ts`, `src/game/story.ts`, `src/game/br-another.ts`, `src/game/authored.test.ts`, `src/game/br-another.test.ts`.

- [ ] In `src/game/characters.ts`:
  - Export `isGeneratedStub(data: unknown): boolean` and `partitionAvailableAuthored<T extends Record<string, unknown>>(entries: T)` (returning `{ available: T; omitted: ReadonlySet<string> }`).
  - Construct `AUTHORED` and `OMITTED_AUTHORED` from `partitionAvailableAuthored({ shuwa, toppa, delta })` before building `CHARACTERS`, `twins`, and `SUPER_GATES`. Keep static `Authored` and `Who` union types unchanged.
- [ ] In `src/game/story.ts`:
  - When validating `BR_ANOTHER_LINEUPS` and `BR_LONG_LINEUPS` at module load, filter out ONLY keys present in `OMITTED_AUTHORED` before passing the key set to `validateLineupCoverage`. Keep `validateLineupCoverage` itself strict.
- [ ] In `src/game/br-another.ts`:
  - Extract a small helper (e.g. `availablePairPool(pool, roster, omitted)`) used to build `BR_PAIR_POOL` (which both `brLongBattle` and `src/game/br-chaos.ts` read): when `omitted.size > 0`, drop any pair where either seat is unseated (`roster[seat] == null`); when `omitted.size === 0`, return `pool` unchanged.
- [ ] Add unit tests:
  - Keep existing full-export equality assertions in `src/game/authored.test.ts` strict; add focused tests for `partitionAvailableAuthored` (real exports kept, `{}` stubs omitted and recorded in `omitted`).
  - In `src/game/br-another.test.ts`, retain the unrelated-extra rejection (`zenka` throws) and add tests exercising a story-enabled omitted fighter (extra key in `BR_ANOTHER_LINEUPS`/`BR_LONG_LINEUPS` tolerated only when in `omitted`, and an unseated pair dropped from `BR_PAIR_POOL` when `omitted` is non-empty).

## 3. Direct guide hash guard (test first)

Files: `src/instructions/Instructions.svelte`, `src/instructions/fighters.test.ts`.

- [ ] In `src/instructions/Instructions.svelte`, replace the `GUIDES_DATA`-key hash check (`guideIds.has(picked)`) with the existing roster map `byId.has(picked)` so `/instructions.html#<omitted-key>` falls back to `'ryuko'` and never requests unexported art.
- [ ] Add a focused test (in `src/instructions/fighters.test.ts` or alongside guide tests) verifying hash selection accepts only active roster IDs (`byId`) and falls back to `'ryuko'` for an omitted `GUIDES_DATA` key.

## 4. Documentation

Files: `README.md`.

- [ ] Add one concise line in `README.md` under **Deploy to Cloudflare** (preview notes) stating that a pull request adding a new fighter previews without that fighter until it merges.

## 5. End-to-end acceptance (MCP + hosted Workers preview)

All checks are automated via CLI, Cloudflare Workers Builds, and Playwright / Browser MCP on desktop Chromium (zero manual human QA steps):

- [ ] **Local full-pipeline & build check (CLI):**
  - Run `bun run test:fast`, `bun run validate` (`assets`, `format:check`, `lint`, `check`, `test`), and `bun run e2e` (both configured and unconfigured projects).
- [ ] **Hosted Workers preview verification on a real missing-fighter commit:**
  - Create a temporary verification commit on this branch simulating a new story-enabled authored fighter absent from `main`'s R2 `generated.tar.gz`:
    - `art/__preview_test__/game/spec.json`
    - `import __preview_test__ from './generated/__preview_test__.json'` + `AUTHORED` entry in `src/game/characters.ts`
    - `BR_ANOTHER_LINEUPS` and `BR_LONG_LINEUPS` rows + `BR_PAIR_POOL` seat pair in `src/game/br-lineups.ts` / `src/game/br-another.ts`
    - `GUIDES_DATA` / `FACES` entry in `src/instructions/moves.ts`
  - Push that commit to the PR branch so Cloudflare Workers Builds executes the real `scripts/build.sh` -> `scripts/fetch-generated.sh` -> `bunx vite build` path against `main`'s R2 export.
  - Verify the Cloudflare Workers preview deployment goes green and its build log names `src/game/generated/__preview_test__.json` as stubbed.
  - Run automated Playwright / Browser MCP checks against the deployed preview URL on desktop Chromium:
    - Assert zero `pageerror` and zero console errors on `/`.
    - Open character select, pause Menu fighter list, and play an active match with an existing cast fighter (e.g., Ryuko or SHUWA), capturing screenshots to confirm visual parity.
    - Open `/instructions.html#__preview_test__` (reusing the guide check pattern from `e2e/unconfigured/smoke.spec.ts:564–585`), assert Ryuko renders as the fallback page, assert zero failed requests or requests to `__preview_test__` art, and capture a screenshot.
  - Record the hosted preview URL, verification commit SHA, stub log excerpt, and screenshot findings in PR #105.
- [ ] **Revert temporary verification fixture and re-validate:**
  - Revert/remove the temporary `__preview_test__` verification commit from the branch (leaving only the HPA-1075 implementation, tests, and docs).
  - Verify `bun run test:fast`, `bun run validate`, and `bun run e2e` pass on the clean final commit, and confirm the clean PR preview also deploys green before marking ready.

## Acceptance checklist

- [ ] Virtual stub returns raw JSON `'{}'` and passes real Vite 8.4 `build({ write: false })` with `vite.config.ts`'s `json` settings.
- [ ] Resolver stubs ONLY missing `src/game/generated/<key>.json` imported from `src/game/characters.ts` when `WORKERS_CI` is set, `WORKERS_CI_BRANCH` is non-empty and not `main`, `art/<key>/game/spec.json` exists, and `<key>` is absent from `src/game/generated/authored.json`; missing originals, `stages.json`, already-listed authored fighters, `main` builds, and local/CI builds all fail hard.
- [ ] `AUTHORED` skips stubbed fighters and exports `OMITTED_AUTHORED`; `story.ts` and `br-another.ts` tolerate omitted story-enabled fighters while preserving strict unrelated-extra rejection; `Instructions.svelte` gates direct hash links on `byId.has(picked)` and falls back to Ryuko with zero omitted-art requests.
- [ ] Full-export equality checks in `src/game/authored.test.ts` remain strict; `src/viteConfig.test.ts` covers the real build matrix.
- [ ] Hosted Cloudflare Workers preview deployment on a simulated missing-fighter commit goes green, boots and plays an existing-cast match, handles `/instructions.html#<omitted-key>` cleanly, and is recorded with screenshots before reverting the temporary fixture commit.
- [ ] `README.md` documents the preview behavior in one line; `bun run test:fast`, `bun run validate`, and `bun run e2e` pass.
- [ ] Single PR; no new CI jobs, secrets, Cloudflare settings, or non-fighter generated file stubs.
