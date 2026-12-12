import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { script } from './animations';
import type { ObjectKey } from './animations';
import { CHARACTERS, lifeOf, responsesOf } from './characters';
import type { Who } from './characters';
import { entriesOf, KEYS } from './commands';
import { exMode, fighterPose } from './matchActors';
import { LIFE } from './matchWorld';
import { Match } from './match';
import type { Fighter, Input } from './matchTypes';
import { enter, playing, pose } from './testing';

// TOPPA (authored: art/toppa/game) plays CHUNG's export with her drawings,
// his sounds and her own basic attacks (moves.json); her skills are in
// toppa-skills.test.ts (HPA-1267). `who` on side `side` (0 on the left facing
// right, 1 on the right facing left), `gap` web px from a standing
// `opponent` (RYUKO), with three stocks.
function duel(who: Who, side = 0, gap = 130, opponent: Who = 'ryuko') {
  const match = new Match(
    'practice',
    false,
    3,
    side ? [opponent, who] : [who, opponent],
  );
  const f = match.fighters[side];
  const other = match.fighters[1 - side];
  other.x = f.x + gap * f.facing;
  f.stock = 3;
  const step = (mine: Input, theirs: Input = {}) =>
    side ? match.step(theirs, mine) : match.step(mine, theirs);
  return { match, f, other, step };
}

// Her own drawings and effects are the images she publishes under toppa/;
// the rest of her export's images are CHUNG's.
const OWN = new Set(
  CHARACTERS.toppa.images
    .filter((i) => i.filename.startsWith('toppa/'))
    .map(({ index }) => index),
);
const foreignOf = (images: (number | undefined)[]) => [
  ...new Set(
    images.filter((i): i is number => !!i && i !== 8191 && !OWN.has(i)),
  ),
];

// Runs `input` for `ticks`, RYUKO pressing `theirs`: when each action began,
// the ticks RYUKO lost life on and how much, the damage, the hits and
// touches (hit or blocked) she landed and any image she showed that is not
// her own (0 and 8191 show nothing).
function run(
  input: (t: number) => Input,
  { side = 0, gap = 130, ticks = 300, theirs = {} as Input } = {},
) {
  const { f, other, step } = duel('toppa', side, gap);
  const path: [number, unknown][] = [];
  const struck: [number, number][] = [];
  const foreign = new Set<number>();
  let contacts = 0;
  const x0 = f.x;
  for (let t = 0; t < ticks; t++) {
    const before = other.hp;
    const paused = f.hitStop;
    step(input(t), theirs);
    if (path.at(-1)?.[1] !== playing(f)) path.push([t, playing(f)]);
    if (other.hp !== before) struck.push([t, before - other.hp]);
    if (f.hitStop && !paused) contacts++;
    for (const image of foreignOf([fighterPose(f).image])) foreign.add(image);
  }
  return {
    path,
    struck,
    damage: LIFE - other.hp,
    hits: f.hits,
    contacts,
    foreign: [...foreign],
    // How far she moved along her facing, in source px.
    travel: ((f.x - x0) * f.facing) / 1.5,
  };
}
const actions = (path: [number, unknown][]) => path.map(([, action]) => action);

// A move entered as a command does, `gap` from RYUKO and left to play with no
// press: how long it plays before she stands, the damage and hits it lands.
function play(key: number, gap: number, side = 0, ticks = 120) {
  const { match, f, other, step } = duel('toppa', side, gap);
  enter(match, f, key);
  let length = -1;
  for (let t = 0; t < ticks; t++) {
    step({});
    if (length < 0 && playing(f) === 'idle') length = t + 1;
  }
  return { length, damage: LIFE - other.hp, hits: f.hits };
}

// A crouching press: down held from the start, the button on tick 2.
const crouching =
  (button: 'punch' | 'kick') =>
  (t: number): Input => ({
    crouch: t < 3,
    [button]: t === 2,
  });

