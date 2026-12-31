import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { AUTHORED_SETTINGS, authoredOf, numberAuthored } from './authored';
import {
  AUTHORED,
  CHARACTERS,
  isGeneratedStub,
  OMITTED_AUTHORED,
  ORIGINALS,
  partitionAvailableAuthored,
} from './characters';
import { buttonsOf, CONTROLS } from './commands';
import light from './generated/authored.json';
import { animationDuration, animationFrame, script } from './animations';
import type { Who } from './characters';
import { cellOf } from './grid';
import { Match } from './match';
import { BOSSES, ROSTER } from './select';
import { pose, RYUKO, strike } from './testing';
import { scenarioOf } from './story';

// Every authored fighter's folder: art/<key>/game/spec.json (art/README.md),
// skipping dot-folders as the exporter's fighters() and the fingerprint do.
const specs = Object.fromEntries(
  readdirSync('art')
    .filter(
      (key) => !key.startsWith('.') && existsSync(`art/${key}/game/spec.json`),
    )
    .map((key) => [
      key,
      JSON.parse(readFileSync(`art/${key}/game/spec.json`, 'utf8')) as {
        name: string;
        seat: number;
        player: number;
        donor: string;
        story?: unknown;
        game: Record<string, unknown>;
      },
    ]),
);

// The exporter (authored.py game_settings, whose test is in exporter.test.ts)
// checks each setting and names the one a spec lacks; these tests check what
// only the game knows, that the roster, the folders and the export agree.
describe('authored fighters', () => {
  it('has a roster line for each folder with a spec, and a folder for each line', () => {
    expect(Object.keys(specs).sort()).toEqual(Object.keys(AUTHORED).sort());
    expect(Object.keys(CHARACTERS)).toEqual([
      ...Object.keys(ORIGINALS),
      ...Object.keys(AUTHORED),
    ]);
  });

  it('exports the settings of each roster line, and no other', () => {
    expect(Object.keys(light).sort()).toEqual(Object.keys(AUTHORED).sort());
  });

  it("reads each spec's settings from the export it made", () => {
    for (const key of Object.keys(specs)) {
      const { name, seat, player, donor, game } = specs[key];
      expect(authoredOf(key), key).toMatchObject({
        name,
        seat,
        player,
        donor,
        ...game,
      });
    }
    expect(authoredOf('ryuko')).toBeUndefined();
  });

  it.each([
    ['delta', 1],
    ['fivetimes', 12],
    ['saiba', 16],
    ['shuwa', 19],
    ['toppa', 19],
  ] as const)(
    'keeps the authored share of a crouching punch at desperation: %s loses %i',
    (who, loss) => {
      const match = new Match('practice', false, 0, ['ryuko', who]);
      const [striker, victim] = match.fighters;
      victim.x = striker.x + 200;
      pose(match, victim, 'idle', 12);
      victim.hp = match.lifeLineMark(victim);
      strike(match, striker, RYUKO.crouchPunch);
      match.step();
      match.step();
      expect(match.lifeLineMark(victim) - victim.hp).toBe(loss);
    },
  );

  it('names real controls in its keys and labels, and takes its donor from the originals', () => {
    // The controls a command entry or a button enters.
    const controls = new Set<string>([
      ...Object.values(CONTROLS).map(([control]) => control),
      ...Object.keys(buttonsOf('ryuko')),
    ]);
    for (const [key, settings] of Object.entries(AUTHORED_SETTINGS)) {
      expect(Object.keys(ORIGINALS), key).toContain(settings.donor);
      for (const control of [
        ...settings.keys.map(([control]) => control),
        ...Object.keys(settings.labels),
      ])
        expect(controls.has(control), `${key} ${control}`).toBe(true);
    }
  });

  it('numbers each fighter past the originals and stands it in its own cell', () => {
    const settings = Object.entries(AUTHORED_SETTINGS);
    expect(new Set(settings.map(([, s]) => s.player)).size).toBe(
      settings.length,
    );
    for (const [key, { seat, player }] of settings) {
      expect(player, key).toBeGreaterThanOrEqual(50);
      expect(ROSTER[player], key).toBe(key);
      expect(cellOf(key as Who), key).toBe(seat);
      expect(numberAuthored(Array(50).fill(null))[player], key).toBe(key);
    }
  });

  it('reads nothing but its own export at runtime, so the Menu and the guide take no fighter data', () => {
    const source = readFileSync(
      new URL('./authored.ts', import.meta.url),
      'utf8',
    );
    const imports = [
      ...source.matchAll(/^import (?!type )[^;]*from '([^']+)'/gm),
    ];
    expect(imports.map((found) => found[1])).toEqual([
      './generated/authored.json',
    ]);
  });
});

