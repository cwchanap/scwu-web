# HPA-1050 — SAIBA's wind: a whole-stage rule, a HUD arrow and a practice option

- **Linear:** [HPA-1050](https://linear.app/cwchanap/issue/HPA-1050/saibas-wind-a-rule-for-the-whole-stage-a-hud-arrow-and-a-practice)
- **Reviewed against main:** `7192d105` (2026-12-20)
- **Design reviews:** [#123 review 6432365460](https://github.com/cwchanap/scwu-web/pull/123#pullrequestreview-6432365460) and [#123 review 6432580767](https://github.com/cwchanap/scwu-web/pull/123#pullrequestreview-6432580767). Every finding is folded in below.
- **Mockups (on the ticket):** `saiba-wind.png` (the rule sketch, HUD arrow under the clock), `menu-wind-option.html` / `menu-wind-option.png` (the Match tab's Wind row)
- **Delivery:** one draft PR on `jack65786656/hpa-1050-saibas-wind-a-rule-for-the-whole-stage`. These documents come first, then the implementation and acceptance in the same PR.
- **Implementation plan:** [2026-12-20-hpa-1050-saiba-wind.md](../plans/2026-12-20-hpa-1050-saiba-wind.md)

## Goal and boundaries

One wind blows across the whole stage. It is off, right or left, and normal or gale. It belongs to the match, not to a fighter, so it keeps its direction when the fighters change sides. This ticket builds the wind as a rule on its own, with a free-practice option that turns it on for any two fighters. That lets the owner try it on the cast before any SAIBA art is paid for.

**In scope**

- `src/game/wind.ts`: a light module with the wind's types, its numbers in one table and the Menu order. It has no runtime imports, so the Menu and `profile.html` can read it.
- `src/game/rules/wind.ts`: the rule, plus two plain calls for the later SAIBA tickets (`turnWind`, `startGale`).
- A few one-line hooks in `match.ts`: the fighters' motion pass (`travel`), the objects' motion pass (`moveObjects`), a `wind` field, and `usePractice`.
- The HUD read-out through `rules/index.ts`: an arrow under the clock and faint streaks that drift across the screen, all drawn in code in `hud.ts`.
- The Menu's Match tab gets a practice-only Wind row (Off, Right, Left, Gale right, Gale left). It is saved on the device.
- Unit tests, one e2e spec, and the docs (`docs/gameplay.md`, `docs/evidence.md`).

**Out of scope (YAGNI or later tickets)**

- SAIBA, her moves, and anything that turns the wind during a match (HPA-1051, HPA-1052). Only the calls those tickets will use are added here.
- Wind in VS, Vs. CPU, story or B.R. These stay windless until SAIBA brings the wind.
- Art and sound. The arrow and streaks are code-drawn placeholders that SAIBA's art may replace.
- CPU changes. The CPU walks, jumps and shoots as before, and the wind acts on it as it acts on a player.
- Saving the other practice options on the device. The ticket says the wind is "saved on the device like the other practice options", but today only cheats and controls are saved. Max stock, Low health and the partner last only across resets (`docs/gameplay.md`). Only the Wind setting is saved. Saving the others is a separate change if the owner wants it.

## The rule (authored)

All distances are canvas px, the units `Match` uses (1.5 × source px). One tick is 10 ms.

| Applies to                                                      | Normal                                    | Gale                                                                   |
| --------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------- |
| Plain walking and dashing                                       | ±20% of the fighter's own speed this tick | ±40%                                                                   |
| A body in free flight (jump, launch, knockback through the air) | drifts 60 px/s downwind (0.6 px/tick)     | 120 px/s (1.2 px/tick)                                                 |
| Shots, anyone's                                                 | ×1.5 downwind, ×0.5 upwind                | ×2 downwind. Upwind it flies at ×0.5 for 150 px, then stalls and drops |

The ticket's "about 150 px" is kept as 150. Every number is a starting value. They all live in one exported `WIND` table in `src/game/wind.ts` so they can be tuned after play. The Menu's description line reads them from the same table.

### Where the wind acts, and where it does not

Moves in this game are scripts that place the fighter step by step. The wind only adds to motion the fighter's own physics makes. It never adds to a scripted position. In code, three cases add a push:

1. **Walking**: `f.action` is `'walk'` or `'backwalk'` and `f.moving` is a number (the free state's walk, `Match.move`). Push = `|f.moving| × k × dir`. With `k = 0.2`, a downwind walk is 1.2× and an upwind walk 0.8×.
2. **Dashing**: `f.action === 'script'`, `f.entry` is the fighter's dash or back-dash command entry, and `f.branch` is a timeline that entry's dash scripts can reach. These entries are `KEYS[who]`'s `'dash'` entry and `BACK_DASH[who]` (`commands.ts`). A typed → → enters the same entry, so it counts too. The branch test matters because the entry survives chained scripts: a victim hit out of the dash whose reaction plays as a timeline keeps it, but that reaction is no dash. The dash script's own branches — its landing and follow-ons — still count. Push = `|f.vx| × k × dir`.
3. **Free flight**: `f.moving === 'velocity'`, `f.action` is none of `'script'`, `'superHeld'`, the shared `guards` set, `'win'`, `'draw'` or `'koLand'`, and `f.held` is not set. This covers jumps, falls and reaction launches or knockbacks through the air. Held victims and every guard are left out. So are the result timelines: `rollResult` also sets `moving = 'velocity'` for a win, a draw or a branched KO landing that moves by op 0x01, even on the ground. Push = `drift × dir`.

Everything else gets no push. That covers every scripted skill, super, throw or grab (AKUMA SP, DoraEmon's Hug and SHUWA's GIANT STEP included), held victims, win and draw animations, ground knockback slides, guards and the intro. The push goes through `placeX` like the fighter's own motion, so walls clamp it, and `stopped` and `transfer` account for it as they do today.

**Shots** are objects owned by a fighter (`owner >= 0`) that are not stage layers, screen-space objects, followers or afterimage bodies (`!e.stage && !e.screen && !e.follow && !e.echo`). A shot also carries a box (`e.box` or any of `e.boxes`) and moves sideways (`e.vx !== 0`). The wind adds `|e.vx| × s × dir` after the object's own motion. Here `s = 0.5` (1.0 in a gale). An object held by a super's freeze (`rules/freeze.ts`) has no box and no velocity, so it is left alone.

**Gale stall.** In a gale, a shot moving upwind travels at ×0.5. A per-shot record, `Effect.wind = { travel, fall, stalled }`, adds up how far it has gone. Once `travel` passes 150 px, `stalled` is set and stays set. `windShot` then works in this order:

1. **A stalled shot comes first,** before the `vx !== 0` test and before the wind-off test. Zeroing its `vx` must not drop it from the rule on the next tick, and turning the wind off or round must not leave it hanging in the air.
2. **A stalled shot stays still if it is held or spent.** If a super's freeze holds it (`e.held`, `rules/freeze.ts`) or it has no box left (an `onHit` explosion), the rule does nothing that tick. The freeze then holds it still, and an explosion does not fall.
3. **Otherwise it stalls and falls.** The rule takes back this tick's sideways move (`e.x -= e.vx`) and zeroes `e.vx` and `e.ax`, so a script that rewrites `vx` cannot revive it. Then `fall += 0.24` (the engine's fall gravity, px/tick²) and `e.y += fall`.
4. **The floor ends it.** Once a stalled shot is at or below the floor (`e.y >= 0`), unheld and with no hit or guard handler queued (`e.pending === undefined`), `windShot` returns `true` and `moveObjects` deletes it through `Match.delete`. Its slot then frees as any deleted object's does. A stalled shot never lands, so no landing handler (slot 1) plays. This matters for bouncing shots: RARIO's fire (164) lands into fire bunce (165), which hops up and installs 165 as its landing handler again. A growing fall would soon outrun the hop, land it every tick at y 0 inside the world bounds, and keep slot 0 taken, so every later Fire ball would enter P (158) instead. A shot that has not stalled bounces and lands exactly as today. A stalled shot held by a freeze or with a handler queued is deleted on a later floor crossing, once neither is true.

**Known simplifications** (marked `ponytail:` in code):

- An air attack pressed during a jump is a `'script'`, so it does not drift. The jump drifts again only if the fighter falls freely afterwards.
- A grab super whose own unattached objects move with a box would be pushed. The equivalence tests below catch this. If one does, also exclude objects whose owner holds a victim (`fighters[e.owner].grabbed`).

## Architecture

### `src/game/wind.ts` (new, no runtime imports)

The light module, in the pattern of `src/game/cheats.ts` and `src/game/stages.ts`. `src/menu.ts`, `matchTypes.ts` (types only) and `rules/wind.ts` import it. `rules/wind.ts` needs `KEYS`, `BACK_DASH` and `entriesOf` from `commands.ts`, which imports `CHARACTERS` (every fighter's export), and the export's `script`/`exported` lookups for the dash scripts' branches. If the Menu's numbers lived there, `src/menu.ts` and the separate `profile.html` entry that imports it would load the whole roster.

```ts
export type WindSetting = 'off' | 'right' | 'left' | 'galeRight' | 'galeLeft';
export interface Wind {
  dir: -1 | 0 | 1;
  gale: boolean;
}
export const WIND_OFF: Wind;
export const WIND = {
  walk: 0.2,
  drift: 0.6,
  shot: 0.5,
  stall: 150,
  fall: 0.24,
}; // gale doubles walk, drift and shot
export const WIND_SETTINGS: readonly WindSetting[]; // Menu order: off, right, left, galeRight, galeLeft
```

### `src/game/rules/wind.ts` (new)

Pure functions over the state the match holds, like `rules/clock.ts` and `rules/freeze.ts`. It imports the light module and `commands.ts`.

```ts
export function practiceWind(
  match: { mode: Mode; versus: boolean },
  setting: WindSetting,
): Wind; // OFF outside free practice
export function turnWind(match: WindMatch): void; // flips dir; no-op while off (for BE STILL, ADVENT…)
export function startGale(match: WindMatch): void; // gale on; no-op while off (for 30% life)
export function windPush(match: WindMatch, f: Fighter): number; // extra canvas px for travel()
export function windShot(match: WindMatch, e: Effect): boolean; // adjusts e.x / e.y (and a stall's vx, ax) after moveObjects' motion; true once a stalled shot reaches the floor
export function windShown(match: WindMatch): Wind | undefined; // HUD read-out; undefined while off
```

`WindMatch` is `{ wind: Wind }`. `dashesOf(who)` is built once per fighter from `KEYS`, `BACK_DASH` and `entriesOf`: the dash command entries plus the timelines their stance actions can reach through the script's own branches.

### `match.ts` (one-line hooks)

- Field: `wind: Wind = WIND_OFF;`
- `usePractice(options: PracticeOptions)` sets `this.practice` and `this.wind = practiceWind(this, options.wind)`. The scene calls it in place of its two direct `match.practice = …` assignments (`scene.ts` `setPractice` and the reset path), so a change takes effect at once and survives a reset. `PracticeOptions` gains `wind: WindSetting`. The Match default stays `'off'`.
- `travel(f)`: `placeX(f, f.x + f.vx + windPush(this, f), …)` and `placeX(f, f.x + f.moving + windPush(this, f), …)`. Both lines already sit inside `hitStop === 0`, so a stopped fighter gets no push.
- `moveObjects()`: `if (windShot(this, e)) this.delete(e);` right after `e.y += e.vy`, inside the `hitStop === 0` block. `delete` already handles an object removed mid-pass: `moveObjects` walks its own sorted copy, and the next step pass frees the slot.

With `wind.dir === 0`, `windPush` returns 0 and `windShot` does nothing to an unstalled shot. A shot can stall only in a gale, so the existing suites, which never set the wind, run as today.

### HUD (`rules/index.ts` → `hud.ts`)

- `rules/index.ts` re-exports `windShown` beside `readout`, and its header comment names `rules/wind.ts`.
- `hud.ts` adds two code-drawn elements, both with `scrollFactor 0`. `createHud` makes them after every object it makes today, so `hud.test.ts`'s `hudScene()` fake, which finds texts and rectangles by the order they were made, keeps its indices.
  - **Arrow:** a text tag `WIND ▶` or `WIND ◀`, centred at source (320, 58), at `screenDepth(0x19)` with the CHEAT tag and the CHAOS counter. That sits under the clock, between the CHEAT tag (y 44) and the B.R. CHAOS counter (y 72), which never shows in free practice. It uses the CHEAT tag's style in pale cyan `#7fe3ff`. In a gale it is doubled (`WIND ▶▶`) and brighter (`#e0fbff`, a thicker stroke).
  - **Streaks:** a pool of 12 thin rectangles across the play area at `screenDepth(0x10)`. That is above the stage backgrounds (z 0x0c) and below the HUD bars (0x12–0x15) and the fighters (0x50), since `depthOf` orders world and HUD by the same priority. Each is placed from `match.ticks` (no randomness, and it stops while paused) and moves the wind's way at 6 px/tick with alpha 0.15. In a gale they move at 12 px/tick with alpha 0.3 and are thicker.
- Both hide while `windShown` is undefined, so with the wind off nothing new is drawn.

### Menu, App and device save

- `src/menu.ts` imports only `src/game/wind.ts` for the wind: `WIND_KEY = 'scwu.wind'`, `loadWind(read)` (an unknown or failed read gives `'off'`) and `saveWind(write, setting)`, beside `loadCheats`/`saveCheats`. Also `windStep(setting, ±1)`, which wraps through `WIND_SETTINGS` as `stageStep` does, and `windLabel` / `windNote`. The note is built from `WIND`, for example "Blows right. Walking and dashing ±20%, bodies in the air drift 60 px/s, shots ×1.5 with it and ×0.5 into it."
- `Menu.svelte`: inside `.practice-only`, a `data-row` Wind card in the Stage card's shape. It holds a small arrow box (`→`, `←`, `⇉`, `⇇`, or `–` for off), the label, the note, and a `data-step` span with `data-minus` / `data-plus` buttons, disabled by `optionsDisabled`. The existing ↑ ↓ focus, ← → step and pad handling reach it with no new code. A short help line under it, as in the mockup.
- `App.svelte`: `practice.wind` starts from `loadWind` in `onMount`. `createGame` takes no practice options and `TrainingScene` starts from the Match's defaults, so right after `createGame`, beside `session.scene.setCheats(saved)`, App calls `session.scene.setPractice(practice)`. A reload then plays the saved wind, not just shows it in the Menu. `setPractice` calls `saveWind` when `wind` changes.

### Trade-offs

- **Displacement, not velocity.** The wind adds px in the motion passes and never writes `vx` or `vy` on a fighter. Recovered velocities, scripts' op 0x01 reads and reaction tables stay as they are, and switching the wind off cannot leave anything behind. The one exception is a stalled shot: its `vx` and `ax` are zeroed on purpose, and it is deleted when it reaches the floor.
- **Classification by state, not a per-move list.** The three fighter cases read state the match already keeps (`action`, `moving`, `entry`, `branch`). No fighter table is added, so every fighter, authored ones included, works with no data change.
- **No new HUD art or Svelte component.** The arrow and streaks live in `hud.ts`, and the Wind row reuses the Stage card's markup and stepping.

## Risks

- **A grab super's own shots** could be pushed (see the simplifications). The equivalence tests decide this.
- **Very slow shots upwind** at ×0.5 still advance, so nothing hangs at the spawn point.
- **Device save** makes Wind the only practice option kept across reloads. The PR description flags this for the owner.
