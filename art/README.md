# Art

Everything under `art/` is drawn or recorded for this port; nothing here may be cut from the game (the exporter test
compares hashes with `public/assets`). Each folder holds one subject: its tools, prompts and notes, and a `game/` folder
with the files the exporter reads. Every PNG/WAV, in `game/` or not, is DVC-tracked (below) and all text stays in Git,
so a fresh clone holds only the binaries' pointers until `bun run assets:pull` (game art) or `dvc pull -j 4` (all).

## What the exporter reads

The `game/` folders and the individual shared drawings their anchor tables name. `scripts/export_assets.py` and `scripts/authored.py` read:

- `hud/game/en-<stocks>00.png`: the EN read-outs for 7 to 10 stocks (`hud/README.md`).
- `dora/game/name.png`: DoraEmon's name lettering (`dora/README.md`).
- `signs/game/br-chaos.png`, `br-long.png`: the B.R. CHAOS and B.R. LONG signs.
- `<fighter>/game/spec.json` and the files it names for an authored fighter (below).
- A drawing with `source` in `game/anchors.json` uses the existing PNG under the fighter’s `sprites/` or `fx/` folder. The other drawings live in `game/drawings/`. The asset pull, fingerprint and CI archive use `scripts/shared_drawings.py` to include just those extra files.

`stages/game/<stage>.png` (the four B.R. stage backgrounds, `stages/README.md`) is not read yet: HPA-1236 adds the stages.

Drafts, raw drawings, previews, docs and tools stay outside `game/`.

## Binaries in DVC

PNG and WAV files anywhere under `art/`, `game/` included, are tracked by DVC pointers committed to Git, not as Git
payloads; textual metadata (`anchors.json`, `frames.json`, specs) stays in Git, and `src/art-storage.test.ts` enforces
the boundary. In `game/`, a binaries-only folder (`drawings/`, `fx/`, `sound/`) is one directory target and a binary
beside text (`ui/*.png`) a file target; the exporter names any it finds missing. A fresh clone therefore lacks the reference PNGs until the pinned DVC
tools are installed with uv, local auth is configured in the gitignored `.dvc/config.local` — which stores the credential
file _path_ (a post-OAuth tokens JSON under `~/.config/dvc/`), not a token; on a first-ever login it instead holds the
owner-provisioned OAuth client ID/secret and the first pull writes that tokens file — and `dvc pull -j 4` runs — the full setup (incl. activating the venv, so `dvc` resolves on the
path), the `requirements-dvc.txt` pins and the `gdrive_storage` remote are in `AGENTS.md`, "Assets in DVC". Ordinary gameplay development and `bun run validate` need none of
the reference art (only the hand-off and the game art, `bun run assets:pull`); the `itWithArt` full-art scan only sees the files present. In an active worktree, check `dvc status` before
restoring, preserve pending edits and `dvc add` the changed targets (a new text file inside a DVC-tracked directory
needs the target split so the text stays in Git), then `dvc push -j 4` successfully before pushing changed pointers to
Git. Never force a checkout over dirty DVC outputs, never commit credential material, and never run remote GC
(uploaded revisions are retained).

## An authored fighter is a folder

A folder with `game/spec.json` is an authored fighter: a fighter with no original file, built from a donor fighter's
export and its own art. The exporter finds every one (`authored.fighters()`, sorted by folder name) and builds
`generated/<folder>.json`, its `fighter-<folder>` pack, its `sounds/<folder>-<n>.wav` and its face on the CHAR SELECT
sheets at the cell its `seat` names. No script or list names it, so adding the folder is all it takes.

`art/shuwa/README.md`, "The game's spec", is the contract: every key `spec.json` takes and what the exporter checks.
`donor` names one of the donors `main()` registers (`donors` in `scripts/export_assets.py`: RYUKO, SHUWA's, and CHUNG, TOPPA's, and 3-TIMES,
5-TIMES's, from `DONORS`); a new donor is one entry there (a `FIGHTERS` key added to `DONORS` keeps its export), giving its export, the actions its own timeline plays besides its moves (the roots the authored
fighter's shown-image and `cutInputs` checks walk from) and its twins. The roots must hold its guard reactions (RYUKO's
149 to 170, CHUNG's their twins): their `command` events are the only way the walk reaches its Counter Hit. A `seat` is a free
GATE LOCK cell (33, 42, 43 or 44) or a cell that takes a second form (29, 3-TIMES's), each for one fighter, and `player` is the
fighter's own number (50 up, never reused), which story and B.R. seatings hold.

The game side is in the spec too: its `game` block (command keys, back dash, button labels, the select screens its seat
opens in, its low-life supers) travels in the export, and a `story` block (the fighter whose route its story mode runs and
the authored partner who takes that fighter's partner's place) makes its story: the exporter builds the scenario from the
route fighter's own (`"story": "boss"` is a boss's story instead, which the game's code builds). The exporter is the one check of it: it refuses a spec that lacks a
setting (naming it), copies the spec's `name`, `donor`, `seat` and `player` beside the block, adds the name image its lettering
replaces (found in the donor's select programs) and writes each fighter's entry to `generated/authored.json`, which
`src/game/authored.ts` reads as it is. The game takes the fighter's reactions from its donor (`styleOf` in `match.ts`).
What else a new fighter needs is its roster line in `src/game/characters.ts`, its tests and its guide page (`AGENTS.md`,
"Adding an authored fighter").

## The fingerprint

The exporter's up-to-date stamp (`.inputs`) takes in the exporter fingerprint. It covers the exporter's code (`scripts/*.py`)
and every file under any `art/*/game/` folder, each list sorted by path bytes, dotfiles, files in a dot-folder and
symlinks left out: one `<sha256>  <path>` line a file, and the sha256 of those lines, so a renamed file or folder moves
it too. A dot-folder is no fighter either. `scripts/fingerprint.sh` is the one place it is worked out; `exporter()` in `export_assets.py` and
`exporterSha` in `src/game/testing.ts` run it. So a new exporter file or a new `game/` folder joins with no list to edit,
and a doc beside `game/` never moves it (no re-export). A change under any `game/` folder moves it, even for
a folder the exporter does not build yet (one with no `spec.json`).
