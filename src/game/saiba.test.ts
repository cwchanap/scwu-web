import { describe, expect, it } from 'vitest';
import { authoredOf } from './authored';
import { CHARACTERS, lifeOf } from './characters';
import type { Who } from './characters';
import { entriesOf } from './commands';
import { Match } from './match';
import { fighterPose } from './matchActors';
import { LIFE } from './matchWorld';
import type { Input, Mode, PracticeOptions } from './matchTypes';
import { playing, RYUKO } from './testing';
import type { WindSetting } from './wind';

// SAIBA (authored: art/saiba/game, HPA-1051) plays RYUKO's export with her
// drawings, his sounds and her own basic attacks (moves.json, a greatsword),
// and brings the wind (rules/wind.ts roundWind). `side` 0 stands on the left
// facing right, 1 on the right facing left, `gap` web px from a standing
// RYUKO, with three stocks.
function duel(side = 0, gap = 130) {
  const match = new Match(
    'practice',
    false,
    3,
    side ? ['ryuko', 'saiba'] : ['saiba', 'ryuko'],
  );
  const f = match.fighters[side];
  const other = match.fighters[1 - side];
  // Mid-stage, so a long gap fits on either side.
  f.x = match.stageWidth * 0.75 - (gap * f.facing) / 2;
  other.x = f.x + gap * f.facing;
  f.stock = 3;
  const step = (mine: Input, theirs: Input = {}) =>
    side ? match.step(theirs, mine) : match.step(mine, theirs);
  return { match, f, other, step };
}

const practice = (wind: WindSetting, over: Partial<PracticeOptions> = {}) => ({
  partner: 'stand' as const,
  maxStock: false,
  lowHealth: false,
  enemyBars: false,
  wind,
  ...over,
});

// Her drawings are the images she publishes under saiba/; she shows nothing of
// RYUKO's.
const OWN = new Set(
  CHARACTERS.saiba.images
    .filter((i) => i.filename.startsWith('saiba/'))
    .map(({ index }) => index),
);

// `presses` is [tick, input] pairs; everything else is left unpressed.
type Presses = [number, Input][];
const P = { punch: true };
const K = { kick: true };
const U = { hitUp: true };
const J = { jump: true };
const T = { throw: true };
const AIR_DASH = { dash: true, right: true };
const at =
  (presses: Presses) =>
  (t: number): Input =>
    presses.find(([tick]) => tick === t)?.[1] ?? {};
const crouching =
  (button: Input) =>
  (t: number): Input => ({ crouch: t < 3, ...(t === 2 ? button : {}) });

// Runs `input` for `ticks` from `gap` away: the actions she and RYUKO played,
// in order, his losses of life and every image of hers that is not her own.
function run(
  input: (t: number) => Input,
  { side = 0, gap = 130, ticks = 220, theirs = {} as Input } = {},
) {
  const { match, f, other, step } = duel(side, gap);
  const mine: unknown[] = [];
  const his: unknown[] = [];
  const struck: number[] = [];
  const foreign = new Set<number>();
  for (let t = 0; t < ticks; t++) {
    const before = other.hp;
    step(input(t), theirs);
    if (mine.at(-1) !== playing(f)) mine.push(playing(f));
    if (his.at(-1) !== playing(other)) his.push(playing(other));
    if (other.hp !== before) struck.push(before - other.hp);
    const { image } = fighterPose(f);
    if (image && image !== 8191 && !OWN.has(image)) foreign.add(image);
  }
  return { match, f, other, mine, his, struck, foreign: [...foreign] };
}

