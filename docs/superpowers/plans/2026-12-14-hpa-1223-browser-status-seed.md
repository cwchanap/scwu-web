# HPA-1223 — Implementation plan

[Design spec](../specs/2026-12-14-hpa-1223-browser-status-seed-design.md) · [Linear issue](https://linear.app/cwchanap/issue/HPA-1223/browser-tests-read-the-games-status-text-and-a-run-can-take-its-seed)

One draft PR covers design, implementation and evidence. The checklist below is pending.

## 0. Establish the baseline

- [ ] Compare current main with `e5851180`. Check `AGENTS.md`, seed draws, `initialStatus` imports and all `__scwuScene` consumers. Preserve the existing guarded publisher and `__SCWU_E2E__` for controls, local-versus, Delta and Toppa. The scoped exception to Linear is documented in the design.
- [ ] Follow `AGENTS.md` for the pinned uv environment and Drive authorization. Run `bun install`, `bun run assets:pull` and `bun run assets`. Keep credentials, generated assets and runtime payloads out of Git.
- [ ] Run the affected specs on main and record the delayed-pack duration.

## 1. Wire the seed

- [ ] Test `parseSeed(search)` in `src/game/runSeed.ts` with absent, blank, zero, ordinary, maximum uint32, overflow, signed, fractional, exponent and malformed input. Parse once in `src/App.svelte` and pass the optional seed through `createGame` to `TrainingScene`.
- [ ] In `src/game/scene.ts` move boot Match construction and the dependent practice and idle initializers into the constructor in that order. Use the supplied seed with a nullish fallback at the five existing draws (baseline lines 292, 1128, 1184, 1684 and 1690). Pass it to both Story constructors (1045 and 1067). Keep cosmetic RNG independent.
- [ ] Extend `scene.test.ts` seed spies for zero, omitted and invalid input, generated CHAOS and boss LONG lineups, ordinary routes, reset, demos and retry. Verify unseeded draw order and counts. Continue must reuse the same steps. Keep same-seed and different-seed permutations in `br-chaos.test.ts`, including the pinned Ryuko runs at 7 and 8.

## 2. Publish accessible game state

- [ ] Add pure `seatsOf(match)` to `src/game/matchSeats.ts`. Return only `{ key, side, hp, maxHp, state }`. Test player, ally and hostile sides, stable ordering, repeated keys, summons, life and all four states with plain matches. Preserve pending and retired rows.
- [ ] Add `ModeSelect.highlighted` in `src/game/select.ts`. Test both mode signs and the same index across STORY, regular B.R. and boss B.R. boards. Cover remembered choices, wrapping and Back. Publish `choice?: 'story' | 'br' | Route` only on these screens.
- [ ] Extend `GameStatus` and `report()` with the closed screen union, choice, loading, seats and seatWait. Use the live-match predicate from `liveEnemiesRemaining`. Test superseded loads, wait entry and release, stale-state clearing, snapshot deduplication and one-off achievement delivery.
- [ ] In `scene.test.ts` drive the sign-pack request through `update()`. Assert the existing select-frame report (baseline line 2520) emits character select with loading true before the next frame, then mode select with loading false when the pack lands. In `escape()` move the cancellation report outside the optional cheat restoration. Verify immediate reset of choice and loading, and that late completion cannot reopen the canceled route.
- [ ] Remove the unused `initialStatus` export and `LIFE` import. Keep App's initial literal and lazy Phaser loading. Export `fighterName(who: Who)` using `NAMES[who]` in `src/instructions/fighters.ts`. Reuse it in `Menu.svelte` in place of the local lookup and in `App.svelte` for the ordered roster.
- [ ] Render readable status next to Match health. On each roster item expose the asset key via `data-fighter={seat.key}`. Check a differing key and name such as `pachelo` and PAC-HELO. Verify the section is accessible and outside `aria-live` and implicit live regions such as `role="status"`. Keep health, enemy count, winner and pause announcements unchanged.

## 3. Reuse the browser helpers and migrate CHAOS

- [ ] First check the input sequence in `br-chaos-battle.test.ts` using `Match.story('ryuko', brChaosBattle('ryuko', 7), 7, undefined, demo23Globals(), true)`. Before the first step call `useCheats` with `DEFAULT_CHEATS` plus the overrides below. Make only Chung unavailable. Check `match.packHold(ready)` before each `match.step(input, undefined, ready)` as the scene does. Use a bounded number of ticks to verify the pair wait and entry on release. Add movement if needed. Leave positions and HP untouched.
- [ ] Extend `e2e/training.ts`. Share the ready/error wait, real key input, semantic waits and common canvas sampling. Reuse `e2e/pad.ts` for gamepad holds and frame settling. Preserve the existing Vs. CPU assertions when sharing the in-page idle punch loop. Keep waits bounded and report the last observed screen and seats on failure.
- [ ] In `e2e/unconfigured/br-chaos.spec.ts` set `enabled: true`, `playerHpMultiplier: 100` and `playerDamageMultiplier: 100` before loading `/?seed=7`. Enter Ryuko → B.R. → CHAOS with real keys. Preserve the network gate after the opening batch, skip boss-lane packs and guarantee release in `finally`.
- [ ] Check the initial 42 enemies and the first two pair rows by position and `data-fighter`. Expect present Kiki and pending Chung. Match the held pack key to `chung`. Save the ordered keys for comparison across repetitions. Remove `readBattle`, the scene type and HP write.
- [ ] From the live round, drive the verified inputs with one deadline. Ignore transient boss waits and resume the input loop as they clear. Stop only on `seatWait` with seat 2 still pending Chung and seat 1 still Kiki, either down or at `hp < Math.trunc(maxHp * 30 / 100)` with native enemy HP. Check the strict boundary in Vitest. During the 500 ms input probe require the same wait, pending seat, health, action, roster and count.
- [ ] Release, require the wait to clear and Chung to enter, then verify Kiki's identity and renewed action or damage. In one DOM read compare the counter with all hostile rows in `pending` or `present` state. This run has no summons. Check a drop from 42 on a real defeat, allowing continued play if Kiki crossed the mark alive. Fail on page errors. Keep the 180,000 ms ceiling.

## 4. Migrate mode-select and summon

- [ ] In `e2e/unconfigured/mode-select.spec.ts` use screen, choice and loading for readiness, route selection and exit. Preserve keyboard, tap, Enter, Escape, remembered choice, wrap, stage, timer and demo behavior. Use seats for partner discovery. Keep bounded opening-frame evidence for the actual partner bar, including absence on boss LONG.
- [ ] Replace the boss LONG scene read with 32 scheduled hostiles, no ally, no CHAOS count and the opening opponent's native max HP and `aria-valuemax`. Read the opening row's `data-fighter` key for `nativeStats`. Add a direct assertion that no boss LONG slot is tough to the existing `br-another.test.ts` native-stats case. Remove unused browser-only types and fixture fields.
- [ ] In `e2e/unconfigured/summon.spec.ts` use shared helpers and assert side, presence and life after successful summons. Check canceled and late requests add no unintended fighter, including re-pick and reopened dialog paths. Preserve focus, settings, phone viewport, CPU damage, pack gating and gold CHEAT checks.
- [ ] Run the affected specs. Verify all three and their shared helpers are free of scene access. Keep the existing hook available to the other four specs. Leave both build configurations, SHUWA and published-art coverage unchanged.

### Assertion inventory

Baseline references are to `e5851180`. Copy the final mapping into the PR with any further changes and their reasons.

| Existing check                                   | Evidence after migration                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Old refill screenshot body search                | Already removed before this PR. The current delayed-pack test remains the target.                                                                                                                                                                                                                                                                                                               |
| CHAOS scene tick comparisons and direct KO setup | Browser checks the real request, Kiki's KO or strict low-life trigger, stable hold, release, Chung's entry and progress. Verify the count against defeats separately because entry can precede a KO. `scene.test.ts` covers “pauses fixed steps while a due successor pack loads, then resumes” (5362), buffered steps (5476), blocked pad attack (5864) and pause/Menu during the wait (5906). |
| Corpse and seat ordering                         | `br-chaos-battle.test.ts` checks the original fighter stays seated as its successor enters (223) and the ten-fighter cap (367). `scene.test.ts` checks snapshots after release (5362) and pack lifetime (6220).                                                                                                                                                                                 |
| Boss LONG native stats and tough flag            | Browser checks route, roster and native meter maximum. `br-another.test.ts` checks HP, max HP, stocks and EN gain for every boss in “seats every regular pair at native stats for %s LONG” (1512), plus the new explicit slot check. The next test covers all 32 KOs (1546).                                                                                                                    |
| Screen and side discovery by pixels or pad count | Status drives navigation and seat checks. Keep board highlights, cursor, demo-23 red artwork, gold counter, partner bar present and absent, and gold CHEAT pixels.                                                                                                                                                                                                                              |

## 5. End-to-end acceptance

- [ ] Run `bun run validate` and `bun run e2e` with hydrated assets. Require both configured and unconfigured suites to pass.
- [ ] Run the actual delayed-pack spec ten consecutive times on one worker with retries disabled.

  ```sh
  bun run e2e --project=unconfigured e2e/unconfigured/br-chaos.spec.ts --repeat-each=10 --workers=1 --retries=0
  ```

  Require ten passes within the 180,000 ms per-test limit. Record each duration and compare the ordered lineup keys from two independent repetitions to prove same-seed reproducibility without extra navigations.

- [ ] Run one Chromium journey via Browser MCP from title through Ryuko → B.R. → CHAOS to a live attack. Check for page errors. With no mockup, inspect screenshots from this journey for correct board highlight, unclipped controls and HUD placement, and confirm the new status stays off the visible canvas. Reuse these captures as evidence. Leave network interception and detailed pixel checks to Playwright.
- [ ] Attach commands, results, timings, screenshot evidence and the assertion inventory to this PR. Keep incomplete checks open and report any blockers. No additional platform or manual acceptance step is required.
