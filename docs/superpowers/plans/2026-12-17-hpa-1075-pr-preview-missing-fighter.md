# HPA-1075 — Implementation plan

[Design spec](../specs/2026-12-17-hpa-1075-pr-preview-missing-fighter-design.md) · [Linear issue](https://linear.app/cwchanap/issue/HPA-1075/let-pr-previews-build-when-a-pr-adds-a-new-fighter) · [Design review 1](https://github.com/cwchanap/scwu-web/pull/105#pullrequestreview-6404914496) · [Design review 2](https://github.com/cwchanap/scwu-web/pull/105#pullrequestreview-6406492155)

**Goal:** allow Cloudflare Workers PR previews to build and run cleanly with the existing cast when a PR adds a new authored fighter (including story-enabled fighters and guide pages) whose `src/game/generated/<key>.json` does not exist in `main`'s R2 export yet.

**Delivery:** single PR on this branch (`jack65786656/hpa-1075-let-pr-previews-build-when-a-pr-adds-a`), documentation first and implementation/acceptance in the same PR. Do not merge the docs-only draft. No Vite plugin, no new module under `src/build/`, and no CI jobs, R2 changes, Cloudflare settings, or fighter art changes.

## 0. Baseline check

- [ ] Inspect `scripts/build.sh`, `scripts/fetch-generated.sh`, `src/worker/build-config.test.ts`, `src/game/characters.ts`, `src/game/authored.ts`, `src/game/story.ts`, `src/game/br-lineups.ts`, `src/game/br-another.ts`, `src/game/br-chaos.ts`, `src/instructions/Instructions.svelte`, `src/game/authored.test.ts`, `src/game/br-another.test.ts`, `e2e/unconfigured/smoke.spec.ts`, `README.md`, and `AGENTS.md`.
- [ ] Ensure local checkout has exported assets (`bun run assets:pull` if needed, then `bun run assets`) for full validation.

## 1. Preview-only stubbing in `scripts/fetch-generated.sh` (test first)

Files: `scripts/fetch-generated.sh`, `src/worker/build-config.test.ts`.

- [ ] In `scripts/fetch-generated.sh`, right after `cp -R "$stage"/. src/game/generated`, add the non-`main` preview stubbing loop:
  - Guard with `if [ -z "$want" ]; then ... fi` so production (`WORKERS_CI_BRANCH=main`) never runs it.
  - Enable `shopt -s nullglob` and iterate `art/*/game/spec.json` (plain non-dot fighter folders; skips sandboxes with no `art/`).
  - Extract `key=${spec#art/}; key=${key%%/*}` and set `out=src/game/generated/$key.json`.
  - Skip when `[ -e "$out" ]` (present export untouched).
  - Check `node -e 'process.exit(Object.hasOwn(require("./src/game/generated/authored.json"), process.argv[1]) ? 1 : 0)' "$key" || continue` so keys already in `main`'s `authored.json` (and missing/broken `authored.json`) are never stubbed.
  - Write `{}` to `"$out"` and log `preview: main has no export of $key yet; stubbed $out` to stdout (keep stderr empty).
- [ ] In `src/worker/build-config.test.ts`:
  - Update the `tarball` helper (line 93) to include `authored.json` (with optional entries) and support adding spec folders under `art/<key>/game/spec.json` in `sandbox`.
  - Keep existing assertions (including empty `stderr` on the preview test).
  - Add three test cases:
    1. Preview build (`feature` branch) stubs a missing new spec fighter (`art/<new>/game/spec.json`, absent from `authored.json`) as `{}` in `src/game/generated/<new>.json` and logs its path to stdout with empty stderr.
    2. Production build (`main` branch) writes no stub for that missing spec fighter.
    3. Preview build leaves a missing key that IS listed in `authored.json` unstubbed (and leaves an already-exported fighter file untouched).
- [ ] Run `bunx vitest run src/worker/build-config.test.ts` and `bun run test:fast`.

## 2. Roster filter and story / B.R. guards (test first)

Files: `src/game/characters.ts`, `src/game/story.ts`, `src/game/br-another.ts`, `src/game/authored.test.ts`, `src/game/br-another.test.ts`.

- [ ] In `src/game/characters.ts`:
  - Export `isGeneratedStub(data: unknown): boolean` and `partitionAvailableAuthored<T extends Record<string, unknown>>(entries: T)` returning `{ available: T; omitted: ReadonlySet<string> }`.
  - Construct `AUTHORED` and `OMITTED_AUTHORED` from `partitionAvailableAuthored({ shuwa, toppa, delta })` before building `CHARACTERS`, `twins`, and `SUPER_GATES`. Keep static `Authored` and `Who` union types unchanged. Do not filter `AUTHORED` by `AUTHORED_SETTINGS`.
  - Update the roster comment at lines 76–79 to name the `partitionAvailableAuthored` object literal.
- [ ] In `src/game/story.ts`:
  - When validating `BR_ANOTHER_LINEUPS` and `BR_LONG_LINEUPS` at module load, filter out ONLY keys present in `OMITTED_AUTHORED` before passing the key set to `validateLineupCoverage`. Keep `validateLineupCoverage` itself strict.
- [ ] In `src/game/br-another.ts`:
  - Extract a small helper (e.g., `availablePairPool(pool, roster, omitted)`) used to build `BR_PAIR_POOL` (which both `brLongBattle` and `src/game/br-chaos.ts` read): when `omitted.size > 0`, drop any pair where either seat is unseated (`roster[seat] == null`); when `omitted.size === 0`, return `pool` unchanged.
- [ ] Add unit tests:
  - Keep existing full-export equality assertions in `src/game/authored.test.ts` strict; add focused tests for `partitionAvailableAuthored` (real exports kept, `{}` stubs omitted and recorded in `omitted`).
  - In `src/game/br-another.test.ts`, retain the unrelated-extra rejection (`zenka` throws) and add tests exercising a story-enabled omitted fighter (extra key in `BR_ANOTHER_LINEUPS`/`BR_LONG_LINEUPS` tolerated only when in `omitted`, and an unseated pair dropped from `BR_PAIR_POOL` only when `omitted` is non-empty).

## 3. Direct guide hash guard

Files: `src/instructions/Instructions.svelte`.

- [ ] In `src/instructions/Instructions.svelte`, replace the `GUIDES_DATA`-key hash check with the existing roster map `byId.has(picked)` so `/instructions.html#<omitted-key>` falls back to `'ryuko'` and never requests unexported art.
- [ ] Do not add a local unit or local e2e test for this line (in every local build `byId` and `GUIDES_DATA` have identical keys, so a local test cannot distinguish old from new); verify it on the hosted preview in Step 5.

## 4. Documentation

Files: `README.md`, `AGENTS.md`.

- [ ] Add one concise line in `README.md` under **Deploy to Cloudflare** (preview notes) stating that a pull request adding a new fighter previews on `main`'s data without that fighter until it merges.
- [ ] Update `AGENTS.md`:
  - Line 26 (`bun run build`): note that preview builds stub missing new authored fighters as `{}` so they preview with the existing cast.
  - Line 121 ("Adding an authored fighter", step 3): state that the new fighter's key goes into the object literal passed to `partitionAvailableAuthored` in `src/game/characters.ts`.

## 5. End-to-end acceptance (MCP + hosted Workers preview)

All checks are automated via CLI, Cloudflare Workers Builds, and Playwright / Browser MCP on desktop Chromium (zero manual human QA steps):

- [ ] **Local full-pipeline & build check (CLI):**
  - Run `bun run test:fast`, `bun run validate` (`assets`, `format:check`, `lint`, `check`, `test`), and `bun run e2e` (both configured and unconfigured projects).
- [ ] **Hosted Workers preview verification on a real missing-fighter commit:**
  - Create a temporary verification commit on this branch simulating a new story-enabled authored fighter absent from `main`'s R2 `generated.tar.gz`:
    - `art/__preview_test__/game/spec.json`
    - `import __preview_test__ from './generated/__preview_test__.json'` + entry in the `partitionAvailableAuthored({ ... })` literal in `src/game/characters.ts`
    - `BR_ANOTHER_LINEUPS` and `BR_LONG_LINEUPS` rows in `src/game/br-lineups.ts` + a `BR_PAIR_POOL` pair in `src/game/br-another.ts` using seats past the grid (`48` or above, since seats `42–44` are occupied on `main`; `ROSTER[seat] == null` covers `undefined`)
    - `GUIDES_DATA` / `FACES` entry in `src/instructions/moves.ts`
  - Push that commit to the PR branch so Cloudflare Workers Builds executes the real `scripts/build.sh` -> `scripts/fetch-generated.sh` -> `bunx vite build` path against `main`'s R2 export.
  - **Note:** GitHub CI on this temporary commit is expected to fail on the export (SHUWA, TOPPA, and DELTA hold all three GATE LOCK seats `42–44`); only the Cloudflare Workers preview matters.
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

- [ ] `scripts/fetch-generated.sh` stubs ONLY missing `src/game/generated/<key>.json` for `art/<key>/game/spec.json` absent from `authored.json` on non-`main` Workers builds and logs to stdout; production (`main`), CI, local builds, originals, `stages.json`, and already-listed authored fighters all fail hard when missing.
- [ ] `src/worker/build-config.test.ts` covers preview stubbing, `main` no-stub, and already-listed `authored.json` no-stub with empty stderr on preview.
- [ ] `AUTHORED` skips `{}` stubs via `partitionAvailableAuthored` and exports `OMITTED_AUTHORED`; full-export equality checks in `src/game/authored.test.ts` remain strict.
- [ ] `story.ts` and `br-another.ts` tolerate omitted story-enabled fighters and drop unseated `BR_PAIR_POOL` pairs only when `OMITTED_AUTHORED` is non-empty, while preserving strict unrelated-extra rejection in `src/game/br-another.test.ts`.
- [ ] `Instructions.svelte` gates direct hash links on `byId.has(picked)` and falls back to Ryuko on the hosted preview with zero omitted-art requests.
- [ ] Hosted Cloudflare Workers preview deployment on a temporary missing-fighter commit (with seats `>= 48` and CI export failure expected) goes green, boots and plays an existing-cast match, handles `/instructions.html#<omitted-key>` cleanly, and is recorded with screenshots before reverting the temporary commit.
- [ ] `README.md`, `AGENTS.md` (build line and step 3), and `src/game/characters.ts` comment are updated; `bun run test:fast`, `bun run validate`, and `bun run e2e` pass.
- [ ] Single PR; no Vite plugin, no new module under `src/build/`, and no new CI jobs, secrets, or Cloudflare settings.
