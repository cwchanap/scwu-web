import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AUTHORED_SETTINGS } from '../game/authored';
import { CHARACTERS } from '../game/characters';
import type { Who } from '../game/characters';
import { itWithArt } from '../game/testing';
import { fighterName, NAMEPLATES, ROSTER } from './fighters';
import { COLS, GRID, ROWS, tileOrigin } from '../game/grid';
import { GUIDES_DATA, FACES, SHARED, STOCKS } from './moves';

const here = fileURLToPath(new URL('.', import.meta.url));
// `import type` lines are erased at build and so cannot pull the bundle in.
const stripTypeImports = (text: string) =>
  text.replace(/^\s*import type [^;]+;/gm, '');
// The art paths the DOM names: the same scan as export_assets.py's dom_art()
// (App and Menu, the Instructions sources' select and gauge art, moves.ts's
// guide art and nameplates, and the shared page.ts backdrop the profile page
// reuses). Whole nested paths: a stage thumbnail is stages/<stage>/<n>.png.
const domNamed = () =>
  [
    here + '../App.svelte',
    here + '../Menu.svelte',
    ...readdirSync(here)
      .filter((name) => name.endsWith('.svelte'))
      .map((name) => here + name),
    here + 'moves.ts',
    here + 'page.ts',
    ...readdirSync(here + '../profile')
      .filter((name) => /\.(svelte|ts)$/.test(name))
      .map((name) => here + '../profile/' + name),
  ].flatMap(
    (file) =>
      readFileSync(file, 'utf8').match(/(?:[a-z0-9]+\/)+[0-9]+\.png/g) ?? [],
  );

