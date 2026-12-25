# DELTA as the fifth boss

**Request (owner, 25 Dec 2026):** make DELTA playable and put him into the boss pool.
**Baseline:** main at `45ffc59`. DELTA (HPA-1005 to HPA-1011) plays in VS single, 2P versus, Vs. CPU and practice; story mode and every B.R. route are shut to him.
**Owner's decision (25 Dec 2026):** B.R. ANOTHER's last stage seats all five bosses for everyone, the approved four-boss orders kept and DELTA slotted in.

## Goals

DELTA is a boss like ZENKA, ALPHA, SHIN-Z and DoraEmon wherever the game has a list of bosses:

1. SINGLE offers him. His pick opens the quick selector: STORY MODE starts his story, B.R. MODE offers B.R. ANOTHER, B.R. CHAOS and B.R. LONG.
2. He is an enemy in B.R. ANOTHER stage 3 (regular and boss runs) and in B.R. CHAOS's boss lane.

Out of scope: TEAM VS (it needs a card and a tile drawn for him), new demos or dialogue, new art or sound, SAIBA and 5-TIMES, any balance change to DELTA, B.R. ZERO.

## Design

`BOSSES` (`select.ts`) gains `'delta'`, last. It already drives the selector, `BOSS_PLAYERS`, CHAOS's boss lane, boss LONG and the boss stories, so most of the work is the tables that name the four.

- **Opening his seat.** The spec's `game.modes` becomes `["single", "story"]` with a top-level `"story": "boss"`: the game's own code builds this fighter's story (`story.ts`), as it does DoraEmon's, so the exporter writes an empty scenario and derives nothing. A `story` block still means a route, as SHUWA's and TOPPA's. Any other string is refused. The same setting serves the next boss.
- **His story** (`story.ts`): DoraEmon's course, generalised. SHIN-Z's steps 0 to 21 with DELTA's own opponents, slot by slot; then demo 8 and ALPHA's SHIN-Z battle (his step 21) on that battle's own stage; then SHIN-Z's steps 22 on: the staff roll, DoraEmon's entrance, the secret DoraEmon battle, its scene, the ending. So the fifth boss meets the other four. Step 1's flag bit 0 offers Continue, as DoraEmon's does. Opponents, from one seeded draw:

  | Step | Enemies                                 | Ally   |
  | ---- | --------------------------------------- | ------ |
  | 1    | SEAN                                    |        |
  | 3    | CHUNG                                   |        |
  | 5    | GON, OGI, KIKI, SAKUYA, FENG, ZOMA      | SHUWA  |
  | 7    | RYUKO, KAY, AMIRO, GIANT, REMU, SOU     | TOPPA  |
  | 9    | SIN, LIZARD, ALEX, DIDO, YO, REAR       | SHUWA  |
  | 11   | KATE, ZIRO, ANMC P, ERUS, HISO, G SUNEO | TOPPA  |
  | 15   | SHIN-Z's own                            | Z-MEGA |

- **B.R. ANOTHER, regular fighters.** `stage3` holds five bosses in entering order. Each approved order is kept, DELTA inserted at a drawn place (7 or 8 rows a place; the table below). The last boss's arena hosts the stage: Space Night (17) when it is DELTA. Seats: 1P, five enemies, three allies.
- **B.R. ANOTHER, boss players.** The original four keep their seeded order of the other three; one further draw at the end of the same stream places DELTA among them (before, between or after). Then the ASTROMAN/TTRO suffix and the mirror as today. DELTA's own run seats the four others, then ASTROMAN, TTRO, then himself. The last of the four bosses gives the arena.
- **B.R. CHAOS and LONG** need no new code: DELTA joins CHAOS's seeded bosses, and his own LONG is the bosses' (17 pairs, no ally).

### Regular rows (`BR_ANOTHER_LINEUPS[who].stage3`)

