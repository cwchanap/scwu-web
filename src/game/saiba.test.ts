import { describe, expect, it } from 'vitest';
import { heldFrame, hurtboxes, pushboxes, script } from './animations';
import { authoredOf } from './authored';
import { ART_SCALE, CHARACTERS, lifeOf } from './characters';
import type { Who } from './characters';
import { DEFAULT_CHEATS } from './cheats';
import { entriesOf } from './commands';
import { Match } from './match';
import { fighterPlacement, fighterPose } from './matchActors';
import { LIFE } from './matchWorld';
import type { Input, Mode, PracticeOptions } from './matchTypes';
import { scenarioOf, type Battle } from './story';
import { drawSaibaExpression } from './saibaExpression';
import { fitSaibaHead } from './saibaSprite';
import { wingsBegin, wingsStep } from './rules/saiba';
import { stars } from './rules';
import { playing, RYUKO, spawn } from './testing';
import type { WindSetting } from './wind';

// SAIBA (authored: art/saiba/game, HPA-1051) plays RYUKO's export with her
// drawings, her own sounds (saibaSounds.test.ts) and basic attacks (moves.json, a greatsword),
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
  ['the cut', at([[0, P]]), 30, 350, 370],
  ['the knee', at([[0, K]]), 14, 155, 180],
  ['the low cut', crouching(P), 28, 310, 330],
  ['the sweep', crouching(K), 44, 320, 340],
  ['UPDRAFT', at([[0, U]]), 40, 275, 295],
  ['GO IN PEACE', at([[0, T]]), 50, 150, 190],
  [
    'the air cut',
    at([
      [0, J],
      [20, P],
    ]),
    28,
    250,
    275,
  ],
  [
    'the air heel',
    at([
      [0, J],
      [20, K],
    ]),
    20,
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
    28,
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
    20,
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
    28,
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
    20,
    400,
    800,
  ],
];

const PUNCHES = (...presses: Input[]) =>
  at(presses.map((input, i) => [[0, 14, 50][i], input]));
const KICKS = (...presses: Input[]) =>
  at(presses.map((input, i) => [[0, 10, 40][i], input]));

