# HPA-1075 — Let PR previews build when a PR adds a new fighter

- **Linear:** [HPA-1075](https://linear.app/cwchanap/issue/HPA-1075/let-pr-previews-build-when-a-pr-adds-a-new-fighter)
- **Reviewed against main:** `4ad54b72ef301e9a2fb85f67b0cb84cdc48448df` (2026-12-17)
- **Delivery:** single draft PR on this branch, documentation first, then implementation and acceptance in the same PR. Do not merge the docs-only draft.
- **Implementation plan:** [2026-12-17-hpa-1075-pr-preview-missing-fighter.md](../plans/2026-12-17-hpa-1075-pr-preview-missing-fighter.md)

## Goal and boundaries

Cloudflare Workers preview builds copy `main`'s latest `generated.tar.gz` from R2 (`scripts/build.sh` -> `scripts/fetch-generated.sh`) and never run `scripts/export_assets.py`. When a pull request adds a new authored fighter (as DELTA's PR #93 did), `src/game/characters.ts` adds `import <key> from './generated/<key>.json'` and registers `<key>` in `AUTHORED`. Because `main`'s `generated.tar.gz` lacks `<key>.json` until merge, `vite build` fails with `UNRESOLVED_IMPORT`.

Per the owner decision (14 Dec 2026, Option A), tolerate missing fighter exports in Workers preview builds only:

- **In scope:** stub missing `src/game/generated/*.json` imports to `{}` during Cloudflare Workers preview builds, log each stubbed file, omit stubbed fighters from `AUTHORED` in `src/game/characters.ts`, add automated unit/build/E2E tests, and add one line to `README.md`'s preview notes.
- **Out of scope (YAGNI / deferred):** showing the new fighter in previews (Options B/C — per-PR R2 exports or GitHub Actions `wrangler preview`), new non-fighter generated files, reconciling exporter schema changes on existing fighters in previews, new CI jobs/secrets/Cloudflare settings, backward-compatibility layers, or hardening for non-static/dynamic generated imports.

## Current architecture

- `scripts/build.sh`: when `WORKERS_CI` is set, calls `scripts/fetch-generated.sh` and runs `bunx vite build` (skipping `bun run assets` and `bun run check`). Everywhere else it runs `bun run assets`, `bun run check`, and `bunx vite build`.
- `scripts/fetch-generated.sh`: checks `WORKERS_CI_BRANCH = main` to wait for `WORKERS_CI_COMMIT_SHA`; any other branch takes `main`'s latest `generated.tar.gz`.
- `vite.config.ts`: Vite 8 (`rolldownOptions` with the `data` chunk group matching `/game\/generated\/(?!authored\.json|stage-catalog\.json).*\.json/`). Tested export-independently in `src/viteConfig.test.ts` (part of `vitest.fast.config.ts`).
- `src/game/characters.ts`: statically imports every original and authored fighter JSON, builds `ORIGINALS`, `AUTHORED`, `CHARACTERS = { ...ORIGINALS, ...AUTHORED }`, `twins` (iterating `Object.keys(CHARACTERS)`), and `SUPER_GATES` (filtering `AUTHORED_SETTINGS` by `who in CHARACTERS`).
- `src/game/animations.ts` and `src/game/cpu.ts`: derive `TWIN_ANIMATIONS`, `CPU_TABLES`, and `CPU_CONTROLS` from `CHARACTERS`.
- `src/game/authored.ts`: reads `main`'s `./generated/authored.json`, which already omits any fighter added only on the PR branch. `select.ts` (`ROSTER`), `src/instructions/fighters.ts` (`GRID`, `ROSTER`, `NAMEPLATES`, `NAMES`), `Menu.svelte`, and `App.svelte` all derive authored fighter UI entries from `authored.ts`.

## Design

### 1. Preview-only Vite stub plugin (`src/build/previewGeneratedStub.ts`)

Keep the preview detection and Vite plugin in a small, pure module imported by `vite.config.ts` so `vite.config.ts` stays concise and `bun run test:fast` can test the rule directly without an export.

- **`isWorkersPreviewBuild(env = process.env): boolean`**
  - Returns `true` only when `Boolean(env.WORKERS_CI)` is true, `Boolean(env.WORKERS_CI_BRANCH)` is true, and `env.WORKERS_CI_BRANCH !== 'main'`.
  - Requiring a non-empty non-`main` `WORKERS_CI_BRANCH` guarantees that production (`WORKERS_CI_BRANCH=main`), misconfigured builds with `WORKERS_CI` alone, GitHub Actions CI, and local builds never activate stubbing.
- **`previewGeneratedStubPlugin({ root, env, log } = {})`**
  - Uses `apply: 'build'` and `enforce: 'pre'` so it runs only during `vite build` (never `vite dev` or Vitest) and intercepts missing imports before Vite/Rolldown fails resolution.
  - When `isWorkersPreviewBuild(env)` is `false`, `resolveId` returns `null` immediately (or the plugin is omitted / inert).
  - In `resolveId(source, importer)`:
    - Ignore calls without `importer` or imports that do not end with `.json`.
    - Resolve `path.resolve(path.dirname(importer), source)` and check that its parent directory equals `path.resolve(root, 'src/game/generated')` (strictly `src/game/generated/*.json`, excluding nested folders such as `demos/` and any JSON outside `src/game/generated/`).
    - Check `fs.existsSync(resolved)`. If the file exists on disk, return `null` so Vite resolves, bundles, and chunks the real export untouched.
    - If missing, log one clear line naming the repo-relative path (for example `[preview-stub] stubbing missing generated file: src/game/generated/<file>.json`) and return the virtual module id `\0preview-generated-stub:<file>.json`.
  - In `load(id)`:
    - If `id` starts with `\0preview-generated-stub:`, return `'export default {};\n'`.

### 2. Authored roster filter (`src/game/characters.ts`)

Add two small, pure helpers and apply the filter when constructing `AUTHORED`:

- **`isGeneratedStub(data: unknown): boolean`**: returns `true` when `data` is nullish, not an object, or has zero own enumerable keys (`Object.keys(data).length === 0`). Every real exported fighter JSON is a non-empty object.
- **`filterAvailableAuthored<T extends Record<string, unknown>>(entries: T): T`**: returns `Object.fromEntries(Object.entries(entries).filter(([, data]) => !isGeneratedStub(data))) as T`.
- Set `export const AUTHORED = filterAvailableAuthored({ shuwa, toppa, delta });`.

Preserving the generic type `T` keeps `Authored` and `Who` as exact static union types for `tsc` / `svelte-check` (which runs locally and in CI with full exports), while at runtime in a Workers preview build any stubbed fighter is absent from `AUTHORED` and `CHARACTERS`. As a result:

- `twins` in `characters.ts`, `TWIN_ANIMATIONS` in `animations.ts`, and `CPU_TABLES` / `CPU_CONTROLS` in `cpu.ts` never dereference an empty stub at module load.
- `SUPER_GATES` in `characters.ts` already gates on `who in CHARACTERS` and reads `main`'s `authored.json`.
- `select.ts`, `Menu.svelte`, `App.svelte`, and `src/instructions/fighters.ts` already read `main`'s `authored.json`, so seats, Menu pickers, summon grid, and guide navigation agree and never reach the omitted fighter.

### 3. Documentation (`README.md`)

Add one line under **Deploy to Cloudflare** (where Worker Previews are described) noting that a pull request adding a new fighter previews on `main`'s data without that fighter until the pull request merges.

## Acceptance

- Unit and fast config tests prove:
  - `isWorkersPreviewBuild` is `true` only when `WORKERS_CI` is set and `WORKERS_CI_BRANCH` is non-empty and not `main`.
  - Missing `src/game/generated/*.json` resolves to `{}` and logs the stubbed filename only in Workers preview builds; present files return `null` (untouched); files outside `src/game/generated/*.json` are never stubbed.
  - `filterAvailableAuthored` keeps real fighter exports and omits `{}` stubs.
- Real Vite build tests (against a temporary missing `src/game/generated/*.json` import) prove:
  - Preview build (`WORKERS_CI=1 WORKERS_CI_BRANCH=feat/new-fighter`) succeeds and logs the stubbed file.
  - Main build (`WORKERS_CI=1 WORKERS_CI_BRANCH=main`) and local/CI build (`WORKERS_CI` unset) fail with an unresolved import error.
- Full repo validation (`bun run test:fast`, `bun run validate`, `bun run e2e`) passes.
- Automated Playwright / Browser MCP check on a simulated new-fighter preview build verifies the app boots on desktop Chromium with zero console/page errors, shows the existing cast across select, Menu, and an active match, and passes screenshot inspection.
