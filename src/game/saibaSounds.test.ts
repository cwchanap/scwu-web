import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { script } from './animations';
import type { ObjectKey } from './animations';
import { CHARACTERS, isVoiceSound } from './characters';
import { Match } from './match';
import type { Input } from './matchTypes';
import { bytesOf, parsePack } from './packs';
import { itWithArt } from './testing';

// SAIBA's own sounds (HPA-1053, wiring the sound ticket HPA-1049's 35 clips,
// art/saiba/sound/README.md), numbered from the spec as export_authored numbers
// them, never read from the export (deltaSounds.test.ts does the same for him).
interface Cue {
  clip: string;
  at: Record<string, number>;
  replace?: number;
}
const spec = JSON.parse(
  readFileSync(
    new URL('../../art/saiba/game/spec.json', import.meta.url),
    'utf8',
  ),
) as {
  sounds: Record<string, string>;
  cues: Cue[];
  volumes: Record<string, number>;
};
const SOUNDS = new URL('../../art/saiba/game/sound/', import.meta.url);
const files = readdirSync(SOUNDS).filter((file) => file.endsWith('.wav'));
// A clip `sounds` maps keeps the donor numbers it maps; the others are her own,
// 20000 on, in the order the cues name them.
const mapped = new Set(Object.values(spec.sounds));
const names = new Map<number, string>(
  [
    ...Object.entries(spec.sounds).map(
      ([n, clip]) => [Number(n), clip] as const,
    ),
    ...[...new Set(spec.cues.map((cue) => cue.clip))]
      .filter((clip) => !mapped.has(clip))
      .map((clip, n) => [20000 + n, clip] as const),
  ].map(([n, clip]) => [n, clip.replace('.wav', '')]),
);
const isVoice = (clip: string) => clip.startsWith('voice-');
// RYUKO's voice (deltaSounds.test.ts).
const RYUKO_VOICE = [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 45];
// The donor's swishes: her sword has a clip of its own, her kicks and her
// throw's swing keep these.
const SWISHES = [37, 38, 39, 40];

interface Options {
  mine?: (t: number) => Input;
  theirs?: (t: number) => Input;
  gap?: number;
  setup?: (d: ReturnType<typeof duel>) => void;
}
// SAIBA on the left in her own wind and RYUKO `gap` web px downwind of her (a
// negative one is upwind), mid-stage, the round begun.
function duel(gap = 130) {
  const match = new Match('practice', false, 3, ['saiba', 'ryuko']);
  const [f, other] = match.fighters;
  f.x = match.stageWidth * 0.75 - gap / 2;
  other.x = f.x + gap;
  f.stock = f.maxStock;
  other.stock = other.maxStock;
  return { match, f, other };
}
// Every sound of hers in `ticks`, by number, in order.
function played(
  ticks: number,
  { mine = () => ({}), theirs = () => ({}), gap, setup }: Options = {},
) {
  const d = duel(gap);
  setup?.(d);
  const out: number[] = [];
  for (let t = 0; t < ticks; t++) {
    d.match.step(mine(t), theirs(t));
    for (const { owner, index } of d.match.sounds)
      if (owner === 0) out.push(index);
  }
  return out;
}
const clips = (ticks: number, options?: Options) =>
  played(ticks, options).flatMap((n) => names.get(n) ?? []);
const presses = (at: number[], input: Input) => (t: number) =>
  at.includes(t) ? input : {};
const cast = (command: number) => presses([2], { command });
// A command, then G or H pressed on each of `at`.
const then = (command: number, at: number[], input: Input) => (t: number) =>
  t === 2 ? { command } : at.includes(t) ? input : {};
const G: Input = { punch: true };
const H: Input = { kick: true };

