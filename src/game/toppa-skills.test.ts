import { describe, expect, it } from 'vitest';
import { script } from './animations';
import { CHARACTERS, lifeOf } from './characters';
import { entriesOf, KEYS } from './commands';
import { fighterPose, FIGHTER_Z } from './matchActors';
import { Match } from './match';
import type { Input } from './matchTypes';
import { playing } from './testing';
import { TIE_BEHIND } from './rules/marks';

// TOPPA's skills (HPA-1267), part 1: the holes. BORE (↓↓G) opens a floor mark
// where she stands and MOLE RUN (F, or ↓↓H, then H, H) goes under the floor
// and comes up from her marks, three pops at most. The match rule they use is
// rules/marks.ts (its own tests are marks.test.ts); this plays the moves.
const BORE = 16001;
const HOLE = { back: 16010, front: 16012 };
const SHUT = { back: 16011, front: 16013 };
const MOLE = 16020;
const MOLE_HIT = [16021, 16024];
const WEDGED = 16022;
const STEPS = [MOLE, 16023, 16025];
const TAP = 16026;
const DUST = 16015;
const TOPPA_LIFE = lifeOf('toppa');

// Her on side `side` (0 on the left facing right, 1 on the right facing
// left) of RYUKO; `m` mirrors a stage x about `mirror` for the right side. The
// camera starts on the fighters' midpoint, so a place that is to be kept
// (nothing moves them there) is within 315 and 1125 on either side.
function rig(side = 0, mode: 'practice' | 'cpu' = 'practice', mirror = 960) {
  const match = new Match(
    mode,
    mode === 'cpu',
    3,
    side ? ['ryuko', 'toppa'] : ['toppa', 'ryuko'],
  );
  // Vs. CPU: past the intro (her opponent's inputs are his own, so the CPU
  // plays no more than in practice).
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const f = match.fighters[side];
  const other = match.fighters[1 - side];
  f.stock = 3;
  const dir = side ? -1 : 1;
  const m = (x: number) => (side ? mirror - x : x);
  let ticks = 0;
  const step = (mine: Input = {}, theirs: Input = {}) => {
    ticks++;
    return side ? match.step(theirs, mine) : match.step(mine, theirs);
  };
  const idle = (n: number) => {
    for (let t = 0; t < n; t++) step();
  };
  // Pressed as a player does: down, let go, down and the button, a tick each.
  const motion = (button: 'punch' | 'kick'): Input[] => [
    { crouch: true },
    {},
    { crouch: true },
    { crouch: true, [button]: true },
  ];
  const press = (inputs: Input[], theirs: Input = {}) => {
    for (const input of inputs) step(input, theirs);
  };
  // She bores where she stands (at `x` on the left's stage), the opponent
  // out of the way, and stands again.
  const bore = (x: number) => {
    f.x = m(x);
    other.x = m(x < 600 ? 880 : 330);
    press(motion('punch'));
    for (let t = 0; t < 120 && playing(f) !== 'idle'; t++) step();
  };
  // Moves the two to `a` and `b` in hops, the camera following, so none is
  // held at the walls it started inside.
  const put = (a: number, b: number) => {
    const [from, to] = [
      [f.x, other.x],
      [m(a), m(b)],
    ];
    for (let hop = 1; hop <= 4; hop++) {
      f.x = from[0] + ((to[0] - from[0]) * hop) / 4;
      other.x = from[1] + ((to[1] - from[1]) * hop) / 4;
      idle(10);
    }
    idle(30);
  };
  const dust = () => match.effects.filter((e) => e.clip === DUST);
  // The x of each hole layer on the stage, left to right.
  const holes = (clip: number) =>
    match.effects.filter((e) => e.clip === clip).sort((a, b) => a.x - b.x);
  return {
    match,
    f,
    other,
    side,
    dir,
    m,
    step,
    idle,
    press,
    motion,
    bore,
    put,
    dust,
    holes,
    ticks: () => ticks,
  };
}
type Rig = ReturnType<typeof rig>;

