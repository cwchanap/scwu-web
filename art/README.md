# Committed art

Everything under `art/` is drawn or recorded for this port; nothing here may be cut from the game (the exporter test
compares hashes with `public/assets`). Each folder holds one subject: its tools, prompts and notes, and a `game/` folder
with the files the exporter reads.

## What the exporter reads

Only `game/` folders. `scripts/export_assets.py` and `scripts/authored.py` read:

- `hud/game/en-<stocks>00.png`: the EN read-outs for 7 to 10 stocks (`hud/README.md`).
- `dora/game/name.png`: DoraEmon's name lettering (`dora/README.md`).
- `signs/game/br-chaos.png`, `br-long.png`: the B.R. CHAOS and B.R. LONG signs.
- `<fighter>/game/spec.json`, with the files it names: an authored fighter (below).

Drafts, raw drawings, previews, docs and tools stay outside `game/`.

## An authored fighter is a folder

A folder with `game/spec.json` is an authored fighter: a fighter with no original file, built from a donor fighter's
export and its own art. The exporter finds every one (`authored.fighters()`, sorted by folder name) and builds
`generated/<folder>.json`, its `fighter-<folder>` pack, its `sounds/<folder>-<n>.wav` and its face on the CHAR SELECT
sheets at its `seat`. No script or list names it, so adding the folder is all it takes.

`art/shuwa/README.md`, "The game's spec", is the contract: every key `spec.json` takes and what the exporter checks.
`donor` names one of the donors `main()` registers (`donors` in `scripts/export_assets.py`: RYUKO, SHUWA's, and CHUNG, TOPPA's, from
`DONORS`); a new donor is one entry there (a `FIGHTERS` key added to `DONORS` keeps its export), giving its export, the actions its own timeline plays besides its moves (the roots the authored
fighter's shown-image and `cutInputs` checks walk from) and its twins. The roots must hold its guard reactions (RYUKO's
149 to 170, CHUNG's their twins): their `command` events are the only way the walk reaches its Counter Hit. A `seat` is one of the grid's
GATE LOCK cells (42 to 44), each for one fighter.

The game side is in the spec too: its `game` block (command keys, back dash, button labels, the select screens its seat
opens in, its low-life supers) travels in the export. The exporter is the one check of it: it refuses a spec that lacks a
setting (naming it), copies the spec's `name`, `donor` and `seat` beside the block, adds the name image its lettering
replaces (found in the donor's select programs) and writes each fighter's entry to `generated/authored.json`, which
`src/game/authored.ts` reads as it is. The game takes the fighter's reactions from its donor (`styleOf` in `match.ts`).
What else a new fighter needs is its roster line in `src/game/characters.ts`, its tests and its guide page (`AGENTS.md`,
"Adding an authored fighter").

## The fingerprint

The R2 bundle the deploy fetches is named by the exporter fingerprint. It covers the exporter's code (`scripts/*.py`)
and every file under any `art/*/game/` folder, each list sorted by path bytes, dotfiles, files in a dot-folder and
symlinks left out: one `<sha256>  <path>` line a file, and the sha256 of those lines, so a renamed file or folder moves
it too. A dot-folder is no fighter either. `scripts/fingerprint.sh` is the one place it is worked out; `exporter()` in `export_assets.py` and
`exporterSha` in `src/game/testing.ts` run it. So a new exporter file or a new `game/` folder joins with no list to edit,
and a doc beside `game/` never moves it (no new bundle, no upload). A change under any `game/` folder moves it, even for
a folder the exporter does not build yet (one with no `spec.json`).
