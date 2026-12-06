import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AUTHORED_SETTINGS,
  authoredOf,
  seatAuthored,
  SEAT_MODES,
  settingsOf,
} from './authored';
import { AUTHORED, CHARACTERS, ORIGINALS } from './characters';
import type { Who } from './characters';
import { CONTROLS, entriesOf } from './commands';
import light from './generated/authored.json';

// Every authored fighter's folder: art/<key>/game/spec.json (art/README.md).
const specs = Object.fromEntries(
  readdirSync('art')
    .filter((key) => existsSync(`art/${key}/game/spec.json`))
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
// A spec's settings as the exporter writes them (authored.py game_settings),
// but for the name image, which it finds in the donor's select programs.
const settingsOfSpec = (key: string): Record<string, unknown> => ({
  name: specs[key].name,
  seat: specs[key].seat,
  donor: specs[key].donor,
  ...specs[key].game,
});
const entryOf = (key: string) => ({ ...settingsOfSpec(key), nameImage: 1 });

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
    expect(Object.keys(AUTHORED_SETTINGS)).toEqual(Object.keys(light));
  });

  it("names the setting that an authored fighter's spec lacks", () => {
    for (const key of Object.keys(specs)) {
      expect(() => settingsOf(key, entryOf(key))).not.toThrow();
      for (const setting of Object.keys(entryOf(key))) {
        const lacking = Object.fromEntries(
          Object.entries(entryOf(key)).filter(([name]) => name !== setting),
        );
        expect(() => settingsOf(key, lacking), `${key} ${setting}`).toThrow(
          `Authored fighter ${key} lacks the setting ${setting} `,
        );
      }
    }
  });

  it('names the setting that is not valid', () => {
    const entry = entryOf('shuwa');
    expect(() => settingsOf('shuwa', { ...entry, seat: '42' })).toThrow(
      `Authored fighter shuwa's setting seat is not valid: "42"`,
    );
    expect(() => settingsOf('shuwa', { ...entry, modes: ['solo'] })).toThrow(
      `Authored fighter shuwa's setting modes is not valid`,
    );
    expect(() => settingsOf('shuwa', { ...entry, modes: [] })).toThrow(
      `setting modes is not valid`,
    );
    expect(() => settingsOf('shuwa', { ...entry, keys: [['drill']] })).toThrow(
      `setting keys is not valid`,
    );
    expect(() => settingsOf('shuwa', null)).toThrow(
      'Authored fighter shuwa lacks the setting name',
    );
  });

  it("reads each spec's settings from the export it made", () => {
    for (const key of Object.keys(specs)) {
      expect(authoredOf(key), key).toMatchObject(settingsOfSpec(key));
    }
    expect(authoredOf('ryuko')).toBeUndefined();
    expect(authoredOf('toString')).toBeUndefined();
  });

  it('takes its donor from the originals, and its keys and seat from the game', () => {
    for (const [key, settings] of Object.entries(AUTHORED_SETTINGS)) {
      expect(Object.keys(ORIGINALS), key).toContain(settings.donor);
      expect(settings.modes.every((mode) => SEAT_MODES.includes(mode))).toBe(
        true,
      );
      const controls = new Set(Object.values(CONTROLS).map(([c]) => c));
      const entries = entriesOf(key as Who).length;
      for (const [control, entry] of settings.keys) {
        expect(controls.has(control), `${key} key ${control}`).toBe(true);
        expect(entry, `${key} key ${control}`).toBeLessThanOrEqual(entries);
      }
      expect(settings.backDash).toBeLessThanOrEqual(entries);
      // The seats the originals leave: the grid's GATE LOCK cells.
      expect([42, 43, 44]).toContain(settings.seat);
    }
  });

  it('seats each fighter at its own seat, and refuses one that is taken', () => {
    const seats = seatAuthored(Array(50).fill(null));
    expect(seats[42]).toBe('shuwa');
    expect(seats.filter((who) => who !== null)).toEqual(['shuwa']);
    expect(() => seatAuthored(Array(50).fill('ryuko'))).toThrow(
      "Authored fighter shuwa's seat 42 is not free",
    );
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