// Her three pops over two holes (A, the first, is the one nearer RYUKO; the
// default is A 700 and B 450): F pressed at once, H pressed as each hit's
// stop ends, and with `follow` RYUKO put 100 px (the reach of her box, clear
// of her push) from each exit as its dust is about to end; without it he is
// where the hits leave him. `theirs` is what RYUKO does as she comes up. The log: when each dust
// showed, each hit (tick, damage, where she was, which hole she took, what
// she played, what RYUKO answered with) and every action she played.
function chain(
  r: Rig,
  input: (t: number) => Input = () => ({}),
  { holes = [700, 450], follow = true } = {},
) {
  const { f, other, m, dir } = r;
  for (const x of holes) r.bore(x);
  f.x = m(250);
  other.x = m(holes[0] + 100);
  r.idle(30);
  type Hit = {
    t: number;
    damage: number;
    x: number;
    facing: number;
    hole: number;
    playing: unknown;
    reply?: unknown;
  };
  const log = {
    dust: [] as number[],
    dustAt: [] as number[],
    hits: [] as Hit[],
    path: [] as unknown[],
    holes: [f.marks[0].x, f.marks[1].x],
  };
  const taken: number[] = [];
  // Each hit, and the ticks left before RYUKO's answer to it is read.
  const answers: [Hit, number][] = [];
  const start = r.ticks();
  let pressed = '';
  for (let t = 0; t < 420; t++) {
    for (const answer of answers)
      if (!--answer[1]) answer[0].reply = playing(other);
    const puff = r.dust().find((e) => e.age === 22);
    if (puff && follow) other.x = puff.x + 100 * dir;
    const [pre, hp] = [playing(f), other.hp];
    // H as each hit's stop ends: the chain's check reads the last 20 ticks.
    const key = `${pre}`;
    const h = MOLE_HIT.includes(pre as number) && !f.hitStop && pressed !== key;
    r.step({ ...input(t), iori: t === 0, kick: h });
    if (h) pressed = key;
    const shown = r.dust().find((e) => e.age === 0);
    if (shown) {
      log.dust.push(r.ticks() - start);
      log.dustAt.push(shown.x);
    }
    if (other.hp !== hp) {
      const hit = {
        t: r.ticks() - start,
        damage: hp - other.hp,
        x: f.x,
        facing: f.facing,
        hole: f.markAt!.x,
        playing: pre,
      };
      log.hits.push(hit);
      answers.push([hit, 3]);
    }
    if (log.path.at(-1) !== playing(f)) log.path.push(playing(f));
    if (f.markAt && taken.at(-1) !== f.markAt.x) taken.push(f.markAt.x);
  }
  return { ...log, taken };
}

