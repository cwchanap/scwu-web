import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { script } from './animations';
import type { ObjectKey } from './animations';
import { CHARACTERS, lifeOf, memoryOf } from './characters';
import type { Who } from './characters';
import { Match } from './match';
import type { Input } from './matchTypes';
import { bytesOf, parsePack } from './packs';
import { phaseBegin } from './rules/phase';
import { enter, itWithArt, playing } from './testing';

// DELTA's own sounds (HPA-1011, wiring the sound ticket HPA-1007's 30 clips,
// art/delta/sound/README.md): spec.json's `cues` put a clip on one tick of one
// script, in place of the RYUKO sound it had or on top of it, `sounds` maps
// the donor numbers of RYUKO's voice he keeps (a shout, a cry, her KO) to his
// clips, wherever they are cued, `memory` names the clips of the learned,
// caught, cut and burn sounds, and `volumes` lowers the lance's, as loud as the
// swishes they replace. The entrance silences RYUKO’s name
// and cues his own line earlier. He maps none of RYUKO's swishes 37 to 39
// outright: they are the swishes of moves he keeps too.
// The numbers are worked out from the spec as export_authored numbers them,
// never read from the export, so CI's test job (no exported files) runs
// everything but the pack's bytes.
interface Cue {
  clip?: string;
  at: Record<string, number>;
  replace?: number;
}
const spec = JSON.parse(
  readFileSync(
    new URL('../../art/delta/game/spec.json', import.meta.url),
    'utf8',
  ),
) as {
  sounds: Record<string, string>;
  cues: Cue[];
  memory: { chime: string; clang: string; cut: string; burn: string };
  volumes: Record<string, number>;
};
const SOUNDS = new URL('../../art/delta/game/sound/', import.meta.url);
const files = readdirSync(SOUNDS).filter((file) => file.endsWith('.wav'));

// His sound numbers. A clip `sounds` maps takes the donor number it maps (the
// first, if it maps several), and is published under each of them; the rest
// are his own (OWN_SOUNDS, 20000 on): the cues' clips in the order the
// exporter meets them, then the memory's four.
const OWN_SOUNDS = 20000;
const mapped = new Map<string, number>();
for (const [n, clip] of Object.entries(spec.sounds))
  if (!mapped.has(clip)) mapped.set(clip, Number(n));
const numbered = [
  ...new Set(
    [
      ...spec.cues.map((cue) => cue.clip),
      spec.memory.chime,
      spec.memory.clang,
      spec.memory.cut,
      spec.memory.burn,
    ].flatMap((clip) => (clip && !mapped.has(clip) ? [clip] : [])),
  ),
];
// Every number of his that plays a clip, and which.
const names = new Map<number, string>(
  [
    ...Object.entries(spec.sounds).map(
      ([n, clip]) => [Number(n), clip] as const,
    ),
    ...numbered.map((clip, n) => [OWN_SOUNDS + n, clip] as const),
  ].map(([n, clip]) => [n, clip.replace('.wav', '')]),
);
const number = (clip: string) =>
  mapped.get(`${clip}.wav`) ?? OWN_SOUNDS + numbered.indexOf(`${clip}.wav`);
const isVoice = (clip: string) => clip.startsWith('voice-');
// RYUKO's voice (RYUKO's 1, 2, 6 to 12, 14 to 16 and 45, SHUWA's table in
// docs/evidence.md, and her MUSASHI cries 4 and 5), none of which he may play:
// the ones `sounds` maps are his clips, and the rest are cued nowhere he goes.
const RYUKO_VOICE = [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 45];

// A mono WAV's sample rate, bits per sample and samples (-1 to 1).
function decode(wav: Buffer) {
  let rate = 0;
  let bits = 0;
  let samples: number[] = [];
  for (let at = 12; at < wav.length;) {
    const [id, size] = [
      wav.toString('ascii', at, at + 4),
      wav.readUInt32LE(at + 4),
    ];
    if (id === 'fmt ') {
      rate = wav.readUInt32LE(at + 12);
      bits = wav.readUInt16LE(at + 22);
    }
    if (id === 'data')
      samples = Array.from({ length: size / (bits / 8) }, (_, i) =>
        bits === 16
          ? wav.readInt16LE(at + 8 + 2 * i) / 32768
          : (wav[at + 8 + i] - 128) / 128,
      );
    at += 8 + size + (size % 2);
  }
  return { rate, bits, samples };
}

// The length of a clip in script ticks (a tick is 10 ms), from its WAV header.
function ticksOf(clip: string) {
  const { rate, samples } = decode(
    readFileSync(new URL(`${clip}.wav`, SOUNDS)),
  );
  expect(rate, clip).toBe(22050);
  return Math.round((samples.length / rate) * 100);
}