describe('instructions page', () => {
  it('lists every fighter once, in grid order, a second form after its base', () => {
    const ids = ROSTER.map((entry) => entry.id);
    expect([...ids].sort()).toEqual(Object.keys(CHARACTERS).sort());
    // SHIN-Z stands on Z-MEGA's cell and leaves his own (33) empty
    // (HPA-1082); each authored fighter is in the cell its spec names, or
    // GATE LOCK stays.
    expect(GRID[31]).toEqual({ base: 'zmega', form: 'shinz' });
    expect(ids.indexOf('shinz')).toBe(ids.indexOf('zmega') + 1);
    const cellsOf = (cell: number) =>
      Object.entries(AUTHORED_SETTINGS).find(
        ([, settings]) => settings.seat === cell,
      )?.[0];
    for (const cell of [33, 42, 43, 44]) {
      const who = cellsOf(cell);
      expect(GRID[cell], `cell ${cell}`).toEqual(who ? { base: who } : null);
    }
    expect(GRID[41]).toEqual({ base: 'aya' });
  });

  it('tiles the roster inside the 206 x 417 face sheet', () => {
    expect(GRID.length).toBe(COLS * ROWS);
    GRID.forEach((cell, i) => {
      if (!cell) return;
      const [x, y] = tileOrigin(i);
      expect(x + 24, `col of ${cell.base}`).toBeLessThanOrEqual(206);
      expect(y + 60, `row of ${cell.base}`).toBeLessThanOrEqual(417);
    });
  });

  it("matches each fighter's power-gauge stock cap to the game data", () => {
    for (const entry of ROSTER)
      expect(STOCKS[entry.id] ?? 3, entry.id).toBe(CHARACTERS[entry.id].stocks);
  });

  it('keeps the shared how-to-play rules ahead of every guide', () => {
    expect(SHARED[0].title).toBe('How to play');
    expect(SHARED[0].rows.length).toBeGreaterThanOrEqual(3);
    for (const row of SHARED[0].rows) {
      expect(row.name.length).toBeGreaterThan(0);
      expect(row.desc.length).toBeGreaterThan(0);
    }
  });

  it('gives every fighter a complete guide', () => {
    for (const entry of ROSTER) {
      const guide = GUIDES_DATA[entry.id];
      expect(guide, entry.id).toBeTruthy();
      expect(guide.sections.length, entry.id).toBeGreaterThanOrEqual(2);
      expect(
        guide.sections.reduce((n, section) => n + section.rows.length, 0),
        entry.id,
      ).toBeGreaterThanOrEqual(4);
      expect(guide.role.length, entry.id).toBeGreaterThan(0);
      expect(guide.art.length, entry.id).toBeGreaterThan(0);
    }
  });

  itWithArt(
    'gives every fighter real art and a plate or text fallback, and every art file the DOM names is on disk',
    () => {
      for (const entry of ROSTER) {
        const guide = GUIDES_DATA[entry.id];
        expect(guide, entry.id).toBeTruthy();
        expect(statSync(`public/assets/${guide.art}`).isFile(), entry.id).toBe(
          true,
        );
        if (guide.nameplate !== '') {
          expect(
            statSync(`public/assets/${guide.nameplate}`).isFile(),
            entry.id,
          ).toBe(true);
        }
      }
      const named = domNamed();
      expect(named.length).toBeGreaterThan(0);
      for (const name of named) {
        expect(statSync(`public/assets/${name}`).isFile(), name).toBe(true);
      }
    },
  );

  // The DOM loads these by path under ASSET_BASE, so the export must publish
  // each one (assets-version.json's files, which R2 mirrors). Plain, not
  // itWithArt: CI runs this with the sources and the manifest, and no art.
  it('publishes every art file the DOM names (on a miss, run bun run assets)', () => {
    const published: string[] = JSON.parse(
      readFileSync(here + '../game/generated/assets-version.json', 'utf8'),
    ).files;
    const named = domNamed();
    expect(named.length).toBeGreaterThan(0);
    expect(named).toContain('select/15.png');
    for (const name of named) {
      expect(published, name).toContain(name);
    }
  });

  it("uses each fighter's in-game name lettering as the header plate", () => {
    // The *name action the Vs. intro shows: a looping, facing-independent
    // script whose 100-tick first frame is a banner no taller than 40 px.
    // ASTROMAN's VS NAME is a portrait and TRAINING has no banner;
    // DoraEmon uses authored lettering, and SHUWA's (HPA-1306) shows as
    // her *NAME's image.
    type Script = {
      loop: number;
      frames: {
        image: number;
        duration: number;
        width: number;
        height: number;
        ignore_facing: boolean;
      }[];
    };
    const plateOf = (id: Who) => {
      const { scripts } = CHARACTERS[id] as unknown as {
        scripts: Record<string, Script>;
      };
      const found = Object.entries(scripts).flatMap(([name, script]) => {
        const f = script.frames[0];
        return !name.includes('+') &&
          script.loop === -1 &&
          f?.ignore_facing &&
          f.duration === 100 &&
          f.height <= 40 &&
          f.width <= 260
          ? [f.image]
          : [];
      });
      expect(found.length, id).toBe(1);
      return `${id}/${found[0]}.png`;
    };
    for (const entry of ROSTER) {
      const plate = GUIDES_DATA[entry.id].nameplate;
      if (['astroman', 'training'].includes(entry.id)) {
        expect(plate, entry.id).toBe('');
      } else if (entry.id === 'dora') {
        expect(plate).toBe('dora/247.png');
      } else {
        expect(plate, entry.id).toBe(plateOf(entry.id));
      }
    }
  });

  it('shows each fighter their own select-screen portrait as hero art', () => {
    for (const entry of ROSTER) {
      expect(GUIDES_DATA[entry.id].art, entry.id).toBe(FACES[entry.id]);
    }
  });

  it('names art by ASSET_BASE, never a hardcoded /assets/', () => {
    // The Cloudflare build serves art from R2, so a root-relative URL 404s there.
    for (const name of ['moves.ts', 'Instructions.svelte']) {
      expect(readFileSync(here + name, 'utf8'), name).not.toMatch(
        /['"`(]\/assets\//,
      );
    }
  });

  // authored.ts reads only generated/authored.json (authored.test.ts), and
  // grid.ts only authored.ts (grid.test.ts), so the grid and the authored
  // fighters' names come with no fighter data.
  it("imports nothing from the game or Phaser at runtime, but ASSET_BASE and the authored fighters' settings", () => {
    const sources = readdirSync(here).filter(
      (name) => /\.(ts|svelte)$/.test(name) && name !== 'fighters.test.ts',
    );
    for (const name of sources) {
      expect(
        stripTypeImports(readFileSync(here + name, 'utf8')),
        name,
      ).not.toMatch(
        /from '(?![^']*game\/(?:assetBase|authored|grid)')[^']*(game\/|\bphaser\b)/,
      );
    }
    expect(readFileSync(here + '../../instructions.html', 'utf8')).toContain(
      'src/instructions/main.ts',
    );
  });

  it('keeps the profile page off the game data and Phaser too', () => {
    const profile = here + '../profile/';
    const sources = readdirSync(profile).filter((name) =>
      /\.(ts|svelte)$/.test(name),
    );
    expect(sources.length).toBeGreaterThan(0);
    for (const name of sources) {
      expect(
        stripTypeImports(readFileSync(profile + name, 'utf8')),
        name,
      ).not.toMatch(/from '(?![^']*game\/assetBase')[^']*(game\/|\bphaser\b)/);
    }
    expect(readFileSync(here + '../../profile.html', 'utf8')).toContain(
      'src/profile/main.ts',
    );
  });

  it('never pulls the guide data into the game page', () => {
    expect(readFileSync(here + '../App.svelte', 'utf8')).not.toMatch(
      /instructions\/(guides|moves)/,
    );
  });

  it('names a fighter for display apart from its asset key', () => {
    expect(fighterName('pachelo')).toBe('PAC-HELO');
    for (const entry of ROSTER)
      expect(fighterName(entry.id), entry.id).toBe(entry.name);
  });

  it('renders the game-status roster in App with the asset key on each row, outside any live region', () => {
    const app = readFileSync(here + '../App.svelte', 'utf8');
    const section = app.match(
      /<section[^>]*aria-label="Game status">([\s\S]*?)<\/section>/,
    )?.[1];
    expect(section).toBeDefined();
    expect(section).toContain('data-fighter={seat.key}');
    expect(section).toContain('fighterName(seat.key)');
    expect(section).not.toContain('aria-live');
    expect(section).not.toContain('role="status"');
    // It sits next to Match health, before the winner live region below it.
    expect(app.indexOf('aria-label="Game status"')).toBeGreaterThan(
      app.indexOf('aria-label="Match health"'),
    );
    expect(app.indexOf('aria-label="Game status"')).toBeLessThan(
      app.indexOf('aria-live="polite"'),
    );
  });

  it('keeps the Menu nameplate table identical to the guide’s', () => {
    for (const entry of ROSTER)
      expect(NAMEPLATES[entry.id], entry.id).toBe(
        GUIDES_DATA[entry.id].nameplate,
      );
  });
});

