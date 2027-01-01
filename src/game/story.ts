// Port of story mode's runner (0x4069b0): each player's story (PLAYER
// +0x7cc9, export_assets.scenario) is up to 100 steps, run from the step
// after the last until one starts a battle or a demo.
import { CHARACTERS, lifeOf, OMITTED_AUTHORED } from './characters';
import type { Who } from './characters';
import { BR_ANOTHER_LINEUPS, BR_LONG_LINEUPS } from './br-lineups';
import {
  BOSS_ARENAS,
  brAnotherStory,
  brLongStory,
  bossBrAnotherStory,
} from './br-another';
import { brChaosStory } from './br-chaos';
import { BOSSES, ROSTER } from './select';

export interface Slot {
  flags: number;
  player: number;
  level: number;
  enemies: number;
  x: number;
  delay: number;
  random: number;
  watch: number;
  below: number;
  points: number;
  life: number;
  power: number;
  scorer: number;
  timeUp: number;
  // Authored (HPA-858): marks one of the generated boss B.R. ANOTHER's
  // regular enemy seats, whose stats Match toughens (match.ts). Native
  // exported slots never set it.
  tough?: boolean;
}
export interface Battle {
  type: 1;
  stage: number;
  rounds: number;
  recover: number;
  flags: number;
  time: number;
  x: number;
  letterings: number;
  timeUp: number;
  koScorer: number;
  koPoints: number;
  slots: (Slot | null)[];
  // Load and retire packs as the single reinforcement lane advances.
  readonly streamReinforcements?: true;
  // The pair lane sits first, then the boss lane, then the delayed ally.
  readonly chaos?: {
    readonly pairCount: number;
    // Roster players who keep palette 0 instead of a generated scheme.
    readonly fixedPalettes: readonly number[];
    // Whether enemy KO awards also pay the present player side as a group.
    readonly playerSideAwards: boolean;
  };
  // B.R. LONG and CHAOS recolour their CPU seats procedurally rather than
  // exhausting the source data's eight fixed palettes, apart from CHAOS's
  // fixedPalettes seats.
  readonly randomPalettes?: true;
}
export type Step =
  | Battle
  | { type: 2; demo: number }
  | { type: 3; condition: number; value: number; offset: number }
  | { type: 0 | 4 };
export type Next =
  | { kind: 'battle'; battle: Battle }
  | { kind: 'demo'; demo: number }
  // Authored (HPA-771): `completed` marks a type-4 normal end alone; an
  // empty (0), missing or out-of-range step, or the run guard, is no end.
  | { kind: 'title'; completed?: true };

