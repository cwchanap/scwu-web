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

// DELTA's own sounds (HPA-1011, wiring the sound ticket HPA-1007's 16 clips,
// art/delta/sound/README.md): spec.json's `cues` put a clip on one tick of one
// script, in place of the RYUKO sound it had or on top of it, `memory` names
// the clips of the learned, caught, cut and burn sounds, and `volumes` lowers
// the lance's, as loud as the swishes they replace. He maps no donor sound
// outright (`sounds`): RYUKO's 37 to 39 are the swishes of moves he keeps too.
// The numbers are worked out from the spec as export_authored numbers them,
// never read from the export, so CI's test job (no exported files) runs
// everything but the pack's bytes.
interface Cue {
  clip: string;
  at: Record<string, number>;
  replace?: number;
}
const spec = JSON.parse(
  readFileSync(
    new URL('../../art/delta/game/spec.json', import.meta.url),
    'utf8',
  ),
) as {
  sounds?: Record<string, string>;
  cues: Cue[];
  memory: { chime: string; clang: string; cut: string; burn: string };
  volumes: Record<string, number>;
};
const SOUNDS = new URL('../../art/delta/game/sound/', import.meta.url);
const files = readdirSync(SOUNDS).filter((file) => file.endsWith('.wav'));

// His own sound numbers (OWN_SOUNDS, 20000 on): the cues' clips in the order
// the exporter meets them, then the memory's four.
const OWN_SOUNDS = 20000;
const numbered = [
  ...new Set([
    ...spec.cues.map((cue) => cue.clip),
    spec.memory.chime,
    spec.memory.clang,
    spec.memory.cut,
    spec.memory.burn,
  ]),
];
const names = new Map(
  numbered.map((clip, n) => [OWN_SOUNDS + n, clip.replace('.wav', '')]),
);
const number = (clip: string) =>
  [...names].find(([, name]) => name === clip)![0];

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
// Only his own clips (RYUKO's sounds he keeps are numbers below 20000), as
// `key` is entered (when it is), with `mine(t)` pressed on tick t, RYUKO
// pressing `theirs(t)`: the clips of tick 0 of an entered script come first.
function heard(
  ticks: number,
  {
    mine = () => ({}),
    theirs = () => ({}),
    key,
    gap,
    setup,
  }: {
    mine?: (t: number) => Input;
    theirs?: (t: number) => Input;
    key?: number;
    gap?: number;
    setup?: (d: ReturnType<typeof duel>) => void;
  } = {},
) {
  const d = duel(gap);
  const { match, f } = d;
  setup?.(d);
  const out: Heard[] = [];
  const take = () => {
    for (const { owner, index } of match.sounds)
      if (owner === 0 && names.has(index))
        out.push([String(playing(f)), f.age, names.get(index)!]);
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

  it('has every one of his 16 clips behind a sound of his own, published as his', () => {
    expect(spec.sounds).toBeUndefined();
    expect([...names.values()].sort()).toEqual(
      files.map((file) => file.replace('.wav', '')).sort(),
    );
    expect(names.size).toBe(16);
    const published = new Map(
      CHARACTERS.delta.sounds.map((s) => [s.index, s.filename]),
    );
    for (const index of names.keys())
      expect(published.get(index), `${index}`).toBe(
        `sounds/delta-${index}.wav`,
      );
    // He has no voice clip: the mixer treats none of his sounds as a line.
    expect(CHARACTERS.delta.voiceSounds ?? {}).toEqual({});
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

  it('plays his own clip on each cue of the spec, at its tick, and not the sound it replaces', () => {
    for (const cue of spec.cues)
      for (const [key, t] of Object.entries(cue.at)) {
        const there = script(key as ObjectKey, 'delta').events.flatMap((e) =>
          e.op === 'sound' && e.t === t ? [e.index] : [],
        );
        expect(there, `${cue.clip} at ${key} ${t}`).toContain(
          number(cue.clip.replace('.wav', '')),
        );
        if (cue.replace !== undefined)
          expect(there, `${cue.clip} at ${key} ${t}`).not.toContain(
            cue.replace,
          );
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
  it('charges VOLTEKKA for exactly its 1.0 s, burning the shards he holds as the plates open, then fires the beam', () => {
    const press = { mine: (t: number) => ({ command: t === 2 ? 1 : 0 }) };
    // With no shard nothing burns, so nothing crackles.
    expect(heard(110, press)).toEqual([
      ['17110', 0, 'voltekka-charge'],
      ['17110', 100, 'voltekka-beam'],
    ]);
    expect(heard(110, { ...press, setup: learn(3) })).toEqual([
      ['17110', 0, 'shards-burn'],
      ['17110', 0, 'voltekka-charge'],
      ['17110', 100, 'voltekka-beam'],
    ]);
    // The rising tone runs from the first tick of the plates to the beam.
    expect(ticksOf('voltekka-charge')).toBe(100);
  });

  it('burns the shards of FLASHBACK when its cuts are over, whether he cut three times or once, and none he does not hold', () => {
    expect(heard(130, { key: 17120, setup: learn(3) })).toEqual([
      ['17120', 44, 'lance-thrust'],
      ['17120', 60, 'lance-thrust'],
      ['17120', 76, 'lance-thrust'],
      ['17120', 88, 'shards-burn'],
    ]);
    // One shard, one cut, and the move ends in 17121, which burns.
    expect(heard(130, { key: 17120, setup: learn(1) })).toEqual([
      ['17120', 44, 'lance-thrust'],
      ['17121', 0, 'shards-burn'],
    ]);
    // None: one cut, and nothing burns.
    expect(heard(130, { key: 17120 })).toEqual([['17120', 44, 'lance-thrust']]);
  });

  it('burns the shards of a FLASHBACK that a hit cuts short in its wind-up, once, as he leaves the move', () => {
    // RYUKO's punch lands in the 0.4 s before the first cut, on the tick the
    // burn it owed is paid: the shards burn though no script tick comes.
    for (const strike of [3, 20]) {
      const hit = heard(130, {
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
      heard(260, {
        mine: (t) => ({ command: t === 2 ? 4 : 0 }),
        setup: (d) => {
          phaseBegin(d.f, false, null);
          setup(d);
        },
      });
    expect(blaster(() => {})).toEqual([['17160', 120, 'blaster-voltekka']]);
    expect(blaster(learn(2))).toEqual([
      ['17160', 0, 'shards-burn'],
      ['17160', 120, 'blaster-voltekka'],
    ]);
  });

  it('rings the crack’s tone for its 0.8 s, as the ring closes, then bursts', () => {
    // A hit that takes him from 160 to the 150 of his 500 cracks him.
    const crack = heard(400, {
      gap: 100,
      theirs: presses([5], G),
      setup: ({ f }) => {
        f.hp = 160;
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

  it('chimes as a move is learned, and clangs as the third meeting is caught, before his riposte’s thrust', () => {
    const [first, second, third] = meetings(G, 100);
    expect(first).toEqual([]);
    expect(names3(second)).toEqual(['shard-learned']);
    // The clang as the blow lands, then the thrust of RIPOSTE at its tick 16.
    expect(names3(third)).toEqual(['catch-clang', 'lance-thrust']);
    expect(third.at(-1)).toEqual(['17060', 16, 'lance-thrust']);
  });

  it('cuts a learned shot with the slice, and turns a strike aside with the clang', () => {
    const [, second, third] = meetings({ axe: true }, 300);
    expect(names3(second)).toEqual(['shard-learned']);
    expect(names3(third)).toEqual(['shot-cut']);
    // DELTA's LUNGE from beyond the lance's reach: the clang, no riposte.
    const [, , aside] = meetings({ command: 6 }, 330, 'delta');
    expect(names3(aside)).toEqual(['catch-clang']);
  });
});