const presses =
  (...buttons: ('punch' | 'kick')[]) =>
  (t: number): Input => {
    const at = [0, 20, 60].indexOf(t);
    return at >= 0 && buttons[at] ? { [buttons[at]]: true } : {};
  };

// What RYUKO plays on a side's path, when each action began.
function victim(input: (t: number) => Input, ticks = 400) {
  const { other, step } = duel('toppa');
  const path: string[] = [];
  for (let t = 0; t < ticks; t++) {
    step(input(t));
    const action = String(playing(other));
    if (path.at(-1)?.split('@')[0] !== action) path.push(`${action}@${t}`);
  }
  return path.map((entry) => entry.split('@')[0]);
}

describe('TOPPA (authored, donor CHUNG)', () => {
  it("takes spec.json's 440 life, three stocks and chip 20", () => {
    expect(lifeOf('toppa')).toBe(440);
    expect(CHARACTERS.toppa).toMatchObject({ stocks: 3, chip: 20 });
    expect(duel('toppa').f).toMatchObject({ who: 'toppa', hp: 440 });
  });

  it("keeps CHUNG's numbering with her entries; the rest are inert", () => {
    const entries = entriesOf('toppa');
    const names = entries.map(({ name }) => name);
    const blank = '--------';
    // His jump 2 (10 to 12), dashes (14, 15), Chuck, Hit Up, P and K.
    expect(names.slice(9, 12)).toEqual(['Jump 2', 'Jump 2 F', 'Jump 2 B']);
    expect(names.slice(13, 19)).toEqual([
      'Dash F',
      'Dash B',
      'Chuck',
      'Hit Up',
      'P',
      'K',
    ]);
    // Everything else is gone: his skills and supers (1 to 9, but her GIGA
    // DRILL, FIRE IN THE HOLE and SPIRAL ON take 1 to 3, her DRILL and DIG 4
    // and 5, her BORE and MOLE RUN 6 and 7), the EX entry (13, `--TYPE--`,
    // which Changes to his EX mode) and the CPU's rows.
    expect(names.slice(0, 7)).toEqual([
      'GIGA DRILL',
      'FIRE IN THE HOLE',
      'SPIRAL ON',
      'DRILL',
      'DIG',
      'BORE',
      'MOLE RUN',
    ]);
    for (const entry of [7, 8, 12, 19, 20, 21]) {
      expect(names[entry]).toBe(blank);
      expect(entries[entry]).toMatchObject({
        air: 0,
        near: 0,
        far: 0,
        crouch: 0,
        steps: [0x2000],
      });
    }
    expect(entriesOf('chung')[12].name).toBe('--TYPE--');
    // Her keys are MOLE RUN's (F), the dash's and SPIRAL ON's (E): none for
    // his skills or DST.
    expect(KEYS.toppa).toEqual([
      ['iori', 7],
      ['dash', 14],
      ['ex', 3],
    ]);
  });

  it('answers hits as CHUNG does: his reaction tables, his launch speed', () => {
    expect(responsesOf('toppa')).toEqual(responsesOf('chung'));
    expect(CHARACTERS.toppa.twins).toEqual(CHARACTERS.chung.twins);
    // Flies out of HISA Down (127) at raw -800 (PC 1582), as his does.
    const VELOCITY = (655 / 65536) * 1.5;
    for (const who of ['toppa', 'chung'] as const) {
      const match = new Match('practice', false, 0, ['ryuko', who]);
      const target = match.fighters[1];
      pose(match, target, 'launchDown', 0);
      for (let t = 0; t < 100 && target.age < 9; t++) match.step();
      expect([target.action, target.age], who).toEqual(['launchDown', 9]);
      expect(target.vx / target.facing / VELOCITY, who).toBeCloseTo(-800, 6);
    }
  });

  // Her intros' op 0x16s jump to Change EX (35) while down is held, which
  // sets variable 0 to 10, his EX mode; her export cuts them (cutInputs). Vs.
  // CPU's intro (30 into 32) and VS single's (30 + 9 into 33), against his.
  it.each([false, true])(
    'never enters EX mode, down held through the intro (VS single %s)',
    (vs) => {
      for (const who of ['toppa', 'chung'] as const) {
        const match = new Match('cpu', true, 0, [who, 'ryuko'], 'court', vs);
        const f = match.fighters[0];
        const path = new Set<unknown>();
        for (let t = 0; t < 700; t++) {
          match.step({ crouch: true });
          path.add(playing(f));
        }
        const ex = who === 'chung';
        expect(path.has(vs ? 33 : 32)).toBe(true);
        expect([path.has(35), f.variables[0] ?? 0, exMode(f)]).toEqual([
          ex,
          ex ? 100 : 0,
          ex,
        ]);
      }
    },
  );

  // Her twelve basic attacks are moves of her own (moves.json), each one hit
  // for the ticket's damage, from idle facing either way. A whiff plays the
  // move's length (10 ms ticks); the hit lands within the drawing's reach,
  // body to the tool's or boot's tip, with the move's own travel and
  // RYUKO's half width, and not 15 px past it.
  it.each([
    ['WRENCH TAP', (t: number) => ({ punch: t === 0 }), 0, 181, 25, 8, 236],
    ['SHIN KICK', (t: number) => ({ kick: t === 0 }), 0, 192, 33, 8, 247],
    ['ANKLE DRILL', crouching('punch'), 2, 204, 50, 20, 196],
    ['SLIDE TACKLE', crouching('kick'), 2, 206, 54, 24, 374],
    ['HARD HAT', (t: number) => ({ hitUp: t === 0 }), 0, 215, 75, 15, 250],
    ['SCREW-IN', (t: number) => ({ throw: t === 0 }), 0, 221, 62, 20, 200],
  ] as const)(
    'plays %s from idle: its length, one hit for its damage, its reach',
    (_name, input, start, action, length, damage, reach) => {
      for (const side of [0, 1]) {
        const whiff = run(input, { side, gap: 600, ticks: 120 });
        expect(whiff.path).toContainEqual([start, action]);
        expect(whiff.path).toContainEqual([start + length, 'idle']);
        expect(whiff.struck).toEqual([]);
        const hit = run(input, { side, gap: reach, ticks: 150 });
        expect(hit.damage).toBe(damage);
        expect(hit.struck).toHaveLength(1);
        expect(hit.foreign).toEqual([]);
        expect(run(input, { side, gap: reach + 15 }).damage).toBe(0);
      }
    },
  );
  // She is short and quick, and WRENCH TAP is her fastest attack: its box is
  // out (tick 6) before any other move's, SCREW-IN's grab (7) included, and
  // it is the shortest (25 ticks).
  it('strikes with WRENCH TAP before any other attack of hers', () => {
    const { moves } = JSON.parse(
      readFileSync('art/toppa/game/moves.json', 'utf8'),
    ) as {
      moves: Record<
        string,
        {
          own?: boolean;
          frames: { ticks: number }[];
          events: { op: string; t: number; w?: number }[];
        }
      >;
    };
    const strike = (key: string) =>
      Math.min(
        ...moves[key].events
          .filter((e) => e.op === 'box' && e.w)
          .map((e) => e.t),
      );
    const length = (key: string) =>
      moves[key].frames.reduce((sum, f) => sum + f.ticks, 0);
    // Hers, not the objects that hit for her: the bit's blasts (own drawings)
    // have a box from their first tick.
    const attacks = Object.keys(moves).filter(
      (key) => !moves[key].own && strike(key) < Infinity,
    );
    expect(attacks.length).toBeGreaterThan(10);
    expect([strike('181'), length('181')]).toEqual([6, 25]);
    for (const key of attacks.filter((key) => key !== '181')) {
      expect(strike(key), key).toBeGreaterThan(6);
      expect(length(key), key).toBeGreaterThan(25);
    }
  });

  // The chain's later steps, entered as the gates enter them (a whiff's
  // length: a hit adds its contact pause): the tool's and boot's tip again
  // for each (WRENCH BACKHAND, HAND DRILL JAB's three hits of 8, TOE STOMP,
  // TOP SPIN's two of 12).
  it.each([
    ['WRENCH BACKHAND', 183, 53, 12, 1, 313],
    ['HAND DRILL JAB', 185, 66, 24, 3, 376],
    ['TOE STOMP', 194, 47, 14, 1, 247],
    ['TOP SPIN', 195, 60, 24, 2, 326],
  ] as const)(
    'plays %s: its length, its hits for its damage, its reach',
    (_name, key, length, damage, hits, reach) => {
      for (const side of [0, 1]) {
        expect(play(key, 600, side)).toMatchObject({ length, damage: 0 });
        expect(play(key, 120, side)).toMatchObject({ damage, hits });
        expect(play(key, reach, side).damage).toBeGreaterThan(0);
        expect(play(key, reach + 15, side).damage).toBe(0);
      }
    },
  );

  // In the air, as she falls past a standing RYUKO: one hit each, then the
  // held last frame until the landing (BOOT BOUNCE's hit sends her up in
  // 211+100 first). The overhead is pressed 26 ticks after the jump; the boot
  // stomps from above, so it is pressed on the way down (34), as the jump
  // carries her over her opponent's head until then.
  it.each([
    ['WRENCH OVERHEAD', 'punch', 26, [208], 14, 184, 199],
    ['BOOT BOUNCE', 'kick', 34, [211, '211+100'], 12, 113, 128],
  ] as const)(
    'plays %s in the air: one hit within its reach',
    (_name, button, press, played, damage, near, far) => {
      const input = (t: number) => ({ jump: t === 0, [button]: t === press });
      for (const side of [0, 1]) {
        const air = run(input, { side, gap: near, ticks: 150 });
        expect(actions(air.path)).toEqual([
          'takeoff',
          'jump',
          ...played,
          'land',
          'idle',
        ]);
        expect(air).toMatchObject({ damage, hits: 1, foreign: [] });
        expect(run(input, { side, gap: far, ticks: 150 }).damage).toBe(0);
      }
    },
  );

  // Her air attacks need all three variants (neutral, an air dash's and a
  // double jump's: 208/209/210 and 211/212/213), as the cast's do. Pressed
  // after the second jump or the dash (tick 14).
  it.each([
    ['WRENCH OVERHEAD after a neutral jump', 'punch', 40, 208, 14],
    ['WRENCH OVERHEAD after a double jump', 'punch', 40, 210, 14],
    ['WRENCH OVERHEAD after an air dash', 'punch', 40, 209, 14],
    ['BOOT BOUNCE after a neutral jump', 'kick', 40, 211, 12],
    ['BOOT BOUNCE after a double jump', 'kick', 50, 213, 12],
    ['BOOT BOUNCE after an air dash', 'kick', 40, 212, 12],
  ] as const)('plays %s', (name, button, press, action, damage) => {
    const input = (t: number): Input => ({
      jump: t === 0 || (name.includes('double') && t === 14),
      dash: name.includes('dash') && t === 14,
      [button]: t === press,
    });
    for (const side of [0, 1]) {
      const air = run(input, { side, gap: 100, ticks: 160 });
      expect(actions(air.path)).toContain(action);
      expect(air).toMatchObject({ damage, foreign: [] });
    }
  });

  // The chains stay the cast's: a press while a standing punch or kick hits
  // or is blocked takes the next step, up to three, and P and K cross. Her
  // steps take their own time: punch 2 at 25, punch 3 at 68 (a press at 60
  // reads at the step's gate), kick 2 at 29, kick 3 at 71.
  it.each([0, 1])(
    'chains her own punches and kicks three steps on a hit (side %i)',
    (side) => {
      expect(
        run(presses('punch', 'punch', 'punch'), { side, ticks: 220 }),
      ).toMatchObject({
        path: [
          [0, 181],
          [7, 182],
          [25, 183],
          [68, 185],
          [149, 'idle'],
        ],
        // 8, 12 and the jab's three of 8.
        damage: 8 + 12 + 24,
        hits: 5,
        foreign: [],
      });
      expect(
        run(presses('kick', 'kick', 'kick'), { side, ticks: 220 }),
      ).toMatchObject({
        path: [
          [0, 192],
          [11, 193],
          [29, 194],
          [71, 195],
          [144, 'idle'],
        ],
        // 8, 14 and TOP SPIN's two of 12.
        damage: 8 + 14 + 24,
        hits: 4,
        foreign: [],
      });
      const crossed = [
        [['punch', 'kick', 'kick'], [181, 182, 194, 195], 46],
        [['kick', 'punch', 'punch'], [192, 193, 183, 185], 44],
      ] as const;
      for (const [buttons, steps, damage] of crossed) {
        const chain = run(presses(...buttons), { side, ticks: 220 });
        expect(actions(chain.path)).toEqual([...steps, 'idle']);
        expect(chain.damage).toBe(damage);
      }
    },
  );

  it.each([0, 1])(
    'chains them on a block too, each step touching once (side %i)',
    (side) => {
      const guard = { guard: true };
      for (const [buttons, steps] of [
        [
          ['punch', 'punch', 'punch'],
          [181, 182, 183, 185],
        ],
        [
          ['kick', 'kick', 'kick'],
          [192, 193, 194, 195],
        ],
        [
          ['punch', 'kick', 'kick'],
          [181, 182, 194, 195],
        ],
      ] as const) {
        const blocked = run(presses(...buttons), {
          side,
          ticks: 300,
          theirs: guard,
        });
        expect(actions(blocked.path)).toEqual([...steps, 'idle']);
        expect(blocked).toMatchObject({ damage: 0, hits: 0, contacts: 3 });
      }
    },
  );

  it('ends the punch chain on HAND DRILL JAB: no fourth step, no knockdown', () => {
    // Presses all through the jab (and a hit's pause) start nothing.
    const chain = run(
      (t) => ({ punch: [0, 20, 60, 90, 110, 130].includes(t) }),
      {
        ticks: 220,
      },
    );
    expect(actions(chain.path)).toEqual([181, 182, 183, 185, 'idle']);
    expect(victim(presses('punch', 'punch', 'punch'))).not.toContain(
      'knockdown',
    );
  });

  // Her kick chain ends with TOP SPIN, which launches; the crouching kick and
  // Hit Up knock down too; the rest of her hits stand the opponent up again.
  it('knocks down with TOP SPIN, SLIDE TACKLE and HARD HAT only', () => {
    expect(victim(presses('kick', 'kick', 'kick'))).toEqual(
      expect.arrayContaining(['launchAway', 'knockdown', 'getUp']),
    );
    expect(victim(crouching('kick'))).toEqual(
      expect.arrayContaining(['sweep', 'knockdown', 'getUp']),
    );
    expect(victim((t) => ({ hitUp: t === 0 }))).toEqual(
      expect.arrayContaining(['launchUp', 'knockdown', 'getUp']),
    );
    for (const input of [
      (t: number) => ({ punch: t === 0 }),
      presses('punch', 'punch'),
      crouching('punch'),
    ])
      expect(victim(input)).not.toContain('knockdown');
  });

  it('carries her forward with SLIDE TACKLE: about 132 source px, hit or not', () => {
    for (const side of [0, 1]) {
      const input = crouching('kick');
      expect(run(input, { side, gap: 600 }).travel).toBeCloseTo(131.9, 1);
      // A hit stops the slide where the victim is pushed back, so it still
      // carries her well on.
      expect(run(input, { side }).travel).toBeGreaterThan(80);
    }
  });

  it('bounces up from a BOOT BOUNCE hit and attacks again before landing', () => {
    // The bounce (211+100) is a leap of its own: it sets the double jump
    // flag, so the next air attack is the double jump's (210, 213), which
    // does not bounce, and a press during the bounce's first ticks (before
    // its window opens) takes nothing.
    for (const side of [0, 1]) {
      const input = (t: number) => ({
        jump: t === 0,
        kick: t === 34,
        punch: t === 82,
      });
      const bounce = run(input, { side, gap: 80, ticks: 200 });
      expect(actions(bounce.path)).toEqual([
        'takeoff',
        'jump',
        211,
        '211+100',
        210,
        'land',
        'idle',
      ]);
      // The stomp's 12, then the second attack's overhead 14.
      expect(bounce).toMatchObject({ damage: 26, hits: 2, foreign: [] });
      expect(bounce.struck.map(([, damage]) => damage)).toEqual([12, 14]);
    }
    // She rises above where she struck.
    const { f, step } = duel('toppa', 0, 80);
    let struck = 0;
    let top = 0;
    for (let t = 0; t < 130; t++) {
      step({ jump: t === 0, kick: t === 34 });
      if (playing(f) === '211+100' && !struck) struck = f.y;
      top = Math.min(top, f.y);
    }
    expect(top).toBeLessThan(struck - 100);
    // A miss and a block do not bounce, and the second kick (213) never
    // bounces again.
    const kick = (t: number) => ({ jump: t === 0, kick: t === 34 });
    for (const theirs of [{}, { guard: true }]) {
      const gap = theirs.guard ? 80 : 600;
      expect(actions(run(kick, { gap, theirs }).path)).not.toContain('211+100');
    }
    const twice = run((t) => ({ jump: t === 0, kick: [34, 80].includes(t) }), {
      gap: 80,
      ticks: 200,
    });
    expect(actions(twice.path).filter((a) => a === '211+100')).toHaveLength(1);
    expect(actions(twice.path)).toContain(213);
  });

  it('launches with HARD HAT for 15 and chases on up held', () => {
    for (const side of [0, 1]) {
      const chase = run((t) => ({ hitUp: t === 0, jump: t >= 2 }), {
        side,
        ticks: 140,
      });
      // The cast's shared chase rule: 215 into its recovery (217, whose
      // window reads the held jump) and the jump after the launched victim
      // (220).
      expect(chase).toMatchObject({
        path: [
          [0, 215],
          [16, 217],
          [54, 220],
        ],
        damage: 15,
        foreign: [],
      });
      const plain = run((t) => ({ hitUp: t === 0 }), { side });
      expect(plain.path).toEqual([
        [0, 215],
        [16, 217],
        [99, 'idle'],
      ]);
    }
  });

  it('throws with SCREW-IN for 20, through guard, and plants him in the floor', () => {
    for (const theirs of [{}, { guard: true }, { guard: true, crouch: true }]) {
      const chuck = run((t) => ({ throw: t === 0 }), { gap: 90, theirs });
      expect(chuck).toMatchObject({
        path: [
          [0, 221],
          [8, 222],
          [118, 'idle'],
        ],
        damage: 20,
        foreign: [],
      });
      expect(chuck.struck).toEqual([[48, 20]]);
    }
    // One plain throw: held (superHeld), then planted in the floor for a
    // second (HPA-1267) where CHUNG's flings him to the wall (response 37).
    expect(victim((t) => ({ throw: t === 0 }))).toEqual([
      'idle',
      'superHeld',
      'planted',
      'idle',
    ]);
    expect(run((t) => ({ throw: t === 0 }), { gap: 300 }).damage).toBe(0);
  });

  it('counters a blocked punch with Counter Hit, spending a stock (177)', () => {
    // As SHUWA's, on CHUNG's shared move: punch 1 blocked at tick 7, block
    // 149's age-8 check reading the press at tick 19. She shows the
    // backhand's drawings (283, 284, 285) throughout.
    const match = new Match('practice', false, 0, ['ryuko', 'toppa']);
    const [f, target] = match.fighters;
    target.x = f.x + 130;
    target.stock = 1;
    const seen = new Set<string>();
    const images = new Set<number>();
    for (let tick = 0; tick < 120; tick++) {
      match.step(
        { punch: tick === 0 },
        { guard: tick <= 7, hitUp: tick === 19 },
      );
      if (playing(target) === 177) {
        if (!seen.has('start')) seen.add('start').add(`at ${tick}`);
        images.add(fighterPose(target).image!);
      }
    }
    expect(seen.has('at 26')).toBe(true);
    expect(target).toMatchObject({ stock: 0, power: 4, hits: 1 });
    expect(f.hp).toBe(LIFE - 12);
    expect([...images].sort()).toEqual([283, 284, 285]);
  });

  it('shows only her own drawings: her moves, her clips and rounds to the KO both ways', () => {
    // Every frame of every move of hers.
    const moves = JSON.parse(readFileSync('art/toppa/game/moves.json', 'utf8'))
      .moves as Record<string, unknown>;
    for (const key of Object.keys(moves)) {
      const { frames } = script(key as ObjectKey, 'toppa');
      expect(foreignOf(frames.map((f) => f.image)), key).toEqual([]);
    }
    // Her clips (CHUNG's EX darkening, `black`, is a recolour of his EX
    // mode, which she never enters).
    const clips = CHARACTERS.toppa.clips as unknown as Record<
      string,
      { image: number }[]
    >;
    for (const [name, frames] of Object.entries(clips)) {
      if (name === 'black') continue;
      expect(foreignOf(frames.map((f) => f.image)), name).toEqual([]);
    }
    // CPU rounds that end in her win (she plays) and her KO (she idles), on
    // two seeds: only her own images, and only moves of her table.
    const allowed = new Set([
      ...Object.keys(moves).map((key) => Number(key.split('+')[0])),
      // And the actions of CHUNG's she keeps: HARD HAT's chase (220, the
      // cast's shared rule) and, from her table, his double jumps (10 to
      // 12), Dash F (13), the back dash (14) and the air dashes (15 and 16).
      220,
      ...entriesOf('toppa').flatMap(({ air, near, far, crouch }) => [
        air,
        near,
        far,
        crouch,
      ]),
    ]);
    const played = new Set<number>();
    for (const seed of [4, 5]) {
      for (const roster of [
        ['ryuko', 'toppa'],
        ['toppa', 'ryuko'],
      ] as const) {
        const match = new Match('cpu', false, seed, [...roster]);
        const toppa: Fighter = match.fighters[roster.indexOf('toppa')];
        const foreign = new Set<number>();
        const shown = new Set<unknown>();
        for (let t = 0; t < 9000 && !match.resultReady; t++) {
          match.step({});
          for (const image of foreignOf([fighterPose(toppa).image]))
            foreign.add(image);
          shown.add(toppa.action);
          if (toppa.action === 'script')
            played.add(Number(String(toppa.branch).split('+')[0]));
        }
        expect(match.resultReady, `${roster} ${seed}`).toBe(true);
        expect([...foreign], `${roster} ${seed}`).toEqual([]);
        // Played as the CPU (second), she wins; left idle (first), she
        // goes down and is KOd.
        const wins = roster[1] === 'toppa';
        expect(shown.has('win'), `${roster} ${seed}`).toBe(wins);
        expect(toppa.hp === 0, `${roster} ${seed}`).toBe(!wins);
        if (!wins) expect(shown.has('down')).toBe(true);
      }
    }
    expect([...played].filter((key) => !allowed.has(key))).toEqual([]);
    expect([...played]).toEqual(
      expect.arrayContaining([
        181, 183, 185, 192, 194, 195, 204, 206, 215, 221,
      ]),
    );
  });

  // CHUNG shows images 131 (his crouch guard and air guard), 125 (crouch,
  // get-up), 208 (knockdown, KO) and the launch poses 202/203 and 205/206 in
  // more than one role. His clips take the roles through spec.json's
  // clipImages (air guards, get-up, the KO's lie), and 203 and 206, which
  // hover where 202 and 205 do not, take second drawings (game_art.py).
  describe('in each role of the images CHUNG shows twice', () => {
    const spec = JSON.parse(
      readFileSync('art/toppa/game/spec.json', 'utf8'),
    ) as {
      images: Record<string, string>;
      clipImages: Record<string, Record<string, string>>;
    };
    const swapped = new Map(
      Object.values(spec.clipImages).flatMap((images) =>
        Object.entries(images).map(([m, d]) => [10000 + Number(m), d] as const),
      ),
    );
    // The drawing she shows now, named by the spec.
    const drawn = (f: Fighter) => {
      const { image } = fighterPose(f);
      return swapped.get(image) ?? spec.images[image];
    };

    it('shows her KO lie, her knockdown lie, her get-up and her flight', () => {
      // Two CPU rounds to her KO (she idles, RYUKO plays: knocked away, down,
      // up, KO'd): the drawings each action showed.
      const shown = new Map<string, Set<string>>();
      for (const seed of [5, 17]) {
        const match = new Match('cpu', false, seed, ['toppa', 'ryuko']);
        const f = match.fighters[0];
        for (let t = 0; t < 9000 && !match.resultReady; t++) {
          match.step({});
          const set = shown.get(String(f.action)) ?? new Set<string>();
          shown.set(String(f.action), set.add(drawn(f)));
        }
        expect(f.hp).toBe(0);
      }
      const of = (action: string) => [...(shown.get(action) ?? [])].sort();
      // The KO's lie is hers (`ko`) after the tumble; the knockdown's, her `down`.
      expect(of('koLand')).toEqual(['ko', 'tumble']);
      expect(of('knockdown')).toEqual(['down', 'tumble']);
      // The get-up: lying, her get-up crouch, then standing (CHUNG's 125
      // stays her `crouch` in his crouch).
      expect(of('getUp')).toEqual(['down', 'getup', 'jump-1']);
      // Knocked away (202, 207, 205) and her KO fall: her own, as before.
      expect(of('launchAway')).toEqual(['air-hit', 'fly', 'tumble']);
      expect(of('down')).toEqual(['air-hit', 'fly', 'tumble']);
    });

    it('shows her air guard in the air and each air block, her ground guards on the ground', () => {
      const { f } = duel('toppa');
      for (const [action, name] of [
        ['airGuard', 'air-guard'],
        ['airBlock', 'air-guard'],
        ['airBlockHeavy', 'air-guard'],
        ['airBlockRapid', 'air-guard'],
        ['airTimeStopGuard', 'air-guard'],
        ['guard', 'guard'],
        ['block', 'guard'],
        ['crouchGuard', 'crouch-guard'],
        ['crouchBlockHeavy', 'crouch-guard'],
        ['crouch', 'crouch'],
      ] as const) {
        for (const age of [0, 5, 25]) {
          Object.assign(f, { action, age });
          expect(drawn(f), `${action} ${age}`).toBe(name);
        }
      }
      // A jump with guard held ends in it.
      const { match: jump, f: g } = duel('toppa');
      for (let t = 0; t < 40; t++) jump.step({ jump: t === 0, guard: t > 5 });
      expect([playing(g), drawn(g)]).toEqual(['airGuard', 'air-guard']);
    });

    it("shows a Hit Up launch in 203's own drawing, the fall in the tumble", () => {
      // RYUKO's Hit Up: 203 up and on the way down (the pose hovers 20 px,
      // not 202's 35: her `air-hit-up`), between them the tumble; then the
      // knockdown's tumble and lie, the get-up and standing.
      const { f, step } = duel('toppa', 0, 100);
      const path: string[] = [];
      for (let t = 0; t < 400; t++) {
        step({}, { hitUp: t === 0 });
        const entry = `${f.action}:${drawn(f)}`;
        if (path.at(-1) !== entry) path.push(entry);
      }
      expect(path).toEqual([
        'idle:idle',
        'launchUp:air-hit-up',
        'launchUp:tumble',
        'launchUp:air-hit-up',
        'knockdown:tumble',
        'knockdown:down',
        'getUp:down',
        'getUp:getup',
        'getUp:jump-1',
        'idle:idle',
      ]);
    });
  });
});