describe('SAIBA’s sounds (HPA-1053)', () => {
  it('publishes each of her 38 clips as a sound of her own, and marks her voice', () => {
    expect(files).toHaveLength(38);
    expect([...new Set(names.values())].sort()).toEqual(
      files.map((file) => file.replace('.wav', '')).sort(),
    );
    const published = new Map(
      CHARACTERS.saiba.sounds.map((s) => [s.index, s.filename]),
    );
    for (const index of names.keys())
      expect(published.get(index), `${index}`).toBe(
        `sounds/saiba-${index}.wav`,
      );
    expect(CHARACTERS.saiba.voiceSounds).toEqual(
      Object.fromEntries(
        [...names]
          .filter(([, clip]) => isVoice(clip))
          .map(([index, clip]) => [
            index,
            ['voice-flinch', 'voice-hit', 'voice-knockdown'].includes(clip)
              ? 'reaction'
              : 'line',
          ]),
      ),
    );
    expect(CHARACTERS.saiba.soundVolumes).toEqual(
      Object.fromEntries(
        [...names]
          .filter(([, clip]) => `${clip}.wav` in spec.volumes)
          .map(([index, clip]) => [index, spec.volumes[`${clip}.wav`]]),
      ),
    );
  });

  itWithArt('packs every clip byte for byte under its number', () => {
    const file = new URL(
      '../../public/assets/packs/fighter-saiba.bin',
      import.meta.url,
    );
    const pack = parsePack(new Uint8Array(readFileSync(file)).buffer);
    for (const [index, clip] of names)
      expect(
        Buffer.from(bytesOf(pack, pack.sounds[`saiba-sound-${index}`])).equals(
          readFileSync(new URL(`${clip}.wav`, SOUNDS)),
        ),
        `sound ${index} is ${clip}.wav`,
      ).toBe(true);
  });

  it('plays each cue at its tick, and not the sound it replaces', () => {
    const number = new Map([...names].map(([n, clip]) => [`${clip}.wav`, n]));
    for (const cue of spec.cues)
      for (const [key, t] of Object.entries(cue.at)) {
        if (key.startsWith('clip:') || key.startsWith('pose:')) continue;
        const there = script(key as ObjectKey, 'saiba').events.flatMap((e) =>
          e.op === 'sound' && e.t === t ? [e.index] : [],
        );
        const at = `${cue.clip} at ${key} ${t}`;
        expect(
          there.some(
            (n) =>
              n === number.get(cue.clip) ||
              names.get(n) === cue.clip.replace('.wav', ''),
          ),
          at,
        ).toBe(true);
        if (cue.replace !== undefined && !names.has(cue.replace))
          expect(there, at).not.toContain(cue.replace);
      }
  });

  it.each([
    [
      'the sword chain',
      220,
      { mine: presses([2, 16, 50], G) },
      ['voice-light', 'voice-medium', 'voice-heavy'],
      ['sword-cut', 'sword-cut', 'sword-cut'],
    ],
    [
      'the kick chain',
      220,
      { mine: presses([2, 14, 44], H), gap: 90 },
      ['voice-light', 'voice-medium', 'voice-heavy'],
      [],
    ],
    [
      'UPDRAFT',
      120,
      { mine: presses([2], { hitUp: true }) },
      ['voice-heavy'],
      ['sword-cut'],
    ],
    [
      'GO IN PEACE',
      160,
      { mine: presses([2], { throw: true }), gap: 70 },
      ['voice-go-in-peace'],
      [],
    ],
    [
      'BE STILL, with the gust as the wind turns',
      220,
      { mine: cast(7), gap: 400 },
      ['voice-be-still'],
      ['change', 'gust', 'feathers'],
    ],
    [
      'CUT · CUT · GONE',
      300,
      { mine: then(8, [24, 28, 50, 54, 58, 62], G) },
      ['voice-light', 'voice-medium', 'voice-gone'],
      ['change', 'sword-cut', 'sword-cut', 'gone-rush', 'feathers'],
    ],
    [
      'KURO and SHIRO',
      300,
      { mine: then(9, [20, 26, 32, 38, 44], H), gap: 300 },
      ['voice-cats'],
      ['change', 'cat-kuro', 'cat-shiro', 'feathers'],
    ],
    [
      'ADVENT',
      300,
      { mine: cast(15), gap: 300 },
      ['voice-advent'],
      ['change', 'shaft-of-light', 'sword-cut', 'feathers'],
    ],
    [
      'OVERSHADOW, met by a punch',
      260,
      { mine: cast(6), theirs: presses([4], G), gap: 100 },
      ['voice-heavy'],
      ['change', 'sword-cut', 'feathers'],
    ],
    [
      'CYFLASH',
      300,
      { mine: cast(2), gap: 300 },
      ['voice-cyflash'],
      ['change', 'cyflash-ring', 'feathers'],
    ],
    [
      'AKASHIC BUSTER by itself',
      600,
      { mine: cast(3), gap: 300 },
      ['voice-akashic-buster'],
      ['change', 'sword-cut', 'fire-bird', 'silver-bird', 'feathers'],
    ],
    [
      'FEAR NOT',
      300,
      { mine: cast(4), gap: 200 },
      ['voice-fear-not'],
      ['change', 'ring-of-glory', 'glory-burst', 'feathers'],
    ],
    [
      'COSMO NOVA',
      500,
      { mine: cast(5), gap: 300 },
      ['voice-cosmo-nova'],
      ['change', 'nova-rise', 'nova-roll', 'feathers'],
    ],
    [
      'SANCTUS, a chord on each pillar',
      500,
      { mine: cast(16), gap: -300 },
      [],
      [
        'change',
        'sanctus-gust',
        'sanctus-chord-1',
        'sanctus-chord-2',
        'sanctus-chord-3',
        'feathers',
      ],
    ],
  ] as [string, number, Options, string[], string[]][])(
    'speaks and sounds as herself on %s',
    (_, ticks, options, voice, effects) => {
      const heard = clips(ticks, options);
      expect(heard.filter(isVoice)).toEqual(voice);
      expect([...heard.filter((c) => !isVoice(c))].sort()).toEqual(
        [...effects].sort(),
      );
    },
  );

  it('howls once as the gale rises', () => {
    const heard = clips(200, {
      gap: 100,
      theirs: presses([5], G),
      setup: ({ f }) => (f.hp = 157),
    });
    expect(heard).toEqual(['voice-flinch', 'gale-howl']);
  });

  // Practice and Vs. CPU rounds (32) and VS single's, whose first round has an
  // entrance (33) and the next ones none (30, 31).
  it.each([
    [0, false],
    [0, true],
    [1, false],
    [1, true],
  ])(
    'opens each round with the gust in place of RYUKO’s name call (seat %i, VS single %s)',
    (seat, vs) => {
      const match = new Match(
        'cpu',
        true,
        0,
        seat ? ['ryuko', 'saiba'] : ['saiba', 'ryuko'],
        'greek',
        vs,
      );
      for (const round of [1, 2, 3]) {
        const heard: number[] = [];
        for (let t = 0; t < match.fightTick; t++) {
          match.step({}, {});
          for (const { owner, index } of match.sounds)
            if (owner === seat) heard.push(index);
        }
        expect(
          heard.map((n) => names.get(n)).filter(Boolean),
          `round ${round}`,
        ).toEqual(!vs || round === 1 ? ['voice-join', 'gust'] : ['gust']);
        expect(heard).not.toContain(45);
        (match as unknown as { nextRound(): void }).nextRound();
      }
    },
  );

  it.each(['saiba', 'delta'] as const)(
    'staggers the two cut-in lines with %s in the first seat',
    (first) => {
      const match = new Match(
        'cpu',
        true,
        0,
        [first, first === 'saiba' ? 'delta' : 'saiba'],
        'greek',
        true,
      );
      const lines = [];
      for (let t = 0; t < match.fightTick; t++) {
        match.step({}, {});
        for (const { owner, index } of match.sounds) {
          if (owner < 0) continue;
          const who = match.fighters[owner].who;
          if (isVoiceSound(who, index)) lines.push([owner, t]);
        }
      }
      expect(lines).toEqual([
        [0, 26],
        [1, 116],
      ]);
    },
  );

  it('flinches at a jab, cries on a knockdown and keeps her KO and win lines', () => {
    expect(clips(100, { gap: 100, theirs: presses([5], G) })).toEqual([
      'voice-flinch',
    ]);
    expect(
      clips(100, { gap: 300, theirs: presses([5], { axe: true }) }),
    ).toEqual(['voice-hit']);
    for (const theirs of [
      presses([5], { hitUp: true }),
      (t: number) => ({ crouch: t < 9, kick: t === 8 }),
    ])
      expect(clips(200, { gap: 100, theirs })).toEqual(['voice-knockdown']);
    expect(
      clips(500, {
        gap: 100,
        theirs: presses([5], G),
        setup: ({ f }) => (f.hp = 1),
      }).filter(isVoice),
    ).toEqual(['voice-ko']);
    expect(
      clips(600, {
        mine: presses([2], G),
        setup: ({ other }) => (other.hp = 1),
      }).filter(isVoice),
    ).toEqual(['voice-light', 'voice-win']);
  });

  it('never plays a voice clip of RYUKO’s in a move of her own', () => {
    const everything: [number, Options][] = [
      [220, { mine: presses([2, 16, 50], G) }],
      [220, { mine: presses([2, 14, 44], H), gap: 90 }],
      [100, { mine: (t) => ({ crouch: t < 3, punch: t === 2 }) }],
      [100, { mine: (t) => ({ crouch: t < 3, kick: t === 2 }) }],
      [150, { mine: (t) => ({ jump: t < 3, punch: t === 40 }) }],
      [150, { mine: (t) => ({ jump: t < 3, kick: t === 40 }) }],
      [120, { mine: presses([2], { hitUp: true }) }],
      [160, { mine: presses([2], { throw: true }), gap: 70 }],
      ...[2, 3, 4, 5, 6, 7, 8, 9, 15, 16].map(
        (command) =>
          [500, { mine: cast(command), gap: command === 16 ? -300 : 300 }] as [
            number,
            Options,
          ],
      ),
      // Hit, launched, thrown, refused, countering, knocked out and winning.
      [200, { gap: 100, theirs: presses([5, 25, 60], G) }],
      [200, { gap: 100, theirs: presses([5], { hitUp: true }) }],
      [200, { gap: 70, theirs: presses([5], { throw: true }) }],
      [60, { mine: cast(2), setup: ({ f }) => (f.stock = 0) }],
      [
        500,
        {
          gap: 100,
          theirs: presses([5], G),
          setup: ({ f }) => (f.hp = 1),
        },
      ],
      [600, { mine: presses([2], G), setup: ({ other }) => (other.hp = 1) }],
    ];
    const seen = new Set(everything.flatMap(([t, o]) => played(t, o)));
    expect(RYUKO_VOICE.filter((n) => seen.has(n) && !names.has(n))).toEqual([]);
  });

  it('swings her sword without a swish of RYUKO’s', () => {
    const swings: [string, Options][] = [
      ['G, G, G', { mine: presses([2, 16, 50], G) }],
      ['crouching G', { mine: (t) => ({ crouch: t < 3, punch: t === 2 }) }],
      ['jumping G', { mine: (t) => ({ jump: t < 3, punch: t === 40 }) }],
      ['Hit Up', { mine: presses([2], { hitUp: true }) }],
    ];
    for (const [move, options] of swings) {
      const heard = played(220, options);
      expect(
        heard.map((n) => names.get(n)),
        move,
      ).toContain('sword-cut');
      expect(
        heard.filter((n) => SWISHES.includes(n)),
        move,
      ).toEqual([]);
    }
  });
});