// Authored: DoraEmon's file has no story and the original never offers him
// in story mode (select flag 0). His runs SHIN-Z's route (steps 0–22) with
// these players, slot by slot, every other field SHIN-Z's: one seeded
// shuffle of the regulars, GOLF and ASURA as the brawls' allies and Z-MEGA
// as step 15's. Step 1's flag bit 0 offers Continue on a loss, as ALPHA's and
// ZENKA's step 1 do. SHIN-Z takes his own secret place (24), on stage 3 but
// from ALPHA's SHIN-Z battle (21), whose KO scorer makes a KO a loss, after
// demo 8 in DoraOP's place; his ending is SHIN-Z's (89, Zmega End).
const DORA_PLAYERS: Record<number, number[]> = {
  1: [6],
  3: [14],
  5: [13, 3, 9, 8, 20, 21, 36],
  7: [26, 11, 15, 10, 5, 24, 37],
  9: [19, 0, 23, 17, 4, 16, 36],
  11: [7, 22, 18, 1, 12, 2, 37],
  15: [28, 27, 29, 25, 39, 38, 31],
};
// Authored (owner, 25 Dec 2026): DELTA has no original file, so his story is
// built here too (his spec's `"story": "boss"`). It runs SHIN-Z's steps 0–21
// with these players, one seeded draw of the regulars, SHUWA and TOPPA as the
// brawls' allies and Z-MEGA as step 15's, beside SHIN-Z's own enemies there;
// then demo 8 and ALPHA's SHIN-Z battle (21) on its own stage, then SHIN-Z's
// steps 22 on: the staff roll, DoraEmon's entrance, the secret DoraEmon
// battle, its scene and the ending. So the fifth boss meets the other four.
const DELTA_PLAYERS: Record<number, number[]> = {
  1: [19],
  3: [3],
  5: [20, 26, 2, 13, 18, 1, 50],
  7: [0, 11, 4, 6, 22, 15, 51],
  9: [9, 10, 14, 12, 8, 23, 50],
  11: [21, 27, 5, 17, 16, 7, 51],
  15: [24, 25, 28, 29, 38, 39, 31],
};
// SHIN-Z's route with a boss's players in the listed steps, slot by slot.
const shinzRoute = (cast: Record<number, number[]>): Step[] =>
  (CHARACTERS.shinz.scenario as readonly Step[]).map((step, i) => {
    const players = cast[i];
    if (!players || step.type !== 1) return step;
    let slot = 0;
    return {
      ...step,
      flags: i === 1 ? 1 : step.flags,
      slots: step.slots.map((s) => s && { ...s, player: players[slot++] }),
    };
  });
const alphasShinz = (
  CHARACTERS.alpha.scenario as readonly Step[]
)[21] as Battle;
const DEMO_8: Step = { type: 2, demo: 8 };
// SAIBA and 5-TIMES share DELTA's route after two opening duels.
// Each visits the other's arena first, then DELTA's.
const deltaStory = (rival?: 'saiba' | 'fivetimes') => {
  const route = shinzRoute(DELTA_PLAYERS);
  if (rival) {
    for (const [index, enemy] of [
      [1, rival],
      [3, 'delta'],
    ] as const) {
      const duel = route[index] as Battle;
      duel.stage = BOSS_ARENAS[enemy];
      duel.slots[0]!.player = ROSTER.indexOf(enemy);
    }
  }
  return [...route.slice(0, 22), DEMO_8, alphasShinz, ...route.slice(22)];
};
const BOSS_STORIES: Partial<Record<Who, readonly Step[]>> = {
  dora: [
    ...shinzRoute(DORA_PLAYERS).slice(0, 23),
    DEMO_8,
    { ...alphasShinz, stage: 3 },
    { type: 2, demo: 89 },
    { type: 4 },
  ],
  delta: deltaStory(),
  fivetimes: deltaStory('saiba'),
  saiba: deltaStory('fivetimes'),
};

export const scenarioOf = (who: Who) =>
  BOSS_STORIES[who] ??
  BR_ANOTHER_STORIES.get(who) ??
  (CHARACTERS[who].scenario as readonly Step[]);

// The routes a mode-select battle's Chii signs offer (docs/evidence.md,
// Globals): striking a sign KO's it into taking the 1P's life by its take —
// 100 for Easy, 346 for Hard, 347 for BR ZERO and 348 for BR Another —
// which steps 1–3's jumps read. The generated routes — the bosses'
// B.R. ANOTHER ('boss-br'), B.R. LONG ('br-long', HPA-1035 §3/§8) and
// B.R. CHAOS ('br-chaos', HPA-770) — carry no Chii-sign take.
export type SignRoute = 'story-easy' | 'story-hard' | 'br-zero' | 'br-another';
// The generated B.R. routes: a fresh Story's own seeded or tabled run,
// entered without the Chii sign battle's life take.
export type GeneratedRoute = 'boss-br' | 'br-long' | 'br-chaos';
export type Route = SignRoute | GeneratedRoute;
// Authored (HPA-770): the one guard for the generated-route set, replacing
// the equality chains the story runner and the mode-select dispatch grew.
export const isGeneratedRoute = (
  route: string | null | undefined,
): route is GeneratedRoute =>
  route === 'boss-br' || route === 'br-long' || route === 'br-chaos';
