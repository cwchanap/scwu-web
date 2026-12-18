# HPA-1075 — Let PR previews build when a PR adds a new fighter

- **Linear:** [HPA-1075](https://linear.app/cwchanap/issue/HPA-1075/let-pr-previews-build-when-a-pr-adds-a-new-fighter)
- **Reviewed against main:** `4ad54b72ef301e9a2fb85f67b0cb84cdc48448df` (2026-12-17)
- **Design review:** [#105 review 6404914496](https://github.com/cwchanap/scwu-web/pull/105#pullrequestreview-6404914496) (all five findings folded in below)
- **Delivery:** single draft PR on this branch, documentation first, then implementation and acceptance in the same PR. Do not merge the docs-only draft.
- **Implementation plan:** [2026-12-17-hpa-1075-pr-preview-missing-fighter.md](../plans/2026-12-17-hpa-1075-pr-preview-missing-fighter.md)

## Goal and boundaries

Cloudflare Workers preview builds copy `main`'s latest `generated.tar.gz` from R2 (`scripts/build.sh` -> `scripts/fetch-generated.sh`) and never run `scripts/export_assets.py`. When a pull request adds a new authored fighter (as DELTA's PR #93 did), `src/game/characters.ts` adds `import <key> from './generated/<key>.json'` and registers `<key>` in `AUTHORED`. Because `main`'s `generated.tar.gz` lacks `<key>.json` until merge, `vite build` fails with `UNRESOLVED_IMPORT`.

Per the owner decision (14 Dec 2026, Option A), tolerate missing new authored fighter exports in Workers preview builds only:

- **In scope:** stub missing new authored fighter imports (`src/game/generated/<key>.json`) to raw `{}` during Cloudflare Workers preview builds, log each stubbed file, omit stubbed fighters from `AUTHORED` in `src/game/characters.ts`, keep story/B.R. validation and direct move-guide hash links safe for omitted fighters, add automated unit/build/E2E tests, prove a real hosted Workers preview with an omitted fighter, and add one line to `README.md`'s preview notes.
- **Out of scope (YAGNI / deferred):** showing the new fighter in previews (Options B/C — per-PR R2 exports or GitHub Actions `wrangler preview`), new non-fighter generated files, reconciling exporter schema changes on existing fighters in previews, new CI jobs/secrets/Cloudflare settings, backward-compatibility layers, or hardening for non-static/dynamic generated imports.

## Current architecture

- `scripts/build.sh`: when `WORKERS_CI` is set, calls `scripts/fetch-generated.sh` and runs `bunx vite build` (skipping `bun run assets` and `bun run check`). Everywhere else it runs `bun run assets`, `bun run check`, and `bunx vite build`.
- `scripts/fetch-generated.sh`: checks `WORKERS_CI_BRANCH = main` to wait for `WORKERS_CI_COMMIT_SHA`; any other branch takes `main`'s latest `generated.tar.gz`.
- `vite.config.ts`: Vite 8.4 (`rolldownOptions` with the `data` chunk group matching `/game\/generated\/(?!authored\.json|stage-catalog\.json).*\.json/`, plus explicit `json` settings). Tested export-independently in `src/viteConfig.test.ts` (part of `vitest.fast.config.ts`).
- `src/game/characters.ts`: statically imports every original and authored fighter JSON plus `stages.json`, builds `ORIGINALS`, `AUTHORED`, `CHARACTERS = { ...ORIGINALS, ...AUTHORED }`, `twins` (iterating `Object.keys(CHARACTERS)`), and `SUPER_GATES` (filtering `AUTHORED_SETTINGS` by `who in CHARACTERS`).
- `src/game/animations.ts` and `src/game/cpu.ts`: derive `TWIN_ANIMATIONS`, `CPU_TABLES`, and `CPU_CONTROLS` from `CHARACTERS`.
- `src/game/authored.ts`: reads `main`'s `./generated/authored.json`, which already omits any fighter added only on the PR branch. `select.ts` (`ROSTER`), `src/instructions/fighters.ts` (`GRID`, `ROSTER`, `NAMEPLATES`, `NAMES`), `Menu.svelte`, and `App.svelte` derive authored fighter UI entries from `authored.ts`.
- `src/game/story.ts`, `src/game/br-lineups.ts`, `src/game/br-another.ts`, `src/game/br-chaos.ts`: a story-enabled authored fighter (per `AGENTS.md` / HPA-1072) also adds rows to `BR_ANOTHER_LINEUPS` and `BR_LONG_LINEUPS` and a seat pair to `BR_PAIR_POOL`. At module import time (`src/game/scene.ts` -> `story.ts`), `validateLineupCoverage` throws on any extra lineup key not in `MODE_SELECT_FIGHTERS`.
- `src/instructions/Instructions.svelte`: currently validates `location.hash.slice(1)` against `Object.keys(GUIDES_DATA)` rather than the active roster (`byId`), so a direct hash link `/instructions.html#<omitted-key>` renders the branch's new `GUIDES_DATA` entry and requests unexported art.

## Design

### 1. Scoped preview-only Vite stub plugin (`src/build/previewGeneratedStub.ts`)

Keep preview detection and stubbing in one small, pure module imported by `vite.config.ts` so `vite.config.ts` stays minimal and `src/viteConfig.test.ts` can run unit and real-build tests against it.

- **`isWorkersPreviewBuild(env = process.env): boolean`**
  - Returns `true` only when `Boolean(env.WORKERS_CI)` is true, `Boolean(env.WORKERS_CI_BRANCH)` is true, and `env.WORKERS_CI_BRANCH !== 'main'`.
  - Production (`WORKERS_CI_BRANCH=main`), misconfigured builds with `WORKERS_CI` alone, GitHub Actions CI, and local builds never activate stubbing.
- **`previewGeneratedStubPlugin({ root, env, log } = {})`**
  - Uses `apply: 'build'` and `enforce: 'pre'` so it runs only during `vite build` (never `vite dev` or Vitest) and intercepts before Vite/Rolldown fails resolution.
  - When `isWorkersPreviewBuild(env)` is `false`, `resolveId` returns `null` immediately.
  - In `resolveId(source, importer)`:
    - Require `importer` to resolve to `path.resolve(root, 'src/game/characters.ts')` and `source` to resolve to a direct child `src/game/generated/<key>.json` (where `<key>` is a plain non-dot fighter key, no nested folders).
    - If the file exists on disk (`fs.existsSync(resolved)`), return `null` so Vite bundles the real export untouched.
    - **Strict new-authored-fighter scope:** stub ONLY if all three hold:
      1. The branch has a fighter spec at `art/<key>/game/spec.json` (matching `scripts/authored.py`'s `fighters()` rule).
      2. `src/game/generated/authored.json` exists on disk and parses as a JSON object.
      3. `<key>` is **not** an own property of `src/game/generated/authored.json` (`!Object.hasOwn(authored, key)`).
    - Any other missing import — an original fighter (e.g. `zoma.json`), `stages.json`, `authored.json`, `stage-catalog.json`, an already-listed authored fighter present in `authored.json`, or any non-generated JSON — returns `null` and fails the build hard.
    - When stubbing, log one clear line naming the repo-relative path (e.g. `[preview-stub] stubbing missing generated fighter: src/game/generated/<key>.json`) and return the virtual ID `\0preview-generated-stub:<key>.json`.
  - In `load(id)`:
    - If `id` starts with `\0preview-generated-stub:`, return raw JSON `'{}'` (not JS `export default {};`). In Vite 8.4, `builtin:vite-json` runs on virtual IDs ending in `.json` and expects valid JSON text; returning `'{}'` lets Vite's own JSON pipeline (with `vite.config.ts`'s `json` config) compile the default export cleanly.

### 2. Authored roster filter and omitted-key set (`src/game/characters.ts`)

Add small, pure helpers and apply the filter before `CHARACTERS` is constructed:

- **`isGeneratedStub(data: unknown): boolean`**: returns `true` when `data` is nullish, not an object, or has zero own enumerable keys (`Object.keys(data).length === 0`). Every real exported fighter JSON is a non-empty object.
- **`partitionAvailableAuthored<T extends Record<string, unknown>>(entries: T): { available: T; omitted: ReadonlySet<string> }`** (or `filterAvailableAuthored` + `OMITTED_AUTHORED`):
  - Separates real fighter exports from empty `{}` stubs.
  - `export const AUTHORED = available;` (preserving the generic type `T` so `Authored` and `Who` stay exact static union types for `tsc` / `svelte-check`).
  - `export const OMITTED_AUTHORED: ReadonlySet<string> = omitted;` (empty in every production, CI, and local build; contains only the stubbed fighter keys in a preview build).

Because `CHARACTERS = { ...ORIGINALS, ...AUTHORED }` is built from the filtered `AUTHORED`:

- `twins` in `characters.ts`, `TWIN_ANIMATIONS` in `animations.ts`, and `CPU_TABLES` / `CPU_CONTROLS` in `cpu.ts` never dereference an empty stub at module load.
- `SUPER_GATES` in `characters.ts` already gates on `who in CHARACTERS` and reads `main`'s `authored.json`.
- `select.ts`, `Menu.svelte`, `App.svelte`, and `src/instructions/fighters.ts` read `main`'s `authored.json`, so seats, Menu pickers, summon grid, and guide grid agree and never reach the omitted fighter.

### 3. Story / B.R. guards for omitted story-enabled fighters (`src/game/story.ts`, `src/game/br-another.ts`, `src/game/br-chaos.ts`)

If a PR adds a story-enabled authored fighter, the branch also adds rows to `BR_ANOTHER_LINEUPS` and `BR_LONG_LINEUPS` (`src/game/br-lineups.ts`) and potentially a seat pair to `BR_PAIR_POOL` (`src/game/br-another.ts`):

- **`src/game/story.ts`:** When calling `validateLineupCoverage` for `BR_ANOTHER_LINEUPS` and `BR_LONG_LINEUPS`, strip ONLY keys in `OMITTED_AUTHORED` from the key set passed to `validateLineupCoverage`. Leave `validateLineupCoverage` itself strict so any unrelated extra key (such as `'zenka'` in `src/game/br-another.test.ts:619–624`) still throws.
- **`src/game/br-another.ts` (consumed by `brLongBattle` and `src/game/br-chaos.ts`):** When `OMITTED_AUTHORED.size > 0`, exclude from `BR_PAIR_POOL` any seat pair where either seat is unseated in `ROSTER` (`pair.every((seat) => ROSTER[seat] !== null && ROSTER[seat] !== undefined)`). When `OMITTED_AUTHORED.size === 0`, keep `BR_PAIR_POOL` untouched so broken seat pairs still fail tests loudly.

### 4. Direct guide hash guard (`src/instructions/Instructions.svelte`)

- Replace the `GUIDES_DATA`-based hash lookup check with the existing roster map `byId.has(picked)` (derived from `ROSTER` / `authored.json`).
- Visiting `/instructions.html#<omitted-key>` in a preview build falls back to `'ryuko'` and makes zero requests for the omitted fighter's art.

### 5. Documentation (`README.md`)

Add one line under **Deploy to Cloudflare** (where Worker Previews are described) noting that a pull request adding a new fighter previews on `main`'s data without that fighter until the pull request merges.

## Acceptance

- **Unit & real-build matrix (`src/viteConfig.test.ts`):**
  - `isWorkersPreviewBuild` truth table (local, CI, `WORKERS_CI` without branch, `WORKERS_CI_BRANCH=main`, non-`main` preview branch).
  - Real Vite `build({ write: false })` matrix using `vite.config.ts`'s `json` config and consuming the default import:
    - Positive preview case (missing `src/game/generated/<key>.json` with branch `art/<key>/game/spec.json` and absent from `authored.json`) succeeds, logs the stubbed file, and resolves the default import to `{}`.
    - Present generated file in preview mode resolves untouched.
    - Missing `stages.json`, missing original fighter (e.g., `zoma.json`), missing already-listed authored fighter (present in `authored.json`), `WORKERS_CI_BRANCH=main`, and `WORKERS_CI` unset all fail to bundle.
- **Roster, story/B.R., and guide tests:**
  - `filterAvailableAuthored` / `OMITTED_AUTHORED` keeps real exports and omits `{}` stubs; full-export equality checks in `src/game/authored.test.ts` remain strict.
  - Story/B.R. tests exercise a story-enabled omitted fighter (omitted lineup keys tolerated, unavailable `BR_PAIR_POOL` pairs excluded, unrelated extra lineup keys still rejected per `src/game/br-another.test.ts`).
  - Guide test opens `/instructions.html#<omitted-key>` for a fixture fighter present in `GUIDES_DATA` but omitted from `authored.json` and asserts Ryuko renders with zero requests to omitted-fighter art (reusing `e2e/unconfigured/smoke.spec.ts` guide checks).
- **Hosted Workers preview verification:**
  - Push a temporary verification commit on this branch that adds a simulated missing authored fighter (spec + `characters.ts` import + story lineup row + `GUIDES_DATA` entry), verify Cloudflare Workers Builds runs `scripts/build.sh` -> `scripts/fetch-generated.sh` -> `vite build` cleanly, verify the preview deployment URL boots and plays an existing-cast match and handles `/instructions.html#<omitted-key>` cleanly via Playwright / Browser MCP with screenshots, record the preview URL/commit/evidence in PR #105, and revert the temporary verification fixture commit before marking the PR ready.
- **Full repo validation:** `bun run test:fast`, `bun run validate`, and `bun run e2e` pass cleanly on the final commit.