// HPA-1011: DELTA's select cell, read from his spec and no list of the code's:
// the last GATE LOCK cell, open in VS single (a 1P or 2P pick, practice and the
// Menu's fighter lists with it) and, authored (owner, 25 Dec 2026), to story
// and B.R. as a boss, shut to TEAM VS, with TRAINING still on cell 47, and his
// home stage.
describe('DELTA’s seat', () => {
  it('is cell 44, VS single and story, on Space Night, with his own name lettering', () => {
    expect(authoredOf('delta')).toMatchObject({
      name: 'DELTA',
      seat: 44,
      player: 52,
      modes: ['single', 'story'],
      stage: 'spacenight',
    });
    expect(authoredOf('delta')!.nameImage).toBeGreaterThan(0);
    expect(ROSTER[52]).toBe('delta');
    expect(cellOf('delta')).toBe(44);
    expect(ROSTER[47]).toBe('training');
  });
});

// HPA-1053: SAIBA's select cell, read from her spec.
describe('SAIBA’s seat', () => {
  it('is cell 33, VS single and story, on the Greek temple, with her own name lettering', () => {
    expect(authoredOf('saiba')).toMatchObject({
      name: 'SAIBA',
      seat: 33,
      player: 54,
      modes: ['single', 'story'],
      stage: 'greek',
    });
    expect(authoredOf('saiba')!.nameImage).toBeGreaterThan(0);
    expect(cellOf('saiba')).toBe(33);
  });
});

// Authored (owner, 25 Dec 2026): a seat that opens in story has a story to
// play, exported or, for a boss, built by the game (story.ts).
describe('authored stories', () => {
  it('has a scenario for every authored fighter whose seat opens in story', () => {
    const open = Object.keys(AUTHORED).filter((who) =>
      authoredOf(who as Who)!.modes.includes('story'),
    ) as Who[];
    expect(open).toContain('delta');
    for (const who of open)
      expect(scenarioOf(who).length, who).toBeGreaterThan(0);
  });

  // A spec's `"story": "boss"` opens his seat to story; BOSSES (select.ts) is
  // what gives him the bosses' mode select and B.R. routes.
  it('has every boss of the specs among the bosses, and no other authored fighter', () => {
    const bosses = Object.keys(specs).filter(
      (who) => specs[who].story === 'boss',
    );
    expect(bosses).toContain('delta');
    expect(BOSSES.filter((who) => who in AUTHORED).sort()).toEqual(
      bosses.sort(),
    );
  });
});

// HPA-1075: preview builds stub a missing new authored fighter export as {}
// and the roster leaves it out.
describe('generated stubs', () => {
  it('treats nullish, non-object and keyless values as {} stubs', () => {
    expect(isGeneratedStub(undefined)).toBe(true);
    expect(isGeneratedStub(null)).toBe(true);
    expect(isGeneratedStub('{}')).toBe(true);
    expect(isGeneratedStub(0)).toBe(true);
    expect(isGeneratedStub([])).toBe(true);
    expect(isGeneratedStub([1])).toBe(true);
    expect(isGeneratedStub({})).toBe(true);
    expect(isGeneratedStub({ life: 500 })).toBe(false);
  });

  it('loads the command scanner when a preview omits 5-TIMES', async () => {
    // Re-evaluate only commands.ts, leaving the shared roster intact.
    vi.doMock('./characters', () => ({ CHARACTERS: ORIGINALS }));
    try {
      const url = './commands.ts?preview';
      const { entriesOf } = await import(/* @vite-ignore */ url);
      expect(entriesOf('ryuko')).toBe(ORIGINALS.ryuko.commands.entries);
    } finally {
      vi.doUnmock('./characters');
    }
  });

  it('keeps real exports and records {} stubs as omitted', () => {
    const real = { life: 500 };
    const { available, omitted } = partitionAvailableAuthored({
      shuwa: real,
      toppa: {},
      delta: {},
    });
    expect(available).toEqual({ shuwa: real });
    expect(available.shuwa).toBe(real);
    expect(Object.keys(available)).toEqual(['shuwa']);
    expect([...omitted]).toEqual(['toppa', 'delta']);
    // No stubs in the local export: nothing omitted.
    expect(OMITTED_AUTHORED.size).toBe(0);
  });
});

