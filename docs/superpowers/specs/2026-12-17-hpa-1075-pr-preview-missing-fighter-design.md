# HPA-1075 — Let PR previews build when a PR adds a new fighter

- **Linear:** [HPA-1075](https://linear.app/cwchanap/issue/HPA-1075/let-pr-previews-build-when-a-pr-adds-a-new-fighter)
- **Reviewed against main:** `4ad54b72ef301e9a2fb85f67b0cb84cdc48448df` (2026-12-17)
- **Design reviews:** [#105 review 6404914496](https://github.com/cwchanap/scwu-web/pull/105#pullrequestreview-6404914496) and [#105 review 6406492155](https://github.com/cwchanap/scwu-web/pull/105#pullrequestreview-6406492155) (all findings folded in below)
- **Delivery:** single draft PR on this branch, documentation first, then implementation and acceptance in the same PR. Do not merge the docs-only draft.
- **Implementation plan:** [2026-12-17-hpa-1075-pr-preview-missing-fighter.md](../plans/2026-12-17-hpa-1075-pr-preview-missing-fighter.md)

## Goal and boundaries

Cloudflare Workers preview builds copy `main`'s latest `generated.tar.gz` from R2 (`scripts/build.sh` -> `scripts/fetch-generated.sh`) and never run `scripts/export_assets.py`. When a pull request adds a new authored fighter (as DELTA's PR #93 did), `src/game/characters.ts` adds `import <key> from './generated/<key>.json'` and registers `<key>` in `AUTHORED`. Because `main`'s `generated.tar.gz` lacks `<key>.json` until merge, `vite build` fails with `UNRESOLVED_IMPORT`.

Per the owner decision (14 Dec 2026, Option A), tolerate missing new authored fighter exports in Workers preview builds only:

- **In scope:** stub missing new authored fighter exports (`src/game/generated/<key>.json`) to `{}` inside `scripts/fetch-generated.sh` during non-`main` Workers builds, log each stubbed file to stdout, omit `{}` stubs from `AUTHORED` in `src/game/characters.ts`, keep story/B.R. validation and direct move-guide hash links safe for omitted fighters, add automated unit and `fetch-generated.sh` tests, prove a real hosted Workers preview with an omitted fighter, and update `README.md`, `AGENTS.md`, and `src/game/characters.ts` comments.
- **Out of scope (YAGNI / deferred):** showing the new fighter in previews (Options B/C — per-PR R2 exports or GitHub Actions `wrangler preview`), a Vite plugin or new module under `src/build/`, new non-fighter generated files, reconciling exporter schema changes on existing fighters in previews, new CI jobs/secrets/Cloudflare settings, or backward-compatibility layers.

## Current architecture

- `scripts/build.sh`: when `WORKERS_CI` is set, calls `scripts/fetch-generated.sh` and runs `bunx vite build` (skipping `bun run assets` and `bun run check`). Everywhere else it runs `bun run assets`, `bun run check`, and `bunx vite build`.
- `scripts/fetch-generated.sh`: sets `want=${WORKERS_CI_COMMIT_SHA:?...}` when `WORKERS_CI_BRANCH = main`; on any other branch `want` is empty and it copies `main`'s latest `generated.tar.gz` into `src/game/generated/`. Covered by `src/worker/build-config.test.ts` (`runWorkersBuild`).
- `src/game/characters.ts`: statically imports every original and authored fighter JSON plus `stages.json`, builds `ORIGINALS`, `AUTHORED`, `CHARACTERS = { ...ORIGINALS, ...AUTHORED }`, `twins` (iterating `Object.keys(CHARACTERS)`), and `SUPER_GATES` (filtering `AUTHORED_SETTINGS` by `who in CHARACTERS`).
- `src/game/animations.ts` and `src/game/cpu.ts`: derive `TWIN_ANIMATIONS`, `CPU_TABLES`, and `CPU_CONTROLS` from `CHARACTERS`.
- `src/game/authored.ts`: reads `main`'s `./generated/authored.json`, which already omits any fighter added only on the PR branch. `select.ts` (`ROSTER`), `src/instructions/fighters.ts` (`GRID`, `ROSTER`, `NAMEPLATES`, `NAMES`), `Menu.svelte`, and `App.svelte` derive authored fighter UI entries from `authored.ts`.
- `src/game/story.ts`, `src/game/br-lineups.ts`, `src/game/br-another.ts`, `src/game/br-chaos.ts`: a story-enabled authored fighter (per `AGENTS.md` / HPA-1072) also adds rows to `BR_ANOTHER_LINEUPS` and `BR_LONG_LINEUPS` and a seat pair to `BR_PAIR_POOL`. At module import time (`src/game/scene.ts` -> `story.ts`), `validateLineupCoverage` throws on any extra lineup key not in `MODE_SELECT_FIGHTERS`.
- `src/instructions/Instructions.svelte`: currently validates `location.hash.slice(1)` against `Object.keys(GUIDES_DATA)` rather than the active roster (`byId`), so a direct hash link `/instructions.html#<omitted-key>` renders the branch's new `GUIDES_DATA` entry and requests unexported art.

## Design

### 1. Preview-only stubbing in `scripts/fetch-generated.sh`

Write the missing-fighter `{}` stubs directly in `scripts/fetch-generated.sh` instead of adding a Vite virtual-module plugin. `scripts/fetch-generated.sh` already owns preview detection (`[ -z "$want" ]`), runs only under `WORKERS_CI`, and leaves Vite's standard JSON loading and `vitest.fast.config.ts` pre-commit speed completely untouched.

Immediately after `cp -R "$stage"/. src/game/generated`:

```bash
# HPA-1075: a PR that adds an authored fighter previews on main's data,
# which has no export of it yet. Stub it as {}; characters.ts leaves it out.
if [ -z "$want" ]; then
  shopt -s nullglob
  for spec in art/*/game/spec.json; do
    key=${spec#art/}; key=${key%%/*}
    out=src/game/generated/$key.json
    [ -e "$out" ] && continue
    node -e 'process.exit(Object.hasOwn(require("./src/game/generated/authored.json"), process.argv[1]) ? 1 : 0)' "$key" || continue
    echo '{}' > "$out"
    echo "preview: main has no export of $key yet; stubbed $out"
  done
fi
```

Why every scope constraint holds:

- **Preview builds only:** production (`WORKERS_CI_BRANCH=main`) sets `want`, and CI/local builds never call `fetch-generated.sh`, so a missing generated file still fails `vite build` everywhere outside previews.
- **Strict new-authored-fighter scope:** iterates `art/*/game/spec.json` (`shopt -s nullglob` handles sandboxes without `art/`, and bash `*` skips dot-folders matching `scripts/authored.py`). Originals and `stages.json` have no spec folder and can never be stubbed.
- **Present and already-listed fighters untouched:** `[ -e "$out" ] && continue` leaves real exports untouched; keys already in `main`'s `authored.json` exit `1` and are never stubbed; a missing or malformed `authored.json` makes `node` exit non-zero so nothing is stubbed and the build fails hard.
- **Clear stdout logging:** logs each stubbed file path to stdout, preserving empty stderr for `src/worker/build-config.test.ts`.

### 2. Authored roster filter and omitted-key set (`src/game/characters.ts`)

Add small, pure helpers and apply the filter before `CHARACTERS` is constructed:

- **`isGeneratedStub(data: unknown): boolean`**: returns `true` when `data` is nullish, not an object, or has zero own enumerable keys (`Object.keys(data).length === 0`). Every real exported fighter JSON is a non-empty object.
- **`partitionAvailableAuthored<T extends Record<string, unknown>>(entries: T): { available: T; omitted: ReadonlySet<string> }`**:
  - Separates real fighter exports from empty `{}` stubs.
  - `export const AUTHORED = available;` (preserving the generic type `T` so `Authored` and `Who` stay exact static union types for `tsc` / `svelte-check`).
  - `export const OMITTED_AUTHORED: ReadonlySet<string> = omitted;` (empty in every production, CI, and local build; contains only the stubbed fighter keys in a preview build).

Keep `{}` as the explicit omission signal rather than filtering `AUTHORED` by `AUTHORED_SETTINGS`, so the roster-against-export equality checks in `src/game/authored.test.ts` remain strict and cannot pass vacuously.

Because `CHARACTERS = { ...ORIGINALS, ...AUTHORED }` is built from the filtered `AUTHORED`:

- `twins` in `characters.ts`, `TWIN_ANIMATIONS` in `animations.ts`, and `CPU_TABLES` / `CPU_CONTROLS` in `cpu.ts` never dereference an empty stub at module load.
- `SUPER_GATES` in `characters.ts` already gates on `who in CHARACTERS` and reads `main`'s `authored.json`.
- `select.ts`, `Menu.svelte`, `App.svelte`, and `src/instructions/fighters.ts` read `main`'s `authored.json`, so seats, Menu pickers, summon grid, and guide grid agree and never reach the omitted fighter.

### 3. Story / B.R. guards for omitted story-enabled fighters (`src/game/story.ts`, `src/game/br-another.ts`)

If a PR adds a story-enabled authored fighter, the branch also adds rows to `BR_ANOTHER_LINEUPS` and `BR_LONG_LINEUPS` (`src/game/br-lineups.ts`) and potentially a seat pair to `BR_PAIR_POOL` (`src/game/br-another.ts`):

- **`src/game/story.ts`:** When calling `validateLineupCoverage` for `BR_ANOTHER_LINEUPS` and `BR_LONG_LINEUPS`, strip ONLY keys in `OMITTED_AUTHORED` from the key set passed to `validateLineupCoverage`. Leave `validateLineupCoverage` itself strict so any unrelated extra key (such as `'zenka'` in `src/game/br-another.test.ts:619–624`) still throws.
- **`src/game/br-another.ts` (consumed by `brLongBattle` and `src/game/br-chaos.ts`):** When `OMITTED_AUTHORED.size > 0`, exclude from `BR_PAIR_POOL` any seat pair where either seat is unseated in `ROSTER` (`pair.every((seat) => ROSTER[seat] != null)`). When `OMITTED_AUTHORED.size === 0`, keep `BR_PAIR_POOL` untouched so broken seat pairs still fail tests loudly.

### 4. Direct guide hash guard (`src/instructions/Instructions.svelte`)

- Replace the `GUIDES_DATA`-based hash lookup check with the existing roster map `byId.has(picked)` (derived from `ROSTER` / `authored.json`). On `main`, `ROSTER` covers every `Who`, so outside a preview nothing changes.
- Visiting `/instructions.html#<omitted-key>` in a preview build falls back to `'ryuko'` and makes zero requests for the omitted fighter's art.

### 5. Documentation (`README.md`, `AGENTS.md`, `src/game/characters.ts`)

- **`README.md` (Deploy to Cloudflare):** add one concise line in the preview notes stating that a pull request adding a new fighter previews on `main`'s data without that fighter until it merges.
- **`AGENTS.md`:** update the `bun run build` description (line 26) to note preview stubbing of missing new authored fighters, and update "Adding an authored fighter" step 3 (line 121) so future authors add the new fighter's key to the object passed to `partitionAvailableAuthored`.
- **`src/game/characters.ts`:** update the roster comment (lines 76–79) to match.

## Risks and limitations

- **`Authored` still statically types omitted keys as present:** If a future fighter PR adds module-load code that reads `CHARACTERS.<key>` unconditionally (for example, a stage-wide rule such as SAIBA's wind in HPA-1050), its preview can bundle green and crash at boot, and the synthetic fixture does not exercise that pattern. No extra runtime machinery is added here: a preview proves only the existing cast.

## Acceptance

- **`scripts/fetch-generated.sh` harness (`src/worker/build-config.test.ts`):**
  - Extend `tarball` with `authored.json` and add a spec folder to the sandbox.
  - Verify three new cases on top of existing tests: (1) a preview stubs a missing new spec key to `{}` and logs the path to stdout (with empty stderr), (2) a `main` build writes no stub, and (3) a preview leaves a missing key already present in `authored.json` unstubbed (and present exports untouched).
- **Roster and story/B.R. unit tests:**
  - `partitionAvailableAuthored` keeps real exports and omits `{}` stubs into `omitted`; full-export equality checks in `src/game/authored.test.ts` remain strict.
  - Story/B.R. tests in `src/game/br-another.test.ts` exercise a story-enabled omitted fighter (omitted lineup keys tolerated, unavailable `BR_PAIR_POOL` pairs excluded only when `omitted` is non-empty, unrelated extra lineup keys still rejected).
  - No local guide test (locally `byId` and `GUIDES_DATA` always have identical keys, so a local test cannot distinguish old from new); direct guide hash fallback is verified on the hosted preview below.
- **Hosted Workers preview verification:**
  - Push a temporary verification commit on this branch that adds a simulated missing story-enabled authored fighter (spec + `characters.ts` import + story lineup rows + `BR_PAIR_POOL` pair using seats `>= 48` + `GUIDES_DATA` entry). GitHub CI is expected to fail on the export for this temporary commit (all three GATE LOCK seats 42–44 are occupied); only the Cloudflare Workers preview matters.
  - Verify Cloudflare Workers Builds runs `scripts/build.sh` -> `scripts/fetch-generated.sh` -> `bunx vite build` cleanly and logs the stubbed file.
  - Run automated Playwright / Browser MCP checks against the hosted preview URL on desktop Chromium: boot `/`, play an existing-cast match, open `/instructions.html#<omitted-key>` (reusing `e2e/unconfigured/smoke.spec.ts` guide checks) to confirm Ryuko renders with zero omitted-art requests, capture screenshots, record evidence in PR #105, and revert the temporary verification commit before marking ready.
- **Full repo validation:** `bun run test:fast`, `bun run validate`, and `bun run e2e` pass cleanly on the final commit.