// How loud a WAV is at its loudest: the RMS of its loudest 100 ms, in dBFS.
function loudest(wav: Buffer) {
  const { rate, samples } = decode(wav);
  const window = Math.min(Math.round(rate / 10), samples.length);
  let sum = samples.slice(0, window).reduce((a, x) => a + x * x, 0);
  let most = sum;
  for (let i = window; i < samples.length; i++) {
    sum += samples[i] ** 2 - samples[i - window] ** 2;
    most = Math.max(most, sum);
  }
  return 10 * Math.log10(most / window);
}

// The VS banners give the first speaker 90 ticks before the second starts.
// Both fighters' former shared hit cries measured below -10 dBFS over 100 ms.
it.each(['saiba', 'delta'])(
  '%s finishes the cut-in on time and projects heavy reactions',
  (who) => {
    const clip = (name: string) =>
      readFileSync(
        new URL(
          `../../art/${who}/game/sound/voice-${name}.wav`,
          import.meta.url,
        ),
      );
    const { rate, samples } = decode(clip('join'));
    expect(samples.length / rate).toBeLessThan(0.9);
    const ko = decode(clip('ko'));
    const length = ko.samples.length / ko.rate;
    expect(length).toBeGreaterThan(1.2);
    expect(length).toBeLessThan(1.65);
    expect(loudest(clip('ko'))).toBeGreaterThan(-9);
    const flinch = loudest(clip('flinch'));
    for (const name of ['hit', 'knockdown']) {
      const level = loudest(clip(name));
      expect(level, name).toBeGreaterThan(-9);
      expect(level, name).toBeGreaterThan(flinch);
    }
  },
);

// DELTA on the left and RYUKO `gap` web px away, with all his stocks.
function duel(gap = 130, opponent: Who = 'ryuko') {
  const match = new Match('practice', false, 3, ['delta', opponent]);
  const [f, other] = match.fighters;
  other.x = f.x + gap;
  f.stock = f.maxStock;
  other.stock = other.maxStock;
  return { match, f, other };
}

// One of his clips as it plays: the script he plays and its age as it does.
type Heard = [script: string, age: number, clip: string];
interface Options {
  mine?: (t: number) => Input;
  theirs?: (t: number) => Input;
  key?: number;
  gap?: number;
  setup?: (d: ReturnType<typeof duel>) => void;
}
// Every sound he plays (the sound's number), as `key` is entered (when it is),
// with `mine(t)` pressed on tick t, RYUKO pressing `theirs(t)`: those of tick
// 0 of an entered script come first. An afterimage of his plays as he does.
function played(
  ticks: number,
  { mine = () => ({}), theirs = () => ({}), key, gap, setup }: Options = {},
) {
  const d = duel(gap);
  const { match, f } = d;
  setup?.(d);
  const out: [script: string, age: number, index: number][] = [];
  const take = () => {
    for (const { owner, index } of match.sounds)
      if (owner === 0) out.push([String(playing(f)), f.age, index]);
  };
  if (key !== undefined) {
    f.target = d.other;
    enter(match, f, key);
    take();
  }
  for (let t = 0; t < ticks; t++) {
    match.step(mine(t), theirs(t));
    take();
  }
  return out;
}
// His effects: the clips that are not his voice, none of RYUKO's sounds he
// keeps, which are numbers below 20000 or the voice he maps.
const heard = (ticks: number, options?: Options): Heard[] =>
  played(ticks, options).flatMap(([script, age, index]) =>
    names.has(index) && !isVoice(names.get(index)!)
      ? [[script, age, names.get(index)!] as Heard]
      : [],
  );
// His voice: the clips that are, with the number each plays under.
const said = (ticks: number, options?: Options): Heard[] =>
  played(ticks, options).flatMap(([script, age, index]) =>
    names.has(index) && isVoice(names.get(index)!)
      ? [[script, age, names.get(index)!] as Heard]
      : [],
  );
const G: Input = { punch: true };
const presses = (at: number[], input: Input) => (t: number) =>
  at.includes(t) ? input : {};
// Shards of RYUKO's moves he has learned, for FLASHBACK.
const learn = (shards: number) => (d: ReturnType<typeof duel>) => {
  d.f.memory = {
    slots: [19, 20, 17].slice(0, shards).map((entry, i) => ({
      who: 'ryuko' as const,
      entry,
      count: memoryOf('delta')!.learnAt,
      met: i + 1,
    })),
    met: shards,
    burnt: 0,
    recall: 0,
  };
};