// Each attack, the ground it covers from where she stands (web px between the
// two, a standing RYUKO's body) and what it takes. The air dash carries her
// past a near opponent, so its gaps are far ones.
const ATTACKS: [string, (t: number) => Input, number, number, number][] = [
  ['the cut', at([[0, P]]), 16, 295, 315],
  ['the knee', at([[0, K]]), 10, 155, 180],
  ['the low cut', crouching(P), 20, 310, 330],
  ['the sweep', crouching(K), 24, 320, 340],
  ['UPDRAFT', at([[0, U]]), 15, 275, 295],
  ['GO IN PEACE', at([[0, T]]), 36, 150, 190],
  [
    'the air cut',
    at([
      [0, J],
      [20, P],
    ]),
    16,
    250,
    275,
  ],
  [
    'the air heel',
    at([
      [0, J],
      [20, K],
    ]),
    14,
    170,
    200,
  ],
  [
    "the double jump's cut",
    at([
      [0, J],
      [12, J],
      [30, P],
    ]),
    16,
    245,
    270,
  ],
  [
    "the double jump's heel",
    at([
      [0, J],
      [12, J],
      [30, K],
    ]),
    14,
    175,
    200,
  ],
  [
    "the air dash's cut",
    at([
      [0, J],
      [15, AIR_DASH],
      [25, P],
    ]),
    16,
    400,
    800,
  ],
  [
    "the air dash's heel",
    at([
      [0, J],
      [15, AIR_DASH],
      [25, K],
    ]),
    14,
    400,
    800,
  ],
];

const PUNCHES = (...presses: Input[]) =>
  at(presses.map((input, i) => [[0, 14, 50][i], input]));
const KICKS = (...presses: Input[]) =>
  at(presses.map((input, i) => [[0, 10, 40][i], input]));

