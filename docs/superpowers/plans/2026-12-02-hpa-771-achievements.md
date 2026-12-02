# HPA-771 — Achievements implementation plan

**Linear:** [HPA-771](https://linear.app/cwchanap/issue/HPA-771/achievements)  
**Design:** [Account achievements](../specs/2026-12-02-hpa-771-achievements-design.md)  
**Baseline:** main a6a6ec9. Revised after the design review. One draft PR for planning and implementation.

## 0. Prepare

- [ ] Check current main, including #48 if merged. Integrate normally; no CHAOS-specific achievement changes. Install Bun dependencies and obtain generated assets/fixtures as documented. Recover the two HPA-771 profile mockups and HPA-770 arena toast reference from Linear. Existing 13 badge PNGs suffice; no new art/SFX.
- [ ] Use the scwu-character-animation project skill for any changes to Match. Do not commit handoff, generated assets, DB files, verification screenshots or credentials.

## 1. Pure domain

Files: src/achievements/rules.ts and rules.test.ts.

- [ ] Define twelve catalog entries, fact union, unlock and clear records, AchievementRoute as Exclude<Route, 'boss-br' | 'br-long'> with type-only import, and exhaustive canonical route values. Normalize boss-br; exclude LONG/null. Validate fighter keys against ROSTER from src/instructions/fighters.ts, not generated JSON or another roster. Keep module free of game runtime imports.
- [ ] Implement candidates(facts, clears) with distinct route/fighter sets. Table-driven tests cover all twelve rules, CPU versus TEAM VS, perfect flag, Dora on Another only, 9→10 distinct fighters, 4→5 routes for one fighter, duplicates, mixed fighters, excluded routes and badge filenames.

## 2. Worker, D1 and existing auth client

Files: migrations/0002_achievements.sql, src/worker/auth.ts, proposed src/worker/achievements.ts, auth.test.ts (or a small sibling test sharing its adapter), src/auth/api.ts and api.test.ts.

- [ ] Create both tables with composite primary keys, users.google_sub foreign keys and server UTC unlock timestamp. Extend existing sqliteD1 test adapter to apply every migration in order, enable foreign keys and support D1 all()/returning rows. Reuse current auth helpers and tests; no second persistent test stack.
- [ ] Extend authenticated ProfileUser with unlocks in /api/me and sign-in responses; update the existing parser and configured test stubs. GET /api/achievements lists unlocks and route clears (ticket requirement, no UI consumer). POST /api/achievements accepts bounded {events}, returns {newlyUnlocked}. Use sessionSub/user existence, same-origin and bounded JSON parsing. No client accountId or cheat field.
- [ ] Insert clears idempotently, read clears, evaluate pure rules, insert unlocks with DO NOTHING RETURNING. Keep first timestamps and return only newly inserted rows. Recompute on duplicate clear. No extra table or orchestration.
- [ ] Through the real handle Request/Response boundary with node:sqlite, test both migrations (including existing user), valid and invalid event shape, one wiring case for each reused auth/origin guard, unsigned/unknown user, persistence across requests, account isolation, all unlocks, unchanged timestamps, duplicate/concurrent clear aggregation and empty newlyUnlocked on retry. No repeated full JWT primitive suite. Test the extended /api/me/sign-in parser and POST helper with the existing timeout/fetch conventions.

## 3. Authoritative game facts

Files: src/game/match.ts, scene.ts, story.ts and their tests; relevant BR and team regression tests.

- [ ] Add Match per-tick facts buffer following sounds (clear at step start); emit round-won at the winner commit before any reseating. Latch positive actual received HP loss in loseLife for the active 1P seat; explicitly opt out the non-take self-cost power/drain branch. Reset in nextRound/new Match. Keep original HP math and PERFECT lettering. Test full and reduced initial HP, heal after damage, chip, zero loss, self-cost, throw/drain/gonMiss, loss/draw, new round and TEAM VS seat.
- [ ] Drain facts in the scene fixed-step callback before matchOver. Emit match-won (cpu or team using match.teams) or battle-won once on player matchWinner at resultReady. Exclude practice. For a won Another battle use Match's native enemy/downed state, exposing the smallest read-only accessor if needed: Dora must be hostile and counted downed; no last-hit attribution or knockOut hook. Test real stage-3 seats, a revival that still counts, time-up with Dora standing versus downed, ally/mirror and a loss. No changes to CHAOS refill/corpse code.
- [ ] Mark only Story.next type-4 normal termination in Next; leave type-0/missing/out-of-range/guard as noncompletion. Use current route reachability fixtures to verify all five paths. Track last battle victory across demos and Continue YES; emit once at a successful end with Story.who/route. Test successful normal and boss Another endings, CHAOS, final demo, loss, abandoned route, invalid end, retry and new run. Do not alter gameplay or route navigation.
- [ ] Gate all emitted facts once at scene boundary using runCheated || match.cheated, including summon and earlier cheated story battle; no wire cheat flag. Test pending toggle, cheat-off after cheated start, retry, summon and clean new run. Add optional transient achievementEvents to GameStatus; report(events) delivers once even for unchanged snapshot and never caches them. Verify multiple ticks/frame, transition/reset and duplicate ordinary status reports. Match/Story tests establish real fact production without keyboard fights.

## 4. Existing UI paths

Files: src/App.svelte, Menu.svelte, menu.ts, src/profile/Profile.svelte; small badge/toast components only if useful.

- [ ] App extracts transient facts from createGame status callback. For configured builds POST immediately using cookie; ignore 401/errors, no retry, accountId or serialization. Toast only newlyUnlocked, one per badge, polite live region, pointer-events none, no focus/pause. Unconfigured builds send no auth/achievement requests. No identity polling at startup or on focus.
- [ ] Reuse existing openMenu/readMe, applyMe, identityRefresher and Profile mount/sign-in reads. Menu renders count from user.unlocks. Auth/progress error is not a fake 0/12. Profile hash navigation uses Instructions.svelte's pattern; current and disabled links, history/back, signed-out locked previews, signed-in summary/progress/latest three and full earned-date grid. Badge paths use Vite public base.
- [ ] Profile cheat banner reads loadCheats(CHEATS_KEY) at mount and on storage events, no extra focus listener. Do not gate actual unlocks in the UI. Preserve existing sign-in/sign-out errors and unconfigured behavior.
- [ ] Update README migration instructions and gameplay.md/evidence.md for authored perfect, Dora time-up/defeat and canonical-route semantics; no asset fingerprint change, manual upload, or production DB mutation in verification.

## 5. Automated tests and acceptance

### Existing test stack

- [ ] Run focused Vitest domain, auth/SQLite, Match/Story/scene and BR tests. Run bun run validate, bun run build and bun run e2e with the normal matching assets. Existing tests must remain green (draft CI runs only assets; use local validation or normal CI when ready).
- [ ] Extend existing configured profile/menu Playwright tests and unconfigured specs; stub GIS and /api as today. Cover hash navigation, progress and latest three, mixed badges and dates, signed-out locked state, cheat banner storage changes, Menu count, 401/no toast, new unlock toast once per returned row and no unconfigured requests. Use deterministic test inputs/responses for the UI and Match/scene tests for the actual result facts; do not add a flaky keyboard-driven full CPU fight or a production debug hook. Distinguish stubbed UI tests from backend persistence.

### Minimal backend E2E through MCP (required)

- [ ] Reuse the existing real handle + node:sqlite test fixture for comprehensive persistence, SQL and request/response integration; run it through the implementation agent's MCP test execution. Do not build a second permanent backend harness.
- [ ] Run one small MCP HTTP acceptance smoke against actual local Wrangler Worker/D1 using the README local setup: apply migrations 0001/0002 to temporary isolated local data, seed a synthetic user and use an ephemeral test session with the existing auth.test.ts JWT claims/signing approach (no new committed minting tool, production bypass or real Google sign-in). POST a valid fact, read /api/me and GET /api/achievements, repeat POST and verify no newlyUnlocked, unchanged timestamp and persisted row, then verify signed-out POST is rejected. A second synthetic user must not see the first user's unlocks. Clean temporary DB/session files. No production/Preview data. This checks actual D1/HTTP wiring; exhaustive permutations stay in the SQLite integration tests. The smoke uses an explicit test fact, not a claimed gameplay victory.

### Browser MCP acceptance (required)

- [ ] Use a single Chromium browser via MCP with the configured app and representative test data (local Worker above or existing configured test fixtures). Verify Profile→Achievements→Profile and hash/back navigation, count and latest three, mixed earned dates and locked art, signed-out disabled nav, cheat banner, Menu count and unlock toast. Inspect the actual toast rendered from a deterministic test response; capture with the test fixture or a short gameplay outcome, not a required full CPU fight. No production-only test hooks. Verify game/Menu controls still work; deterministic Match/scene tests cover cheat gating and real fact generation.
- [ ] Compare screenshots with HPA-771 profile-achievements.png and profile.png plus HPA-770 arena toast at matching viewport/aspect. Pass only if left navigation/current count, progress bar, all twelve badges/lock treatments, earned dates, latest three summary, signed-out prompt, cheat banner and toast placement match the references' hierarchy and layout, without clipping, overlap or blocked gameplay. Check a narrow viewport for overflow. Record comparisons and screenshot evidence in PR notes (ephemeral artifacts only). Re-fetch expired Linear references or identify the unavailable reference explicitly; do not claim parity if not checked.
- [ ] Record commands, results and any blocked checks in the PR. Acceptance is automated/MCP, not human sign-off. No requirement for other platforms. One PR only.

## Exit criteria

All twelve rules work once per signed-in account, including cross-session route counts, accurate timestamps, correct clean-run eligibility and no duplicate toast. Game facts, API persistence and UI contracts pass the existing suites plus the minimal MCP backend and visual E2E checks. No gameplay, art or infrastructure work beyond this ticket. Keep the PR draft until implementation and verification are ready.