describe('TOPPA: BORE (HPA-1267)', () => {
  it('prefers BORE when both buttons complete the double down', () => {
    const r = rig();
    r.press([
      { crouch: true },
      {},
      { crouch: true },
      { crouch: true, punch: true, kick: true },
    ]);
    expect(playing(r.f)).toBe(BORE);
  });

  it('is ↓↓G, in her table with its name and no stocks to pay', () => {
    const names = entriesOf('toppa').map(({ name }) => name);
    expect(names.slice(6, 8)).toEqual(['BORE', 'MOLE RUN']);
    expect(entriesOf('toppa')[6]).toMatchObject({
      crouch: BORE,
      near: BORE,
      far: BORE,
      air: 0,
    });
    const r = rig();
    r.f.x = 300;
    r.press(r.motion('punch'));
    expect(playing(r.f)).toBe(BORE);
    // She must be on the ground: in the air ↓↓G enters nothing.
    const air = rig();
    air.step({ jump: true });
    air.idle(10);
    expect(air.f.y).toBeLessThan(0);
    air.press(air.motion('punch'));
    expect(playing(air.f)).not.toBe(BORE);
  });

  it.each([0, 1])(
    'opens a hole where she stands in just under half a second, for nothing (side %i)',
    (side) => {
      const r = rig(side);
      const { f, other, m } = r;
      f.x = m(500);
      other.x = m(880);
      const [hp, stock] = [f.hp, f.stock];
      const hit = other.hp;
      const x = f.x;
      r.press(r.motion('punch'));
      let bored = 1;
      while (playing(f) === BORE) {
        // The hole opens as the drill goes in, 12 ticks into the move.
        if (bored === 8) expect(f.marks).toEqual([]);
        if (bored === 20) expect(f.marks).toEqual([{ x }]);
        bored++;
        r.step();
      }
      // The press tick entered the move: 49 ticks of it, then she stands.
      expect(bored - 1).toBe(49);
      expect(bored - 1).toBeLessThan(50);
      expect(f.marks).toEqual([{ x }]);
      expect([f.hp, f.stock, other.hp]).toEqual([hp, stock, hit]);
      expect(f.hp).toBe(TOPPA_LIFE);
      // She steps back from the hole as she finishes (bore-3).
      expect(((f.x - x) * f.facing) / 1.5).toBeLessThan(-40);
      expect(((f.x - x) * f.facing) / 1.5).toBeGreaterThan(-60);
    },
  );

  it('draws the hole in two layers, the back rim behind the fighters and the front in front', () => {
    const r = rig();
    r.f.x = 500;
    r.other.x = 880;
    r.press(r.motion('punch'));
    r.idle(60);
    const [back, front] = [r.holes(HOLE.back), r.holes(HOLE.front)];
    expect([back.length, front.length]).toEqual([1, 1]);
    expect([back[0].x, front[0].x, back[0].y, front[0].y]).toEqual([
      500, 500, 0, 0,
    ]);
    // Fighters stand at FIGHTER_Z (80, 79 and 81 as they hold), a KO'd one at
    // 0x3c: the back rim is behind them all, the front rim in front.
    expect(back[0].z).toBeLessThan(0x3c);
    expect(front[0].z).toBeGreaterThan(FIGHTER_Z + 1);
    // It is open and stays open, the objects looping on their last frame.
    for (const key of [HOLE.back, HOLE.front]) {
      expect(script(key, 'toppa')).toMatchObject({ end: 'loop', loop: 3 });
    }
    r.idle(400);
    expect([r.holes(HOLE.back).length, r.holes(HOLE.front).length]).toEqual([
      1, 1,
    ]);
  });

  it('opens a hole in four frames and closes it in the same four back', () => {
    const images = (key: number) =>
      script(key, 'toppa').frames.map((frame) => frame.image);
    for (const layer of ['back', 'front'] as const) {
      const opening = images(HOLE[layer]);
      expect(new Set(opening).size).toBe(4);
      expect(images(SHUT[layer])).toEqual([...opening].reverse());
      expect(script(SHUT[layer], 'toppa').end).toBe('end');
    }
    // Her drawings, not CHUNG's, and the two layers are different drawings.
    expect(images(HOLE.back).some((i) => images(HOLE.front).includes(i))).toBe(
      false,
    );
    for (const image of [...images(HOLE.back), ...images(HOLE.front)])
      expect(
        CHARACTERS.toppa.images.find((i) => i.index === image)?.filename,
      ).toMatch(/^toppa\//);
  });

  it('can be hit the whole time she bores', () => {
    // RYUKO's punch lands about 7 ticks after the press: pressed 0, 20 and 38
    // ticks into the bore, it lands in its start, its middle and its end.
    for (const press of [0, 20, 38]) {
      const r = rig();
      r.f.x = 700;
      r.other.x = 700 + 60;
      r.press(r.motion('punch'));
      let during: unknown;
      for (let t = 0; t < 70 && r.f.hp === TOPPA_LIFE; t++) {
        during = playing(r.f);
        r.step({}, { punch: t === press });
      }
      expect(r.f.hp, `press ${press}`).toBeLessThan(TOPPA_LIFE);
      expect(during, `press ${press}`).toBe(BORE);
    }
  });

  it('bores twice and keeps both holes, drawn', () => {
    const r = rig();
    r.bore(700);
    r.bore(450);
    expect(r.f.marks.map(({ x }) => x)).toEqual([700, 450]);
    expect(r.holes(HOLE.back).map((e) => e.x)).toEqual([450, 700]);
    expect(r.holes(HOLE.front).map((e) => e.x)).toEqual([450, 700]);
  });

  it('closes the oldest hole as a third opens: two holes, the first drawn closing', () => {
    const r = rig();
    for (const x of [700, 450, 250]) r.bore(x);
    // The first (700) is gone from her marks and, once it has closed, from
    // the stage; the other two stay.
    expect(r.f.marks.map(({ x }) => x)).toEqual([450, 250]);
    r.idle(60);
    expect(r.holes(HOLE.back).map((e) => e.x)).toEqual([250, 450]);
    expect(r.holes(HOLE.front).map((e) => e.x)).toEqual([250, 450]);
    expect(r.match.effects.filter((e) => e.x === 700 && e.mark)).toHaveLength(
      0,
    );
    // A fourth closes the next.
    r.bore(150);
    r.idle(60);
    expect(r.f.marks.map(({ x }) => x)).toEqual([250, 150]);
    expect(r.holes(HOLE.back).map((e) => e.x)).toEqual([150, 250]);
  });

  it('shows the third hole closing: the first’s rim plays its four frames back', () => {
    const r = rig();
    r.bore(700);
    r.bore(450);
    r.f.x = 250;
    r.other.x = 880;
    r.press(r.motion('punch'));
    const seen = new Set<unknown>();
    for (let t = 0; t < 80; t++) {
      r.step();
      for (const e of r.match.effects)
        if (e.mark && e.x === 700) seen.add(e.clip);
    }
    expect([...seen].sort()).toEqual([
      HOLE.back,
      SHUT.back,
      HOLE.front,
      SHUT.front,
    ]);
  });

  it('is cleared with the round: the holes are gone as the next round starts', () => {
    // Vs. CPU, her opponent held still (a step with an input of his own is
    // the CPU's no more).
    const match = new Match('cpu', true, 1, ['toppa', 'ryuko']);
    const step = (input: Input = {}) => match.step(input, {});
    while (match.roundTicks <= match.fightTick) step();
    const f = match.fighters[0];
    for (const x of [500, 300]) {
      f.x = x;
      for (const input of [
        { crouch: true },
        {},
        { crouch: true },
        { crouch: true, punch: true },
      ])
        step(input);
      for (let t = 0; t < 70; t++) step();
    }
    expect(f.marks).toHaveLength(2);
    expect(match.effects.filter((e) => e.clip === HOLE.back)).toHaveLength(2);
    match.fighters[1].hp = 0;
    for (let t = 0; t < 5000 && match.round === 1; t++) step();
    expect(match.round).toBe(2);
    const next = match.fighters[0];
    expect([next.marks, next.markAt]).toEqual([[], null]);
    expect(
      match.effects.filter((e) =>
        [HOLE.back, HOLE.front, SHUT.back, SHUT.front].includes(
          e.clip as number,
        ),
      ),
    ).toHaveLength(0);
    // With no hole, MOLE RUN at the round's start is the boot tap.
    while (match.roundTicks <= match.fightTick) step();
    step({ iori: true });
    expect(playing(next)).toBe(TAP);
  });
});

describe('TOPPA: her skills as skills (HPA-1267)', () => {
  // Skills are level 31: a connected normal's window passes them (30 to 50).
  it('cancels a connected punch into BORE or into MOLE RUN', () => {
    const levels = CHARACTERS.toppa.levels as Record<string, number>;
    expect([levels[BORE], levels[MOLE]]).toEqual([31, 31]);
    const cancel = (input: (t: number) => Input, gap: number) => {
      const r = rig();
      r.other.x = r.f.x + gap;
      const path: unknown[] = [];
      for (let t = 0; t < 120; t++) {
        r.step(input(t), {});
        if (path.at(-1) !== playing(r.f)) path.push(playing(r.f));
      }
      return path;
    };
    const bore = (t: number): Input =>
      t === 0 ? { punch: true } : (rig().motion('punch')[t - 12] ?? {});
    const mole = (t: number): Input => ({ punch: t === 0, iori: t === 14 });
    expect(cancel(bore, 80)).toEqual([181, 182, BORE, 'idle']);
    expect(cancel(mole, 80)).toEqual([181, 182, TAP, 'idle']);
  });
});

describe('TOPPA: MOLE RUN (HPA-1267)', () => {
  it('is on F and on ↓↓H, then H, H in the chain', () => {
    expect(KEYS.toppa).toEqual([
      ['iori', 8],
      ['dash', 14],
      ['ex', 3],
    ]);
    expect(entriesOf('toppa')[7]).toMatchObject({
      name: 'MOLE RUN',
      near: MOLE,
      far: MOLE,
      crouch: MOLE,
      air: 0,
    });
    for (const how of ['key', 'motion']) {
      const r = rig();
      r.bore(700);
      r.f.x = 250;
      r.other.x = 880;
      r.idle(30);
      if (how === 'key') r.step({ iori: true });
      else r.press(r.motion('kick'));
      expect(playing(r.f), how).toBe(MOLE);
    }
    // Pressed from the air, nothing.
    const air = rig();
    air.bore(700);
    air.step({ jump: true });
    air.idle(10);
    air.step({ iori: true });
    expect(playing(air.f)).not.toBe(MOLE);
  });

  it.each([0, 1])(
    'comes up at the hole nearest RYUKO, then her other, then the first again: 18, 18, 30 and a launch (side %i)',
    (side) => {
      const r = rig(side);
      const log = chain(r);
      // RYUKO stands by hole A when she presses.
      expect(log.holes).toEqual([r.m(700), r.m(450)]);
      expect(log.taken).toEqual([r.m(700), r.m(450), r.m(700)]);
      expect(log.hits.map(({ damage }) => damage)).toEqual([18, 18, 30]);
      // She came up at the hole she took each time.
      for (const hit of log.hits) expect(hit.x).toBeCloseTo(hit.hole, 3);
      expect(log.hits.map(({ playing }) => playing)).toEqual(STEPS);
      // The first two stagger him, the last launches him up.
      expect(log.hits.map(({ reply }) => reply)).toEqual([
        'hitHeavy',
        'hitHeavy',
        'launchUp',
      ]);
      expect(log.path).toEqual([
        MOLE,
        16021,
        16023,
        16024,
        16025,
        16027,
        'idle',
      ]);
    },
  );

  it('shows the dust at the exit hole 25 ticks before each pop', () => {
    const r = rig();
    const log = chain(r);
    expect(log.dust).toHaveLength(3);
    // From the tick the dust is drawn (an object first shows the tick after it
    // spawns) to the pop's hit: 0.25 s, at each step.
    expect(log.hits.map((hit, i) => hit.t - log.dust[i])).toEqual([25, 25, 25]);
    // It is drawn at the hole she comes up from.
    expect(log.dustAt).toEqual(log.taken);
  });

  it('names the responses of each strike: heavy hits twice, then Hit Up’s launch', () => {
    for (const [key, ids] of [
      [MOLE, [3, 3, 4, 25, 26, 4]],
      [16023, [3, 3, 4, 25, 26, 4]],
      [16025, [19, 19, 17, 25, 26, 17]],
    ] as const)
      expect(
        script(key, 'toppa').events.find((e) => e.op === 'responses'),
      ).toMatchObject({ ids });
  });

  it('dives where she stands, with no hole there, and shows nothing of her under the floor', () => {
    const r = rig();
    r.bore(700);
    r.f.x = r.m(300);
    r.other.x = r.m(800);
    r.idle(30);
    r.step({ iori: true });
    const xs: number[] = [];
    const drawn: boolean[] = [];
    for (let t = 0; t < 45; t++) {
      r.step();
      xs.push(r.f.x);
      drawn.push(fighterPose(r.f).image !== 8191);
    }
    // She goes in where she stands (no hole at 300) and is gone by the time she
    // is at the hole she comes up from, 400 px on.
    expect(xs[0]).toBe(r.m(300));
    expect(xs.at(-1)).toBe(r.m(700));
    expect(drawn[0]).toBe(true);
    expect(drawn.slice(15, 35).every((shown) => !shown)).toBe(true);
    expect(drawn.at(-1)).toBe(true);
  });

  it('is under the floor from the dive to the pop: nothing hits her and nothing else is entered', () => {
    const r = rig();
    r.bore(700);
    r.f.x = r.m(250);
    r.other.x = r.m(800);
    r.idle(30);
    r.step({ iori: true });
    const hp = r.f.hp;
    const under: number[] = [];
    // RYUKO swings at the exit hole all the while, and she presses everything.
    for (let t = 1; t < 40; t++) {
      r.other.x = r.m(800);
      r.step(
        {
          punch: t % 4 === 0,
          kick: t % 5 === 0,
          jump: t % 7 === 0,
          hitUp: t % 9 === 0,
          crouch: t % 11 === 0,
          iori: t % 13 === 0,
        },
        { punch: t % 6 === 0 },
      );
      expect(playing(r.f), `tick ${t}`).toBe(MOLE);
      if (!fighterPose(r.f).body?.length) under.push(r.f.age);
    }
    expect(r.f.hp).toBe(hp);
    // From the end of the dive (12 ticks) to just before the pop (40).
    expect(under[0]).toBe(12);
    expect(under.at(-1)).toBe(39);
    expect(under).toHaveLength(28);
  });

  it('comes up facing RYUKO, from either side', () => {
    for (const side of [0, 1]) {
      const r = rig(side);
      const log = chain(r);
      expect(log.hits).toHaveLength(3);
      // On each pop she faces him: from where she comes up he is ahead.
      expect(log.hits.map(({ facing }) => facing)).toEqual([
        r.dir,
        r.dir,
        r.dir,
      ]);
    }
  });

  it.each([0, 1])(
    'lands all three pops only where the holes lie right for it: nobody moves RYUKO for her (side %i)',
    (side) => {
      // RYUKO stands 100 px in front of A, the hole nearest him, and takes what
      // comes: each pop slides him back, and the next comes up at the other
      // hole where he now stands, or not. B lies `d` px past A.
      const damage = (d: number) =>
        chain(rig(side, 'practice', 1440), () => ({}), {
          holes: [500, 500 + d],
          follow: false,
        }).hits.map((hit) => hit.damage);
      // About 320 to 440 px past A the three pops all land.
      expect(damage(350)).toEqual([18, 18, 30]);
      expect(damage(330)).toEqual([18, 18, 30]);
      expect(damage(430)).toEqual([18, 18, 30]);
      // Nearer, he has slid past B, so the second pop sends him on and the
      // third, at A, is out of reach behind him; farther, B is beyond his
      // reach already.
      expect(damage(300)).toEqual([18, 18]);
      expect(damage(450)).toEqual([18]);
      // The other way, B behind A: he is slid away from it.
      expect(damage(-250)).toEqual([18]);
    },
  );

  it.each(['practice', 'cpu'] as const)(
    'comes up at one point when her hole is beyond the walls: dust, pop and facing agree (%s)',
    (mode) => {
      const r = rig(0, mode);
      const { f, match } = r;
      r.bore(300);
      const [hole] = f.marks;
      // The camera follows the two of them to the right, so the hole is off
      // screen; the walls stand 75 px inside the screen's edges.
      r.put(1300, 1450);
      r.step({ iori: true });
      const xs: number[] = [];
      const walls: number[] = [];
      const dust: number[] = [];
      for (let t = 0; t < 45; t++) {
        r.step();
        xs.push(f.x);
        walls.push(match.cameraX + 75);
        for (const puff of r.dust()) if (puff.age === 0) dust.push(puff.x);
      }
      // She dives where she stands and comes up at the left wall of the
      // camera as the first place ran, not at the hole.
      const placed = xs.findIndex((x, i) => i && Math.abs(x - xs[i - 1]) > 100);
      const exit = xs[placed];
      expect(exit).toBe(walls[placed]);
      expect(exit - hole.x).toBeGreaterThan(500);
      // The warning shows there, and so does the pop, to the tick it hits.
      expect(dust).toEqual([exit]);
      expect(xs.slice(placed)).toEqual(xs.slice(placed).map(() => exit));
      expect(f.facing).toBe(1);
      expect(playing(f)).toBe(MOLE);
      expect(f.marks).toEqual([hole]);
    },
  );

  it.each(['practice', 'cpu'] as const)(
    'hits him from the wall when he stands by it: the far hole is still her way there (%s)',
    (mode) => {
      const r = rig(0, mode);
      const { f, other } = r;
      r.bore(300);
      r.put(1300, 700);
      const hp = other.hp;
      r.step({ iori: true });
      let exit = 0;
      for (let t = 0; t < 45; t++) {
        const before = f.x;
        r.step();
        if (!exit && other.hp !== hp) exit = before;
      }
      // She came up on his side of the screen, beside him, facing him.
      expect(hp - other.hp).toBe(18);
      expect(exit).toBeGreaterThan(500);
      expect(exit).toBeLessThan(700);
      expect(f.facing).toBe(1);
    },
  );

  it.each([0, 1])(
    'comes up exactly under him: she keeps her facing and stands behind, so the push puts him ahead (side %i)',
    (side) => {
      const r = rig(side);
      const { f, other, dir } = r;
      r.bore(700);
      f.x = r.m(250);
      // He stands exactly on the hole, as one TOPPA! opened under him does.
      other.x = r.m(700);
      r.idle(30);
      const hp = other.hp;
      r.step({ iori: true });
      let at = 0;
      for (let t = 0; t < 70; t++) {
        const before = f.x;
        r.step();
        if (!at && other.hp !== hp) at = before;
      }
      expect(hp - other.hp).toBe(18);
      expect(f.facing).toBe(dir);
      // Behind the hole by TIE_BEHIND, where she came from: the fighters'
      // push boxes keep that order and the hit slides him on.
      expect(at).toBe(r.m(700) - dir * TIE_BEHIND);
      expect((other.x - f.x) * dir).toBeGreaterThan(0);
    },
  );

  it('keeps him ahead of her whoever he is: every fighter, standing on the hole', () => {
    const behind: string[] = [];
    for (const who of Object.keys(CHARACTERS) as (keyof typeof CHARACTERS)[]) {
      if (who === 'toppa') continue;
      const match = new Match('practice', false, 3, ['toppa', who]);
      const [f, other] = match.fighters;
      const step = (mine: Input = {}) => match.step(mine, {});
      f.stock = 3;
      f.x = 700;
      other.x = 330;
      for (const input of [
        { crouch: true },
        {},
        { crouch: true },
        { crouch: true, punch: true },
      ])
        step(input);
      for (let t = 0; t < 120 && playing(f) !== 'idle'; t++) step();
      f.x = 250;
      other.x = 700;
      for (let t = 0; t < 30; t++) step();
      const hp = other.hp;
      step({ iori: true });
      for (let t = 0; t < 70; t++) {
        step();
        if (other.hp !== hp && t > 45) {
          if (other.x <= f.x) behind.push(who);
          break;
        }
      }
      expect(other.hp, who).toBeLessThan(hp);
    }
    expect(behind).toEqual([]);
  });

  it('takes one pop with one hole, then a tap for the next press', () => {
    const r = rig();
    r.bore(700);
    r.f.x = r.m(250);
    r.other.x = r.m(800);
    r.idle(30);
    const path: unknown[] = [];
    let damage = 0;
    let pressed = false;
    r.step({ iori: true });
    for (let t = 0; t < 220; t++) {
      const h: boolean = playing(r.f) === 16021 && !r.f.hitStop && !pressed;
      pressed ||= h;
      const hp = r.other.hp;
      r.step({ kick: h });
      damage += hp - r.other.hp;
      if (path.at(-1) !== playing(r.f)) path.push(playing(r.f));
    }
    expect(damage).toBe(18);
    // The second step finds no other hole as it starts and taps instead.
    expect(path).toEqual([MOLE, 16021, TAP, 'idle']);
    // Her first dive picked the only hole; a second pop would need the other.
    expect(r.f.marks).toHaveLength(1);
  });

  it('taps the floor with her boot with no hole, and nothing happens', () => {
    const r = rig();
    r.f.x = r.m(250);
    r.other.x = r.m(350);
    const [x, hp, hit] = [r.f.x, r.f.hp, r.other.hp];
    r.step({ iori: true });
    const path: unknown[] = [playing(r.f)];
    for (let t = 0; t < 120; t++) {
      r.step();
      if (path.at(-1) !== playing(r.f)) path.push(playing(r.f));
      // She is plainly there the whole time: she can be hit.
      expect(r.dust()).toHaveLength(0);
    }
    expect(path).toEqual([TAP, 'idle']);
    expect([r.f.x, r.f.hp, r.other.hp, r.f.marks.length]).toEqual([
      x,
      hp,
      hit,
      0,
    ]);
    expect(
      script(TAP, 'toppa').frames.every((f) => (f.body?.length ?? 0) > 0),
    ).toBe(true);
  });

  it('is blocked with her hard hat wedged in the rim, and she is open to a hit', () => {
    const r = rig();
    r.bore(700);
    r.f.x = r.m(250);
    r.other.x = r.m(800);
    r.idle(30);
    const hit = r.other.hp;
    r.step({ iori: true }, { guard: true });
    const path: unknown[] = [];
    let struck = -1;
    for (let t = 0; t < 140; t++) {
      const wedged = playing(r.f) === WEDGED;
      // Guarded, he holds on through the pop; once her hat is stuck he walks up
      // and strikes.
      if (wedged && !path.includes(-1)) {
        r.other.x = r.f.x + 60 * r.dir;
        path.push(-1);
      }
      const hp = r.f.hp;
      r.step(
        { kick: t % 9 === 0 },
        { guard: !wedged, punch: wedged && t % 3 === 0 },
      );
      if (r.f.hp < hp && struck < 0) struck = r.f.age;
      if (path.at(-1) !== playing(r.f)) path.push(playing(r.f));
    }
    // The pop is guarded, so it does no more than chip; the move ends in the
    // wedge with no second pop (her kicks were not a chain press: H is the
    // chain's, and only after a hit); and the wedge takes a hit.
    expect(path.filter((a) => a !== -1).slice(0, 2)).toEqual([MOLE, WEDGED]);
    expect(path).not.toContain(16023);
    expect(r.other.hp).toBeGreaterThan(hit - 20);
    expect(struck).toBeGreaterThan(0);
    expect(
      script(WEDGED, 'toppa').frames.every((f) => (f.body?.length ?? 0) > 0),
    ).toBe(true);
  });
});