describe('SAIBA (authored, donor RYUKO)', () => {
  it("takes spec.json's 520 life, five stocks and chip 30, and seat 33", () => {
    expect(lifeOf('saiba')).toBe(520);
    expect(CHARACTERS.saiba).toMatchObject({ stocks: 5, chip: 30 });
    expect(duel().f).toMatchObject({ who: 'saiba', hp: 520 });
    expect(authoredOf('saiba')).toMatchObject({
      name: 'SAIBA',
      seat: 33,
      player: 54,
      donor: 'ryuko',
      modes: ['single'],
      lowLifeSupers: [],
      wind: true,
    });
  });

  it('has no skill, super or shot command yet, and keeps the jumps and dashes', () => {
    const names = entriesOf('saiba')
      .map(({ name }) => name)
      .filter((name) => name !== '--------');
    expect(names).toEqual([
      'Jump 2',
      'Jump 2 F',
      'Jump 2 B',
      'DASH F',
      'DASH B',
      'UPDRAFT',
      'GO IN PEACE',
      'P',
      'K',
    ]);
  });

  it.each(ATTACKS)(
    'lands %s at its reach and whiffs beyond it',
    (_name, input, damage, near, far) => {
      for (const side of [0, 1]) {
        // The air dash is pressed forward, which is left on the right side.
        const mirrored = (t: number): Input => {
          const pressed = input(t);
          return side && pressed.right ? { dash: true, left: true } : pressed;
        };
        const hit = run(mirrored, { side, gap: near });
        expect(hit.struck, `side ${side}`).toEqual([damage]);
        expect(hit.foreign).toEqual([]);
        expect(run(mirrored, { side, gap: far }).struck).toEqual([]);
      }
    },
  );

  it('jumps twice and air dashes into the air attacks of each', () => {
    expect(
      run(
        at([
          [0, J],
          [12, J],
          [30, P],
        ]),
      ).mine,
    ).toContain(RYUKO.doubleJumpPunch);
    expect(
      run(
        at([
          [0, J],
          [15, AIR_DASH],
          [25, K],
        ]),
      ).mine,
    ).toEqual(expect.arrayContaining([RYUKO.airDash, RYUKO.airDashKick]));
  });

  // Both chains, and their mix, run three steps on a hit and on a guard.
  it.each([
    ['cut, backhand, thrust', PUNCHES(P, P, P), [178, 180, 181], [16, 16, 26]],
    [
      'knee, heel, spinning kick',
      KICKS(K, K, K),
      [186, 188, 189],
      [10, 12, 18],
    ],
    ['cut, backhand, spinning kick', PUNCHES(P, P, K), [178, 180, 189], null],
  ] as const)('chains %s', (_name, input, steps, damage) => {
    for (const side of [0, 1]) {
      const hit = run(input, { side, gap: 100 });
      expect(hit.mine.filter((a) => steps.includes(a as never))).toEqual(steps);
      expect(hit.struck).toEqual(damage ?? [16, 16, 18]);
      const guarded = run(input, { side, gap: 100, theirs: { guard: true } });
      expect(guarded.mine.filter((a) => steps.includes(a as never))).toEqual(
        steps,
      );
      // Her basics are strikes a guard stops whole: only a kind with bit 4
      // chips (her skills to come).
      expect(guarded.other.hp).toBe(LIFE);
    }
  });

  it.each([
    ['the thrust', PUNCHES(P, P, P)],
    ['the sweep', crouching(K)],
  ])('knocks down with %s', (_name, input) => {
    expect(run(input, { gap: 100, ticks: 400 }).his).toContain('getUp');
  });

  it.each([
    ['the cut', at([[0, P]])],
    ['the spinning kick', KICKS(K, K, K)],
    ['the low cut', crouching(P)],
  ])('leaves him on his feet after %s', (_name, input) => {
    expect(run(input, { gap: 100, ticks: 400 }).his).not.toContain('getUp');
  });

  // Sweep, dash, sweep held ASTROMAN and TTRO, whose bodies hang low in the
  // fall, to a knock-out: her sweep alone refuses the dash the others take.
  it('does not cancel the sweep into a dash', () => {
    const dashing = (button: Input) => (t: number) =>
      t < 3 ? crouching(button)(t) : { dash: t % 2 === 0 };
    // 13 is the dash; both basics are over, uncancelled, by tick 43.
    expect(run(dashing(P), { gap: 100, ticks: 40 }).mine).toContain(13);
    expect(run(dashing(K), { gap: 100, ticks: 40 }).mine).not.toContain(13);
  });

  it('launches with UPDRAFT and chases into an air hit', () => {
    for (const [button, damage] of [
      [P, 16],
      [K, 14],
    ] as const) {
      const chased = run(
        at([
          [0, U],
          [30, J],
          [60, button],
        ]),
      );
      expect(chased.his).toContain('launchUp');
      expect(chased.mine).toContain(RYUKO.hitUpJump);
      expect(chased.struck).toEqual([15, damage]);
    }
  });

  // The wind is behind her at each round start, so GO IN PEACE throws him on
  // past her or back where he stood; a Menu row turns both ways round.
  it.each(['off', 'right', 'left', 'galeRight', 'galeLeft'] as const)(
    'throws downwind from either side, wind row %s',
    (row) => {
      for (const side of [0, 1]) {
        const { match, f, other, step } = duel(side, 100);
        match.usePractice(practice(row));
        const { dir } = match.wind;
        expect(dir).not.toBe(0);
        let turned: number[] | null = null;
        let { facing } = f;
        for (let t = 0; t < 160; t++) {
          step(at([[0, T]])(t));
          if (f.facing !== facing && playing(f) === RYUKO.throw)
            turned = [other.x - f.x, other.y - f.y];
          facing = f.facing;
        }
        expect(other.hp, `side ${side}`).toBe(LIFE - 36);
        expect(f.facing).toBe(dir);
        expect((other.x - f.x) * dir).toBeGreaterThan(200);
        // She turns only when the wind is in front of her (her own blows the
        // way she faces), and then as she lifts him, his place over hers.
        if (dir === (side ? -1 : 1)) expect(turned).toBeNull();
        else {
          expect(Math.abs(turned![0])).toBeLessThan(1);
          expect(turned![1]).toBeLessThan(-100);
        }
      }
    },
  );

  it('releases downwind when the wind is changed during the lift', () => {
    for (const side of [0, 1]) {
      const { match, f, other, step } = duel(side, 100);
      const changed = side ? 'right' : 'left';
      match.usePractice(practice(side ? 'left' : 'right'));
      let t = 0;
      // Held as high as she lifts him.
      while (playing(f) !== RYUKO.throw || other.y - f.y > -280) {
        expect(t).toBeLessThan(160);
        step(at([[0, T]])(t++));
      }
      match.usePractice(practice(changed));
      const { dir } = match.wind;
      expect(f.facing).toBe(-dir);
      for (let i = 0; i < 160; i++) step({});
      expect(other.hp).toBe(LIFE - 36);
      expect(f.facing).toBe(dir);
      expect((other.x - f.x) * dir).toBeGreaterThan(200);
    }
  });

  // At a wall the released fighter cannot fly past it: whichever side of her
  // the wall is on, nobody leaves the stage and he still ends downwind.
  it.each([-1, 1] as const)(
    'keeps both on the stage, throwing by the wall on side %i',
    (wall) => {
      for (const dir of [-1, 1] as const)
        for (const facing of [-1, 1] as const) {
          const { match, f, other, step } = duel(facing === 1 ? 0 : 1);
          const width = match.stageWidth * 1.5;
          f.x = wall < 0 ? 110 : width - 110;
          other.x = f.x + 80 * facing;
          match.wind = { dir, gale: false };
          for (let t = 0; t < 250; t++) step(at([[0, T]])(t));
          expect(other.hp).toBe(LIFE - 36);
          for (const x of [f.x, other.x]) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(width);
          }
          expect((other.x - f.x) * dir).toBeGreaterThan(0);
        }
    },
  );

  it('keeps her facing on the throw with no wind', () => {
    const { match, f, step } = duel(0, 100);
    match.wind = { dir: 0, gale: false };
    for (let t = 0; t < 160; t++) step(at([[0, T]])(t));
    expect(f.facing).toBe(1);
  });
});

