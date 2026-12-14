# HPA-1223 — Implementation plan

- [Design spec](../specs/2026-12-14-hpa-1223-browser-status-seed-design.md)
- [Linear ticket](https://linear.app/cwchanap/issue/HPA-1223/browser-tests-read-the-games-status-text-and-a-run-can-take-its-seed)
- One PR, same branch from design through implementation and verification. Do not add new fighter work or art/SFX.

## 0. Establish the current baseline

- [ ] Re-read AGENTS.md and confirm main hasn't moved materially. Record base SHA. Search for `__scwuScene`, `__SCWU_E2E__`, all GameStatus literals and all scene/start RNG sites; note existing unit tests covering ticks, gates, corpses and seeded route construction.
- [ ] Hydrate runtime DVC data following AGENTS.md (pinned uv venv, configured Drive auth; `bun install`, `bun run assets:pull`, `bun run assets`). Do not commit generated data, runtime asset payloads or credentials. No new art or remote writes. If credentials are unavailable, report the blocker, don't claim acceptance.
- [ ] Run current CHAOS and mode-select/summon specs if environment permits; collect elapsed times and main screenshots for stable screens. Inventory each state and visual assertion in the existing files. Current main has br-chaos.spec.ts, not br-chaos-refill.spec.ts; current 180-second budget is the baseline. Identify a fixed seed and player input/cheat configuration that actually brings the held pair-lane predecessor to KO in time. Do not use scene mutation as final verification.

## 1. Add the URL seed contract

Files: small pure parser (e.g. src/game/runSeed.ts and test), src/App.svelte, src/game/scene.ts, existing scene/story tests.

- [ ] Write parser tests for absent/empty, zero, ordinary number, uint32 maximum, overflow, sign/fraction/exponent/non-number. Implement parsing once at game creation, without a new UI option or global RNG.
- [ ] Add optional seed argument to createGame/TrainingScene at the end of the current signature; keep existing call sites and scene test setup straightforward. Initialize the boot Match with the option in scope (constructor ordering). Route selection passes it to Story; use it at existing Match/story/demo seed calls. Preserve no-seed draw sites/count and avoid calling random when a seed is present. Render randomness stays separate.
- [ ] Extend existing tests (scene.test.ts's fresh CHAOS/seed spy and boss LONG/Continue cases; use existing story tests as appropriate). Verify fixed seed 0 and two different seed fixtures, fresh-run vs retry, and default random behavior. Do not reseed generated steps when Continue advances.
- [ ] Run focused tests and type check. Capture a simple browser run with same seed twice once status work is ready.

## 2. Extend GameStatus and render accessible read-only state

Files: src/game/scene.ts, src/game/select.ts if a read-only choice getter is needed, src/App.svelte, src/game/scene.test.ts (and existing typed fixtures).

- [ ] Test snapshots for title, select, mode/route selection and its actual choice, demo, continue, active battle; distinguish displayed screen from in-flight load. Use actual ModeSelect stage/choice/route board mapping. Preserve existing selecting, fighters and mode fields used by App/Menu.
- [ ] Test stable roster projection: player/ally/hostile, live HP/max HP, pending vs present/downed, retired corpse, native and summoned actors, LONG native-stat facts, old state cleared for canceled or superseding loads. Derive side using Match.hostile(0, index), use existing seat identity, not who alone. Report scheduled rows distinctly; no mutable data references.
- [ ] Expose the real seatWait as meaningful non-announced status; test wait entry, steady hold, release, screen transition/replacement. Ensure report is called at relevant transition even with a loading/update guard. Keep exact frozen tick assertions in existing CHAOS pack loading tests, with existing scene unit harness. Do not expose ticks as a second status clock.
- [ ] Update both initial status literals and all typed fixtures. Render plain sr-only screen and roster text with stable labels. Keep existing live regions unchanged. Verify existing JSON dedup and transient achievement events (test unchanged snapshot and event-bearing report); don't allocate large copies or add per-tick counters to the status. No new gameplay or changes to Match.
- [ ] Run focused scene/select tests and type check, including achievement and load cancellation regressions.

## 3. Consolidate browser helpers and replace CHAOS global access

Files: e2e/arena.ts (or a single equivalent helper), e2e/unconfigured/br-chaos.spec.ts; existing scene and match unit tests for exact-tick/corpse behavior.

- [ ] Extract common readiness/error, real key hold/press and status-wait helpers. Keep composited screenshots for visual checks; extract a single sampler that supports existing region/threshold options without changing visual acceptance or introducing another visual framework. Use bounded condition waits and diagnostics; no repeated reload just to infer readiness.
- [ ] In current CHAOS spec, navigate with a selected URL seed and verify the actual opening/queued pair lane seats using stable status and expected fixture. Hold the identified successor's real pack request (guard opening load; always release in finally). Confirm correct pending seat and round-active status.
- [ ] Use existing cheat settings and real game controls (e.g. 1P HP and damage multiplier, optional unlimited EN, zero enemy cut). Confirm first pair-lane predecessor actually loses HP/gets KO'd, hold engages due to the expected missing pack, pending successor has not entered, and game state remains unchanged across a bounded held window even with real input. Release, assert same successor enters, wait clears, HP/action or another real observable progression resumes, expected enemy count reflects actual KO; no page errors. Check no unrelated KO/seat can satisfy the target assertions. Verify exact freeze/resume and corpse-retirement assertions still covered by existing deterministic scene/match tests; preserve a representative corpse/HUD visual screenshot where relevant.
- [ ] Keep current 180,000 ms or lower timeout. Do not weaken the held-pack scenario to a simple route smoke test. Do not inject a test-only API or set HP directly. Iterate real control sequence and fixed seed if necessary; if blocked, leave draft and explain.

## 4. Migrate mode-select and summon specs, preserving visual intent

Files: e2e/unconfigured/mode-select.spec.ts, e2e/unconfigured/summon.spec.ts, shared helper; do not change shuwa.spec.ts or published-art.spec.ts.

- [ ] Replace state-only luminance/pad-count polling with screen and mode/route choice locators, including screen exit, demo skip and ready battle. Keep keyboard/Enter/Escape/touch scenarios and remembered route/wrap behavior. Retain actual mode/route board lit/dim, cursor/art and demo-23/counter gold probes where these test visible pixels rather than solely waiting.
- [ ] Replace regular/boss LONG partner state discovery with roster status, preserving a bounded positive/negative actual partner-bar visual check. Delete the continuous CDP screenshot ring if no longer needed for that visual assertion. Replace boss LONG global read with scheduled 32 hostile rows and native stats (compare existing nativeStats fixture; retain max HP, stocks and EN gain multiplier checks; exact tough flag is covered by route/scene unit tests). Assert same seed and opening stats, no CHAOS count in LONG. Keep existing stage, timer, demo and route assertions.
- [ ] Summon uses shared boot/status and visual sample helper. Preserve gold CHEAT test separately from text, focus, cancellation/re-pick, phone viewport, persisted settings, CPU damage and pack gating. Assert correct ally/hostile seat appears or does not after canceled/late load using same public status, not just a toast.
- [ ] Verify all tests reading global are migrated. Remove publishE2EChaos and its per-frame call in scene.ts, the __SCWU_E2E__ define in scripts/build-e2e.ts, and any corresponding declarations. Search repo to verify no runtime test-only flag/global or mutable scene access remains; keep existing auth defines. No changes to e2e job topology/time budgets except the targeted test timeout if safely reduced.
- [ ] Run targeted specs and fix regressions; compare assertion inventory against baseline. Do not drop or weaken visual assertions merely because status is now available.

## 5. End-to-end acceptance (single PR)

- [ ] Run `bun run validate` and `bun run e2e` with runtime assets hydrated. Run the actual delayed-pack test ten consecutive times on one worker with retries disabled:
  
  ```sh
  bun run e2e --project=unconfigured e2e/unconfigured/br-chaos.spec.ts --repeat-each=10 --workers=1 --retries=0
  ```
  
  Each repetition must pass with test timeout <= 180,000 ms, no retry or test mutation. Record all ten durations, environment and any baseline comparison (not just timeout).
- [ ] Use browser/Playwright MCP against a real locally served game with hydrated assets (Chromium, one platform is sufficient). Start two separate sessions at the same fixed seed; navigate title → Ryuko → B.R. → CHAOS using real controls, verify same scheduled lineup; compare a different seed. Observe a real attack, held successor pack, freeze status and resumed action/entry on release using MCP network interception if supported; if not, run the real Playwright network-gated spec through the test runner and use MCP for the unblocked public journey, accessible status and screenshots. Do not use the old hook, inject HP, or claim a held-pack MCP run if interception is unavailable. Run the ordinary keyboard/tap mode/route and regular/boss LONG scenarios, summon ally/enemy and canceled load, and verify no JS errors. Verify exact gate behavior separately in unit tests.
- [ ] Browser MCP inspect accessibility tree/DOM: new status is readable and not live-announced; existing Match health meters, enemies-left, winner and pause announcements retain the same accessible values/roles. Test one-off achievement event delivery via existing scene tests.
- [ ] Browser MCP screenshot visual check (no mockup on HPA-1223): compare current-main vs implementation screenshots at the same viewport and stable screen/state, including title, mode/route signs, battle/HUD, LONG partner bar present/absent and summon/CHEAT badge. Compare layout/art/controls rather than random render effects. Capture actual CHAOS entry/HUD and a representative corpse if applicable; report screenshot differences and attach evidence. No human sign-off.
- [ ] Record actual commands, test outputs, timing and screenshot evidence, plus before/after browser assertion mapping in PR body. Explain anything moved into existing scene/match tests or superseded before this PR (old body scan). No assertion loss, no new art, no backend or native/platform gate. Leave incomplete acceptance unchecked; report blockers rather than declaring success.
- [ ] Self-review for default random behavior, screen/loading stale state, status update cost (bounded roster and unchanged snapshot dedup), live region and achievement regressions, existing asset pipeline and no test global. All changes and review fixes land on this same draft PR.

## Suggested commit sequence (one PR)

1. Seed parser and game wiring with focused tests.
2. Read-only status and accessible DOM with transition tests.
3. Shared browser helpers, CHAOS/route/summon test migration and removal of the old test-only scene access.
4. Verification evidence and any small docs corrections.

No code, tests, screenshots or timing results have been produced by this planning-only draft.
