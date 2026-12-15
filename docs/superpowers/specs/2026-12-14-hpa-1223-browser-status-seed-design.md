# HPA-1223 — Browser-readable game status and reproducible run seeds

[Linear issue](https://linear.app/cwchanap/issue/HPA-1223/browser-tests-read-the-games-status-text-and-a-run-can-take-its-seed) · [Implementation plan](../plans/2026-12-14-hpa-1223-browser-status-seed.md) · [Design review](https://github.com/cwchanap/scwu-web/pull/100#pullrequestreview-6342157978)

## Scope and baseline

Give players a reproducible starting lineup through `?seed=`. Let the CHAOS, mode-select and summon browser tests read game state from accessible text and use screenshots for visual assertions. Keep the canvas, route rules, 10 ms simulation, input, achievement gating and unseeded behavior unchanged. Deliver design, implementation and verification in this one PR. No fighter, art, sound, backend or CI changes.

At `e5851180`, #48 is merged. The old twelve-minute body search is already gone. The current `e2e/unconfigured/br-chaos.spec.ts` holds a real reinforcement request, writes the opener's HP through `__scwuScene` and checks that ticks stop and resume. Preserve that loader regression within its existing 180-second limit. Boss LONG in `mode-select.spec.ts` also inspects the scene.

**Scope adjustment to Linear's no-hook decision.** These three specs must use public status and real input, with no scene reads, writes or new test API. Four other specs still depend on `publishE2EChaos()` and the Playwright-only `__SCWU_E2E__` define in `scripts/build-e2e.ts`. Controls reads ticks and palettes, local-versus reads match internals, Delta observes armour and Toppa observes marks and effects. Delta and Toppa also wrap `match.step` for timing. Preserve that existing hook for these tests only. Keep it guarded in production and keep those mechanics out of public status. Record this boundary in `AGENTS.md`.

## Public status

Extend the existing `GameStatus` in `src/game/scene.ts` with optional fields so `App.svelte` can keep its pre-boot literal and type-only import. Remove the unused `initialStatus` export after checking references. Keep the existing menu pair, health tuples, round, pause and winner semantics.

- `screen` is a closed union of title, character select, mode select, route select, story demo, continue and battle. `loading` is independent because the previous screen may stay visible during a request. On sign screens expose the highlighted choice using public `ModeSelect.stage`, `choice` and the existing board mapping. Clear the choice on exit.
- `seats` comes from a pure `seatsOf(match)` beside `enemiesRemaining` in `src/game/matchSeats.ts`. Return scalar rows in fighter order, including summons and scheduled entrants. Each has `key` (fighter asset key), `name`, `side` (player, ally or hostile), `hp`, `maxHp` and `state`. Use `Match.hostile(0, i)` for non-player sides. Keep every row in order through retirement so repeated fighter keys remain distinguishable by position. On CHAOS the first two rows after 1P are the first two pair-lane seats.
- Derive `state` from `present` and `downed` on each report. A present fighter is `present` or `down`. An absent fighter is `pending` or, if downed, `out`. A retired body adds no second row. HP alone cannot identify a KO. Stocks, EN gain, toughness, positions and ticks stay private.
- `seatWait` reports the actual reinforcement hold, separate from loading and pause. Use the same live-match predicate as `liveEnemiesRemaining` to omit seats and wait while a screen, demo request or superseding match hides the battle. Apply the predicate itself, since the enemy count is undefined in ordinary battles too. Clear stale state on cancellation or replacement. The hold returns inside `clock.advance`, so the existing end-of-frame `report()` already runs. Keep a single publication path.

Render a labelled, screen-reader-only section next to Match health, with readable screen, choice and wait text and an ordered roster. Keep it outside explicit and implicit live regions. Leave existing health meters, enemy count, winner, pause and achievement announcements intact. Use ordinary text locators. Keep JSON snapshot deduplication and delivery of transient `achievementEvents` even when the snapshot is unchanged. Do not copy simulation objects or introduce a status clock.

## Run seed

Parse the URL once when creating the game. `parseSeed(search)` accepts decimal digits from 0 through 4294967295. Missing, empty, signed, fractional, exponential, malformed and overflowing values yield `undefined`. Keep other query parameters untouched and store nothing.

Append an optional seed to `createGame` and `TrainingScene`. Initialize the boot match after `super` using the constructor argument, then initialize its dependent practice and idle values. Avoid reading a constructor parameter property from an earlier class field initializer. Use `seed ?? randomSeed()` at the five existing scene draws for boot, demo, story battle and team or ordinary starts. Pass the optional third argument to both `new Story` calls, using `null` for the default route. Only CHAOS and boss LONG draw lineup seeds by default. Continue reuses the generated steps.

Each simulation or demo keeps its own RNG. Preserve the number and order of unseeded draws and leave colour, shake and corpse tint randomness alone. A fixed seed reproduces starting choices. Input timing, asset arrival and visual effects can vary.

## Browser journeys

Extend `e2e/training.ts` with the shared ready/error wait, key cadence, screen and roster locators, and composited sampling used by multiple specs. Reuse `holdUntil` and `settleFrames` in `e2e/pad.ts` where applicable. Keep visual thresholds and route-specific assertions in their specs. Use bounded waits with diagnostics and remove reloads used for screen discovery.

### CHAOS delayed reinforcement

1. Start with Ryuko at `?seed=7`. The existing seed-7 case in `br-chaos.test.ts` starts with roster indices 2 and 3, Kiki and Chung. Check one pinned successor key (`chung`) to catch broken URL wiring. Discover the held key from the actual request, without importing the lineup builder or duplicating a fixture.
2. Retain the existing opening-batch guard and boss exclusions. Hold the first eligible fighter pack after the batch and always release in `finally`. Verify 42 enemies, a present pair opener, and a pending second pair row whose key matches the held request and the pin. Save the opener's identity.
3. Enable the existing 100× player HP and damage settings before navigation. Reuse the in-page idle punch cadence from `winRoundWithPunch` once the round is live. Stop on the reinforcement wait, with a bounded failure timeout. The training helper's counted timer and opponent-meter completion checks belong to Vs. CPU. CHAOS has unlimited time and multiple targets.
4. Verify the saved first seat went down and the held second seat is still pending. The lane watches a life threshold, so the wait alone cannot prove this KO. If the opener crosses the threshold alive, fail the scenario. Check stable health, action, roster and count over the held interval while sending input.
5. Release, verify wait clears, the same successor enters, the opener retains its identity, the enemy count reflects the defeats and a fresh action or damage shows progress. Fail on page errors. Keep exact tick, buffered-input and corpse checks in the tests listed in the plan.

### Mode select and summon

Use screen, choice and loading for keyboard, Enter, Escape, touch, wrapping, remembered routes, demo skip and battle readiness. Keep actual board highlights, cursor placement, demo-23 artwork, stage, timer and gold counter checks. For regular and boss LONG check ally presence or absence from seats and keep positive and negative opening partner-bar captures. Remove continuous capture used only for state discovery once the visual assertions still pass.

Boss LONG must show 32 scheduled hostile rows, no ally, no CHAOS count and the opening opponent meter maximum matching native life. Keep stock and EN gain checks in `br-another.test.ts` and add an explicit no-tough-slot assertion there. Summon checks ally and enemy sides, HP and presence, including canceled, late and re-picked loads. Preserve pack gates, focus, persistence, phone viewport, CPU damage and the visible gold CHEAT badge. Leave SHUWA, published art and configured account scenarios untouched.

## Acceptance

Use the [assertion inventory and end-to-end checklist](../plans/2026-12-14-hpa-1223-browser-status-seed.md#5-end-to-end-acceptance) on the same draft. Require validation, both browser bundles, ten consecutive delayed-pack passes without retries, and one Chromium MCP journey with a screenshot comparison. The implementation and measured timings are pending.