describe('SAIBA (authored, donor RYUKO)', () => {
  it.each([false, true])(
    'lands with the gust and returns to the starting mark before play (VS %s)',
    (vs) => {
      for (const side of [0, 1]) {
        const match = new Match(
          'cpu',
          true,
          0,
          side ? ['delta', 'saiba'] : ['saiba', 'delta'],
          'greek',
          vs,
        );
        const f = match.fighters[side];
        const stepTo = (tick: number) => {
          while (match.roundTicks < tick) match.step({}, {});
        };
        const start = vs ? 230 : 125;
        stepTo(start);
        expect(playing(f)).toBe(19060);
        const mark = f.x;
        stepTo(start + 55);
        expect(
          match.effects.some((e) => e.owner === side && e.clip === 19102),
        ).toBe(true);
        stepTo(start + 88);
        expect(
          match.effects.some((e) => e.owner === side && e.clip === 19150),
        ).toBe(true);
        expect(match.sounds.some((s) => s.owner === side)).toBe(true);
        stepTo(start + 125);
        expect(playing(f)).toBe('idle');
        expect(f.x).toBe(mark);
        expect(f.wings).toBeFalsy();
        // The last feather settles just after her feet do.
        stepTo(start + 130);
        expect(
          match.effects.some(
            (e) => e.owner === side && Number(e.clip) >= 19100,
          ),
        ).toBe(false);
      }
    },
  );

  it('stands as tall as RYUKO and mirrors about her feet', () => {
    const { f, other } = duel();
    const pose = fighterPose(f);
    const right = fighterPlacement(f.who, pose, 300, 400, false);
    const left = fighterPlacement(f.who, pose, 300, 400, true);
    const ryuko = fighterPlacement(
      other.who,
      fighterPose(other),
      500,
      400,
      true,
    );
    expect(ryuko.scale).toBe(1);
    expect(right.top).toBeCloseTo(ryuko.top);
    expect(left.top).toBeCloseTo(right.top);
    expect(left.left + pose.width * left.scale).toBeCloseTo(600 - right.left);
  });

  it('raises the idle collar without moving the chin, crown or soles', () => {
    const { image, width, height } = fighterPose(duel().f);
    const pivot = CHARACTERS.saiba.headPivots![image]!;
    const [x, y] = pivot;
    // Each pixel identifies its source position so this checks the actual
    // mapping independent of palette or the animation's idle frame.
    const data = new Uint8ClampedArray(width * height * 4);
    const pixels = new Uint32Array(data.buffer);
    for (let i = 0; i < pixels.length; i++) pixels[i] = i + 1;
    fitSaibaHead({ data, width, height }, pivot);
    const sourceRow = (row: number, col = x) =>
      Math.floor((pixels[row * width + col] - 1) / width);
    expect(sourceRow(y)).toBe(y);
    expect(sourceRow(y + 84)).toBe(y + 92);
    // Six pixels of lift at the neck, fading out before the sword arm.
    expect(sourceRow(y + 91)).toBe(y + 105);
    expect(sourceRow(y + 91, x + 55)).toBe(y + 99);
    expect(sourceRow(y + 128)).toBe(y + 136);
    expect(sourceRow(height - 3)).toBe(height - 3);
  });

  it('blinks on one idle frame and changes expression as attacks land', () => {
    const { expressions, clips } = CHARACTERS.saiba;
    const face = ({ image }: { image: number }) => expressions?.[image]?.[0];
    expect(clips.idle.filter(face).map((f) => [face(f), f.duration])).toEqual([
      ['blink', 7],
    ]);
    expect(script(178, 'saiba').frames.map(face)).toEqual([
      'focus',
      'grit', // First active tick, still braced.
      'grit',
      'focus',
      undefined,
    ]);
    expect(script(181, 'saiba').frames.map(face)).toEqual([
      'focus',
      'cry',
      undefined,
    ]);
    expect(script(19000, 'saiba').frames.map(face)).toEqual(['calm', 'calm']);
    expect(clips.win.map(face).at(-1)).toBe('wink');
  });

  it('draws each expression on a registered pose without changing its alpha mask', () => {
    const { expressions, images, headPivots } = CHARACTERS.saiba;
    for (const { index, width, height } of images) {
      const face = expressions?.[index];
      if (!face) continue;
      expect(headPivots?.[index]).toBeDefined();
      const data = new Uint8ClampedArray(width * height * 4);
      drawSaibaExpression({ data, width }, face);
      expect(data.some((value) => value !== 0)).toBe(true);
      expect(data.every((value, i) => i % 4 !== 3 || value === 0)).toBe(true);
    }
  });

  it('keeps the same scale about the grip when held upside down', () => {
    const pose = heldFrame(1, 8, 'saiba');
    const held = fighterPlacement('saiba', pose, 200, 150, true);
    const { f } = duel();
    expect(held.scale).toBe(
      fighterPlacement(f.who, fighterPose(f), 0, 0, false).scale,
    );
    expect(held.left + (pose.dx + pose.width) * held.scale).toBeCloseTo(200);
    expect(held.top + (pose.dy + pose.height) * held.scale).toBeCloseTo(150);
  });

  it("takes spec.json's 520 life, five stocks, chip 30 and 45% desperation cut, and seat 33", () => {
    expect(lifeOf('saiba')).toBe(520);
    expect(CHARACTERS.saiba).toMatchObject({
      stocks: 5,
      chip: 30,
      scale: 55,
    });
    expect(duel().f).toMatchObject({ who: 'saiba', hp: 520 });
    expect(authoredOf('saiba')).toMatchObject({
      name: 'SAIBA',
      seat: 33,
      player: 54,
      donor: 'ryuko',
      modes: ['single', 'story'],
      lowLifeSupers: [],
      wind: true,
    });
  });

  it('takes her own skills and supers before the basic buttons', () => {
    const names = entriesOf('saiba')
      .map(({ name }) => name)
      .filter((name) => name !== '--------');
    expect(names).toEqual([
      'SANCTUS',
      'CYFLASH',
      'AKASHIC BUSTER',
      'FEAR NOT',
      'COSMO NOVA',
      'OVERSHADOW',
      'BE STILL',
      'CUT · CUT · GONE',
      'KURO · SHIRO · BOTH',
      'Jump 2',
      'Jump 2 F',
      'Jump 2 B',
      'DASH F',
      'DASH B',
      'ADVENT',
      '---cpu---',
      'UPDRAFT',
      'GO IN PEACE',
      'P',
      'K',
    ]);
  });

  it('keeps her footing during CUT and BACKHAND, with THRUST open to a counter', () => {
    for (const [key, safe] of [
      [178, 8],
      [180, 10],
    ] as const) {
      expect(pushboxes(key, safe - 1, 'saiba').length).toBeGreaterThan(0);
      expect(hurtboxes(key, safe - 1, 'saiba')).toEqual([]);
      expect(hurtboxes(key, safe, 'saiba').length).toBeGreaterThan(0);
    }
    expect(hurtboxes(181, 0, 'saiba').length).toBeGreaterThan(0);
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
    [
      'cut, backhand, thrust',
      PUNCHES(P, P, P),
      [178, 180, 181],
      [30, 30, 54],
      34,
    ],
    [
      'knee, heel, spinning kick',
      KICKS(K, K, K),
      [186, 188, 189],
      [14, 17, 25],
      0,
    ],
    [
      'cut, backhand, spinning kick',
      PUNCHES(P, P, K),
      [178, 180, 189],
      [30, 30, 25],
      18,
    ],
  ] as const)('chains %s', (_name, input, steps, damage, chip) => {
    for (const side of [0, 1]) {
      const hit = run(input, { side, gap: 100 });
      expect(hit.mine.filter((a) => steps.includes(a as never))).toEqual(steps);
      expect(hit.struck).toEqual(damage);
      const guarded = run(input, { side, gap: 100, theirs: { guard: true } });
      expect(guarded.mine.filter((a) => steps.includes(a as never))).toEqual(
        steps,
      );
      // Grounded sword hits chip individually. The kicks can still be fully blocked.
      expect(guarded.other.hp).toBe(LIFE - chip);
    }
  });

  it.each([
    ['low cut', P, 8],
    ['sweep', K, 13],
  ] as const)('chips a guard with the %s', (_, button, chip) => {
    const guarded = run(crouching(button), {
      gap: 100,
      theirs: { guard: true },
    });
    expect(guarded.other.hp).toBe(LIFE - chip);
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
      [P, 28],
      [K, 20],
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
      expect(chased.struck).toEqual([40, damage]);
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
        expect(other.hp, `side ${side}`).toBe(LIFE - 50);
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
      expect(other.hp).toBe(LIFE - 50);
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
          expect(other.hp).toBe(LIFE - 50);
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

const nextRound = (m: Match) =>
  (m as unknown as { nextRound(): void }).nextRound();

// HPA-1051: she brings the wind to every match she is in.
describe("SAIBA's wind", () => {
  const match = (characters: [Who, Who], mode: Mode = 'practice') =>
    new Match(mode, false, 3, characters);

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

  const still = at([
    [0, { crouch: true }],
    [2, { crouch: true }],
    [3, P],
  ]);

  it('leaves a windless match still when a summoned SAIBA casts BE STILL', () => {
    const m = match(['ryuko', 'ryuko']);
    m.useCheats({ ...DEFAULT_CHEATS, enabled: true });
    const f = m.summon('saiba', 1)!;
    f.branch = 19000;
    wingsBegin(m, f, f.branch);
    expect(m.wind).toEqual({ dir: 0, gale: false });
    f.age = 60;
    wingsStep(m, f, []);
    expect(m.wind).toEqual({ dir: 0, gale: false });
  });

  it('keeps a gale triggered by a lingering cat through the other SAIBA’s calm', () => {
    const m = match(['saiba', 'saiba']);
    const [caster, target] = m.fighters;
    target.hp = 165;
    for (let t = 0; t < 4; t++) m.step(still(t), {});
    expect(caster.wings?.calm).toBe(true);
    spawn(m, 0, 19110, { x: target.x, y: 0 });
    for (let t = 0; t < 4; t++) m.step({}, {});
    expect(target.gale).toBe(true);
    expect(m.wind.dir).toBe(0);
    expect(m.wind.gale).toBe(true);
    for (let t = 0; t < 80; t++) m.step({}, {});
    expect(m.wind).toEqual({ dir: -1, gale: true });
  });

  it.each(['neither', 'first', 'second'])(
    'keeps the other calm when %s cast is interrupted',
    (interrupted) => {
      const m = match(['saiba', 'saiba']);
      const [first, second] = m.fighters;
      for (let t = 0; t < 64; t++) {
        if (t === 30 && interrupted === 'first')
          spawn(m, 1, 19110, { x: first.x, y: 0, facing: -1 });
        m.step(still(t), still(t - 20));
      }
      expect(first.wings).toBeUndefined();
      expect(first.hp < 520).toBe(interrupted === 'first');
      expect(second.wings?.calm).toBe(true);
      expect(m.wind.dir).toBe(0);
      if (interrupted === 'second') spawn(m, 0, 19110, { x: second.x, y: 0 });
      for (let t = 0; t < 30; t++) m.step({}, {});
      expect(second.hp < 520).toBe(interrupted === 'second');
      expect(second.wings).toBeUndefined();
      expect(m.wind.dir).toBe(-1);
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

// Inputs typed from neutral, one tick per symbol. D = down, B/F = back/forward,
// G/H the two attacks. Each follow-up is a fresh press, including in hit-stop.
function cast(motion: string, side = 0, gap = 360, upwind = false, stocks = 3) {
  const { match, f, other, step } = duel(side, gap);
  const dir = side ? -1 : 1;
  f.stock = stocks;
  match.wind.dir = upwind ? (side ? 1 : -1) : dir;
  const moves: ReturnType<typeof playing>[] = [],
    hits: number[] = [],
    states: ReturnType<typeof playing>[] = [];
  function tick(symbol = '', foe: Input = {}) {
    const hp = other.hp;
    step(
      {
        left: symbol === (side ? 'F' : 'B'),
        right: symbol === (side ? 'B' : 'F'),
        crouch: symbol === 'D',
        punch: symbol === 'G',
        kick: symbol === 'H',
        iori: symbol === 'X',
      },
      foe,
    );
    if (other.hp < hp) hits.push(hp - other.hp);
    if (moves.at(-1) !== playing(f)) moves.push(playing(f));
    if (states.at(-1) !== playing(other)) states.push(playing(other));
  }
  for (const s of motion) tick(s);
  const wait = (n: number, foe: Input = {}) => {
    for (let i = 0; i < n; i++) tick('', foe);
  };
  return { match, f, other, tick, wait, hits, moves, states, dir };
}

it.each([1, -1] as const)(
  'finishes BOTH across a wide stage in a gale blowing %i',
  (dir) => {
    // Use stage walls with practice inputs. VS walls cap the gap at 540 px.
    const battle = scenarioOf('ryuko')[0] as Battle;
    const m = new Match(
      'practice',
      false,
      3,
      ['saiba', 'ryuko'],
      'court',
      false,
      {
        ...battle,
        letterings: 0,
        slots: [{ ...battle.slots[0]!, player: 0 }],
      },
    );
    const [f, other] = m.fighters;
    for (
      let t = 0;
      t < 400 && (playing(f) !== 'idle' || playing(other) !== 'idle');
      t++
    )
      m.step({}, {});
    m.wind = { dir, gale: true };
    f.x = ((m.stageWidth - dir * 750) / 2) * ART_SCALE;
    other.x = f.x + dir * 750 * ART_SCALE;
    f.facing = dir;
    other.facing = dir === 1 ? -1 : 1;
    const hits = [];
    for (let t = 0; t < 180 && hits.length < 3; t++) {
      const before = other.hp;
      m.step(
        {
          crouch: t === 0,
          right: dir === 1 && t === 1,
          left: dir === -1 && t === 1,
          kick: [2, 23, 54].includes(t),
        },
        {},
      );
      if (other.hp < before) hits.push(before - other.hp);
    }
    expect(Math.abs(other.x - f.x)).toBeGreaterThan(640 * ART_SCALE);
    expect(hits).toEqual([14, 14, 20]);
    m.step({}, {});
    expect(other.hitStop).toBe(70);
  },
);

describe.each([0, 1])('SAIBA, seat %i', (side) => {
  it.each([
    ['DFDFG', 1, 19030],
    ['DBDBG', 1, 19031],
    ['DBDBH', 2, 19040],
    ['DFDFH', 3, 19045],
    ['G.G.FHG', 3, 19050],
  ] as const)(
    'pays once for %s or refuses the whole motion',
    (input, cost, action) => {
      for (const stocks of [cost - 1, cost]) {
        const { match, f, moves, wait } = cast(input, side, 400, false, stocks);
        const flashes = match.effects.filter(
          (e) => e.owner === side && (e.clip === 371 || e.clip === 374),
        );
        const sounds = match.sounds.filter(
          (s) => s.owner === side && s.index === 22,
        );
        expect(flashes.map((e) => e.clip)).toEqual(
          stocks === cost ? [cost === 3 ? 374 : 371] : [],
        );
        expect(sounds).toHaveLength(stocks === cost ? 1 : 0);
        expect(match.freeze).toBe(0);
        if (stocks === cost) expect(flashes[0].z).toBeLessThan(f.z);
        wait(45);
        if (stocks === cost) {
          expect(moves).toContain(action);
          expect(f.stock).toBe(0);
        } else {
          expect(f.stock).toBe(stocks);
          expect(moves.filter((a) => Number(a) >= 19000)).toEqual([]);
        }
      }
    },
  );
  it('allows SANCTUS during CUT startup but not once the sword misses', () => {
    // Finish the motion just before the first active frame, then just after it.
    const early = cast('G.G..FHG', side, 500);
    expect(early.moves).toEqual([178, 19050]);
    expect(early.f.stock).toBe(0);

    const late = cast('G.G...FHG', side, 500);
    expect(late.moves).toEqual([178]);
    expect(late.f.stock).toBe(3);
  });

  it('keeps the wings through both cuts, thrusts through the opponent and stops at the wall', () => {
    const { match, f, other, tick, wait, hits, dir } = cast('DBG', side, 135);
    wait(16);
    tick('G');
    wait(30);
    tick('G');
    wait(30);
    expect(f.wings?.dir).toBe(dir);
    wait(40);
    expect(hits).toEqual([16, 18, 30]);
    expect((f.x - other.x) * dir).toBeGreaterThan(0);
    wait(70);
    expect(f.wings).toBeUndefined();
    expect(f.x - match.cameraX).toBeCloseTo(side ? 75 : 885, 0);
  });
  it('stops GONE at the starting screen edge on a wide stage', () => {
    // Run the thrust on a wide battle with a
    // camera that has already scrolled away from its starting position.
    const match = Match.story('saiba', scenarioOf('delta')[5] as Battle);
    const f = match.fighters[0];
    const dir = side ? -1 : 1;
    f.branch = 19007;
    f.age = 32;
    f.wings = { dir, left: 480, start: 960 };
    wingsStep(match, f, []);
    expect(f.x).toBe(side ? 480 : 1440);
  });
  it('sends the last cut away from an upwind target', () => {
    const { f, tick, wait, hits, dir } = cast('DBG', side, 400, true);
    const start = f.x;
    wait(18);
    tick('G');
    wait(19);
    tick('G');
    wait(100);
    expect(hits).toEqual([]);
    expect((f.x - start) * dir).toBeLessThan(-100);
  });
  it('sends the cats low then high, and both cling for 70 ticks', () => {
    const { other, tick, wait, hits } = cast('DFH', side);
    wait(18);
    tick('H');
    wait(30);
    tick('H');
    for (let i = 0; i < 100 && hits.length < 3; i++) tick();
    expect(hits).toEqual([14, 14, 20]);
    tick();
    expect(other.hitStop).toBe(70);
    const x = other.x;
    wait(70, { jump: true });
    expect(other.x).toBe(x);
  });
  it('requires the right guard for each cat', () => {
    for (const crouch of [false, true]) {
      const { tick, wait, hits } = cast('DFH', side);
      const guard = { guard: true, crouch };
      wait(24, guard);
      tick('H', guard);
      wait(120, guard);
      expect(hits).toEqual(crouch ? [4, 14] : [14, 4]);
    }
  });
  it('leaves downwind, catches the opponent with a wing and lands at the shaft', () => {
    for (const input of ['X', 'D.DH']) {
      const { match, f, wait, hits, dir } = cast(input, side);
      const x = f.x;
      wait(15);
      const shaft = match.effects.find((e) => e.clip === 19115)!;
      expect((shaft.x - x) * dir).toBeLessThan(0);
      wait(110);
      expect(hits).toEqual([12]);
      expect(f.x).toBeCloseTo(shaft.x, 0);
      expect(f.y).toBe(0);
    }
  });
  it('counters a body blow with a leap and knockdown, but loses to a throw', () => {
    const counter = cast('FDBH', side, 130);
    counter.wait(8);
    counter.tick('', P);
    counter.wait(160);
    expect(counter.f.hp).toBe(520);
    expect(counter.hits).toEqual([28]);
    expect(counter.states).toContain('knockdown');
    expect((counter.f.x - counter.other.x) * counter.dir).toBeGreaterThan(0);
    const grab = cast('FDBH', side, 110);
    grab.tick('', T);
    grab.wait(170);
    expect(grab.f.hp).toBeLessThan(520);
    expect(grab.hits).toEqual([]);
  });
  it.each([
    ['DFDFG', 140],
    ['DFDFH', 260],
    ['DFH', 14],
  ] as const)(
    'keeps the starting wind through %s, even after it turns',
    (motion, damage) => {
      for (const upwind of [false, true]) {
        const { match, hits, wait } = cast(motion, side, 420, upwind);
        match.wind.dir = match.wind.dir === 1 ? -1 : 1;
        wait(250);
        expect(hits).toEqual(upwind ? [] : [damage]);
      }
    },
  );
  it('raises a gale at 30% of doubled life', () => {
    const { match, f, other, tick, wait } = cast('', side, 128);
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      playerHpMultiplier: 2,
      enemyHpMultiplier: 2,
    });
    expect(f.maxHp).toBe(1040);
    for (const hp of [313, 312]) {
      other.x = f.x + f.facing * 128;
      f.hp = hp + 10;
      tick('', P);
      wait(95);
      expect(f.hp).toBe(hp);
      expect(match.wind.gale).toBe(hp === 312);
    }
  });

  it('starts a gale on a hit, howls once, and resets the halo with the round', () => {
    const { match, f, other, tick, wait } = cast('', side, 128);
    // The gale's object plays the howl as it is made.
    const HOWL = script(19104, 'saiba').events.find((e) => e.op === 'sound')!
      .index as number;
    let howls = 0;
    function punch() {
      other.x = f.x + f.facing * 128;
      tick('', P);
      for (let i = 0; i < 95; i++) {
        tick();
        howls += match.sounds.filter((s) => s.index === HOWL).length;
      }
    }
    f.hp = 180;
    punch();
    const damage = 180 - f.hp;
    expect(damage).toBeGreaterThan(0);
    expect(match.wind.gale).toBe(false);
    f.hp = 156 + damage;
    punch();
    expect(f.hp).toBe(156);
    expect(match.wind.gale).toBe(true);
    expect(stars(f)?.clip).toBe(19103);
    punch();
    expect(f.hp).toBeLessThan(156);
    expect(howls).toBe(1);
    match.usePractice(practice('left'));
    wait(1);
    expect(match.wind.gale).toBe(true);
    nextRound(match);
    expect(match.wind.gale).toBe(false);
    expect(stars(match.fighters[side])).toBeUndefined();
  });
  it('extends the cats beyond 420 px only in a gale', () => {
    for (const gale of [true, false]) {
      const { match, wait, hits } = cast('DFH', side, 710);
      match.wind.gale = gale;
      wait(135);
      expect(hits).toEqual(gale ? [14] : []);
    }
  });
  it('takes a shot during OVERSHADOW and a punch during the glory', () => {
    const { match, f, hits, wait, moves } = cast('FDBH', side, 280);
    spawn(match, 1 - side, RYUKO.axe, {
      x: f.x + f.facing * 95,
      y: -8,
      facing: side ? 1 : -1,
    });
    wait(100);
    expect(f.hp).toBeLessThan(520);
    expect(moves).not.toContain(19026);
    expect(hits).toEqual([]);
    const fear = cast('DBDBH', side, 130);
    fear.tick('', P);
    fear.wait(110);
    expect(fear.f.hp).toBeLessThan(520);
    expect(fear.hits).toEqual([]);
    expect(fear.f.wings).toBeUndefined();
  });
  it('plunges on a fighter at the upwind edge', () => {
    const { hits, wait } = cast('X', side, 705, true);
    wait(170);
    expect(hits).toEqual([26]);
  });
  it('lets a jump escape the floor gust', () => {
    const { hits, wait, tick, other } = cast('G.G.FHG', side, 430, true);
    tick('', J);
    wait(120);
    expect(hits).toEqual([]);
    expect(other.held).toBeFalsy();
  });
  it('chips for 30% on guarded cuts and CYFLASH', () => {
    const guard = { guard: true };
    const cuts = cast('DBG', side, 135);
    cuts.wait(16, guard);
    cuts.tick('G', guard);
    cuts.wait(30, guard);
    cuts.tick('G', guard);
    cuts.wait(100, guard);
    expect(cuts.hits).toEqual([4, 5, 9]);
    const flash = cast('DFDFG', side);
    flash.wait(180, guard);
    expect(flash.hits).toEqual([42]);
  });
  it('takes 90 through guard with a nova', () => {
    const { wait, hits } = cast('DFDFH', side);
    wait(250, { guard: true });
    expect(hits).toEqual([90]);
  });
  it('takes early G presses or follows the fire bird by itself', () => {
    for (const early of [true, false]) {
      const { tick, wait, hits, moves } = cast('DBDBG', side, 130);
      if (early) {
        wait(23);
        tick('G');
        wait(36);
        tick('G');
      }
      wait(400);
      expect(moves).toEqual(expect.arrayContaining([19031, 19032, 19033]));
      expect(hits).toEqual([30, 50, 80]);
    }
  });
  it('lets the opponent guard an automatic dive after the bird releases them', () => {
    const { tick, hits } = cast('DBDBG', side, 130);
    for (let t = 0; t < 400 && hits.length < 3; t++)
      tick('', { guard: hits.length === 2 });
    expect(hits).toEqual([30, 50, 24]);
  });
  it('dazes through guard to 300 source px downwind and 150 upwind, only on the floor', () => {
    for (const upwind of [false, true]) {
      const edge = upwind ? 225 : 450;
      for (const gap of [edge, edge + 2]) {
        const { wait, hits, other } = cast('DBDBH', side, gap, upwind);
        wait(62, { guard: true });
        expect(hits).toEqual(gap === edge ? [120] : []);
        if (gap === edge)
          expect(other).toMatchObject({ action: 'dazed', stunTicks: 120 });
      }
    }
    const air = cast('DBDBH', side, 200);
    air.wait(40);
    air.tick('', J);
    air.wait(80);
    expect(air.hits).toEqual([]);
  });
  it('draws a grounded opponent in, strikes three chords and releases downwind', () => {
    for (const [upwind, gap] of [
      [true, 610],
      [false, 140],
      [false, 170],
    ] as const) {
      const { wait, hits, f, other, dir } = cast('G.G.FHG', side, gap, upwind);
      // CUT moves her forward while typing the super. Measure from the cast.
      other.x = f.x + gap * dir;
      wait(290, { guard: true });
      if (!upwind && gap > 150) expect(hits).toEqual([]);
      else {
        expect(hits).toEqual([60, 60, 90, 40]);
        expect((other.x - f.x) * dir * (upwind ? -1 : 1)).toBeGreaterThan(0);
      }
    }
  });
  it('drops the wind for 60 ticks, or 20 in a gale, and restores it if interrupted', () => {
    for (const gale of [false, true]) {
      const { match, wait, dir } = cast('D.DG', side);
      match.wind.gale = gale;
      wait(gale ? 19 : 59);
      expect(match.wind.dir).toBe(0);
      wait(1);
      expect(match.wind.dir).toBe(-dir);
    }
    const { f, tick, wait, match, dir } = cast('D.DG', side, 130);
    tick('', P);
    wait(14);
    expect(f.wings).toBeUndefined();
    expect(match.wind.dir).toBe(dir);
    expect(match.effects.some((e) => e.clip === 19101)).toBe(true);
  });
});
