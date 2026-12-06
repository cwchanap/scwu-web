# HPA-1219 — Gamepad input and local VS (design)

- Linear: [HPA-1219](https://linear.app/cwchanap/issue/HPA-1219/gamepad-support-and-a-second-player-in-vs)
- Baseline: main `87bec34763bf0beb213ecea40333a9a47f007f68` (2026-12-05).
- Follow-up: [HPA-1220 — Controls tab](https://linear.app/cwchanap/issue/HPA-1220/controls-tab-in-the-menu-rebind-keys-and-pad-buttons-for-1p-and-2p).
- Design and implementation plan only in this initial draft; implement on this same PR.

## Goal and scope

One input pipeline for keyboard, touch and standard-mapped browser gamepads; default Xbox bindings; two humans in VS single when 2P explicitly joins. Keep the 10 ms deterministic simulation, existing screens, palette semantics, touch controls, CPU, story and practice. No character-specific moves, art, audio, storage, rebinding UI, menu navigation by pad (except opening/closing), online play, rumble, new banners, backend changes or exporter changes.

All actionable backlog tickets have no priority. HPA-1219 is unblocked and unlocks HPA-1220. HPA-1236 waits for stage art and HPA-1227; the large match split is best kept separate; HPA-1223 is another independent candidate. Open #61/#65/#66 are character art/content work; #65 touches docs and exporter, not scene/select/App. Recheck main before implementing.

## Current integration points

- `scene.ts`: keyMap (154), keyboard listeners/commands (453–577), held/virtual/pressed/lastNow and clearInput/controls (589–636), modal/pause (645–674), open/openTitle/stepSelect (680–811), reset/begin (1310–1421), fixed ticks (2186–2229), GameStatus/report (66, 2574). `createGame` constructs the scene.
- `select.ts`: Screen.step drives demos; CharacterSelect has per-side previous/held/countdown and sequential active cursor, decide copies 1P history to 2P (426–631). Preserve TEAM VS/story and the original repeat timing.
- `match.ts`: existing Input/Control and Match.step(p1, opponent?) are sufficient. At 6365 CPU is driven by absence of opponent; pass {} for idle 2P. Do not add a new simulation mode or change fighter mechanics.
- `App.svelte`: mounts/destroys scene (323), owns modal state (418–447), owns fixed Ctrl+Backquote summon shortcut (468), touch buttons forward to scene. Menu uses opponentChoiceOf/resetModeOf in menu.ts and native select in Menu.svelte.
- HPA-771 just merged: scene.completedFacts labels any non-story non-team win as cpu; scene.deliver gates practice and cheats, not human VS. Prevent accidental CPU achievement credit before enabling local VS.

## Input contract

Add a small `src/game/input/` module (e.g. bindings.ts for types/defaults and controller.ts for state/poll/lifecycle; keep implementation compact). One instance per mounted game; injected into scene and made available to App through createGame/session. Use existing Control names (jump/crouch/hitUp/iori/ex, not new synonyms). Store two binding records, each mapping each gameplay action to a keyboard code, attack action to a standard pad button index, and one logical pad slot or None. Expose read/replace binding snapshots without UI or persistence so HPA-1220 can add editing later. Exclusive pad ownership; no new dependency. Do not embed Phaser or DOM globals in pure sampling functions.

| Action | 1P key | 2P key | Standard pad |
| --- | --- | --- | --- |
| left/right | A/D | left/right arrows | D-pad 14/15 or axis 0 |
| jump/crouch | W/S | up/down arrows | D-pad 12/13 or axis 1 |
| punch | G | comma | X (2) |
| kick | H | period | A (0) |
| throw | J | slash | B (1) |
| hitUp | K | semicolon | Y (3) |
| iori | F | L | RB (5) |
| ex | E | quote | LB (4) |
| dash | left Shift | right Shift | RT (7) |

Use KeyboardEvent.code (Comma, Period, Slash, Semicolon, KeyL, Quote, ShiftRight). Stick threshold absolute 0.5, d-pad OR stick; RT uses standard pressed state. Start (9) toggles existing menu; View (8) uses Escape semantics. Esc, Enter, P, R, Ctrl+Backquote remain fixed keyboard commands. Ignore non-standard pads. Map Pad 1/2 to stable connected standard-pad slots (preserve surviving assignment through unplug; fill empty slots on connect, do not silently reassign a player). A sole controller in either slot can play solo. No automatic join on connection.

Own the single requestAnimationFrame poll independently of Phaser update, including during modal, pause and load; browser unavailable/null slots treated as neutral. Start/stop with game mount/destroy; clean up listeners, frame handle, and touch state; no second polling loop. Keep gameplay source levels and pending edges separate from fixed system commands; existing queued quick taps and alternating rising edges survive multiple simulation ticks per frame. Route each physical press to the appropriate player, OR keyboard and pad/touch levels before generating action edges, do not double fire two sources holding the same action. Keep raw 2P provenance available before solo merge for join. Consume one tick once, merge before edge accounting for solo (one effective input stream) and independently for joined play. Touch always belongs to 1P. Do not OR already-consumed edge words or lose release/press pulses during a short tap. Preserve repeat and focus handling of current keyboard; bound keys prevent browser defaults outside editable/native modal controls. App may keep its DOM touch/focus handlers and delegate through the shared input instance.

Clear queued presses and held logical controls, reset fixed clock and Match input history at the existing boundaries. Physical keyboard/pad buttons and axes that are already held when a modal closes, pause resumes, screen changes, focus returns or a controller reconnects are blocked until neutral/released; track physical releases even while suspended, ignore key auto-repeat. Poll while frozen but do not enqueue gameplay presses; discard loading-time presses. System Start/View are edge-triggered and independently usable when paused; do not trigger a gameplay press on the same frame. Use the existing openMenu/menuClosed lifecycle, not synthetic keyboard events, and share Escape command handling with scene. Start uses the same ready gate as the Menu button, can close the existing modal; View closes an open native dialog via its existing close lifecycle rather than resuming behind it, otherwise follows Esc. Preserve pause-before-modal semantics, focus return and summon cancellation. Audio still needs a real click/tap/key gesture (browser autoplay policy).

## Selection and match lifecycle

Scene owns one transient joined flag (GameStatus.versus; false by default in scene and App). VS single CharacterSelect is the only join surface; detect a fresh 2P attack (punch/kick/throw/hitUp) from raw 2P before solo merge. While both selections are not decided, join consumes that press for both sides and seeds 2P held/repeat history so a held join cannot pick; 1P may already be decided. Prefer join over solo palette confirmation when both are eligible; title/story/team never join. Once joined, route each player's independent word to that cursor, preserve decided picks and palette selection (X/A/B/Y map to G/H/J/K). Do not change 1P's cursor when 2P takes over the already-active 2P cursor. If both confirm independently on a tick both can decide, retaining existing palette collision resolution. Keep sequential active-side/history handoff when solo. No banner or new assets.

Joined VS forces existing 'cpu' match rules/round flow even when entered from practice; explicitly pass 2P Input every fixed tick, including {} when idle/disconnected, so no AI takes over. Reuse Match, select/draw/tick and matchOver. At baseline title/VS selection inherits the previous match mode (initially practice); do not silently change that solo practice entry behavior. Actual solo Vs. CPU remains CPU. Document this baseline nuance versus the ticket's shorthand; a joined selection always enters real VS rounds. Keep join through R, fighter/stage changes, normal post-match VS select, and preserve it on R while selecting. Clear at title, story/team transition, explicit Opponent mode selection, game destroy; reset input on transitions. Keep an immutable per-start joined snapshot tied to the requested Match in whenReady/begin so stale asynchronous loads or changing the session flag cannot make an old CPU round appear human, or vice versa. Keep one small scene-level state transition path rather than a state machine/framework.

Opponent mode selection (practice partner or Vs. CPU) explicitly leaves joined VS even when mode was already cpu. Changing the fighter card (including opponent character) is not an Opponent mode selection and preserves joined state per ticket. The native Opponent select currently shows Vs. CPU and cannot fire a change to its already-selected value. Minimal UI exception: show a disabled selected "Vs. 2P" option only while joined, leave existing choices selectable; selecting Vs. CPU or practice exits. HPA-1220 owns the final stepper and Controls tab. No other visual layout change. Expose GameStatus.versus and a non-live accessible status text (e.g. "Versus: 2P" only while joined) for browser assertions; no test-only global. Preserve actual mode semantics and existing menu disabled controls for competitive matches.

## Achievements and regression boundaries

Local VS is not a qualifying CPU or team win. Proposed conservative policy (not specified by HPA-1219): no achievement facts from local human matches, including perfect round, since the existing wire facts cannot distinguish local VS and there's no 2P account identity. Gate scene.deliver for the *completed match's* joined snapshot, before matchOver transitions, and document rule/criterion wording where needed. Existing clean CPU/team/story awards unchanged, and no API/schema changes. If product later wants PvP rewards, separate ticket. Add a focused regression covering both per-tick round facts and completion facts.

## Verification strategy

Deterministic Vitest with fake pad snapshots; test the source merge/edge queues, selection join/late join, pause/load neutralization, CPU routing and achievements. Playwright injects a controllable standard Gamepad snapshot via addInitScript before app loads; browser goes through real game screens and real keyboard/touch events. No game test hook, no physical controller acceptance required. Use existing health/action/round status plus joined status and screenshots for actual arena/cursor movement; verify idle 2P doesn't act and active 2P does. HPA-1219's attached screenshots and HTML are the *future* Controls tab mockup, not this screen, so validate default binding table against ticket and visual parity against baseline title/select/match/Menu screenshots instead. Keep a single desktop Chromium browser MCP acceptance run; capture title, both select cursors, local match, Menu and solo match, compare existing layout and verify the only intended Menu label change. Automated visual evidence in PR description, not committed. No new assets or backend work.
