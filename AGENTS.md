# AGENTS.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Browser fighting-game prototype built from reverse-engineered data of the Windows game SCWU: 45 fighters (Ryuko … RARIO, TRAINING) plus the authored SHUWA, TOPPA and DELTA, on 18 stages (plus four authored B.R. stages), behind the original's title, character select (VS single, TEAM VS), story mode and continue screens, plus free practice and Vs. CPU. Stack: TypeScript, Svelte 5, Phaser 4, Vite, Vitest; Bun is the package manager/script runner, Python 3.10+ exports assets. `README.md` covers running and controls; `docs/gameplay.md` details how each move and rule plays, and `docs/evidence.md` is the authoritative record of timings and which behavior is recovered vs. authored. Update them when you change gameplay.

## Commands

```sh
bun install                 # also installs the Husky pre-commit hook
bun run test:fast           # one Vitest worker, explicit files in vitest.fast.config.ts, no export or handoff needed
bun run assets:pull         # dvc pull the hand-off and the game art (art/*/game/ pointers): what the exporter and the full tests read
bun run assets              # export art/JSON/fixtures from scwu-web-handoff/ and art/*/game/ (`bun run assets:pull` first; run once before full test/check)
bun run dev                 # predev runs assets, then Vite on 127.0.0.1
bun run test                # Vitest. NOT `bun test`, which runs Bun's own runner. Full runs, watch and coverage default to two workers
bun run test --maxWorkers=1 # lower memory for concurrent agents (also works with test:watch and test:coverage)
bunx vitest run src/game/match.test.ts          # single file
bunx vitest run src/game/match.test.ts -t "Hit Up"  # single test by name
bun run check               # svelte-check + tsc --noEmit
bun run e2e                 # Playwright (e2e/) against unconfigured and configured bundles the webServer command builds into dist-e2e-*/; `bun run assets` first. CI: .github/workflows/, which exports from the DVC hand-off (README, "CI")
bun run lint                # ESLint
bun run format              # Prettier write (format:check to verify)
bun run validate            # assets + format:check + lint + check + test. Leave CI unset for the local art and Python handoff tests
bun run build               # assets + check + vite build (on Workers Builds, WORKERS_CI: fetch the generated/ main's CI published to R2 with scripts/fetch-generated.sh — production waits for its own commit's; previews stub missing new authored fighters as {} so they preview with the existing cast — then vite build; export and check skipped)
bun run upload:r2           # mirror the export into the R2 bucket: changed files of assets-version.json up to assets/ (no-cache), generated/ as generated.tar.gz, every other key deleted (DRY_RUN=1 prints the plan and touches nothing; otherwise, run by hand, it refuses a dirty tree or a hand-off or game art that differs from its DVC pointers (needs the pinned DVC venv active) and re-runs a stale export first, since generated.tar.gz is stamped with HEAD; needs R2_* and AWS_*, exported or in .env). CI's publish job runs it on every push to main; pull requests publish nothing
```

Pre-commit runs only `format:check`, `lint` and `test:fast` in every checkout.

## Browser tests

Use the page’s accessible game status for screens, route choices, seats and reinforcement waits. Drive gameplay through player input. Keep pixel checks for visible artwork and HUD behavior. The existing Playwright-only `__scwuScene` hook is reserved for internal timing and mechanics in `controls`, `local-versus`, `delta` and `toppa`. Keep it guarded by `__SCWU_E2E__`. Do not add scene access or new test flags for browser navigation or roster checks.

## Assets in DVC

The hand-off, `scwu-web-handoff/research/` (what `bun run assets` reads), is one DVC directory target: its pointer `scwu-web-handoff/research.dvc` and the folder's own `.gitignore` (which ignores the rest; a root `.gitignore` pattern would hide the pointer from DVC) are the only files of `scwu-web-handoff/` in Git. Exporting (so `bun run dev`, `validate` and a local `build`) needs it and the game art: set up the tools and Drive auth below, then `bun run assets:pull` (`scripts/pull_assets.sh`: the hand-off plus every pointer under `art/*/game/`). CI pulls them as a Google service account (the `GDRIVE_CREDENTIALS_DATA` secret, read-only: a service account cannot push to a personal Drive). A hand-off change is `dvc add scwu-web-handoff/research`, `dvc push`, then a commit of the pointer: the next push exports from it.

