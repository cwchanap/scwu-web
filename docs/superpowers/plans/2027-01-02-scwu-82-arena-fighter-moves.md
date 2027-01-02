# SCWU-82 — Implementation plan

[Design spec](../specs/2027-01-02-scwu-82-arena-fighter-moves-design.md) · [Plane SCWU-82](https://app.plane.so/cwchanap/projects/d74fcd8c-da4b-4c27-b837-11af8e6edbf7/issues/5cec7abf-2a7f-489b-a5b9-97ed46d347c3/)

**Goal:** the arena's accessible name announces the moves of the fighter each player is using, on that player's current keys, in all three languages.

**Delivery:** one PR. No change to gameplay, bindings, the scene, `GameStatus` or visible controls.

## Work

### 1. Move the button names and rules into one module

- [ ] Create `src/game/controlText.ts` with the original fighters' button names and the "does this fighter use this control" rule from `App.svelte`, unchanged.
- [ ] Make the touch pad read it. Keep the select screens' button set and "Form" label in `App.svelte`.
- [ ] Move `arenaControlsLabel` there from `input.ts`, and its tests from `input.test.ts` to `controlText.test.ts`. Keep `controlText.test.ts` out of `vitest.fast.config.ts`, since it needs the export.

### 2. Announce each seat's own moves

- [ ] Add the shared sentence, the list item and the separator to `en.ts`, `ja.ts` and `zh-hant.ts`.
- [ ] Choose the sentence by seat as the spec's table says: Ryuko's and 5-TIMES's as they are, the shared one for the rest, and the shared one with only the common moves when there is no live battle.
- [ ] Leave out controls the fighter does not use.

### 3. Tests

- [ ] Unit, `controlText.test.ts`:
  - DELTA's moves on default and remapped keys, in each language.
  - Two different fighters in a joined VS, each on their own keys, including an unbound one.
  - A fighter with no EX (SAIBA) and one with no throw or Hit Up (ZAKU): those keys are not mentioned.
  - Every fighter but Ryuko and 5-TIMES: the announced moves are exactly the touch pad's attack buttons, and the text never says "IORI" or "EX mode" unless that is the button's name.
  - No seats: only the shared moves.
  - Ryuko's and 5-TIMES's existing expectations, unchanged once Ryuko is passed as the seat.
- [ ] Browser, in the existing specs under `e2e/unconfigured/`: the three flows under "Acceptance" below. Extend `two-forms.spec.ts` and `local-versus.spec.ts` where they already play the flow. Read the page's accessible name and game status, with no new scene hooks.

### 4. Docs

- [ ] `AGENTS.md`: add `controlText.ts` to the `src/game/` list, and say there that a fighter's button labels are also what the arena announces.
- [ ] `README.md`, `docs/gameplay.md` and `docs/evidence.md` need no change: no rule or visible control changes.

## Acceptance (automated, through Playwright or a browser MCP)

Desktop Chromium is enough; nothing here is platform-specific.

- [ ] **DELTA in VS.** Start VS with DELTA. The arena's accessible name contains "F for Crash intrude" and "E for Lance wall", and neither "IORI" nor "EX mode". Remap both keys in Menu → Controls, return to the match, and the name has the new keys and no longer has the old ones.
- [ ] **Two players.** Join a local VS with different fighters, one of them DELTA. Each player's part names their own fighter's moves on their own keys.
- [ ] **No stale moves.** In one session, go from a DELTA match to character select, then to Ryuko's Story. The select screen announces neither DELTA's moves nor IORI, and the Story battle announces "F for IORI" with none of DELTA's moves.
- [ ] **5-TIMES kept.** The existing RED WAKE and CATCH UP check passes unchanged.
- [ ] **Languages.** With DELTA in a match, switch to 日本語 and 繁體中文. The name changes language and still has Crash intrude and Lance wall on the right keys.
- [ ] **Visual parity.** The ticket has no mock-up because nothing visible changes. Capture a paused DELTA battle on the base commit and on the PR, with the same `?seed=`, at a desktop size and at a touch size where the buttons show. The button labels are identical and the screenshots show no difference in the controls. Attach both pairs to the PR.
- [ ] **Full run.** `bun run validate` and `bun run e2e` pass on the final commit.
