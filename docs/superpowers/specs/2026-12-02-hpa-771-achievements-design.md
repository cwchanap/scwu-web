# HPA-771 — Account achievements design

- Linear: [HPA-771 — Achievements](https://linear.app/cwchanap/issue/HPA-771/achievements)
- Baseline: [main at a6a6ec9](https://github.com/cwchanap/scwu-web/commit/a6a6ec9c7e31809b9964f0c7469975f4fdc238e7).
- Companion: [Implementation plan](../plans/2026-12-02-hpa-771-achievements.md).
- Revised after [design review](https://github.com/cwchanap/scwu-web/pull/52#pullrequestreview-6155881329) and [re-review](https://github.com/cwchanap/scwu-web/pull/52#pullrequestreview-6156520605). Planning only; implementation stays in this draft PR.

## Scope

HPA-771 is the project's Todo issue. HPA-767 (cheats), HPA-768 (sign-in/profile), HPA-769 (icons), HPA-766 (B.R. Another) and HPA-770 (B.R. CHAOS) are Done. Main contains the profile/auth implementation, all twelve badge PNGs plus locked.png, and the routes. Open PR #48 changes CHAOS corpses/hit awards; achievements do not depend on either. Recheck main before implementation.

Signed-in players earn twelve achievements, once per account. The Profile page gains a progress bar, latest three unlocks and See all achievements. Its Achievements subpage shows all twelve badges, count, progress, dates and dimmed locks. The signed-in Menu Profile row shows N / 12 achievements. Newly persisted unlocks show a non-modal arena toast, one per badge; no sound or focus changes. Signed-out profile retains the sign-in prompt, displays locked previews and disables Achievements navigation. Unconfigured builds keep hiding the Menu Profile row and make zero auth/achievement requests. The profile's cheat banner reflects the saved master switch.

Reuse public/achievements/<id>.png and locked.png through the Vite public base, not ASSET_BASE. Keep profile.html and #achievements (also verify the canonical deployed /profile#achievements). Reuse the hash pattern from src/instructions/Instructions.svelte. Follow HPA-771's profile-achievements.png and profile.png mockups and HPA-770's arena toast reference. Their images have not been visually inspected during planning. No new art or sound.

## Catalog and semantics

| ID | Label | Qualifying fact |
| --- | --- | --- |
| first-win | First Blood | 1P wins a completed non-practice VS/TEAM VS match or a story battle |
| cpu-win | CPU Slayer | 1P wins a non-team Vs. CPU match, including Menu CPU mode |
| team-win | Team Player | 1P wins the whole TEAM VS match |
| perfect | Perfect | 1P wins a competitive or story round without receiving positive damage |
| story-easy | Story Clear | Successful STORY Easy ending |
| story-hard | Hard Road | Successful STORY Hard ending |
| br-zero | Zero Hour | Successful B.R. ZERO ending |
| br-another | Another Way | Successful B.R. ANOTHER ending |
| dora-down | Pocket Emptied | Win a B.R. ANOTHER battle in which native hostile DoraEmon was defeated |
| br-chaos | Last One Standing | Successful B.R. CHAOS ending |
| roster-10 | Regular | Clear a qualifying route with ten distinct fighters |
| all-routes | Completionist | One fighter clears all five achievement routes |

Authored interpretations: practice is excluded; TEAM VS does not also earn CPU Slayer just because its mode is cpu. Perfect counts actual incoming HP loss (including chip), not remaining HP: healing cannot undo damage, sign routes may start below maximum HP, and story rounds have no native PERFECT lettering. Explicit self-cost is not received damage; do not change the existing PERFECT lettering.

DoraEmon (dora) is a battle-level award, not a last-hit challenge: a won Another battle credits native hostile seats that fell, regardless of whether 1P, an ally or another enemy caused the fall; the existing downed flag survives counted revivals. No KO attribution or changes to knockOut. A time-up points win need not mean all hostiles fell (storyResult), so do not award for a Dora who never fell, including a still-waiting seat. A downed Dora in a won time-up battle counts. Normalize Story.route through the shared canonicalizer before checking for Another, so boss-br also qualifies. Any downed native hostile dora seat counts, including the stage-3 hostile mirror in DoraEmon's own boss-br route; the 1P seat and friendly seats do not. This is a deliberate clarification of the review's won-battle proposal, not a new combat rule.

The five counted routes are story-easy, story-hard, br-zero, br-another, br-chaos. Normalize boss-br to br-another; exclude br-long and null (ordinary unlabelled stories), which can still earn battle/round rewards. No change to route balance or eligibility.

## Implementation architecture

- A lightweight pure src/achievements/rules.ts contains the catalog, fact union, canonical route normalization, validation and candidates(facts, clears). Reuse src/instructions/fighters.ts ROSTER (type-only Who import) to validate fighter keys; no duplicate roster or generated JSON. Derive AchievementRoute = Exclude<Route, 'boss-br' | 'br-long'> using a type-only import from story.ts. A single exhaustive runtime value set (e.g. a Record<AchievementRoute, ...>) provides validation and all-routes counting. No game data or Phaser imports into Worker/profile.
- Match/TrainingScene emit facts through the existing GameStatus channel; App submits them, Worker evaluates and persists. The Worker trusts the client for gameplay. No event log, new service, offline queue or anti-cheat protocol.
- Fact union: round-won {perfect}, match-won {mode: cpu | team}, battle-won, enemy-defeated {who, route: br-another}, route-finished {who, route}. Only qualifying 1P outcomes are emitted. Facts do not contain achievement IDs, account IDs or cheat flags.

### Match and story facts

Extend the existing per-tick Match.sounds pattern: a facts buffer cleared at step entry (including an early resultReady return), drained once by TrainingScene immediately after each step inside the fixed-clock callback, before any screen transition, next battle or later fixed tick. Capture round-won once at the winner commit in match.ts, before the next round reseats. Match.loseLife is the single incoming-damage latch site: compare actual HP before/after for the active 1P seat, latch on positive loss, and opt out only for the non-take explicit self-cost branch of the power/drain handler. Reset on round reseating/new Match. Existing damage, chip, throw/drain and gonMiss calls use this funnel.

At the top of TrainingScene.matchOver, capture the completed match and its run's cheat mark; gate and deliver battle-won or match-won once for resultReady and matchWinner === player, excluding practice, BEFORE openSelect/openTeamSelect/openDemo/runStory. Use that match's teams to distinguish TEAM VS. For a canonicalized br-another route (including boss-br), use the existing Match.enemiesOfOne native hostility/downed state (expose a small read-only getter if needed) to emit defeated enemy facts at the won-battle edge. No striker attribution, new KO hook or corpse/refill bookkeeping. Test the time-up exception and actual stage-3 native seats; make sure the existing single-round Another battles retain their downed state until the result.

Story.next currently merges type-4 end, type-0 empty, out-of-range and loop guard into title. Mark only a type-4 normal end in Next; leave other title behavior intact. The existing story.test.ts reachability helper records only type-4 ends; verify all five route fixtures. Scene remembers whether the last finished battle was won across ending demos. Emit route-finished once on a normal end after a victory, with Story.who/route, never on loss, Continue NO, Escape, canceled load, invalid end or reset abandonment. Continue YES retries the same story, preserves the cheat mark and may subsequently clear it. Reset bookkeeping only for a new story, not each demo. No changes to route navigation.

Centralize gating at the scene event-delivery boundary: exclude practice outcomes and drop the batch when runCheated || match.cheated (including summons and earlier cheated story battles). Gate and synchronously deliver each tick's drained facts and each matchOver batch before any transition; do not accumulate them for end-of-frame report. whenReady can invoke begin(nextMatch) synchronously on resident packs, replacing this.match and OR-ing pending cheats into runCheated. A clean Battle 1 must still emit its round/battle/enemy facts if the pending cheat switch makes Battle 2 cheated. Gate route-finished on the ending story's sticky mark before opening title. The current Menu cheat toggle affects the next battle snapshot, not eligibility of an already-running clean match. No cheat validation on the server. Add optional transient achievementEvents to GameStatus; report(events) delivers even when the ordinary status snapshot is unchanged, without storing events in lastStatus or replaying them. No network work inside the simulation.

## Worker and persistence

Add migrations/0002_achievements.sql:

- achievement_unlocks(user_sub, achievement_id, unlocked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))), PRIMARY KEY(user_sub, achievement_id), foreign key to users.google_sub.
- achievement_route_clears(user_sub, fighter, route), PRIMARY KEY(user_sub, fighter, route), foreign key to users.google_sub.

Reuse index.ts → auth.ts handle, sessionSub, user existence check, same-origin guard, readJson, JSON response convention and D1 binding. A small achievements module owns SQL and validation; extend D1PreparedStatement.all<T>() and the existing SQLite test adapter to return Promise<{ results: T[] }> (the D1Result shape, including rows from INSERT ... RETURNING). The current cookie is the sole account authority; do not expose Google sub, add account IDs to ProfileUser or send a client account identifier. Signed-out/expired sessions return 401; unknown account 401; invalid origin 403; invalid or oversized fact body follows existing 400/413 conventions; reuse auth/google's application/json media-type check and return 415 otherwise (including absent content type). Validate bounded facts, known enum/roster, not gameplay authenticity.

- Export AchievementUnlock from the shared rules module; extend Worker and client authenticated ProfileUser with unlocks: AchievementUnlock[] in the existing /api/me and sign-in responses, so both identity and progress use the existing parser, readMe, identityRefresher and applyMe. Extend parseMe to validate the unlock records and normalize their UTC dates using the existing normalizeCreatedAt convention; share the unlock parsing with the POST response. No separate progress fetch in either UI.
- GET /api/achievements lists {unlocks, routeClears} for the current user, as the ticket explicitly requires both; reuse the same SQL reads. No UI consumer or extra client read path.
- POST /api/achievements accepts {events: [...]}, returns {newlyUnlocked: [{id, unlockedAt}]}. Insert qualifying route clears with ON CONFLICT DO NOTHING; read account clears; evaluate candidates; insert unlocks with ON CONFLICT DO NOTHING RETURNING, returning only rows inserted by that request. Recompute aggregates for every clear including duplicates, so concurrent/repeated clears converge. Timestamp is server assigned and immutable. No extra tables, custom transactions or request retry logic. A lost response may mean an earned badge appears on next profile read without a toast.

## Client

Add a small POST helper in src/auth/api.ts using existing fetch/timeout conventions (cookie credentials). Keep fact dispatch and FIFO toast queue transitions in a small pure TypeScript helper (e.g. src/achievements/toast.ts), with injectable POST and no Svelte/DOM dependency; App owns the timer and rendering only. App sends each nonempty clean fact batch immediately in configured builds. A 401 or other failed response is simply discarded; nothing is queued for later sign-in. Concurrent POSTs need no serialization, count merge or deduplication service: unique inserts give each unlock to just one response. A successful POST displays only newlyUnlocked; ignore failed responses. Menu refreshes via its existing openMenu/readMe path, Profile via its existing mount/sign-in refresh. No startup/focus auth polling, second progress cache, cross-tab account-generation protocol or accountId handshake. By design the cookie at request time owns the facts, even if another tab changed the signed-in account; no mid-run account binding. Keep existing identity failure behavior and avoid inventing a zero count when auth/progress is unknown.

Profile.svelte adds hash-only links (#profile and #achievements) on both /profile and /profile.html, with no document reload or path change. Derive the current view from hash and authenticated user: a direct signed-out #achievements or successful sign-out while on it renders the signed-out Profile prompt and locked previews, with Profile current and Achievements disabled. Preserve the existing loading/error states while identity is unresolved. Add current/disabled nav state, progress and latest three sorted by date (stable ID tie-break), full badge grid, locked previews and readable earned dates. Use existing CSS tokens/layout. The cheat banner reads loadCheats/CHEATS_KEY (scwu.cheats) on mount and on storage events from the game tab; no separate focus listener. Menu.svelte renders the count from identity.user.unlocks. App renders a polite, pointer-events-none toast, sequential when a response earns several, never blocking the game.

## Verification and non-goals

Reuse auth.test.ts real Request/Response handle tests with node:sqlite and both migrations, deterministic Match/Story/scene tests, and the existing configured/unconfigured Playwright projects. No second persistent backend E2E harness or redundant full JWT suite. For the actual browser POST/401/toast path, use the Menu's normal Vs. CPU fighter picker: choose TRAINING as 1P and a normal low-HP opponent such as ZOMA, start with cheats off, use G/P-HP (100 damage at any range, training.test.ts) when idle until the actual winning result emits a qualifying fact. Use bounded condition-based waits and calibrate a short input sequence with the deterministic Match tests; a fixed five presses or a first-round win alone is not guaranteed to unlock anything if damage was taken. Allow the remaining rounds if needed to reach match-won, not an ordinary long combat scenario. No production debug hook or fabricated GameStatus. Keep one minimal MCP local D1 migration + authenticated HTTP write/read smoke and visual-only browser MCP spot-check; comprehensive backend/UI regression stays in the existing automated suites. These are project acceptance requirements, not a new CI framework. See plan.

No leaderboard, server-side anti-cheat, new art/SFX, offline queue, full profile redesign, production migration in this PR's tests, or changes to original-game rules or asset fingerprints. Update README migration instructions and docs/gameplay.md/evidence.md for authored semantics. Preview has no D1 binding; use isolated local data. No human sign-off criterion. All implementation and verification stay in this single PR.
