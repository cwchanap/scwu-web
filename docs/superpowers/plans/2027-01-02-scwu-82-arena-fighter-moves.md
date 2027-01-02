# SCWU-82 — Implementation plan

[Design spec](../specs/2027-01-02-scwu-82-arena-fighter-moves-design.md) · [Plane SCWU-82](https://app.plane.so/cwchanap/projects/d74fcd8c-da4b-4c27-b837-11af8e6edbf7/issues/5cec7abf-2a7f-489b-a5b9-97ed46d347c3/)

**Goal:** the arena's accessible name announces the moves of the fighter each player is using, on that player's current keys, in all three languages.

**Delivery:** one PR. No change to gameplay, bindings, the scene, `GameStatus` or visible controls.

## Work

### 1. Move the button names and rules into one module

- [ ] Create `src/game/controlText.ts` with the original fighters' button names and the "does this fighter use this control" rule from `App.svelte`, unchanged.
- [ ] Make the touch pad read it. Keep the select screens' button set and "Form" label in `App.svelte`.
- [ ] Export the ordered attack-button list from the new module. Use it for the touch pad's `attack-control` class and for the arena's move list.
- [ ] Move `arenaControlsLabel` there from `input.ts`, and its tests from `input.test.ts` to `controlText.test.ts`. Keep `controlText.test.ts` out of `vitest.fast.config.ts`, since it needs the export.

### 2. Announce each seat's own moves

- [ ] Add the shared sentence, the list item and the separator to `en.ts`, `ja.ts` and `zh-hant.ts`.
- [ ] Choose the sentence by seat as the spec's table says: Ryuko's and 5-TIMES's as they are, the shared one for the rest, and the shared one with only punch and kick when there is no live battle.
- [ ] Leave out controls the fighter does not use.
- [ ] End the shared sentence with a neutral "Some moves use motion commands" in each language, with no promise of supers.

### 3. Refuse an unnamed move on `iori` or `ex`

- [ ] `scripts/authored.py`, `game_settings`: refuse a spec that has `iori` or `ex` in `game.keys` without a non-empty label in `game.labels`, naming the setting as the other refusals do.
- [ ] `src/exporter.test.ts`: add a missing and an empty label to the existing `game_settings` refusal checks.

### 4. Tests

- [ ] Unit, `controlText.test.ts`:
  - DELTA's moves on default and remapped keys, in each language.
  - Two different fighters in a joined VS, each on their own keys, including an unbound one.
  - A fighter with no EX (SAIBA) and one with no throw or Hit Up (ZAKU): those keys are not mentioned.
  - DoraEmon and TRAINING, whose punch, kick and throw have names of their own. TRAINING's text says some moves use motion commands and never mentions supers, in each language.
  - Every fighter but Ryuko and 5-TIMES: the announced moves are exactly the attack buttons the fighter uses.
  - Every fighter but Ryuko: the name on `iori` never comes from the plain `touch.iori` text, and the one on `ex` comes from `touch.ex` only for a fighter in `EX_MODE` (`matchActors.ts`). SAKUYA, SOU and FENG have "Iori" as their own label, so the check is on where the name comes from, not its wording.
  - No seats, solo and joined (`versus` true, as on character select with 2P in): pin the whole text. It names punch and kick and no other move, each player on their own keys.
  - Ryuko's and 5-TIMES's existing expectations, unchanged once Ryuko is passed as the seat.
- [ ] Browser, in the specs under `e2e/unconfigured/` that already boot each setup. Read the page's accessible name and game status, with no new scene hooks.

| Spec                                                   | Adds                                                                                      |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `delta.spec.ts`, from `bootDelta`                      | DELTA's default name, the remap, both other languages, and the return to character select |
| `delta.spec.ts`, a `hasTouch` test                     | DELTA's touch buttons read Crash intrude and Lance wall                                   |
| `two-forms.spec.ts`, the 5-TIMES to Ryuko's Story test | One check at the character select between them                                            |
| `local-versus.spec.ts`, the two-pad test               | Two different fighters, and each player's part of the name                                |

### 5. Docs

- [ ] `AGENTS.md`: add `controlText.ts` to the `src/game/` list, and say there that a fighter's button labels are also what the arena announces.
- [ ] `art/shuwa/README.md`, "The game's spec": a move on `iori` or `ex` needs its entry in `labels`.
- [ ] `README.md`, `docs/gameplay.md` and `docs/evidence.md` need no change: no rule or visible control changes.

## Acceptance (automated, through Playwright or a browser MCP)

Desktop Chromium is enough; nothing here is platform-specific.

- [ ] **DELTA in VS.** Start VS with DELTA. The arena's accessible name contains "F for Crash intrude" and "E for Lance wall", and neither "IORI" nor "EX mode". Remap both keys in Menu → Controls, return to the match, and the name has the new keys and no longer has the old ones.
- [ ] **Two players.** In the two-pad test, Pad 2 still moves right to ZOMA and Pad 1 moves on to KIKI, with the independent-cursor checks kept. Player 1's part names Tatumaki on 1P's key and no EX move; Player 2's names Dragon 2 and G Beam on 2P's keys.
- [ ] **No stale moves.** Returning from a DELTA match to character select drops his moves. In the 5-TIMES test, the character select announces punch and kick but no other move, and Ryuko's Story battle then announces "F for IORI".
- [ ] **5-TIMES kept.** The existing RED WAKE and CATCH UP check passes unchanged.
- [ ] **Languages.** With DELTA in a match, switch to 日本語 and 繁體中文. The name changes language and still has Crash intrude and Lance wall on the right keys.
- [ ] **Visible controls unchanged.** There is no mock-up because nothing visible changes. The `hasTouch` test checks in CI that DELTA's buttons read Crash intrude and Lance wall. Once, before the PR is ready, capture a DELTA battle at a touch size on the base commit and on the PR, with the same viewport and the `bootDelta` setup. The touch buttons match in key caps, labels, order and styling. Attach the pair to the PR.
- [ ] **Full run.** `bun run validate` and `bun run e2e` pass on the final commit.