// HPA-1011: DELTA's guide lists each of his skills and supers with the input
// and stock cost his spec gives, so a change of the spec's command steps or
// stock gates fails here until the page follows.
describe("DELTA's guide page (HPA-1011)", () => {
  const spec = JSON.parse(
    readFileSync(here + '../../art/delta/game/spec.json', 'utf8'),
  ) as {
    commands: {
      names: Record<string, string>;
      new: Record<string, { near: number; steps: number[] }>;
    };
    cpuStocks: Record<string, number>;
  };
  const rows = GUIDES_DATA.delta.sections.flatMap((section) => section.rows);
  const plain = (html: string) => html.replace(/<[^>]+>/g, '');
  // A command's steps as the keys the page shows: 0x3000 is any gap, the
  // low nibble a direction (4 down, 2 forward, 6 back), 0x80 G, 0x10 H, 0x20 K and 0x40 E.
  // A direction and a button can share a step, as in the second ↓ of ↓↓G.
  const typed = (steps: number[]) => {
    const directions: Record<number, string> = { 4: '↓', 2: '→', 6: '←' };
    const buttons: Record<number, string> = {
      0x80: 'G',
      0x10: 'H',
      0x20: 'K',
      0x40: 'E',
    };
    return steps
      .map(
        (step) => (directions[step & 0xf] ?? '') + (buttons[step & 0xf0] ?? ''),
      )
      .join('');
  };

  it.each(['delta', 'saiba'] as const)(
    'lists damage for every %s special and super, including utility moves',
    (who) => {
      for (const title of ['Specials', 'Supers & system']) {
        const section = GUIDES_DATA[who].sections.find(
          (s) => s.title === title,
        )!;
        for (const row of section.rows)
          expect(row.damage, row.name).toMatch(/^[0-9]/);
      }
    },
  );

  it('lists each skill and super under its name with the keys its command steps need', () => {
    for (const [n, { near, steps }] of Object.entries(spec.commands.new)) {
      if (!near) continue; // Double jumps are listed under movement.
      const name = spec.commands.names[n];
      const row = rows.find((r) => r.name.includes(name));
      expect(row, name).toBeDefined();
      expect(plain(row!.input), name).toContain(typed(steps));
    }
    // The ones with a key of their own say so.
    const input = (name: string) =>
      plain(rows.find((r) => r.name === name)!.input);
    expect(input('CRASH INTRUDE')).toContain('F');
    expect(input('LANCE WALL')).toBe('hold E');
    expect(input('SKY BREAK')).toBe('→↓→H');
  });

  it('lists FLASHBACK only under Specials', () => {
    expect(
      GUIDES_DATA.delta.sections
        .filter((s) => s.rows.some((r) => r.name === 'FLASHBACK'))
        .map((s) => s.title),
    ).toEqual(['Specials']);
  });

  it("charges each super the stocks his CPU's gate names, and the skills none", () => {
    for (const [n, stocks] of Object.entries(spec.cpuStocks)) {
      const row = rows.find((r) => r.name === spec.commands.names[n]);
      expect(row?.cost, spec.commands.names[n]).toBe(stocks);
    }
    for (const name of [
      'LUNGE · SPLIT · JOIN',
      'PASS · BACK · ROUND',
      'REAP',
      'ROUND',
      'CRASH INTRUDE',
      'LANCE WALL',
      'CROSS GUARD',
      'FLASHBACK',
    ])
      expect(rows.find((r) => r.name === name)?.cost, name).toBe(0);
  });

  it('leaves out the stand-ins: no page still to come, no word of his sounds', () => {
    const { tag } = GUIDES_DATA.delta;
    expect(tag).not.toMatch(/still|to come|sound/i);
    for (const row of rows) expect(row.desc).not.toMatch(/sound|voice/i);
  });
});