export const TAKES: Record<SignRoute, number> = {
  'story-easy': 100,
  'story-hard': 346,
  'br-zero': 347,
  'br-another': 348,
};
// Native 1P life left after the skipped Chii sign battle: 1P's max less the
// Single Start's 1 and the chosen sign's take.
export const routeLife = (who: Who, route: SignRoute) =>
  lifeOf(who) - 1 - TAKES[route];

// Whether a step is the mode-select battle: the Chii, whose seats hold only
// ZAKU's and PAC-HELO's sign actors, and at least two opponents (hostile
// seats — the 0x200 flag marks an ally) — a lone sign could not offer the
// pick.
export const isModeSelectBattle = (step: Step | undefined) =>
  step?.type === 1 &&
  step.slots.every(
    (s) =>
      s === null ||
      ROSTER[s.player] === 'zaku' ||
      ROSTER[s.player] === 'pachelo',
  ) &&
  step.slots.filter((s) => s !== null && !(s.flags & 0x200)).length >= 2;

// Whether the story opens on its mode select: the first step is the Chii
// battle (the 34 regular fighters, and SHUWA and TOPPA, HPA-1072).
export const opensOnModeSelect = (who: Who) =>
  isModeSelectBattle(scenarioOf(who)[0]);

// Whether picking the fighter in story mode opens ModeSelect (the 36 Chii
// fighters plus the bosses).
export const hasModeSelect = (who: Who) =>
  opensOnModeSelect(who) || (BOSSES as readonly Who[]).includes(who);

// Authored (HPA-1251): the lineup tables must cover exactly the fighters
// they route — a missing row would silently start the native story with
// Story.br set, an extra one would never run. ANOTHER seats the mode-select
// fighters. The bosses use generated lineups for both ANOTHER and LONG.
export const validateLineupCoverage = (
  name: string,
  keys: ReadonlySet<string>,
  eligible: readonly string[],
) => {
  const missing = eligible.filter((who) => !keys.has(who));
  const extra = [...keys].filter((who) => !eligible.includes(who));
  if (missing.length || extra.length)
    throw new Error(
      `${name} lineups must cover exactly the eligible roster` +
        (missing.length ? `; missing: ${missing.join(', ')}` : '') +
        (extra.length ? `; extra: ${extra.join(', ')}` : ''),
    );
};

// HPA-1075: a preview omits a new authored fighter whose export main lacks
// yet; its lineup rows are stripped before the strict coverage check.
export const lineupKeys = (
  lineups: object,
  omitted: ReadonlySet<string>,
): Set<string> =>
  new Set(Object.keys(lineups).filter((who) => !omitted.has(who)));

// Authored (HPA-1251): load-time roster coverage — before BR_ANOTHER_STORIES
// throws per-row or BR_LONG_STORIES quietly skips a row, reading the raw
// scenario so opensOnModeSelect does not touch BR_ANOTHER_STORIES early.
const MODE_SELECT_FIGHTERS = (Object.keys(CHARACTERS) as Who[]).filter((who) =>
  isModeSelectBattle((CHARACTERS[who].scenario as readonly Step[])[0]),
);
validateLineupCoverage(
  'B.R. ANOTHER',
  lineupKeys(BR_ANOTHER_LINEUPS, OMITTED_AUTHORED),
  MODE_SELECT_FIGHTERS,
);
validateLineupCoverage(
  'B.R. LONG',
  lineupKeys(BR_LONG_LINEUPS, OMITTED_AUTHORED),
  MODE_SELECT_FIGHTERS,
);

const BR_ANOTHER_STORIES = new Map<Who, readonly Step[]>(
  MODE_SELECT_FIGHTERS.map((who) => [who, brAnotherStory(who)]),
);

