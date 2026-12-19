import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AUTHORED_SETTINGS, authoredOf, seatAuthored } from './authored';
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
import { ROSTER } from './select';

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
        donor: string;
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
      const { name, seat, donor, game } = specs[key];
      expect(authoredOf(key), key).toMatchObject({
        name,
        seat,
        donor,
        ...game,
      });
    }
    expect(authoredOf('ryuko')).toBeUndefined();
  });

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

  it('seats each fighter at its own seat', () => {
    for (const [key, { seat }] of Object.entries(AUTHORED_SETTINGS)) {
      expect(ROSTER[seat], key).toBe(key);
      expect(seatAuthored(Array(50).fill(null))[seat], key).toBe(key);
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
