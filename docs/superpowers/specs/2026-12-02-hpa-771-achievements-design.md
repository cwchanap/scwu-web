# HPA-771 — Account achievements design

- Linear: [HPA-771 — Achievements](https://linear.app/cwchanap/issue/HPA-771/achievements)
- Baseline: [main at a6a6ec9](https://github.com/cwchanap/scwu-web/commit/a6a6ec9c7e31809b9964f0c7469975f4fdc238e7).
- Companion: [Implementation plan](../plans/2026-12-02-hpa-771-achievements.md).
- Status: proposed, planning only; implementation stays in this draft PR.

## Why now

HPA-771 is the only Todo issue in the project at planning time. HPA-767 (cheats), HPA-768 (sign-in/profile), HPA-769 (icons), HPA-766 (B.R. Another) and HPA-770 (B.R. CHAOS) are Done. Main contains the profile/auth implementation, all twelve badge PNGs plus locked.png, and the routes. Open PR #48 changes CHAOS corpses and hit awards; achievements must not depend on the corpse renderer or its HP/EN awards. Recheck main before implementing and resolve any shared scene/Match edits normally. HPA-1359 is still blocked by exporter refactor HPA-1225; neither is a dependency here.

## Player experience and scope

Signed-in players earn twelve one-time achievements. Display all twelve in the Achievements profile subpage with a count/progress bar, earned dates and dimmed locked icons. The Profile page adds progress, three latest earned badges and See all achievements. The signed-in Menu Profile row shows N / 12 achievements. A newly persisted unlock shows a small non-modal arena toast; display several sequentially without stealing focus or pausing combat. No repeat toast for an existing unlock, no sound. Signed-out profile shows locked previews and its existing sign-in prompt; Achievements nav is disabled. Unconfigured builds still hide the Menu Profile row and make no auth/achievement requests. While the saved master cheat switch is on, show the ticket's “Cheat mode is on: achievements are paused” banner; this is a settings indicator, not a new eligibility rule.

Use existing art in public/achievements/<id>.png and locked.png via the Vite public base, not the versioned fighter-pack ASSET_BASE. No new art or sound tasks. Keep profile.html as the Vite entry and use its hash navigation (#achievements); verify the deployed Worker canonical /profile#achievements as well, not a new SPA/router or backend HTML route. Follow the two embedded Linear mockups profile-achievements.png and profile.png, and the arena toast in HPA-770. The mockups are referenced, not visually inspected during planning; recover fresh images from Linear for implementation verification.

## Catalog and semantics

| ID | Label | Qualifying fact |
| --- | --- | --- |
| first-win | First Blood | 1P wins a completed non-practice VS/TEAM VS match or a story battle |
| cpu-win | CPU Slayer | 1P wins a non-team Vs. CPU match (including the Menu's CPU mode) |
| team-win | Team Player | 1P wins an entire TEAM VS match, not one team round |
| perfect | Perfect | 1P wins a competitive or story round without taking positive damage during that round |
| story-easy | Story Clear | Successful STORY Easy ending |
| story-hard | Hard Road | Successful STORY Hard ending |
| br-zero | Zero Hour | Successful B.R. ZERO ending |
| br-another | Another Way | Successful B.R. ANOTHER ending |
| dora-down | Pocket Emptied | Player side defeats a native hostile DoraEmon in B.R. ANOTHER |
| br-chaos | Last One Standing | Successful B.R. CHAOS ending |
| roster-10 | Regular | At least ten distinct fighter keys with a recorded qualifying route clear |
| all-routes | Completionist | One fighter key has recorded clears of all five achievement routes |

Interpretations: free practice is not a match for these rewards; TEAM VS has its own award rather than also giving CPU Slayer simply because its implementation uses mode cpu. A perfect is about received damage, not ending at max HP after healing; positive guard chip counts, a zero-loss block does not, and a fighter's own explicit resource cost is not opponent damage. Do not modify the recovered PERFECT lettering or existing round rules. For DoraEmon use the existing native KO/defeat rule (including a KO the brawl counts despite a revival) and actual player-side credit; not a friendly KO, a rival's independent kill, a repeated hit on a corpse, or playing DoraEmon oneself. His internal fighter key is dora.

Only five route IDs contribute to the route-clear table: story-easy, story-hard, br-zero, br-another, br-chaos. Map boss-br to br-another (the boss variant of the same named route); exclude br-long and null (ordinary boss/other unlabelled stories), rather than inventing a sixth route or assigning an Easy/Hard label. Those excluded stories can still earn battle and perfect awards. Completionist requires all five on one eligible fighter, not five spread across the roster. These interpretations are explicit design decisions where the ticket does not define an edge case; no changes to mode selection or story balance.

## Architecture: facts, pure rules, persistence

Three small seams, no new state framework:

1. **Match and scene own facts.** Match owns damage/round outcome and native KO events. TrainingScene owns the completed match, active Story, route completion and the existing sticky runCheated flag. Send discrete typed facts through the existing onStatus(GameStatus) channel; do not infer them in Svelte from hp, winner or the last displayed character.
2. **Shared lightweight pure module** (e.g. src/achievements/rules.ts): catalog, five route IDs and normalization, event types and pure mapping from an eligible event plus recorded clears to candidate unlock IDs. Import it from Worker and UI; no Phaser, generated fighter JSON, Svelte or DB imports. Validate fighter keys using a lightweight explicit roster allowlist or existing lightweight source if available; do not pull all generated fighter assets into the Worker or profile. Keep one catalog, not a second set of rules in the UI.
3. **Worker owns durable progress** and first-unlock timestamps; client trusts the game and sends facts, not arbitrary achievement IDs. A small API client and per-page state load progress, send only eligible facts and display server-confirmed new unlocks.

### Fact production and delivery

Use a discriminated union: round-won (perfect boolean), match-won (cpu or team), battle-won, enemy-defeated (fighter + canonical achievement route), route-finished (fighter + canonical route). Facts need only report qualifying 1P outcomes, never per-tick HP. Carry the cheat mark at emission (or reject before emitting); for the Worker reject cheated facts too. No retroactive scans or event replay.

- Match.step/round-result commit in match.ts is the authoritative round edge. Track actual positive incoming damage on 1P's active round seat at the existing loss/damage paths (including script damage to another fighter and guard chip; distinguish explicit self-cost); reset at new round/battle. Emit round-won exactly once before round reseating, even when multiple fixed ticks run in a frame. Keep transient per-tick result/KO facts local to Match, drain once after each step. Test healing, team reseating, loss/draw and repeated downed hits.
- Match.knockOut is the native KO accounting edge, before the branch returning for summoned/non-story fighters. For the Dora fact use native hostile seat, first credited defeat, player-side actual striker/owner or verified scoring attribution (not arbitrary slot reward). Check story route in scene. If an alternative native fall path can count a defeat without knockOut, test it explicitly rather than watching HUD hp. Do not couple to the CHAOS refill/award/corpse changes in #48.
- TrainingScene.update calls Match.step then may immediately call matchOver(); drain facts and report before that transition and before any round-replacement path loses them. In matchOver, emit battle-won or match-won only for resultReady and matchWinner === player, with practice excluded. TEAM VS uses match.teams, not mode alone. Distinguish one-round vs full match. Check the cheat mark including Match.cheated/summon on every emitted fact.
- Story.route and Story.who are authoritative, not scene.fighter or status.fighters (which may be stale after a screen transition). Story.next currently collapses explicit end, empty steps, invalid bounds and loop guard into {kind:'title'}. Preserve existing title behavior but expose the normal termination reason (for example an optional completed flag on Next's title variant). Inspect existing story.test.ts route reachability for all five routes; recognize only actual authored/recovered successful terminal steps (including a legitimate type-0 ending if verified by the route fixtures, not missing/out-of-range steps or loop guard). Scene tracks whether the route's last completed battle was won; a successful final victory followed by an ending demo must still award on normal completion. A loss ending the route, Continue NO, Escape/title/reset abandonment, canceled load, or malformed story never awards a clear. Continue YES preserves the route and sticky cheated mark, retries are allowed. A route reset to replay the current battle is not a clear. Clear bookkeeping when a genuinely new story run begins; do not clear at each demo or retry.
- GameStatus stays a snapshot for ordinary UI. Add optional transient achievementEvents and make report(events) deliver them once immediately through onStatus, independent of lastStatus snapshot deduplication; exclude event payload from lastStatus, do not keep/rebroadcast events on ordinary reports. Drain in the same fixed-step/transition call; no UI polling/edge inference. Keep the scene callback synchronous, never block game ticks on API/network. Existing GameStatus initialization in scene.ts and App.svelte remains valid.

## API and D1

Add migrations/0002_achievements.sql, using the existing users.google_sub as ownership:

- achievement_unlocks(user_sub TEXT, achievement_id TEXT, unlocked_at TEXT default UTC ISO timestamp, PRIMARY KEY(user_sub, achievement_id), foreign key to users.google_sub).
- achievement_route_clears(user_sub TEXT, fighter TEXT, route TEXT, PRIMARY KEY(user_sub, fighter, route), foreign key to users.google_sub). Count distinct fighters and distinct canonical route IDs; no aggregate table. Optional clear timestamp is unnecessary for scope.

Reuse src/worker/index.ts → auth.ts handle, existing cookie verification (sessionSub), existing user-row check, JSON size/shape/content-type and same-origin mutation guard. Factor a small achievements handler/repository module, not a new service. Extend the minimal D1 interface with the necessary list/all shape and its test adapter. GET /api/achievements returns { accountId, unlocks: [{id, unlockedAt}], routeClears: [{fighter, route}] }. POST /api/achievements records a bounded batch {accountId, events: [...]}, returns the same snapshot plus newlyUnlocked: [{id, unlockedAt}]. The accountId is an opaque stable authenticated account key (existing Google sub is sufficient; don't log it); expose it in the existing authenticated ProfileUser shape as well. Compare it with the session subject on POST to prevent an old tab sending facts for a different signed-in account; never trust it as the DB key. 401 for missing/invalid session or absent user, 403 for wrong account/origin, 400 for malformed/unknown facts, invalid fighter/route/cheat mark or oversized batch (retain existing body-limit convention). Do not accept direct achievement IDs or client timestamps.

Insert unique route clears first (ON CONFLICT DO NOTHING), read the resulting account clears, evaluate pure rules including derived achievements, then insert candidate IDs with conflict-ignore and return only rows this request inserted (INSERT ... RETURNING or D1 equivalent). Each committed clear is visible to subsequent reads; concurrent requests cannot duplicate rows or overwrite first timestamps. Evaluate route aggregates on each qualifying route clear, including a duplicate, so simultaneous clears and partial failed requests converge on the next valid event. Simple idempotent SQL suffices; no event log, background jobs or separate transactional system. Return fresh ordered snapshot; UI never guesses an unlock on network failure. A successful write whose response was lost may appear in the profile later without a toast, as there is no offline queue. Use the existing bounded request timeout and cookie credentials.

## Client and profile

- App.svelte currently reads /api/me only when opening Menu; add a configured-only identity/progress read at startup and refresh when opening Menu or regaining focus (profile opens a separate tab), not on every status. Use existing identityRefresher/generation pattern. Treat unverified or failed auth as unavailable for event submission; never queue signed-out/unconfirmed events to replay after sign-in. Gate on the verified current account at event time and the per-event cheated flag; a later cheat toggle is pending for next battle per existing rules. Serialise in-flight POSTs in memory for already eligible events only, discard on logout/account change/failure, no retries/offline queue. Guard stale GET/POST responses by account/generation; merge confirmed unlock IDs without count regression for the same account.
- Profile.svelte already has the left rail, sign-in panel and hashless Profile link. Keep existing identity/GIS behavior; add a small shared AchievementBadge/summary presentation as warranted, selected hash state (initial and hashchange), aria-current, disabled Achievements entry and signed-out redirect/default to Profile. Keep the sign-in prompt with all locked previews for signed-out users and the existing unconfigured behavior. Show an explicit load/error state instead of falsely reporting 0 on a failed authenticated read. Clear old progress immediately on authoritative sign-out/account change. Sort most recent by timestamp (stable ID tie-break); use UTC dates like current profile. Render actual badge art and readable names, dates and locked/unlocked text; keyboard-accessible nav and progress semantics.
- Menu.svelte stays presentational: pass progress/count from App, add second line to its existing Profile row, not a new menu tab. Unknown or failed progress has no misleading 0/12. The arena toast is a Svelte overlay with polite live region and pointer-events none. Queue only newlyUnlocked from successful writes for the current account; clear on identity changes and component disposal.
- Read the cheat master setting through menu.ts loadCheats/CHEATS_KEY (scwu.cheats) on profile mount and storage/focus changes; banner follows the current browser setting; reward logic follows the sticky run mark, not localStorage at write time.

## Deployment and non-goals

Document migration and local Worker/D1 test instructions in README/AGENTS if needed; no remote migration or production credentials in the planning PR. Preview currently has no D1 binding, so use local isolated Worker+D1 for automated acceptance (or a provisioned isolated preview later). No leaderboard, anti-cheat or server-side replay verification, offline queue, unlock sound, profile redesign beyond mockups, new art, or additional achievements. Do not change original-game rules, generated assets, fingerprints or existing route definitions. Update docs/gameplay.md/evidence.md to distinguish authored achievement bookkeeping from recovered simulation. Keep design, implementation and tests in this single PR.

## Acceptance

See the companion plan for executable test coverage and browser MCP visual parity. All twelve rules, cheat eligibility, repeated delivery, route aggregation and auth isolation must be covered. Existing stubbed browser suite alone does not prove D1 persistence: run the actual Worker with locally migrated D1 and a test-only valid signed session, drive a real game outcome through the UI and verify toast, profile, Menu and durable API state across reload. Verify multiple users, duplicate requests and unauthorized access against the real endpoint. No manual sign-off requirement.