const BOSS_BR_STORIES = new Map<Who, readonly Step[]>(
  BOSSES.map((who) => [who, bossBrAnotherStory(who)]),
);

export class Story {
  // The step counter (0x424f28), which the title sets to −1 (0x408263).
  step = -1;
  // Authored (HPA-858): the route this run is on — the picked sign route
  // or a generated one ('boss-br', 'br-long', 'br-chaos') — which marks
  // the battles it starts B.R.; null on an ordinary story.
  route: Route | null;
  // CHAOS and LONG build their seeded steps (lineup and stage) once per
  // Story. A Continue reuses these steps, while a fresh mode-select pick
  // reseeds.
  private readonly seededSteps?: readonly Step[];

  constructor(
    readonly who: Who,
    route: Route | null = null,
    seed?: number,
  ) {
    // Authored (HPA-770): the 36 mode-select fighters and the bosses
    // route CHAOS; the non-mode-select fighters never do, however the
    // constructor is reached.
    if (route === 'br-chaos') {
      if (
        !MODE_SELECT_FIGHTERS.includes(who) &&
        !(BOSSES as readonly Who[]).includes(who)
      )
        throw new Error(
          `B.R. CHAOS seats only the mode-select fighters and bosses, not ${who}`,
        );
      this.seededSteps = brChaosStory(
        who,
        seed ?? Math.floor(Math.random() * 2 ** 32),
      );
    } else if (route === 'br-long') {
      this.seededSteps = brLongStory(
        who,
        seed ?? Math.floor(Math.random() * 2 ** 32),
      );
    }
    this.route = route;
  }

  get br() {
    return (
      this.route === 'br-zero' ||
      this.route === 'br-another' ||
      isGeneratedRoute(this.route)
    );
  }

  // The runner reads the 1P's life (+0xdf05) and the rounds it lost or drew
  // in the last battle (0x424e64) for its jumps.
  next(life = 0, lost = 0): Next {
    const scenario =
      (this.route === 'br-chaos' || this.route === 'br-long'
        ? this.seededSteps
        : undefined) ??
      (this.route === 'boss-br' ? BOSS_BR_STORIES.get(this.who) : undefined) ??
      scenarioOf(this.who);
    // More than 200 steps in one run, a step out of 0–99, an empty step
    // (type 0) or the end (4) return to the title (0x406b75–0x406bcb).
    for (let runs = 1; runs <= 200; runs++) {
      if (++this.step < 0 || this.step >= 100) break;
      const step = scenario[this.step] ?? { type: 0 };
      if (step.type === 1) {
        // A battle without a stage (+1) or a demo without an index runs on.
        if (step.stage) return { kind: 'battle', battle: step };
      } else if (step.type === 2) {
        if (step.demo) return { kind: 'demo', demo: step.demo };
      } else if (step.type === 3) {
        // 0x406bf4: always, a flag nothing sets (0x424f0c), the 1P's life
        // below the value, and no round lost or drawn. A jump lands
        // +5 steps on.
        const jumps = [true, false, life < step.value, lost === 0];
        if (jumps[step.condition]) this.step += step.offset - 1;
      } else if (step.type === 4) {
        // Authored (HPA-771): the normal end alone counts as a completion.
        return { kind: 'title', completed: true };
      } else break;
    }
    return { kind: 'title' };
  }

  // The continue screen's yes (0x4085d1) runs the battle again.
  retry() {
    this.step--;
    return this.next();
  }

  // Enter the story as if the 1P struck the route's Chii sign: the skipped
  // sign battle is step 0's, and next() reads the life it left — the 1P's
  // less its take and the Single Start's 1 — through the usual jumps, whose
  // branches (YINAN's/AYA's and RARIO's included) stay the runner's. The
  // route stays on the story (authored, HPA-858).
  startOnRoute(route: SignRoute): Next {
    this.route = route;
    this.step = 0;
    return this.next(routeLife(this.who, route), 0);
  }
}
