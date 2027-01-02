# SCWU-82 — Announce the active fighter's moves in the arena screen reader controls

- **Plane:** [SCWU-82](https://app.plane.so/cwchanap/projects/d74fcd8c-da4b-4c27-b837-11af8e6edbf7/issues/5cec7abf-2a7f-489b-a5b9-97ed46d347c3/)
- **Origin:** [review comment on PR #145](https://github.com/cwchanap/scwu-web/pull/145#discussion_r5069466833)
- **Checked against main:** `44b768f` (2027-01-02)
- **Delivery:** one PR
- **Design review:** [first](https://github.com/cwchanap/scwu-web/pull/168#pullrequestreview-6591085371) and [second](https://github.com/cwchanap/scwu-web/pull/168#pullrequestreview-6591343768) reviews on PR #168, all findings folded in
- **Implementation plan:** [2027-01-02-scwu-82-arena-fighter-moves.md](../plans/2027-01-02-scwu-82-arena-fighter-moves.md)

## Problem

The arena's accessible name lists the keys and what they do. It has a sentence for 5-TIMES and uses Ryuko's for everyone else, so a DELTA player hears "F for IORI" and "E to switch EX mode" when those keys play Crash intrude and Lance wall. The touch buttons already show the right names.

I compared Ryuko's sentence with the buttons each of the 50 fighters has on main. Besides Ryuko and 5-TIMES, it is right only for SAKUYA, SOU and FENG, whose move is also called Iori. It is wrong for the other 45:

| What Ryuko's sentence says    | Where it is wrong                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------ |
| The `iori` key plays IORI     | 40 fighters have another move on it; ZAKU, PAC-HELO, GOLF, ASURA and TRAINING have no move on it |
| The `ex` key switches EX mode | 12 fighters have another move on it; 23 have no move on it, SAIBA among them                     |
| The `hitUp` key is Hit Up     | 10 have none (3-TIMES, Z-MEGA, SHIN-Z, ZAKU, PAC-HELO, GOLF, ASURA, TTRO, ASTROMAN, RARIO)       |
| The `throw` key grabs         | ZAKU, PAC-HELO, GOLF, ASURA and RARIO have none                                                  |

Every fighter has punch, kick and dash, and every dash command also takes a double tap.

## Scope

In scope:

- The arena names the moves of the fighter in each human seat, on that seat's current keys, in English, Japanese and Traditional Chinese.
- A key that does nothing for the fighter is left out.
- With no battle on screen (title, select screens, loading), the arena names only punch and kick, which every fighter has, so nothing from the last match or from Ryuko is announced.
- Ryuko's and 5-TIMES's sentences stay word for word.
- An authored fighter cannot be exported with a move on `iori` or `ex` and no name for it.

Not in scope:

- Gameplay, key bindings, and the look or text of any visible control.
- Translating move names. Touch buttons show them in English in every language, and the arena says the same name.
- A sentence per fighter, follow-up hints for other fighters, motion inputs, or pad and touch wording. The guide page covers the moves.
- Announcing CPU opponents, allies or later B.R. entrants.
- The touch pad's choice of fighter. It follows the Menu's fighter, which a Story pick leaves as it was, so after a VS match its labels can name the wrong fighter in Story. That is a visible change, so it needs its own ticket. The arena uses the live seats and is not affected.

## Design

### One source for what a button does

`App.svelte` holds both the original fighters' button names and the rule for which buttons a fighter has. Both move, unchanged, to a new module, `src/game/controlText.ts`, together with `arenaControlsLabel` from `input.ts`. It answers three questions:

1. Does this fighter use this control?
2. What is the move on it called? The fighter's own name (the spec's `labels` for an authored fighter, the moved table for an original), else the control's plain name from the `touch` dictionary.
3. What does the arena announce for these bindings and seats?

The touch pad and the arena both read it, so a fighter's button has one name in both. It also holds the ordered list of attack buttons, which the touch pad's styling and the arena's move list share. `App.svelte` keeps what belongs to the select screens: its button set there and the "Form" label.

The label cannot stay in `input.ts`. It now needs the fighters' command tables, which need the asset export, and `input.test.ts` runs in the pre-commit suite without one. Moving it also leaves `input.ts` with no dictionary import.

### No silent "IORI" or "EX mode"

A control with no name of its own falls back to the plain one: "IORI" on `iori`, "EX mode" on `ex`. That is right for Ryuko's IORI and for the 13 originals that have an EX mode and no other name for it. No authored fighter has either, so a new one whose spec forgets a label would bring this bug back on both the touch pad and the arena.

`game_settings` in `scripts/authored.py`, the one check of a spec's settings, therefore refuses a spec that binds `iori` or `ex` without a non-empty label for it. All five current specs pass. With that, a new authored fighter is announced correctly from its spec alone.

### Choosing the sentence

| Seat's fighter        | Sentence                                             |
| --------------------- | ---------------------------------------------------- |
| Ryuko                 | Today's (`arena.keys`, `arena.keysLast`)             |
| 5-TIMES               | Today's (`arena.fivetimes`)                          |
| Any other             | New shared sentence, filled with the fighter's moves |
| None (no live battle) | The same shared sentence with punch and kick only    |

The new sentence covers moving, jumping, crouching, guarding, the list of moves, dashing and motion commands. It does not promise a double jump, air dash, chase or follow-up, which vary by fighter, nor supers, which TRAINING lacks. For DELTA at the default keys:

> Training arena. A and D to move, W to jump, S to crouch, hold back to guard, G for Punch, H for Kick, J for Throw, K for Hit Up, F for Crash intrude, E for Lance wall, Left Shift or double-tap left or right to dash. Some moves use motion commands. P to pause.

Each dictionary gains three `arena` entries: the sentence, one "key for move" item and the list separator. `bun run check` fails if a language lacks one.

### Seats and keys

`App.svelte` already passes the live match's seats, and the scene already clears them whenever a screen or a load covers the match. Seat 0 is 1P, and in a joined VS seat 1 is 2P, so no change to `GameStatus` or the scene is needed. When 2P has joined but no match is live (character select, loading), both players get punch and kick on their own keys. The key rules stay: solo play falls back to 2P's key when 1P's is cleared, VS keeps the seats apart, and an unbound key reads as unbound.

## Trade-offs

- **Shared sentence over one per fighter.** It says less about how a move works, but it covers the whole roster with three texts per language.
- **Move names stay English in Japanese and Chinese.** This matches the buttons on screen. Translated names would need a new table of about 60 names in each language.
- **The label's tests leave the pre-commit suite.** They still run in the full suite and in CI.