Every PNG and WAV file (case-insensitive) under `art/` is tracked by a DVC pointer, not as a Git payload: the authoring/reference binaries and the runtime ones under `art/<subject>/game/**` alike. All text (`spec.json`, `moves.json`, `anchors.json`, `frames.json`, palettes, docs, tools) stays in Git. In `game/`, a folder of binaries only (`drawings/`, `fx/`, `sound/`) is one directory target and a binary beside text (`ui/*.png`, `hud/game/*.png`) is its own file target, so a pointer never covers a spec. `src/art-storage.test.ts` (in `test:fast`) enforces this against the Git index: a raw PNG/WAV anywhere under `art/`, or a pointer covering `art/`, a whole subject or a whole `game/` folder, fails the fast suite. A game-art change is `dvc add` of its target (for a new fighter, `dvc add art/<key>/game/drawings art/<key>/game/sound` and each `ui/*.png`), `dvc push`, then a commit of the pointers.

Beyond the hand-off and the game art, ordinary build/deploy/CI, gameplay development and local `bun run validate` need none of the authoring art, and there is no predev/build auto-pull. The existing `itWithArt` full-art scan covers the files actually present; unhydrated reference PNGs are not scanned, but ordinary gameplay validation does not need them. Reference-art authoring/editing, or checking reference art against that scan, on a clean clone does: install the pinned tools with uv in an isolated venv outside the repo, set up local Drive auth (reuse or first login, below; replace every `<...>` placeholder with your chosen file name or the owner-provisioned values), then `dvc pull -j 4` first (it pulls the hand-off and the game art too; `bun run assets:pull` takes only those):

```sh
export DVC_VENV="$HOME/.local/share/scwu-dvc-venv"
uv venv --python 3.12 "$DVC_VENV"
uv pip install --python "$DVC_VENV/bin/python" -r requirements-dvc.txt
source "$DVC_VENV/bin/activate"
# Reusing an existing authorization: point the remote at a post-OAuth tokens
# JSON left by an earlier login (e.g. under ~/.config/dvc/), not at a
# downloaded Desktop OAuth client JSON.
dvc remote modify --local gdrive_storage gdrive_user_credentials_file "$HOME/.config/dvc/<credentials>.json"
dvc pull -j 4
```

No such tokens file yet? That is the first-login path, not an error: the owner provisions the Desktop OAuth client ID/secret and Drive folder access (ask the owner; never invent values or commit them). Set them locally with `--local`, choose where the tokens file will be written, then the first `dvc pull -j 4` opens a browser to authorize you and writes that file, which later runs reuse via the command above:

```sh
mkdir -p "$HOME/.config/dvc"
dvc remote modify --local gdrive_storage gdrive_client_id "<owner-provisioned-client-id>"
dvc remote modify --local gdrive_storage gdrive_client_secret "<owner-provisioned-client-secret>"
dvc remote modify --local gdrive_storage gdrive_user_credentials_file "$HOME/.config/dvc/<credentials>.json"
dvc pull -j 4
```

`requirements-dvc.txt` pins `dvc==3.67.1`, `dvc-gdrive==3.0.1`, `cryptography==43.0.3`, `pyOpenSSL==24.2.1` and `PyDrive2==1.21.3`. The committed `.dvc/config` sets remote `gdrive_storage` to `gdrive://1Mgzqfbb6B11KKUbNDhWPtxOBV-RdmPxg` (`gdrive_acknowledge_abuse = true`, `jobs = 4`); the tokens JSON itself lives outside the repo under `~/.config/dvc/`, and the gitignored `.dvc/config.local` stores only the path to it (plus, on the first-login path, the client ID/secret) — never commit `.dvc/config.local` or any credential/key material. This migration's acceptance — a one-time gate for landing the migration, not a recurring duty for future authors — required one hydrated `bun run validate` after `dvc pull`, to retain the original full-art scan coverage.

In an active worktree (with the venv activated as above — re-run the `export`/`source` lines once per shell so `dvc` resolves to the pinned install), run `dvc status` before restoring/pulling and preserve pending asset edits: `dvc add` the relevant changed targets (a new text file inside a DVC-tracked directory needs the target split so the text stays in Git), never force a checkout over dirty DVC outputs, commit pointers and text/metadata normally, and run `dvc push -j 4` successfully before any `git push` carrying changed pointers. Uploaded revisions are retained — never run remote GC.