| Fighter key | Bosses in entering order              |
| ----------- | ------------------------------------- |
| `shuwa`     | DELTA, ZENKA, DoraEmon, ALPHA, SHIN-Z |
| `toppa`     | DELTA, DoraEmon, ALPHA, SHIN-Z, ZENKA |
| `ryuko`     | SHIN-Z, ALPHA, DoraEmon, ZENKA, DELTA |
| `zoma`      | ALPHA, DoraEmon, SHIN-Z, DELTA, ZENKA |
| `kiki`      | SHIN-Z, ZENKA, ALPHA, DoraEmon, DELTA |
| `chung`     | DoraEmon, ALPHA, SHIN-Z, ZENKA, DELTA |
| `amiro`     | ALPHA, DELTA, ZENKA, DoraEmon, SHIN-Z |
| `anmc`      | ZENKA, DELTA, SHIN-Z, DoraEmon, ALPHA |
| `giant`     | ALPHA, SHIN-Z, DELTA, ZENKA, DoraEmon |
| `suneo`     | ZENKA, SHIN-Z, DoraEmon, DELTA, ALPHA |
| `yo`        | ALPHA, ZENKA, DELTA, DoraEmon, SHIN-Z |
| `sin`       | DoraEmon, SHIN-Z, DELTA, ALPHA, ZENKA |
| `lizard`    | DELTA, ALPHA, DoraEmon, SHIN-Z, ZENKA |
| `kay`       | DELTA, ZENKA, ALPHA, SHIN-Z, DoraEmon |
| `dido`      | ZENKA, DoraEmon, ALPHA, SHIN-Z, DELTA |
| `sakuya`    | SHIN-Z, DELTA, ZENKA, DoraEmon, ALPHA |
| `alex`      | DELTA, ZENKA, ALPHA, DoraEmon, SHIN-Z |
| `sou`       | DoraEmon, ALPHA, DELTA, ZENKA, SHIN-Z |
| `hiso`      | SHIN-Z, DoraEmon, DELTA, ALPHA, ZENKA |
| `erus`      | ZENKA, SHIN-Z, DELTA, ALPHA, DoraEmon |
| `feng`      | SHIN-Z, ZENKA, DoraEmon, ALPHA, DELTA |
| `sean`      | DoraEmon, ZENKA, ALPHA, DELTA, SHIN-Z |
| `gon`       | SHIN-Z, ALPHA, ZENKA, DELTA, DoraEmon |
| `kate`      | DoraEmon, DELTA, ZENKA, SHIN-Z, ALPHA |
| `remu`      | ZENKA, DELTA, DoraEmon, SHIN-Z, ALPHA |
| `rear`      | DELTA, SHIN-Z, DoraEmon, ZENKA, ALPHA |
| `gigi`      | SHIN-Z, DELTA, ALPHA, ZENKA, DoraEmon |
| `sww`       | ALPHA, DoraEmon, DELTA, ZENKA, SHIN-Z |
| `ogi`       | DoraEmon, SHIN-Z, ZENKA, DELTA, ALPHA |
| `ziro`      | SHIN-Z, DoraEmon, ZENKA, ALPHA, DELTA |
| `masa`      | DoraEmon, SHIN-Z, ALPHA, DELTA, ZENKA |
| `times`     | DELTA, ALPHA, SHIN-Z, DoraEmon, ZENKA |
| `yinan`     | ALPHA, ZENKA, SHIN-Z, DoraEmon, DELTA |
| `aya`       | DoraEmon, DELTA, ZENKA, ALPHA, SHIN-Z |
| `zmega`     | DELTA, ALPHA, SHIN-Z, ZENKA, DoraEmon |
| `rario`     | ZENKA, ALPHA, SHIN-Z, DELTA, DoraEmon |

## Risks to prove

DELTA's rules (move memory, catch, BLASTER, ECHO, LANCE WALL, daze) were built and reviewed for one opponent, plus a summon or two. A crowd is new:

- as 1P and as a CPU enemy, and two DELTAs at once (his mirror), through whole battles with no throw, no lost coordinate and no fighter stuck;
- his crack and BLASTER's CPU table on the right seat, and given back;
- streamed CHAOS: his pack loads on time, his defeated seat clears;
- generated colours (LONG, CHAOS) on his armoured drawings, crystals and vents;
- his shards on the HUD only where his name plate is.

A bug found there is fixed in this PR when small; anything larger is reported.

## Tests

`br-another.test.ts`, `br-chaos.test.ts`, `story.test.ts`, `select.test.ts`, `scene.test.ts`, `team.test.ts`, `authored.test.ts` and `exporter.test.ts` follow the new list (the 34 approved orders stay checked by dropping DELTA from the row). A crowd simulation for DELTA beside `pair17-sim.test.ts`. One browser journey: pick DELTA under SINGLE, take B.R. MODE, reach the battle. `docs/gameplay.md`, `docs/evidence.md`, `AGENTS.md`, `art/README.md`, `art/shuwa/README.md` ("The game's spec"), and DELTA's guide text only if it says where he can be played.