// HPA-1051: she brings the wind to every match she is in.
describe("SAIBA's wind", () => {
  const match = (characters: [Who, Who], mode: Mode = 'practice') =>
    new Match(mode, false, 3, characters);
  const nextRound = (m: Match) =>
    (m as unknown as { nextRound(): void }).nextRound();

  it.each(['practice', 'cpu'] as const)(
    'blows from behind her in %s, 1P first, with no gale',
    (mode) => {
      const seats: [[Who, Who], -1 | 0 | 1][] = [
        [['saiba', 'ryuko'], 1],
        [['ryuko', 'saiba'], -1],
        [['saiba', 'saiba'], 1],
        [['ryuko', 'ryuko'], 0],
      ];
      for (const [characters, dir] of seats)
        expect(match(characters, mode).wind).toEqual({ dir, gale: false });
    },
  );

  it('comes back each round, however the last one left it', () => {
    for (const [characters, dir] of [
      [['saiba', 'ryuko'], 1],
      [['ryuko', 'saiba'], -1],
    ] as const) {
      const m = match([...characters]);
      m.wind = { dir: dir === 1 ? -1 : 1, gale: true };
      nextRound(m);
      expect(m.wind).toEqual({ dir, gale: false });
    }
  });

  it('gives way to a practice Menu row, and comes back when it is Off', () => {
    const m = match(['saiba', 'ryuko']);
    m.usePractice(practice('galeLeft'));
    expect(m.wind).toEqual({ dir: -1, gale: true });
    nextRound(m);
    expect(m.wind).toEqual({ dir: -1, gale: true });
    m.usePractice(practice('off'));
    expect(m.wind).toEqual({ dir: 1, gale: false });
  });

  it('keeps a turned wind through another Menu toggle', () => {
    const m = match(['saiba', 'ryuko']);
    m.usePractice(practice('off'));
    m.wind = { dir: -1, gale: true };
    m.usePractice(practice('off', { enemyBars: true }));
    expect(m.wind).toEqual({ dir: -1, gale: true });
  });

  it.each([
    ['Vs. CPU', 'cpu', false],
    ['2P versus', 'practice', true],
  ] as const)(
    'keeps a turned wind in %s when the Wind row changes',
    (_name, mode, versus) => {
      const m = new Match(
        mode,
        false,
        3,
        ['saiba', 'ryuko'],
        'court',
        false,
        null,
        undefined,
        undefined,
        false,
        versus,
      );
      m.wind = { dir: -1, gale: true };
      m.usePractice(practice('right'));
      expect(m.wind).toEqual({ dir: -1, gale: true });
    },
  );

  // Her CPU plays RYUKO's table for the commands she keeps.
  it('plays Vs. CPU rounds in her wind with only her own drawings', () => {
    for (const roster of [
      ['ryuko', 'saiba'],
      ['saiba', 'ryuko'],
    ] as [Who, Who][]) {
      const m = new Match('cpu', false, 7, roster);
      const f = m.fighters[roster.indexOf('saiba')];
      const foreign = new Set<number>();
      for (let t = 0; t < 9000 && !m.resultReady; t++) {
        m.step({});
        const { image } = fighterPose(f);
        if (image && image !== 8191 && !OWN.has(image)) foreign.add(image);
      }
      expect(m.resultReady, `${roster}`).toBe(true);
      expect([...foreign]).toEqual([]);
    }
  });
});