## Source data pipeline

- `scwu-web-handoff/` (beside `package.json`; its `research/` comes from DVC, the rest is gitignored) holds the original extracted containers, the Python parsers (`research/tools/scwu_images.py`, `scwu_animation.py`), research notes, and the engine disassembly (`reference/engine-disassembly.txt`). Treat it as read-only. Vite is configured to deny serving it.
- The disassembly prints data as code, so read jump tables and constants from `research/extracted/SCWU.EXE` by mapping addresses through its PE sections. The script opcode dispatch is `0x4125fc`: a byte table at `0x413c74` (indexed by op − 1) selects a handler from `0x413c08`.
- `scripts/export_assets.py` imports those parsers. It checks the SHA-256 hash of every container it reads (each `.PLAYER` via `player()`/`FIGHTERS`, each stage in `STAGES`, `SCWU.KGT`, the demos) and refuses to run on a mismatch. It skips the export while `generated/.inputs` (a digest of the exporter fingerprint, the handoff's file names, sizes and mtimes, and `dom_art()`, the art paths the DOM names) is unchanged. It writes:
  - `public/assets/` with the selected PNGs (fighter images, stages, UI) and the WAVs that op `0x03` cues play (`sounds/`), plus `packs/*.bin` (`export_packs`: one boot pack, `fighter-<who>`, `stage-<stage>` and `demo-<n>`, each holding its files as stored, which `packs.ts` reads)
  - `src/game/generated/assets-version.json`: `{version, files}`, the content version (the first 16 hex of a sha256 over each published file's key and bytes) and the files the bucket serves under it (the packs, each stage's music cues and catalog thumbnail, and `dom_art()`). `upload_r2.sh` mirrors these files to the bucket's `assets/`
  - `src/game/generated/assets.json` (Ryuko): name → source-action clips, whose frames carry op `0x19` body boxes and op `0x23` colour; flattened source timelines (`scripts`, keyed `"action"` or `"action+offset"`) with decoded events; the held-pose, response, response-effect and CPU tables; and the idle bytecode. Every other fighter gets `<key>.json` from its `FIGHTERS` entry (`export_fighter`), holding the same plus the twins pairing its victim actions with Ryuko's. Also `stages.json`, `stage-catalog.json` (each stage's name, world width and thumbnail; `src/game/stages.ts` reads it as a light module kept out of Vite's data chunk), `ui.json`, `select.json`, the title/select demos (`t1.json`, `t2.json`, `demos/`)
  - `src/game/__fixtures__/`, the Python oracle traces used only by tests
- Authored fighters (no original file) live in `art/<key>/game/spec.json`: `scripts/authored.py` finds every such folder and builds `generated/<key>.json`, its pack, sounds and select tile from a donor's export (`donors` in `main()`) and the folder's art, so a new folder needs no script or list edit (`art/README.md`; `art/shuwa/README.md`, "The game's spec", is the spec's contract). The spec's `game` block holds what the game's code reads of the fighter (command keys, back dash, button labels, the select modes its seat opens in, its low-life supers); the exporter is its one check (it refuses a spec that lacks a setting, naming it), copies the spec's name, donor and seat beside it, adds the name image it finds and writes each authored fighter's entry to `generated/authored.json`, which `src/game/authored.ts` reads as it is and every reader takes. `scripts/export_io.py` holds the paths and writers both files share.
- Authored stages (no original file) are listed in `art/stages/game/stages.json` (key → name and the original stage whose music it plays, in stage order): `scripts/authored_stages.py` exports each as stage 19 onwards, one held picture from `art/stages/game/<key>.png` (its width sets the stage width) plus the music stage's sound-only objects (HPA-1236).
- All three outputs are gitignored and regenerated. To add a pose or animation, add a `name: sourceActionIndex` entry to Ryuko's `actions` dict in `main()` (or the fighter's `FIGHTERS` entry), then reference it through `animations.ts`. To play a source action's own events, add it to that export's flatten queue (spawned objects, including every object a clip spawns, slot-2/3 handlers, op `0x0b` calls and the targets of op `0x16`/`0x1f`/`0x20` branches follow automatically; flattened displays carry their op `0x04`/`0x0e`/`0x1f`/`0x25` events like clip displays) and decode any new opcode in `decode_event`; `flatten` inlines op `0x09` calls and follows op `0x0a` jumps.
- Do not commit original assets. The one place they are published is the public R2 bucket the Cloudflare deploy reads (the owner's choice; README, "Deploy to Cloudflare"). CI exports on every run from the DVC hand-off; on main its `publish` job mirrors the export there (`scripts/upload_r2.sh`): the changed published files under `assets/`, and `generated/` as `generated.tar.gz` for `scripts/build.sh` on Workers Builds, which has no hand-off. The hand-off never goes in the public bucket, nor in a CI artifact or cache (the repository is public). Art and audio URLs come from `ASSET_BASE` (`src/game/assetBase.ts`, `VITE_ASSET_BASE` + `assets/`), never a hardcoded `/assets/`. `scripts/fingerprint.sh` (a sha256 over `scripts/*.py` and every file under `art/*/game/`) is now only part of the exporter's own up-to-date stamp (`.inputs`).

## Architecture

- `src/worker/` handles the auth API and D1; `src/auth/` validates and coordinates client identity requests; `src/profile/` renders the separate profile page. `wrangler.jsonc` binds production D1; Preview has no DB until isolated setup is complete.

## Game architecture (`src/game/`)

Simulation and rendering are separate, and the simulation is deterministic:

- `match.ts` holds the `Match` class, its state, tick, move interpreter, hit resolution, objects and round flow. `match.step(playerInput, opponentInput?)` advances exactly one 10 ms tick (`TICK_MS`). It covers movement, physics, attacks/multi-hits, hit-stop, reactions, throws, projectiles, spawned objects (`effects`), the hit test, camera, and round flow. A fighter's moves run as the generic `'script'` action, playing the source action's flattened timeline held in its `branch`; those and source objects run their exported events through `runEvent`. Modes are `'practice'`, `'cpu'` and `'story'`; the constructor also takes both characters, the stage, whether VS single started it, whether a local 2P VS joined the round (`versus`, which keeps the CPU out of the second seat), a story `Battle`, and held palettes. Tests drive `Match` directly with no Phaser, so gameplay logic must stay out of `scene.ts`.
- `matchTypes.ts` defines controls, inputs, modes and the state types for fighters, effects and other match objects.
- `matchWorld.ts` holds the super control list, arena and timing constants, motion and camera helpers (including `stepShake`), and `FixedClock` (fixed ticks with stalls capped at 250 ms).
- `matchActors.ts` creates fighters, effects and stage objects and handles poses, colour, trails, life and power.
- `matchReactions.ts` holds fighter reaction tables and helpers for damage, guards, launches, slides and KOs.
- `matchSeats.ts` handles seating, palettes, B.R. CHAOS reinforcements, pack lookahead and defeated fighters.
- `matchCheats.ts` applies the frozen settings installed by `Match.useCheats` and handles partner changes, summons and life and damage adjustments.
- `animations.ts`: the `animations` table maps each `Action` to frame clips from `generated/assets.json`. `animationFrame(action, age)` samples by tick age, and `animationDuration` returns a clip's length. `Action`/`AnimatedAction` types derive from this table. `script()`/`eventsAt()` read each character's flattened timelines, for fighter actions and source objects alike (`ObjectKey`); `hurtboxes`/`pushboxes` read the frames' body boxes.
- `cpu.ts`: `CpuVM`, a port of the engine's CPU routine (`0x411270`) driven by each fighter's CPU table. `dummy.ts`: authored practice partners. Both only produce `Input`, so they play through the same rules as the player.
- `characters.ts`: the one roster. It imports every fighter's and stage's exported data once: `ORIGINALS` (the 45 recovered fighters), `AUTHORED` (the authored ones) and `CHARACTERS` (both; `Who`, `Original` and `Authored` derive from them), with per-fighter lookups such as `twinOf` and `responsesOf`. `commands.ts`, `cpu.ts` and `animations.ts` read their tables from `CHARACTERS` and import no fighter file.
- `commands.ts`: the recovered command recognizer, and the command entry each shortcut key enters. Its keys, back dashes and the like are tables by `Original`, recovered or chosen fact by fact; an authored fighter's come from its spec. `authored.ts` is the light module for those settings: it reads only `generated/authored.json`, so the Menu and the instructions page use it with no fighter data, and `select.ts` and `src/instructions/fighters.ts` seat each authored fighter from it.
- `input.ts`: the keyboard, touch and standard-gamepad bindings (two players; by default 1P keys/touch/Pad 1 and 2P keys/Pad 2, with each player's pad slot reassignable in Menu → Controls and never compacted), `samplePad`, `RawPadTracker`, `mergeInput` for solo play and the two `InputStream`s with their per-source press history. The scene owns the listeners, one pad poll per frame and the clear boundaries; this file holds no timers — its only state is the streams' histories and the tracker's per-slot held levels.
- `select.ts`: ports of the title (`0x4080a0`), character select (`0x406fc0`, for VS single, VS multi/TEAM VS and story), story demos and continue screen, run from their raw records. `story.ts`: the story-mode runner (`0x4069b0`) that yields each `Battle`.
- `standing.ts`: a faithful port of the recovered idle-action bytecode interpreter (`StandingVM`), with a 32-bit LCG via `Math.imul`, a timing accumulator, and explicit errors for unsupported opcodes. `placement()` implements the source ground-anchor/odd-width facing formula. Tests compare it event-for-event against the Python oracle fixtures and the handoff seed-0 timeline.
- `hud.ts`: renders the source HUD (life bars, timer, portraits, KO lettering from KGT action 26). It exports `KO_TICKS`/`ROUND_END_TICKS`, which `match.ts` uses.
- `scene.ts`: the Phaser `TrainingScene`. It runs the screen flow (title → select or story → match → continue), loads assets, polls both pads and the two players' input streams (`input.ts`) at the top of every frame, calls `match.step`, ticks the idle VMs while a fighter is `idle`, and renders sprites, effects, camera, and HUD. It draws op `0x23` colour (tinted textures are made once per image and offset, and the mode picks the blend) and the op `0x25` afterimages the match samples. `createGame()` builds the Phaser game. Status goes to Svelte through the `onStatus` callback (`GameStatus`).
- `packs.ts`: the pack reader (`parsePack`, `bytesOf`) and `selectAssets`, the select-subset cut that `export_packs` in `scripts/export_assets.py` mirrors. `packLoader.ts`: `PackFile`, the Phaser loader file that decodes a pack's images and sounds and registers them together. `phaserStub.ts`: the test-only Phaser stub; a test that touches Phaser mocks it with this one, since `isolate: false` shares modules between files.
- `src/App.svelte`: full-screen shell with a floating Menu button, the menu dialog that consolidates the mode, fighter, opponent, stage, music and practice settings, and touch buttons (Pause and Reset are keys only); the controls guide lives on `instructions.html`, and the fighter/opponent pickers render from `src/instructions/fighters.ts`. It lazy-imports `scene.ts` so Phaser lands in its own chunk.
- Tests: `match.test.ts` covers shared rules and Ryuko, `<fighter>.test.ts` each other fighter, and `vs`/`team`/`select`/`story` tests the screens and modes. `testing.ts` holds shared helpers (`enter`, `strike`, `spawn`, Ryuko's action indices in `RYUKO`).

Coordinates: 960×720 viewport over a per-stage world (`Match.stageWidth`, 1280 source / 1920 canvas pixels for the 18 original stages and three of the four authored ones; 1920 / 2880 for Z Carrier Deck), `GROUND = 636`, art scaled 1.5× from the source 640×480. Source fixed-point velocities and accelerations convert through `SOURCE_VELOCITY_SCALE`/`SOURCE_ACCELERATION_SCALE` in `matchWorld.ts`.

## Adding an authored fighter

A new fighter with no original file (SHUWA, TOPPA, DELTA ...) takes these and nothing else:

1. `art/<key>/game/` with its drawings, `anchors.json`, `ui/` art and `spec.json`, built from a donor registered in `donors` (`scripts/export_assets.py` `main()`; RYUKO (SHUWA's) and CHUNG (TOPPA's) are registered today, so a fighter on another donor first adds it there, as CHUNG's is: its `FIGHTERS` key goes in `DONORS`, whose exports `main()` keeps, from `export_fighter`'s export, roots and twins); `art/shuwa/README.md`, "The game's spec", lists the keys.
2. The spec's `game` block: `keys`, `backDash`, `labels`, `modes` (the select screens its seat opens in: `["single"]`, or `["single", "story"]` with a top-level `story` block, `{route, partner, skipDemos}`, from which the exporter derives its scenario out of the route fighter's (a regular fighter's, never a folded or twin one's): the partner takes the seat of the route fighter's own partner (its finale's ally), `skipDemos` (the route fighter's own endings) become demo 0, and the Chii-sign life jumps shift by the life difference; never `team`, which needs a card and a tile of its own), `lowLifeSupers`, and optionally a home `stage` (a stage's key, which a non-story select-screen pick of the fighter (VS single, practice, 2P versus) opens the match on; a story selection bypasses it and each battle plays its route's stage, and the Menu's saved Stage choice is not changed). Its `seat` is a free GATE LOCK cell (42 to 44). The exporter refuses a spec that lacks one, naming it; the name image is derived, not set. A fighter with a story also needs its own ANOTHER and LONG rows in `src/game/br-lineups.ts` (`validateLineupCoverage` fails without them), and joins B.R. CHAOS and the bosses' LONG as an enemy by its seat pair in `BR_PAIR_POOL` (`br-another.ts`). A new setting is a key of `game_settings` in `scripts/authored.py` and a field of `AuthoredSettings` in `authored.ts`, besides the specs.
   - An authored fighter uses its donor's reactions and Black variable. `styleOf` in `matchReactions.ts` maps the fighter taking a hit to its donor for `LAUNCH_VX`, `OWN_SLIDES`, `EX_SLIDES`, `OWN_REACTION_POWER`, `STRAIGHT_KO`, `BOUNCE_DOWN` and the KO slide. Those tables need only original fighters' keys. The clip facts `animations.ts` keys by fighter (`winStands`, `drawStands`, the special cases in `twinAnimations`) are not looked up so: a fighter on a donor named there gets the default shapes, so check them for its donor.
   - It has no EX mode (`EX_MODE`, like Z-MEGA's Shin form, is keyed by the fighter itself), so every way into its donor's EX mode must go: the intro's down-held jump (`cutInputs`, as SHUWA's Chage Character 37 is; CHUNG's Change EX 35) and any EX command (left out of `commands.keep`; CHUNG's `--TYPE--`, entry 13).
3. One roster line in `src/game/characters.ts`: its `import <key> from './generated/<key>.json'` and its key in the object literal passed to `partitionAvailableAuthored`.
4. Its tests (`src/game/<key>.test.ts`; `authored.test.ts` checks the roster against the folders and the settings against the specs; `src/exporter.test.ts` runs the shared export checks for every folder, and a block of the fighter's own export pins follows them).
5. Its guide page in `src/instructions/moves.ts` (the `FACES` entry and the `GUIDES_DATA` block), written by hand, and, if its spec's stocks are not three, its entry in `STOCKS` in the same file (the guide's gauge reads it, and `src/instructions/fighters.test.ts` checks it against the roster).

Then `bun run assets`. No other file names the fighter but its export pins in `src/exporter.test.ts`, the sampled pixels of its tile in `select.test.ts` (the art's own, so a block of them there) and, for a fighter with a story, the two rows in `br-lineups.ts` and the seat pair (`PAIR_17`) in `br-another.ts` that step 2 adds: the shared tests (the select grid and its locks, the menu and guide grids, the story exclusions, the KO and slam checks) derive every authored fighter from the roster and its spec.

## Fidelity conventions

- Separate **recovered** source behavior (cite action indices, PCs, opcodes, and engine addresses in comments or `docs/evidence.md`) from **authored training rules**. Keep that distinction when adding features, and record new choices in `docs/evidence.md`.
- The 10 ms tick is recovered evidence. Do not switch to a 60 Hz or frame-based clock.
- Comments prefixed `ponytail:` mark deliberate shortcuts or known gaps against the source.
- When adding a fighter or fixing animation timing, hit-stop, chains, grabs or round endings, use the project skill `.claude/skills/scwu-character-animation`.
- Tests assert exact tick counts and positions (for example `toBeCloseTo(120.084, 3)`). A timing change should update the tests and `docs/evidence.md`'s tables together.
- Vitest hides `console.log` from passing tests; to inspect values from a throwaway probe test, throw them in an `Error`, then delete the probe.
- Browser checks with Playwright write to `.playwright-mcp/`; delete it afterwards.