describe.each(['shuwa', 'toppa'] as const)('%s in battle', (who) => {
  const shuwa = who === 'shuwa';
  it('enters with a lantern lift or hard-hat tip, in both opening scripts', () => {
    for (const intro of [32, 33]) {
      const { frames, events } = script(intro, who);
      const images = [...new Set(frames.map((f) => f.image))];
      expect(images).toEqual(
        expect.arrayContaining(shuwa ? [356, 358, 359] : [290, 291, 292]),
      );
      if (!shuwa)
        expect(events).not.toContainEqual(
          expect.objectContaining({ op: 'spawn', action: 36 }),
        );
    }
  });
  it('braces on contact, settles, and keeps the guard window and body boxes', () => {
    for (const [name, image, settle] of [
      ['block', 7000, 8],
      ['crouchBlock', 7001, 8],
      ['airBlock', 7002, 3],
      ['blockHeavy', 7000, 9],
    ] as const) {
      const donor = authoredOf(who)!.donor;
      expect(animationDuration(name, who)).toBe(animationDuration(name, donor));
      expect(animationFrame(name, settle - 1, who).image).toBe(image);
      expect(animationFrame(name, settle, who).image).not.toBe(image);
      const pose = animationFrame(name, 0, who);
      const base = animationFrame(name, 0, donor);
      expect(pose.body).toEqual(base.body);
      expect(pose.events).toEqual(base.events);
    }
  });
  it('finishes on a distinct victory, time-out, and KO pose', () => {
    expect(
      ['win', 'draw', 'koLand', 'knockdown'].map(
        (action) =>
          animationFrame(
            action as 'win' | 'draw' | 'koLand' | 'knockdown',
            300,
            who,
          ).image,
      ),
    ).toEqual(shuwa ? [359, 420, 10063, 63] : [293, 294, 10208, 208]);
  });
  it.each([false, true])(
    'uses one dedicated entrance line (versus %s)',
    (vs) => {
      const match = new Match('cpu', true, 0, [who, 'ryuko'], 'court', vs);
      const lines = [];
      for (let t = 0; t < match.fightTick; t++) {
        match.step({}, {});
        for (const { owner, index } of match.sounds)
          if (owner === 0 && AUTHORED[who].voiceSounds?.[index] === 'line')
            lines.push(index);
      }
      expect(lines).toHaveLength(1);
      expect(lines[0]).not.toBe(shuwa ? 45 : 9);
    },
  );
  it('yelps on a light hit, stays quiet on guard and plays one KO cry on defeat', () => {
    function reactions(guard: boolean, lethal: boolean) {
      const match = new Match('practice', false, 3, ['ryuko', who]);
      const [attacker, victim] = match.fighters;
      victim.x = attacker.x + 115;
      if (lethal) victim.hp = 1;
      const heard = [];
      for (let t = 0; t < 150; t++) {
        match.step({ punch: t === 14 }, { guard });
        for (const { owner, index } of match.sounds) {
          if (owner === 1 && AUTHORED[who].voiceSounds?.[index])
            heard.push(index);
        }
      }
      if (lethal) expect(victim.hp).toBe(0);
      return heard;
    }
    const yelp = reactions(false, false);
    expect(yelp).toHaveLength(1);
    expect(AUTHORED[who].voiceSounds?.[yelp[0]]).toBe('reaction');
    expect(reactions(true, false)).toEqual([]);
    expect(reactions(false, true)).toEqual([shuwa ? 16 : 27]);
  });
  it('plays a shout on the first punch from neutral', () => {
    const match = new Match('practice', false, 0, [who, 'ryuko']);
    const heard = [];
    for (let t = 0; t < 25; t++) {
      match.step({ punch: t === 0 });
      for (const { index, owner } of match.sounds)
        if (owner === 0 && AUTHORED[who].voiceSounds?.[index] === 'line')
          heard.push(index);
    }
    expect(heard).toHaveLength(1);
  });
});