describe('DELTA’s sounds (HPA-1011)', () => {
  itWithArt('packs every clip byte for byte under its number', () => {
    // The tests below trust `names`; this is the one that the pack a player
    // downloads holds the committed WAV behind each number (two clips copied
    // under each other's names would pass them all).
    const file = new URL(
      '../../public/assets/packs/fighter-delta.bin',
      import.meta.url,
    );
    const pack = parsePack(new Uint8Array(readFileSync(file)).buffer);
    for (const [index, clip] of names) {
      const range = pack.sounds[`delta-sound-${index}`];
      expect(range, `sound ${index} (${clip})`).toBeDefined();
      expect(
        Buffer.from(bytesOf(pack, range)).equals(
          readFileSync(new URL(`${clip}.wav`, SOUNDS)),
        ),
        `sound ${index} is ${clip}.wav`,
      ).toBe(true);
    }
  });

  it('has every one of his 33 clips behind a sound of his own, published as his, and marks his voice', () => {
    expect([...new Set(names.values())].sort()).toEqual(
      files.map((file) => file.replace('.wav', '')).sort(),
    );
    expect(files).toHaveLength(33);
    // Seven numbers of RYUKO's voice play five of them. The other 28 clips
    // each have a number of their own, 20000 on.
    expect(Object.keys(spec.sounds)).toHaveLength(7);
    expect(new Set(Object.values(spec.sounds)).size).toBe(5);
    expect(numbered).toHaveLength(28);
    expect(names.size).toBe(35);
    const published = new Map(
      CHARACTERS.delta.sounds.map((s) => [s.index, s.filename]),
    );
    for (const index of names.keys())
      expect(published.get(index), `${index}`).toBe(
        `sounds/delta-${index}.wav`,
      );
    // The mixer plays a line over his effects and a reaction below it: the three
    // damage clips share the reaction channel.
    const voices = files
      .map((file) => file.replace('.wav', ''))
      .filter(isVoice);
    expect(voices).toHaveLength(17);
    expect(voices.every((clip) => [...names.values()].includes(clip))).toBe(
      true,
    );
    expect(CHARACTERS.delta.voiceSounds).toEqual(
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
  });

  it('lowers his lance clips by the volumes of the spec, each by its number', () => {
    expect(Object.keys(spec.volumes).sort()).toEqual([
      'fly-by.wav',
      'join.wav',
      'lance-slam.wav',
      'lance-spin.wav',
      'lance-split.wav',
      'lance-thrust.wav',
    ]);
    expect(CHARACTERS.delta.soundVolumes).toEqual(
      Object.fromEntries(
        Object.entries(spec.volumes).map(([clip, volume]) => [
          number(clip.replace('.wav', '')),
          volume,
        ]),
      ),
    );
  });

  // He was louder than the cast for the same kind of sound: the thrust at
  // -11.7 dBFS where the swishes 37 to 39 he replaces sit at -14.1 to -16.5.
  itWithArt(
    'plays his lance clips as loud as the swishes they replace, no louder',
    () => {
      const swishes = [37, 38, 39].map((n) =>
        loudest(
          readFileSync(
            new URL(
              `../../public/assets/sounds/ryuko-${n}.wav`,
              import.meta.url,
            ),
          ),
        ),
      );
      for (const [clip, volume] of Object.entries(spec.volumes)) {
        // The clip with its volume, as the mixer plays it.
        const level =
          loudest(readFileSync(new URL(clip, SOUNDS))) +
          20 * Math.log10(volume);
        expect(level, clip).toBeLessThanOrEqual(Math.max(...swishes) + 1);
        expect(level, clip).toBeGreaterThan(Math.min(...swishes) - 1);
      }
    },
  );

  // His voice is not louder than the RYUKO line it takes the place of (loudest
  // 100 ms, RMS, dBFS; before the mixer, which plays a line at 1, a reaction at
  // 0.8 and every other sound of a voiced fighter at 0.35). A call that
  // replaces none stands in for the shout of her supers (7). No voice needs a
  // volume.
  itWithArt(
    'plays no voice clip of his louder than the RYUKO line it stands in for',
    () => {
      const ryuko = (n: number) =>
        loudest(
          readFileSync(
            new URL(
              `../../public/assets/sounds/ryuko-${n}.wav`,
              import.meta.url,
            ),
          ),
        );
      const standsIn: Record<string, number[]> = {
        'voice-light': [12],
        'voice-medium': [12],
        'voice-heavy': [6, 10, 12],
        'voice-flinch': [1],
        'voice-hit': [14],
        'voice-knockdown': [15],
        'voice-ko': [16],
      };
      const voices = files.filter(isVoice);
      expect(voices).toHaveLength(17);
      for (const file of voices) {
        const replaced = standsIn[file.replace('.wav', '')] ?? [7];
        const level =
          loudest(readFileSync(new URL(file, SOUNDS))) +
          20 * Math.log10(spec.volumes[file] ?? 1);
        expect(level, file).toBeLessThanOrEqual(
          Math.min(...replaced.map(ryuko)) + 2,
        );
      }
      expect(Object.keys(spec.volumes).filter(isVoice)).toEqual([]);
    },
  );

  it('plays his own clip on each cue of the spec, at its tick, and not the sound it replaces', () => {
    for (const cue of spec.cues)
      for (const [key, t] of Object.entries(cue.at)) {
        // A script's tick, or a frame of one of the clips (`clip:win`).
        const there = (
          key.startsWith('pose:')
            ? (script(key.slice(5) as ObjectKey, 'delta').frames[t].events ??
              [])
            : key.startsWith('clip:')
              ? ((
                  CHARACTERS.delta.clips[
                    key.slice(5) as keyof typeof CHARACTERS.delta.clips
                  ][t] as { events?: { op: string; index?: number }[] }
                ).events ?? [])
              : script(key as ObjectKey, 'delta').events.filter(
                  (e) => e.op === 'sound' && e.t === t,
                )
        ).flatMap((e) =>
          e.op === 'sound' ? [(e as { index: number }).index] : [],
        );
        const at = `${cue.clip ?? `silence of ${cue.replace}`} at ${key} ${t}`;
        if (cue.clip)
          expect(there, at).toContain(number(cue.clip.replace('.wav', '')));
        if (cue.replace !== undefined)
          expect(there, at).not.toContain(cue.replace);
      }
  });

  it('numbers the memory’s learned, caught, cut and burn sounds as his clips', () => {
    const memory = memoryOf('delta')!;
    expect(names.get(memory.chime)).toBe('shard-learned');
    expect(names.get(memory.clang)).toBe('catch-clang');
    expect(names.get(memory.cut)).toBe('shot-cut');
    expect(names.get(memory.burn)).toBe('shards-burn');
    // The burn is the memory's, no script's: no cue plays it.
    expect(spec.cues.map((cue) => cue.clip)).not.toContain('shards-burn.wav');
  });

  it.each([
    ['THRUST', { mine: presses([2], G) }, [['178', 10, 'lance-thrust']]],
    [
      'the punch chain: THRUST, OTHER TIP and OVERHEAD SLAM',
      { mine: presses([0, 14, 50], G) },
      [
        ['178', 10, 'lance-thrust'],
        ['180', 10, 'lance-thrust'],
        ['181', 16, 'lance-slam'],
      ],
    ],
    [
      'the kick chain: LOW CUT splits the lance, SMALL JOIN joins it',
      { mine: presses([0, 10, 40], { kick: true }) },
      [
        ['186', 4, 'lance-split'],
        ['189', 6, 'join'],
      ],
    ],
    [
      'BUTT-END JAB',
      { mine: (t: number) => ({ crouch: t < 3, punch: t === 2 }) },
      [['185', 8, 'lance-thrust']],
    ],
    ['DOWNWARD THRUST', { key: 182 }, [['182', 9, 'lance-thrust']]],
    [
      'LUNGE, SPLIT and JOIN',
      { key: 17010, mine: presses([14, 50], G) },
      [
        ['17010', 10, 'lance-thrust'],
        ['17012', 8, 'lance-split'],
        ['17014', 16, 'join'],
      ],
    ],
    [
      'PASS, BACK and ROUND',
      { key: 17020, mine: presses([14, 50], G) },
      [
        ['17020', 8, 'lance-thrust'],
        ['17022', 10, 'lance-thrust'],
        ['17024', 14, 'lance-slam'],
      ],
    ],
    ['RIPOSTE', { key: 17060 }, [['17060', 16, 'lance-thrust']]],
  ] as [string, Parameters<typeof heard>[1], Heard[]][])(
    'sounds like a lance on %s',
    (_, options, expected) => {
      expect(heard(130, options)).toEqual(expected);
    },
  );

  it('whooshes through each pass of CRASH INTRUDE, with the lane warning as its line appears', () => {
    // F, then an H in each window (the leap's from tick 91 on, the next pass's
    // from 67): the three passes, each line up 51 ticks before its pass.
    const crash = heard(330, {
      key: 17030,
      mine: presses([100, 175], { kick: true }),
    });
    expect(crash).toEqual([
      ['17030', 24, 'lane-warning'],
      ['17030', 75, 'fly-by'],
      ['17031', 0, 'lane-warning'],
      ['17031', 51, 'fly-by'],
      ['17032', 0, 'lane-warning'],
      ['17032', 51, 'fly-by'],
      ['17032', 65, 'lance-slam'],
    ]);
    // Each warning plays as the lane object is made (the tick the move spawns
    // it) and the line is up until the pass: 51 ticks, half a second.
    for (const [key, t] of [
      ['17030', 24],
      ['17031', 0],
      ['17032', 0],
    ] as const) {
      const events = script(key as unknown as ObjectKey, 'delta').events;
      expect(
        events.some(
          (e) =>
            (e.op === 'spawn' || e.op === 'mark') &&
            e.t === t &&
            [17050, 17052].includes(e.action as number),
        ),
        `${key} ${t}`,
      ).toBe(true);
    }
  });

  it('spins the lance every 0.6 s while LANCE WALL is held, standing or walking', () => {
    // E from tick 2, forward from 100 to 199: the stance's first turn, the
    // walk's (a new script starts its own), the stance's again.
    const wall = heard(330, {
      mine: (t) => ({ ex: t >= 2, right: t >= 100 && t < 200 }),
    });
    expect(wall).toEqual([
      ['17041', 4, 'lance-spin'],
      ['17041', 64, 'lance-spin'],
      ['17042', 4, 'lance-spin'],
      ['17042', 64, 'lance-spin'],
      ['17041', 4, 'lance-spin'],
      ['17041', 64, 'lance-spin'],
      ['17041', 124, 'lance-spin'],
    ]);
    // The clip is one 0.6 s turn: the loop of each script is as long.
    expect(ticksOf('lance-spin')).toBe(60);
    for (const key of ['17041', '17042']) {
      const wall = script(key as unknown as ObjectKey, 'delta');
      const start = wall.frames[wall.loop].t;
      const duration = wall.frames.reduce((sum, f) => sum + f.duration, 0);
      expect(duration - start, key).toBe(60);
    }
  });

  // The shards burning crackle (the memory's `burn`, which the rule plays, not
  // a script's cue) once, as the shards he holds start to burn: never with none.
  it('fires VOLTEKKA on the command tick and burns any held shards', () => {
    const press = { mine: (t: number) => ({ command: t === 2 ? 1 : 0 }) };
    // With no shard nothing burns, so nothing crackles.
    expect(heard(160, press)).toEqual([['17110', 0, 'voltekka-beam']]);
    expect(heard(160, { ...press, setup: learn(3) })).toEqual([
      ['17110', 0, 'shards-burn'],
      ['17110', 0, 'voltekka-beam'],
    ]);
  });

  it('burns the shards of FLASHBACK when its cuts are over, whether he cut three times or once, and none he does not hold', () => {
    expect(heard(180, { key: 17120, setup: learn(3) })).toEqual([
      ['17120', 94, 'lance-thrust'],
      ['17120', 110, 'lance-thrust'],
      ['17120', 126, 'lance-thrust'],
      ['17120', 138, 'shards-burn'],
    ]);
    // One shard, one cut, and the move ends in 17121, which burns.
    expect(heard(180, { key: 17120, setup: learn(1) })).toEqual([
      ['17120', 94, 'lance-thrust'],
      ['17121', 0, 'shards-burn'],
    ]);
    // None: one cut, and nothing burns.
    expect(heard(180, { key: 17120 })).toEqual([['17120', 94, 'lance-thrust']]);
  });

  it('burns the shards of a FLASHBACK that a hit cuts short in its wind-up, once, as he leaves the move', () => {
    // RYUKO's punch lands in the 0.4 s between the flash and the first cut, on
    // the tick the burn it owed is paid: the shards burn though no script tick
    // comes.
    for (const strike of [53, 70]) {
      const hit = heard(180, {
        key: 17120,
        gap: 100,
        setup: learn(3),
        theirs: presses([strike], G),
      });
      expect(hit.map(([, , clip]) => clip)).toEqual(['shards-burn']);
      expect(hit[0][0]).toBe('hit');
    }
  });

  it('sweeps PAYBACK across the screen with the fly-by, and burns the shards a FULL RECALL kept when it is over', () => {
    expect(heard(150, { key: 17140 })).toEqual([['17140', 40, 'fly-by']]);
    // FULL RECALL, then its command again fires PAYBACK, whose end burns what
    // he held: once, as he is idle. With no shard there is none.
    const press = { mine: presses([2, 70], { command: 3 }) };
    const payback = heard(300, { ...press, setup: learn(3) });
    expect(payback).toEqual([
      ['17140', 40, 'fly-by'],
      ['idle', 1, 'shards-burn'],
    ]);
    expect(heard(300, press)).toEqual([['17140', 40, 'fly-by']]);
  });

  it('burns the shards he holds as ECHO and BLASTER VOLTEKKA begin, and fires BLASTER VOLTEKKA’s rays with its own roar', () => {
    expect(heard(10, { key: 17170 })).toEqual([]);
    expect(heard(10, { key: 17170, setup: learn(3) })).toEqual([
      ['17170', 0, 'shards-burn'],
    ]);
    // BLASTER only: the command is refused outside it.
    const blaster = (setup: (d: ReturnType<typeof duel>) => void) =>
      heard(310, {
        mine: (t) => ({ command: t === 2 ? 4 : 0 }),
        setup: (d) => {
          phaseBegin(d.f, false, null);
          setup(d);
        },
      });
    expect(ticksOf('voltekka-charge')).toBe(100);
    expect(blaster(() => {})).toEqual([
      ['17160', 70, 'voltekka-charge'],
      ['17160', 170, 'blaster-voltekka'],
    ]);
    expect(blaster(learn(2))).toEqual([
      ['17160', 0, 'shards-burn'],
      ['17160', 70, 'voltekka-charge'],
      ['17160', 170, 'blaster-voltekka'],
    ]);
  });

  it('rings the crack’s tone for its 0.8 s, as the ring closes, then bursts', () => {
    // A hit that takes him from 175 to the 165 of his 550 cracks him.
    const crack = heard(400, {
      gap: 100,
      theirs: presses([5], G),
      setup: ({ f }) => {
        f.hp = 175;
      },
    });
    // The blow that cracked him was met clean and noted: its shard burns as
    // the crystal bursts (BLASTER begins with a burn).
    expect(crack).toEqual([
      ['17150', 20, 'crack-tone'],
      ['17150', 100, 'shards-burn'],
      ['17150', 100, 'burst'],
    ]);
    // The ring (17151) closes in the tone's length: it is made as the tone
    // begins and is gone as the burst comes.
    const events = script(17150 as unknown as ObjectKey, 'delta').events;
    const made = events.find((e) => e.op === 'spawn' && e.action === 17151)!.t;
    const ring = script(17151 as unknown as ObjectKey, 'delta');
    const closes = ring.frames.reduce((sum, f) => sum + f.duration, 0);
    expect(made).toBe(20);
    expect(events.find((e) => e.op === 'phase')!.t).toBe(made + closes);
    expect(ticksOf('crack-tone')).toBe(closes);
  });

  // The memory's catch sounds (rules/memory.ts): met by RYUKO's punch or axe
  // or DELTA's own LUNGE, `gap` web px away, three times in a row. What he
  // hears (the memory's own sounds and his riposte's) each time.
  function meetings(theirs: Input, gap: number, opponent: Who = 'ryuko') {
    const match = new Match('practice', false, 3, ['delta', opponent]);
    while (match.roundTicks <= match.fightTick) match.step({}, {});
    const [f, o] = match.fighters;
    const settle = () => {
      for (let t = 0; t < 600; t++) {
        if (
          f.action === 'idle' &&
          o.action === 'idle' &&
          !f.pending &&
          !o.pending &&
          !(f.reaction & 8) &&
          !(o.reaction & 8) &&
          f.hitStop === 0 &&
          o.hitStop === 0 &&
          match.effects.every((e) => e.owner !== 1)
        )
          return;
        match.step({}, {});
      }
    };
    return [0, 1, 2].map(() => {
      settle();
      f.hp = lifeOf('delta');
      o.stock = o.maxStock;
      o.clock = null;
      o.x = f.x + gap;
      const heard: Heard[] = [];
      for (let t = 0; t < 200; t++) {
        match.step({}, t === 0 ? theirs : {});
        for (const { owner, index } of match.sounds)
          if (owner === 0 && names.has(index))
            heard.push([String(playing(f)), f.age, names.get(index)!]);
      }
      return heard;
    });
  }
  const names3 = (heard: Heard[]) => heard.map(([, , clip]) => clip);

  // His voice (HPA-1011, the voice clips of art/delta/sound/README.md), which
  // is none of RYUKO's: the shouts of the blows he keeps, a call for each of his
  // own moves that has one, and his reactions.
  it.each([
    [
      'the punch chain: light, medium and heavy, one for each blow',
      { mine: presses([2, 14, 50], G) },
      [
        ['178', 10, 'voice-light'],
        ['180', 10, 'voice-medium'],
        ['181', 8, 'voice-heavy'],
      ],
    ],
    [
      'the kick chain: light, medium and heavy',
      { mine: presses([0, 10, 40], { kick: true }) },
      [
        ['186', 4, 'voice-light'],
        ['188', 5, 'voice-medium'],
        ['189', 6, 'voice-heavy'],
      ],
    ],
    [
      'Hit Up',
      { mine: presses([2], { hitUp: true }) },
      [['200', 6, 'voice-heavy']],
    ],
    [
      'PRY’s lever',
      { mine: presses([2], { throw: true }), gap: 70 },
      [['197', 0, 'voice-heavy']],
    ],
    [
      'RIPOSTE’s call, as it begins',
      { key: 17060 },
      [['17060', 0, 'voice-riposte']],
    ],
    [
      'VOLTEKKA’s call on release',
      { key: 17110 },
      [['17110', 0, 'voice-voltekka']],
    ],
    [
      'FLASHBACK, once for its three cuts',
      { key: 17120, setup: learn(3) },
      [['17120', 0, 'voice-flashback']],
    ],
    [
      'FLASHBACK with one shard, which ends in 17121',
      { key: 17120, setup: learn(1) },
      [['17120', 0, 'voice-flashback']],
    ],
    [
      'FULL RECALL, in the sound where RYUKO’s super shout was',
      { key: 17130 },
      [['17130', 10, 'voice-full-recall']],
    ],
    ['PAYBACK', { key: 17140 }, [['17140', 0, 'voice-payback']]],
    ['ECHO', { key: 17170 }, [['17170', 0, 'voice-echo']]],
  ] as [string, Options, Heard[]][])('calls %s', (_, options, expected) => {
    expect(said(330, options)).toEqual(expected);
  });

  it('calls PAYBACK as FULL RECALL ends, or as its command is entered again', () => {
    // The 5 s of FULL RECALL, then PAYBACK.
    expect(said(700, { mine: presses([2], { command: 3 }) })).toEqual([
      ['17130', 10, 'voice-full-recall'],
      ['17140', 0, 'voice-payback'],
    ]);
    // Entered again at tick 70, 0.6 s into the call.
    expect(said(300, { mine: presses([2, 70], { command: 3 }) })).toEqual([
      ['17130', 10, 'voice-full-recall'],
      ['17140', 0, 'voice-payback'],
    ]);
  });

  it('calls BLASTER VOLTEKKA as he starts to rise, so that its second word comes with the beams', () => {
    const call = said(300, {
      mine: (t) => ({ command: t === 2 ? 4 : 0 }),
      setup: ({ f }) => phaseBegin(f, false, null),
    });
    expect(call).toEqual([['17160', 50, 'voice-blaster-voltekka']]);
    // The rise starts as the super flash ends (50) and the beams fire at 170.
    // The clip is 2.7 s: its first word is over by tick 143 and its second
    // begins at about 197 (peak at 257).
    expect(ticksOf('voice-blaster-voltekka')).toBe(270);
  });

  it('screams as the ring of the crack closes, for as long as it does', () => {
    const crack = said(400, {
      gap: 100,
      theirs: presses([5], G),
      setup: ({ f }) => {
        f.hp = 175;
      },
    });
    expect(crack).toEqual([
      ['hit', 0, 'voice-flinch'],
      ['17150', 20, 'voice-crack'],
    ]);
    expect(ticksOf('voice-crack')).toBe(80);
  });

  it('says his win line as the win pose is shown, and the round’s KO and hits in the voice of the clips', () => {
    // RYUKO has 1 life and he punches: the one line is the win's (RYUKO's own
    // KO cry is hers, from the second fighter).
    const win = said(600, {
      mine: presses([2], G),
      setup: ({ other }) => {
        other.hp = 1;
      },
    });
    expect(win.map(([, , clip]) => clip)).toEqual(['voice-light', 'voice-win']);
    expect(win.at(-1)).toEqual(['win', 125, 'voice-win']);
    // He is knocked out: the KO cry of the clip, once.
    const ko = said(500, {
      gap: 100,
      theirs: presses([5], G),
      setup: ({ f }) => {
        f.hp = 1;
      },
    });
    expect(ko).toEqual([['down', 0, 'voice-ko']]);
    // Separate the flinches from the chain’s final knockdown.
    const hits = said(200, {
      gap: 100,
      theirs: presses([5, 25, 60], G),
    });
    expect(hits).toEqual([
      ['hit', 0, 'voice-flinch'],
      ['hit', 0, 'voice-flinch'],
      ['launchDown', 0, 'voice-knockdown'],
    ]);
    // RYUKO's Hit Up launches him and her crouching kick sweeps him: one grunt
    // as each knock begins (the thud, 28, is the knockdown's and no voice), as
    // SHUWA's knockdown cry is on the same two reactions.
    expect(
      said(200, { gap: 100, theirs: presses([5], { hitUp: true }) }),
    ).toEqual([['launchUp', 0, 'voice-knockdown']]);
    expect(
      said(200, {
        gap: 100,
        theirs: (t) => ({ crouch: t < 9, kick: t === 8 }),
      }),
    ).toEqual([['sweep', 0, 'voice-knockdown']]);
    expect(said(60, { gap: 100, theirs: presses([5], G) })).toEqual([
      ['hit', 0, 'voice-flinch'],
    ]);
    expect(
      said(60, {
        mine: presses([2], { command: 1 }),
        setup: ({ f }) => {
          f.stock = 0;
        },
      }).map(([script, , clip]) => [script, clip]),
    ).toEqual([
      ['251', 'voice-flinch'],
      ['251', 'voice-flinch'],
    ]);
  });

  it('repeats the lance’s sounds with an afterimage of ECHO, and never his voice, which would cut off the call', () => {
    // The punch chain, then ECHO as the slam lands: his voice is his own three
    // shouts and the call, and the afterimage swings lance clips only.
    const mine = (t: number) => ({
      ...presses([2, 14, 50], G)(t),
      ...(t === 75 ? { command: 5 } : {}),
    });
    expect(said(330, { mine })).toEqual([
      ['178', 10, 'voice-light'],
      ['180', 10, 'voice-medium'],
      ['181', 8, 'voice-heavy'],
      ['17170', 0, 'voice-echo'],
    ]);
    const effects = heard(330, { mine }).map(([, , clip]) => clip);
    expect(effects.filter((clip) => clip === 'lance-thrust')).toHaveLength(4);
    expect(effects.filter((clip) => clip === 'lance-slam')).toHaveLength(2);
  });

  it('plays none of RYUKO’s voice, in any move, reaction, round end or entrance he can reach', () => {
    const everything: [number, Options][] = [
      [200, { mine: presses([2, 14, 50], G) }],
      [200, { mine: presses([2, 12, 40], { kick: true }) }],
      [100, { mine: (t) => ({ crouch: t < 3, punch: t === 2 }) }],
      [100, { mine: (t) => ({ crouch: t < 3, kick: t === 2 }) }],
      [150, { mine: (t) => ({ jump: t < 3, punch: t === 40 }) }],
      [150, { mine: (t) => ({ jump: t < 3, kick: t === 40 }) }],
      [120, { mine: presses([2], { hitUp: true }) }],
      [150, { mine: presses([2], { throw: true }), gap: 70 }],
      ...[
        17010, 17020, 17030, 17040, 17060, 17110, 17120, 17130, 17140, 17150,
        17160, 17170,
      ].map((key) => [330, { key, setup: learn(3) }] as [number, Options]),
      // Hit, launched, thrown, swept, knocked out, refused and winning.
      [200, { gap: 100, theirs: presses([5, 25, 60], G) }],
      [200, { gap: 100, theirs: presses([5], { hitUp: true }) }],
      [200, { gap: 100, theirs: (t) => ({ crouch: t < 9, kick: t === 8 }) }],
      [200, { gap: 70, theirs: presses([5], { throw: true }) }],
      [
        500,
        {
          gap: 100,
          theirs: presses([5], G),
          setup: ({ f }) => {
            f.hp = 1;
          },
        },
      ],
      [
        600,
        {
          mine: presses([2], G),
          setup: ({ other }) => {
            other.hp = 1;
          },
        },
      ],
      [
        60,
        {
          mine: presses([2], { command: 1 }),
          setup: ({ f }) => {
            f.stock = 0;
          },
        },
      ],
    ];
    const seen = new Set<number>();
    for (const [ticks, options] of everything)
      for (const [, , index] of played(ticks, options)) seen.add(index);
    // His entrance uses his own line before RYUKO’s old call (45).
    const intro = new Match('cpu', true, 0, ['delta', 'ryuko'], 'court', false);
    for (let t = 0; t < intro.fightTick; t++) {
      intro.step({}, {});
      for (const { owner, index } of intro.sounds)
        if (owner === 0) seen.add(index);
    }
    expect(seen).toContain(number('voice-join'));
    // RYUKO's voice he plays is one of his clips (`sounds`), where RYUKO's
    // number plays what the spec maps it to: the rest play nowhere.
    const voice = RYUKO_VOICE.filter((n) => seen.has(n));
    for (const n of voice) expect(names.get(n), `sound ${n}`).toBeDefined();
    expect(voice.map((n) => names.get(n)).every((clip) => isVoice(clip!))).toBe(
      true,
    );
    expect(voice.sort((a, b) => a - b)).toEqual(
      Object.keys(spec.sounds)
        .map(Number)
        .sort((a, b) => a - b),
    );
    expect(RYUKO_VOICE.filter((n) => seen.has(n) && !names.has(n))).toEqual([]);
  });

  it('chimes as a move is learned, and clangs as the third meeting is caught, before his riposte’s thrust', () => {
    const [first, second, third] = meetings(G, 100);
    expect(names3(first)).toEqual(['voice-flinch']);
    expect(names3(second)).toEqual(['shard-learned', 'voice-flinch']);
    // The clang as the blow lands, then his call as RIPOSTE begins and its
    // thrust at its tick 16.
    expect(names3(third)).toEqual([
      'catch-clang',
      'voice-riposte',
      'lance-thrust',
    ]);
    expect(third.slice(1)).toEqual([
      ['17060', 0, 'voice-riposte'],
      ['17060', 16, 'lance-thrust'],
    ]);
  });

  it('cuts a learned shot with the slice, and turns a strike aside with the clang', () => {
    const [, second, third] = meetings({ axe: true }, 300);
    expect(names3(second)).toEqual(['shard-learned', 'voice-hit']);
    expect(names3(third)).toEqual(['shot-cut']);
    // DELTA's LUNGE from beyond the lance's reach: the clang, no riposte.
    const [, , aside] = meetings({ command: 6 }, 330, 'delta');
    expect(names3(aside)).toEqual(['catch-clang']);
  });
});
