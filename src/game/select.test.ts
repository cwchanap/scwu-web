import { script } from './animations';
import { AUTHORED_SETTINGS } from './authored';
import { CHARACTERS } from './characters';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  battlePalettes,
  BOSSES,
  CharacterSelect,
  Continue,
  CONTINUE,
  LAYOUT,
  MODE_BOARDS,
  ModeSelect,
  MODES,
  ROSTER,
  routeBoards,
  selectable,
  signRow,
  StoryDemo,
  takePalette,
  TEAM_SIZE,
  Title,
  TITLE,
} from './select';
import { GRID, tileOrigin } from './grid';
import type { Demo } from './select';
import type { Authored, Who } from './characters';
import type { Input } from './matchTypes';
import { scenarioOf, TAKES } from './story';
import type { Battle } from './story';
import { itWithArt } from './testing';
import continueDemo from './generated/demos/9.json';
import next from './generated/demos/3.json';
import ending from './generated/demos/22.json';
import yinanEnd from './generated/demos/87.json';
import teamDemo from './generated/demos/11.json';

const fresh = () =>
  new CharacterSelect([
    [0, 0],
    [0, 0],
  ]);
const run = (select: { step(input: Input): void }, inputs: Input[]) => {
  for (const input of inputs) select.step(input);
};
const tap = (input: Input) => [input, {}];
const shown = (select: CharacterSelect, container: string, action: number) =>
  select.objects.find((o) => o.container === container && o.action === action);
// A pixel of one of the export's RGBA, filter-0 PNGs.
const sheets = new Map<string, { width: number; rows: Buffer }>();
const pixel = (file: string, x: number, y: number) => {
  let sheet = sheets.get(file);
  if (!sheet) {
    const png = readFileSync(
      new URL(`../../public/assets/${file}`, import.meta.url),
    );
    expect(png[25]).toBe(6);
    const idat: Buffer[] = [];
    for (let at = 8; at < png.length;) {
      const size = png.readUInt32BE(at);
      if (png.toString('latin1', at + 4, at + 8) === 'IDAT')
        idat.push(png.subarray(at + 8, at + 8 + size));
      at += size + 12;
    }
    sheet = {
      width: png.readUInt32BE(16),
      rows: inflateSync(Buffer.concat(idat)),
    };
    sheets.set(file, sheet);
  }
  const row = y * (1 + 4 * sheet.width);
  expect(sheet.rows[row]).toBe(0);
  return [...sheet.rows.subarray(row + 1 + 4 * x, row + 5 + 4 * x)];
};

describe('character select (object type 10, VS single)', () => {
  it('reads the grid, its spots and the flags from the KGT system block', () => {
    expect(LAYOUT).toMatchObject({
      cursors: [84, 85, 86, 87],
      origin: [233, 50],
      step: [26, 70],
      cols: 8,
      rows: 6,
      sides: [
        [100, 470],
        [540, 470],
      ],
    });
    // Bit 1 lets VS single rest on a player, not the blank templates.
    // Authored: DoraEmon's flag has none and SHIN-Z's only bit 0 (story), but
    // the port lets both through (SHIN-Z as Z-MEGA's second form, HPA-1082),
    // and each authored fighter in VS single, and in story mode where its spec
    // has one (HPA-1072).
    const locked = ROSTER.flatMap((who, i) => (selectable(who) ? [] : [i]));
    expect(locked).toEqual([42, 43, 44, 48, 49]);
    expect([
      selectable('shinz', 2),
      selectable('shinz', 1),
      selectable('shinz', 2, true),
    ]).toEqual([true, true, false]);
    for (const [who, { player, modes }] of Object.entries(AUTHORED_SETTINGS)) {
      const fighter = who as Authored;
      expect(ROSTER[player], who).toBe(who);
      expect(selectable(fighter, 2, true), who).toBe(false);
      // Only VS single's bit (2) and story's (1) open it, no other flag.
      expect(selectable(fighter, 0), who).toBe(false);
      expect(selectable(fighter, 4), who).toBe(false);
      expect(selectable(fighter, 1), who).toBe(modes.includes('story'));
    }
    expect(ROSTER[47]).toBe('training');
  });

  it('opens on CHAR SELECT with both cursors on Ryuko, each side showing her select face', () => {
    const select = fresh();
    select.step();
    expect(
      select.objects
        .filter((o) => o.container === 'select')
        .map((o) => o.action),
    ).toEqual([1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(select.hover).toEqual([0, 0]);
    expect(
      select.objects
        .filter((o) => o.container === 'ryuko')
        .map((o) => [o.action, o.x, o.y, o.facing]),
    ).toEqual([
      [67, 100, 470, 1],
      [67, 540, 470, -1],
    ]);
    // BackBlue sets global 3 to 10 and 10 to 10 (PCs 3, 6); past its first
    // display the 2P cursor raises 3 to 50 and clears 10 (KGT PCs 541–542),
    // and the box swaps to its locked grid (30) the tick after.
    run(select, Array<Input>(5).fill({}));
    expect([select.globals[3], select.globals[10]]).toEqual([10, 10]);
    select.step();
    expect([select.globals[3], select.globals[10]]).toEqual([50, 0]);
    expect(shown(select, 'select', 4)?.frame?.image).toBe(13);
    select.step();
    expect(shown(select, 'select', 4)?.frame?.image).toBe(30);
    // Ryuko's *NAME (66) slides in from (−100, −85) at raw 470, 250, 130.
    run(select, Array<Input>(22).fill({}));
    const names = select.objects.filter(
      (o) => o.container === 'ryuko' && o.action === 66,
    );
    expect(names.map((o) => [Math.round(o.x), o.y])).toEqual([
      [68, 385],
      [572, 385],
    ]);
  });

  it('moves a cell a press, wrapping, and repeats a held direction after 50 ticks, then every 5', () => {
    const select = fresh();
    select.step();
    select.step({ right: true });
    // Leaving a cell clears its player for a tick (0x406520).
    expect(select.hover[0]).toBe(-1);
    select.step();
    expect(select.hover[0]).toBe(1);
    const held = fresh();
    held.step();
    const changes: number[][] = [];
    for (let t = 1; t <= 62; t++) {
      const before = held.hover[0];
      held.step({ left: true });
      if (held.hover[0] !== before) changes.push([t, held.hover[0]]);
    }
    // The press wraps to the last column (SUNEO, 7); held, it repeats 50
    // ticks on, then every 5.
    expect(changes).toEqual([
      [1, -1],
      [2, 7],
      [51, -1],
      [52, 6],
      [56, -1],
      [57, 5],
      [61, -1],
      [62, 4],
    ]);
  });

  // The pixels sampled below are the tile art's own (no rule to derive them
  // from), so a new authored fighter adds a block for its tile here: the one
  // shared test that names each of them.
  itWithArt(
    "paints DoraEmon's face and each authored tile over the GATE LOCK cells (authored)",
    () => {
      for (const file of ['select/13.png', 'select/30.png', 'demo11/13.png']) {
        // His yellow eye and red nose.
        expect(pixel(file, 130, 366)).toEqual([240, 192, 0, 255]);
        expect(pixel(file, 146, 370)).toEqual([224, 0, 0, 255]);
      }
      // SHUWA's tile (art/shuwa/game/ui/tile.png, HPA-1308) fills seat 42's
      // cell in VS single's and story's grids, its (x, y) at the sheet's
      // (52 + x, 344 + y): his hat, an eye and his cheek. The bar under the
      // cell stays, and TEAM VS's grid keeps the GATE LOCK lettering.
      for (const file of ['select/13.png', 'select/30.png']) {
        expect(pixel(file, 53, 346)).toEqual([184, 184, 200, 255]);
        expect(pixel(file, 55, 370)).toEqual([24, 24, 32, 255]);
        expect(pixel(file, 72, 394)).toEqual([248, 216, 192, 255]);
        expect(pixel(file, 53, 402)).toEqual([238, 238, 238, 255]);
      }
      expect(pixel('demo11/13.png', 60, 362)).toEqual([254, 254, 254, 255]);
      // TOPPA's (art/toppa/game/ui/tile.png, HPA-1265) fills seat 43's cell, its
      // (x, y) at the sheet's (77 + x, 351 + y): her helmet, her hair, her
      // cheek and her overalls' gold. The bar under the cell stays, and TEAM
      // VS's grid keeps the GATE LOCK lettering.
      for (const file of ['select/13.png', 'select/30.png']) {
        expect(pixel(file, 95, 359)).toEqual([248, 200, 32, 255]);
        expect(pixel(file, 81, 365)).toEqual([24, 32, 88, 255]);
        expect(pixel(file, 89, 371)).toEqual([248, 216, 192, 255]);
        expect(pixel(file, 89, 381)).toEqual([216, 152, 16, 255]);
        expect(pixel(file, 78, 408)).toEqual([118, 118, 118, 255]);
      }
      expect(pixel('demo11/13.png', 95, 359)).toEqual([254, 254, 254, 255]);
      // DELTA's (art/delta/game/ui/tile.png, HPA-1006) fills seat 44's cell,
      // its (x, y) at the sheet's (104 + x, 344 + y): his helmet's white, its
      // red brow band and green brow crystal, his gold eye, his cheek and the
      // tile's blue behind him. The corner the cell's slant cuts stays clear,
      // and TEAM VS's grid keeps the GATE LOCK lettering.
      for (const file of ['select/13.png', 'select/30.png']) {
        expect(pixel(file, 106, 348)).toEqual([240, 232, 232, 255]);
        expect(pixel(file, 106, 354)).toEqual([200, 32, 48, 255]);
        expect(pixel(file, 121, 351)).toEqual([56, 224, 104, 255]);
        expect(pixel(file, 115, 374)).toEqual([216, 160, 56, 255]);
        expect(pixel(file, 114, 384)).toEqual([248, 216, 192, 255]);
        expect(pixel(file, 124, 389)).toEqual([40, 88, 152, 255]);
        expect(pixel(file, 120, 347)).toEqual([0, 0, 0, 0]);
      }
      expect(pixel('demo11/13.png', 110, 380)).toEqual([254, 254, 254, 255]);
      // SAIBA's (art/saiba/game/ui/tile.png, HPA-1051) fills seat 33's cell,
      // its (x, y) at the sheet's (25 + x, 282 + y): her gold hair clip, her
      // teal eye and its white, her cheek and her hair. TEAM VS's grid keeps
      // the GATE LOCK lettering.
      for (const file of ['select/13.png', 'select/30.png']) {
        expect(pixel(file, 28, 302)).toEqual([248, 200, 48, 255]);
        expect(pixel(file, 35, 317)).toEqual([40, 176, 176, 255]);
        expect(pixel(file, 30, 315)).toEqual([248, 248, 248, 255]);
        expect(pixel(file, 37, 308)).toEqual([248, 216, 192, 255]);
        expect(pixel(file, 33, 285)).toEqual([240, 192, 136, 255]);
      }
      expect(pixel('demo11/13.png', 28, 302)).toEqual([254, 254, 254, 255]);
      // 5-TIMES's (art/fivetimes/game/ui/tile.png, HPA-1080) fills 3-TIMES's
      // cell, 29, on the forms sheet, its (x, y) at the sheet's (129 + x,
      // 213 + y): his crest's gold, his helmet, its brow band, the visor's
      // pink lens and its line of light, and his cheek. The corners the
      // cell's slant cuts stay clear.
      expect(pixel('select/8000.png', 147, 221)).toEqual([248, 200, 40, 255]);
      expect(pixel('select/8000.png', 135, 221)).toEqual([104, 8, 24, 255]);
      expect(pixel('select/8000.png', 132, 233)).toEqual([152, 104, 8, 255]);
      expect(pixel('select/8000.png', 140, 246)).toEqual([248, 168, 224, 255]);
      expect(pixel('select/8000.png', 131, 246)).toEqual([248, 224, 240, 255]);
      expect(pixel('select/8000.png', 131, 266)).toEqual([240, 160, 152, 255]);
      expect(pixel('select/8000.png', 151, 214)).toEqual([0, 0, 0, 0]);
      expect(pixel('select/8000.png', 130, 271)).toEqual([0, 0, 0, 0]);
    },
  );

  itWithArt(
    'lifts SHIN-Z’s face to the forms sheet on Z-MEGA’s cell and locks his own (HPA-1082)',
    () => {
      // The cell he left (SAIBA's since HPA-1051), with the bars above and
      // below it, is the same on story's grid as on VS single's.
      for (let y = 275; y < 348; y++)
        for (let x = 25; x < 49; x++)
          expect(pixel('select/13.png', x, y), `${x},${y}`).toEqual(
            pixel('select/30.png', x, y),
          );
      // The forms sheet is clear but in the two-form cells, each in its own
      // shape (the exporter's columns are a pixel off tileOrigin's in some),
      // and cell 31 holds his face, his red eye in it.
      const boxes = GRID.flatMap((cell, i) =>
        cell?.form ? [[i, ...tileOrigin(i)]] : [],
      );
      let drawn = 0;
      for (let y = 0; y < 417; y++)
        for (let x = 0; x < 206; x++) {
          if (!pixel('select/8000.png', x, y)[3]) continue;
          const box = boxes.find(
            ([, left, top]) =>
              x >= left - 1 && x < left + 25 && y >= top && y < top + 60,
          );
          expect(box, `${x},${y}`).toBeDefined();
          expect(pixel('select/13.png', x, y)[3], `${x},${y}`).toBe(255);
          if (box![0] === 31) drawn++;
        }
      expect(drawn).toBe(1300);
      expect(pixel('select/8000.png', 193, 235)).toEqual([246, 10, 10, 255]);
    },
  );

  it('lets VS pick DoraEmon (45), authored', () => {
    const select = new CharacterSelect([
      [5, 5],
      [0, 0],
    ]);
    select.step();
    expect(select.hover[0]).toBe(45);
    // His face (84) tests the mode at record 1 and calls the name (83) after
    // it in VS, as SEAN's layout his file keeps; his muscular portrait shows
    // (authored).
    for (let t = 0; t < 30; t++) select.step();
    expect(shown(select, 'dora', 84)?.frame?.image).toBe(140);
    expect(shown(select, 'dora', 83)?.frame?.image).toBe(247);
    expect(CHARACTERS.dora.images.find((i) => i.index === 140)).toMatchObject({
      width: 207,
      height: 400,
    });
    run(select, [{ punch: true }, {}]);
    run(select, tap({ kick: true }));
    while (!select.done) select.step();
    expect(select.done).toEqual(['dora', 'ryuko']);
  });

  // Each authored fighter's seat lets VS single pick it (HPA-1308,
  // HPA-1265): its donor's face program slides its own portrait in and calls
  // the *NAME program with its lettering, the 2P side's faces left. A second
  // form (HPA-1080) stands behind its cell's fighter until a side's EX, so
  // both sides join there to flip to it.
  it.each(Object.entries(AUTHORED_SETTINGS))(
    'lets VS single pick authored %s on its seat',
    (who, { seat, nameImage }) => {
      const { selectFace: face, select } = CHARACTERS[who as Authored];
      const programs = select.actions as Record<string, number[][]>;
      const cell: [number, number] = [
        seat % LAYOUT.cols,
        Math.floor(seat / LAYOUT.cols),
      ];
      const form = GRID[seat]?.form === who;
      const picker = new CharacterSelect([cell, [...cell]], false, null, form);
      picker.step();
      expect(picker.hover).toEqual([seat, seat]);
      if (form) picker.step({ ex: true }, { ex: true });
      for (let t = 0; t < 30; t++) picker.step();
      const name = Number(Object.keys(programs).find((k) => +k !== face));
      const portrait = programs[face].find((r) => r[0] === 0x0c)!;
      // But an aura's objects (5-TIMES's), which their own test below checks.
      const faces = picker.objects.filter(
        (o) => o.container === who && (o.action === face || o.action === name),
      );
      expect(
        faces.map((o) => [o.owner, o.action, o.frame?.image, o.facing]),
      ).toEqual([
        [0, face, (portrait[3] | (portrait[4] << 8)) & 8191, 1],
        [1, face, (portrait[3] | (portrait[4] << 8)) & 8191, -1],
        [0, name, nameImage, 1],
        [1, name, nameImage, -1],
      ]);
      // J chooses it in palette 3, then K the 2P side's in palette 0.
      run(picker, tap({ punch: true }));
      if (form) picker.step({}, { kick: true });
      else run(picker, tap({ kick: true }));
      while (!picker.done) picker.step();
      expect(picker.done).toEqual([who, who]);
      expect(picker.palettes).toEqual([3, 0]);
    },
  );

  it('opens an authored fighter in story mode only where its spec has a story, and never in TEAM VS (HPA-1308, HPA-1265, HPA-1072)', () => {
    for (const [who, { seat, modes }] of Object.entries(AUTHORED_SETTINGS)) {
      const cell: [number, number] = [
        seat % LAYOUT.cols,
        Math.floor(seat / LAYOUT.cols),
      ];
      // EX can reach a second form with a story. TEAM VS keeps the base fighter.
      const base = GRID[seat]?.form === who ? GRID[seat]!.base : null;
      const story = new CharacterSelect([cell], true);
      story.step();
      if (base) {
        story.step({ ex: true });
        expect(story.objects.some((o) => o.container === who)).toBe(
          modes.includes('story'),
        );
      } else expect(story.hover[0]).toBe(modes.includes('story') ? seat : -1);
      const team = new CharacterSelect([cell, [0, 0]], false, teamDemo as Demo);
      team.step();
      expect(team.hover[0]).toBe(base ? seat : -1);
      run(team, [...tap({ ex: true }), ...tap({ punch: true })]);
      expect(team.teams[0].map((member) => member.who)).toEqual(
        base ? [base] : [],
      );
    }
  });

  it('lets TEAM VS seat DoraEmon', () => {
    const select = new CharacterSelect(
      [
        [5, 5],
        [0, 0],
      ],
      false,
      teamDemo as Demo,
    );
    select.step();
    expect(select.hover[0]).toBe(45);
    // TEAM VS sets global 3 to 100, so his face jumps to 85, which past its
    // own blank hold flickers image 140 every 5 ticks, as the others' team
    // faces flicker theirs.
    const images = new Set<number | undefined>();
    for (let t = 0; t < 40; t++) {
      select.step();
      const face = select.objects.find(
        (o) => o.container === 'dora' && o.owner === 3,
      );
      expect(face?.action).toBe(85);
      if (t >= 20) images.add(face?.frame?.image);
    }
    expect([...images].sort()).toEqual([0, 140]);
    // The name call sits past the TEAM branch, as the original's: no other
    // fighter's name shows there.
    expect(
      select.objects.some((o) => o.container === 'dora' && o.action === 83),
    ).toBe(false);
  });

  it('leaves locked cells empty and unchoosable', () => {
    // SAIBA's seat opens in SINGLE. TEAM VS still lacks her team card.
    const select = new CharacterSelect(
      [
        [1, 4],
        [0, 0],
      ],
      false,
      teamDemo as Demo,
    );
    select.step();
    expect(select.hover[0]).toBe(-1);
    run(select, tap({ punch: true }));
    expect(select.decided).toEqual([false, false]);
    expect(
      select.objects.some(
        (o) => o.container === 'saiba' || o.container === 'shinz',
      ),
    ).toBe(false);
  });

  it('chooses with any button, hands the keys to 2P, and starts the battle 101 ticks after both choose', () => {
    const select = fresh();
    select.step();
    // J chooses Ryuko (D, palette 3): KGT 86 replaces the 1P cursor.
    run(select, [{ punch: true }, { punch: true }, {}]);
    expect(select.decided).toEqual([true, false]);
    expect(shown(select, 'kgt', 86)).toBeDefined();
    // The held J isn't a fresh press for 2P; left and up wrap it to
    // TRAINING (47).
    run(select, [...tap({ left: true }), ...tap({ jump: true }), {}, {}]);
    expect(select.hover[1]).toBe(47);
    select.step({ kick: true });
    expect([select.decided, select.palettes]).toEqual([
      [true, true],
      [3, 0],
    ]);
    let ticks = 1;
    while (!select.done) {
      select.step();
      ticks++;
      // Each decided cursor adds 5 to global 7 as its flash ends (KGT PCs
      // 569, 605); at 10 the panels (11, 12) slide shut over the screen.
      if (ticks === 70)
        expect(
          [11, 12].map((a) => shown(select, 'select', a)?.frame?.image),
        ).toEqual([33, 34]);
    }
    expect([ticks, select.done]).toEqual([102, ['ryuko', 'training']]);
  });

  it("draws each chosen face in its button's palette, moved off the other side's", () => {
    const select = fresh();
    select.step();
    expect(select.drawn).toEqual(Array(8).fill(-1));
    // H is B, palette 1, for 1P; 2P's H takes the next palette, 2
    // (0x406f20).
    run(select, [{ hitUp: true }, {}]);
    expect(select.drawn.slice(0, 2)).toEqual([1, -1]);
    run(select, [{ hitUp: true }, {}]);
    expect([select.palettes, select.drawn.slice(0, 2)]).toEqual([
      [1, 1],
      [1, 2],
    ]);
    // In battle player 1 enters first and moves off player 2's (0x412056).
    expect(battlePalettes(select.palettes)).toEqual([2, 1]);
    expect(battlePalettes([3, 0])).toEqual([3, 0]);
  });

  it('seats a player past the eight seats on a held palette (authored)', () => {
    const held = [0, 1, 2, 3, 4, 5, 6, 7];
    takePalette(held, 8, 0);
    expect(held).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0]);
  });
});

// Authored (HPA-1219): in VS single a fresh 2P attack joins the 2P seat —
// even from a lone Pad 2 with no 1P input — before the solo OR reads either
// cursor, and the joining press confirms nothing.
describe('character select (HPA-1219 local VS)', () => {
  it('joins on a fresh 2P attack on the first tick, placing both cursors and faces', () => {
    const select = fresh();
    // No 1P input at all: the raw 2P word alone joins.
    select.step({}, { punch: true });
    expect(select.joined).toBe(true);
    expect(select.decided).toEqual([false, false]);
    expect(select.hover).toEqual([0, 0]);
    expect(select.palettes).toEqual([0, 0]);
    expect(
      select.objects
        .filter((o) => o.container === 'ryuko' && o.action === 67)
        .map((o) => [o.owner, o.x, o.y, o.facing]),
    ).toEqual([
      [0, 100, 470, 1],
      [1, 540, 470, -1],
    ]);
  });

  it('ignores the joining button while it stays held, then takes a fresh press', () => {
    const select = fresh();
    select.step();
    // The 2P pushes right with its attack: the join tick moves no one.
    select.step({}, { punch: true, right: true });
    expect([select.joined, select.hover[1]]).toEqual([true, 0]);
    for (let t = 0; t < 10; t++) select.step({}, { punch: true, right: true });
    expect([select.decided, select.hover[1]]).toEqual([[false, false], 0]);
    // A release and fresh press chooses 2P's cell, palette 3.
    run(select, [{}, {}]);
    select.step({}, { punch: true });
    expect([select.decided, select.palettes]).toEqual([
      [false, true],
      [0, 3],
    ]);
  });

  it('lets a fresh 1P press confirm while the joining 2P button is held', () => {
    const select = fresh();
    select.step();
    select.step({}, { punch: true });
    // H chooses 1P's Ryuko; the held join button still confirms nothing.
    select.step({ kick: true }, { punch: true });
    expect([select.decided, select.palettes]).toEqual([
      [true, false],
      [0, 0],
    ]);
  });

  it('joins after 1P has picked, keeping the pick and the cursors', () => {
    const select = fresh();
    select.step();
    select.step({ punch: true });
    expect([select.decided, select.palettes]).toEqual([
      [true, false],
      [3, 0],
    ]);
    const hover = [...select.hover];
    select.step();
    select.step({}, { hitUp: true });
    expect([select.joined, select.decided, select.hover]).toEqual([
      true,
      [true, false],
      hover,
    ]);
    run(select, [{}, {}]);
    select.step({}, { kick: true });
    expect(select.palettes).toEqual([3, 0]);
    while (!select.done) select.step();
    expect(select.done).toEqual(['ryuko', 'ryuko']);
  });

  it('moves and picks both sides independently once joined', () => {
    const select = fresh();
    select.step({}, { punch: true });
    select.step({ right: true }, { left: true });
    select.step({}, {});
    // 1P right to ZOMA, 2P left, wrapping to SUNEO.
    expect(select.hover).toEqual([1, 7]);
    select.step({ kick: true }, { throw: true });
    expect([select.decided, select.palettes]).toEqual([
      [true, true],
      [0, 4],
    ]);
    while (!select.done) select.step();
    expect(select.done).toEqual(['zoma', 'suneo']);
  });

  it('keeps all four face-button palettes and the collision rule when joined', () => {
    const pick = (one: Input, two: Input) => {
      const select = fresh();
      select.step();
      select.step({}, { punch: true });
      run(select, [{}, {}]);
      select.step(one, two);
      return select;
    };
    // X (punch) 3, A (kick) 0, Y (hitUp) 1, B (throw) 4.
    expect(pick({ punch: true }, { kick: true }).palettes).toEqual([3, 0]);
    expect(pick({ hitUp: true }, { throw: true }).palettes).toEqual([1, 4]);
    // The same button twice moves 2P's palette on (0x406f20).
    const clash = pick({ kick: true }, { kick: true });
    expect([clash.palettes, clash.drawn.slice(0, 2)]).toEqual([
      [0, 0],
      [0, 1],
    ]);
  });

  it('ignores a 2P attack once both sides have decided', () => {
    const select = fresh();
    select.step();
    select.step({ punch: true });
    run(select, [{}, {}]);
    select.step({ kick: true });
    expect(select.decided).toEqual([true, true]);
    select.step({}, { hitUp: true });
    expect(select.joined).toBe(false);
  });

  it('leaves solo, TEAM VS and story selection unjoined', () => {
    const solo = fresh();
    solo.step();
    solo.step({ punch: true });
    expect([solo.joined, solo.decided]).toEqual([false, [true, false]]);
    // A 2P word handed to a story or TEAM VS select is the solo OR: it
    // drives the active cursor and never joins.
    const story = new CharacterSelect([[0, 0]], true);
    story.step();
    story.step({}, { kick: true });
    expect([story.joined, story.decided]).toEqual([false, [true, false]]);
    const team = new CharacterSelect(
      [
        [0, 0],
        [0, 0],
      ],
      false,
      teamDemo as Demo,
    );
    team.step();
    team.step({}, { kick: true });
    expect([team.joined, team.members[0]]).toEqual([false, [0]]);
  });
});

describe('character select (object type 10, VS multi)', () => {
  const team = () =>
    new CharacterSelect(
      [
        [0, 0],
        [0, 0],
      ],
      false,
      teamDemo as Demo,
    );
  // Ryuko's select faces (67, then 68), not her *NAME (66).
  const faces = (select: CharacterSelect) =>
    select.objects
      .filter((o) => o.container === 'ryuko' && o.action !== 66)
      .map((o) => [o.container, o.x, o.y, o.z, o.owner]);

  it('opens on TEAM VS, whose global 3 of 100 the 2P cursor keeps', () => {
    const select = team();
    select.step();
    expect(
      select.objects
        .filter((o) => o.container === 'demo11')
        .map((o) => o.action),
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15]);
    run(select, Array<Input>(10).fill({}));
    expect(select.globals[3]).toBe(100);
    // Each side's hovered player is its seat 4 × side + 3's.
    expect(faces(select)).toEqual([
      ['ryuko', 100, 470, 0x50, 3],
      ['ryuko', 540, 470, 0x50, 7],
    ]);
  });

  it('picks three members a side, standing each but the last 150 pixels a pick left higher', () => {
    const select = team();
    select.step();
    // K, palette 0, then K again, which seat 0 holds: 1 (0x406f20).
    run(select, [...tap({ kick: true }), ...tap({ kick: true })]);
    expect(select.members[0]).toEqual([0, 0]);
    expect(faces(select)).toEqual([
      ['ryuko', 100, 470, 0x50, 3],
      ['ryuko', 540, 470, 0x50, 7],
      ['ryuko', 100, 170, 0x52, 0],
      ['ryuko', 100, 320, 0x51, 1],
    ]);
    // Moving clears only the hovered player, for a tick that picks no one
    // (0x407442).
    run(select, [{ right: true, hitUp: true }, {}]);
    expect([select.hover[0], select.members[0].length]).toEqual([1, 2]);
    // H, palette 1, which seat 1 holds: 2. The last pick decides.
    run(select, tap({ hitUp: true }));
    expect(select.decided).toEqual([true, false]);
    expect(select.drawn.slice(0, 4)).toEqual([0, 1, 2, -1]);
    // Player 2's J, palette 3, then 4 and 5 as its seats take them.
    for (let i = 0; i < TEAM_SIZE; i++) run(select, tap({ punch: true }));
    expect(select.drawn.slice(4)).toEqual([3, 4, 5, -1]);
    while (!select.done) select.step();
    expect(select.done).toEqual(['ryuko', 'ryuko']);
    expect(select.teams).toEqual([
      [
        { who: 'ryuko', palette: 0 },
        { who: 'ryuko', palette: 1 },
        { who: 'zoma', palette: 2 },
      ],
      [
        { who: 'ryuko', palette: 3 },
        { who: 'ryuko', palette: 4 },
        { who: 'ryuko', palette: 5 },
      ],
    ]);
  });
});

describe('title (0x4080a0)', () => {
  const frame = (title: Title, container: string, action: number) =>
    title.objects.find((o) => o.container === container && o.action === action)
      ?.frame?.image;

  it('opens on T2 until a press brings the menu, clearing the session globals (authored)', () => {
    const title = new Title();
    title.globals[3] = 100;
    title.globals[15] = 5;
    title.step();
    // T1's action 2 zeroed globals 0–15; skipping the intro keeps that clear
    // at T2's start (authored).
    expect([title.globals[3], title.globals[15]]).toEqual([0, 0]);
    expect([title.state, title.objects.map((o) => o.container)]).toEqual([
      3,
      Array(9).fill('t2'),
    ]);
    // T2 lasts until a press: the logo (1) and the backdrop's quadrants.
    for (let t = 0; t < 2000; t++) title.step();
    expect([title.state, frame(title, 't2', 8)]).toEqual([3, 1]);
    title.step({ crouch: true });
    expect(title.state).toBe(4);
    title.step({ crouch: true });
    // The cursor (KGT 78) sets global 0, which shows T2's menu (5).
    expect(title.items).toEqual([0, 1, 2]);
    expect(title.state).toBe(5);
    title.step();
    title.step();
    expect(frame(title, 't2', 9)).toBe(5);
    expect(frame(title, 'kgt', TITLE.cursor)).toBe(137);
  });

  it('moves its cursor a press at a time, wrapping, and enters story or VS single', () => {
    const title = new Title();
    while (title.state !== 3) title.step();
    title.step({ kick: true });
    title.step();
    const cursor = () => title.objects.find((o) => o.container === 'kgt')!;
    const start = title.place;
    expect([cursor().x, cursor().y]).toEqual(TITLE.items[start]);
    // A held key moves once; another press moves on.
    title.step({ crouch: true });
    title.step({ crouch: true });
    expect(title.place).toBe((start + 1) % 3);
    title.step();
    title.step({ jump: true });
    title.step();
    title.step({ jump: true });
    expect(title.place).toBe((start + 2) % 3);
    expect([cursor().x, cursor().y]).toEqual(TITLE.items[title.place]);
    // A button chooses the mode under the cursor.
    for (const mode of MODES) {
      const menu = new Title();
      while (menu.state !== 3) menu.step();
      menu.step({ kick: true });
      menu.step();
      while (MODES[menu.items[menu.place]] !== mode) {
        menu.step({ crouch: true });
        menu.step();
      }
      menu.step({ punch: true });
      expect(menu.done).toBe(mode);
    }
  });
});

describe('story select (object type 10, story mode)', () => {
  it('moves the 1P cursor alone over the story players and runs the story 101 ticks after the choice', () => {
    const select = new CharacterSelect([[0, 0]], true);
    select.step();
    expect(
      select.objects.filter((o) => o.container === 'kgt').map((o) => o.action),
    ).toEqual([LAYOUT.cursors[0]]);
    // Z-MEGA's cell (31), down 3 and left 1, where EX flips to SHIN-Z, whose
    // flag has bit 0 (story).
    run(select, [
      ...tap({ crouch: true }),
      ...tap({ crouch: true }),
      ...tap({ crouch: true }),
      ...tap({ left: true }),
      {},
      ...tap({ ex: true }),
      {},
    ]);
    expect(select.hover).toEqual([31, -1]);
    select.step({ kick: true });
    let ticks = 1;
    while (!select.done) {
      select.step();
      ticks++;
    }
    expect([ticks, select.done, select.palettes[0]]).toEqual([
      102,
      ['shinz', 'shinz'],
      0,
    ]);
    // Bit 0 locks out TRAINING and the authored fighters with no story
    // scenario (HPA-1072: SHUWA's and TOPPA's open); DoraEmon is let in
    // (authored).
    const locked = ROSTER.flatMap((who) =>
      who && !selectable(who, 1) ? [who] : [],
    );
    expect(locked).toEqual([
      'training',
      ...Object.entries(AUTHORED_SETTINGS)
        .filter(([, { modes }]) => !modes.includes('story'))
        .map(([who]) => who),
    ]);
  });

  it('lets story mode choose DoraEmon (authored)', () => {
    const select = new CharacterSelect([[5, 5]], true);
    select.step();
    expect(select.hover).toEqual([45, -1]);
    run(select, tap({ punch: true }));
    while (!select.done) select.step();
    expect(select.done).toEqual(['dora', 'dora']);
  });

  it.each(
    Object.entries(AUTHORED_SETTINGS).filter(([, { modes }]) =>
      modes.includes('story'),
    ),
  )(
    'lets story mode choose %s, whose spec has a story (HPA-1072)',
    (who, { seat }) => {
      const select = new CharacterSelect(
        [[seat % LAYOUT.cols, Math.floor(seat / LAYOUT.cols)]],
        true,
      );
      select.step();
      expect(select.hover).toEqual([seat, -1]);
      if (GRID[seat]?.form === who) select.step({ ex: true });
      run(select, tap({ punch: true }));
      while (!select.done) select.step();
      expect(select.done).toEqual([who, who]);
    },
  );

  it('lands its cursor on tick 1 without choosing (0x407782)', () => {
    // Tick 1 puts the cursor down via rest() (0x407782); a pick waits for
    // a fresh press on a later tick so a held button landing on tick 1
    // does not fire before the cursor sits on a cell.
    const select = new CharacterSelect([[0, 0]], true);
    select.step({ punch: true });
    expect(select.decided).toEqual([false, false]);
    select.step({});
    select.step({ punch: true });
    expect(select.decided).toEqual([true, false]);
    while (!select.done) select.step();
    expect(select.done).toEqual(['ryuko', 'ryuko']);
    // VS single's cursor lands the same way.
    const vs = new CharacterSelect([
      [0, 0],
      [0, 0],
    ]);
    vs.step({ punch: true });
    expect(vs.decided).toEqual([false, false]);
    vs.step({});
    vs.step({ punch: true });
    expect(vs.decided).toEqual([true, false]);
  });
});

describe('story demos (object type 16, 0x406c10)', () => {
  const play = (demo: StoryDemo, input: (t: number) => Input = () => ({})) => {
    let ticks = 0;
    while (!demo.done) demo.step(input(++ticks));
    return ticks;
  };

  it('runs out its ticks, then the story runs on the step after', () => {
    // --BR-END (22): 1300 ticks, no skipping.
    expect(
      play(new StoryDemo(22, ending as Demo), (t) => ({ punch: !(t % 2) })),
    ).toBe(1301);
  });

  it('lets a fresh button skip a flag-1 demo once ten ticks pass', () => {
    // --NEXT-- (3): the press at tick 12 follows a tick without one.
    const tapped = (at: number) => (t: number) => ({
      punch: t === at || t === 5,
    });
    expect(play(new StoryDemo(3, next as Demo), tapped(12))).toBe(13);
    // Held from the start, it never finds a fresh press: the 1000 ticks run.
    expect(play(new StoryDemo(3, next as Demo), () => ({ punch: true }))).toBe(
      1001,
    );
  });

  it('runs op 0x09 calls their times and op 0x0b calls once, then returns (0x412625)', () => {
    // YINANendB (87): action 2 calls action 1 from its third record, two
    // 5-tick displays, 60 times (PC 21), then twice once (PCs 23, 25), and
    // shows image 1000 (PC 26).
    const demo = new StoryDemo(87, yinanEnd as Demo);
    demo.step();
    const o = demo.objects.find((o) => o.action === 2)!;
    while (o.action !== 1) demo.step();
    // 600 ticks, then 10 for each single call.
    for (let t = 1; t < 620; t++) {
      demo.step();
      expect([o.action, o.frame?.image]).toEqual([1, 4]);
    }
    demo.step();
    expect([o.action, o.pc, o.frame?.image]).toEqual([2, 27, 1000]);
  });
});

describe('mode select (authored, HPA-765)', () => {
  // A finished story select — Ryuko taken with J — for the menu to sit
  // over.
  const picked = () => {
    const select = new CharacterSelect([[0, 0]], true);
    select.step();
    run(select, tap({ punch: true }));
    while (!select.done) select.step();
    return select;
  };
  const signs = (mode: ModeSelect) =>
    mode.objects.filter((o) => o.alive && o.frame && o.container !== 'kgt');
  // A fresh press: the tick before lets any held keys — and with them the
  // latch — go.
  const press = (mode: ModeSelect, input: Input) => run(mode, [{}, input]);

  it('opens on the STORY and B.R. boards and the bobbing 1P arrow, its first tick deaf to the pick button', () => {
    const mode = new ModeSelect(picked());
    // The button that chose the fighter is still down on tick one: the
    // screen arms without it (authored).
    mode.step({ punch: true });
    expect(mode.stage).toBe(0);
    expect(mode.done).toBeNull();
    expect(signs(mode).map((o) => [o.container, o.frame!.image])).toEqual([
      ['zaku', 8001],
      ['pachelo', 8001],
    ]);
    expect(
      mode.objects.some((o) => o.container === 'kgt' && o.action === 84),
    ).toBe(true);
    expect([0, 1]).toContain(mode.choice);
    // Held past the first tick it is still not fresh; let go and pressed
    // again it confirms the mode and brings up the route step.
    mode.step({ punch: true });
    expect(mode.stage).toBe(0);
    mode.choice = 0;
    press(mode, { punch: true });
    expect(mode.stage).toBe(1);
    expect(signs(mode).map((o) => [o.frame!.image, o.scale])).toEqual([
      [8005, 0.85],
      [8005, 0.8],
      [8001, 0.34],
    ]);
    // The chosen mode's smaller board heads the route step.
    expect(
      mode.objects.some((o) => o.frame?.image === 8001 && o.scale === 0.34),
    ).toBe(true);
  });

  it('steps its finished select with no input, palette and pick intact', () => {
    const background = picked();
    const view = background as unknown as { tick: number };
    const before = view.tick;
    const mode = new ModeSelect(background);
    expect(mode.who).toBe('ryuko');
    mode.step();
    mode.step();
    expect(view.tick).toBe(before + 2);
    expect(mode.background).toBe(background);
    expect(mode.background.drawn).toBe(background.drawn);
    expect(mode.background.done).toEqual(['ryuko', 'ryuko']);
    // The menu's own objects write none of the session globals.
    for (let t = 0; t < 200; t++) mode.step();
    expect(mode.globals).toEqual(Array<number>(64).fill(0));
  });

  it('dims the inactive board without making it translucent', () => {
    const mode = new ModeSelect(picked());
    mode.step();
    const inactive = signs(mode)[1 - mode.choice];
    expect(inactive.color.mode).toBe(0);
    expect(inactive.color.r).toBeLessThan(0);
  });

  it('moves the arrow with any direction, latching until every key is let go, and confirms the route on step two', () => {
    const mode = new ModeSelect(picked());
    mode.step();
    const start = mode.choice;
    mode.step({ right: true });
    mode.step({ right: true });
    expect(mode.choice).toBe(1 - start);
    mode.step({ crouch: true });
    // A held direction can't move again until all keys come up.
    expect(mode.choice).toBe(1 - start);
    mode.step();
    mode.step({ crouch: true });
    expect(mode.choice).toBe(start);
    mode.choice = 0;
    press(mode, { punch: true });
    expect(mode.stage).toBe(1);
    mode.choice = 1;
    press(mode, { kick: true });
    expect(mode.done).toBe('story-hard');
  });

  it('remembers the last mode and each mode’s route for the page session', () => {
    const first = new ModeSelect(picked());
    first.step();
    first.choice = 1;
    press(first, { punch: true });
    first.choice = 1;
    press(first, { punch: true });
    expect(first.done).toBe('br-another');
    const second = new ModeSelect(picked());
    second.step();
    expect(second.choice).toBe(1);
    press(second, { punch: true });
    expect(second.choice).toBe(1);
    press(second, { punch: true });
    expect(second.done).toBe('br-another');
  });

  it('back() returns to the mode step, the confirmed picks still held', () => {
    const mode = new ModeSelect(picked());
    mode.step();
    mode.choice = 1;
    press(mode, { punch: true });
    expect(mode.stage).toBe(1);
    const remembered = mode.choice;
    mode.choice = remembered ? 0 : 1;
    mode.back();
    expect([mode.stage, mode.done]).toEqual([0, null]);
    expect(mode.choice).toBe(1);
    expect(signs(mode).map((o) => o.frame!.image)).toEqual([8001, 8001]);
    // The route step picks up its remembered route again.
    press(mode, { punch: true });
    expect(mode.stage).toBe(1);
    expect(mode.choice).toBe(remembered);
  });

  it('draws the pick’s board slightly larger than the other one', () => {
    // The issue's mockup asks for two compact boards with the picked one
    // slightly larger. At the game's 1.5× art scale these sizes leave
    // the background visible, and the same spacing keeps the boards apart
    // on the 960px canvas when either one is active (authored, HPA-765).
    // Both stay on-canvas and follow the same step between their scales.
    const mode = new ModeSelect(picked());
    mode.step();
    // The remembered mode decides which board starts lit; whichever it
    // is, its board draws slightly larger than the other.
    const start = mode.choice;
    expect(signs(mode)[start].scale).toBe(0.85);
    expect(signs(mode)[1 - start].scale).toBe(0.8);
    mode.step({ right: true });
    expect(mode.choice).toBe(1 - start);
    expect(signs(mode)[mode.choice].scale).toBe(0.85);
    expect(signs(mode)[start].scale).toBe(0.8);
  });

  it('takes a tap on a board through the same pick a button confirms, with a cooldown', () => {
    const mode = new ModeSelect(picked());
    // Before the arm tick there is nothing to hit; after done nothing.
    expect(mode.tap(720, 394)).toBe(false);
    mode.step();
    // The right board’s centre — B.R. — picks and confirms it like a
    // button press does.
    expect(mode.tap(720, 394)).toBe(true);
    expect(mode.stage).toBe(1);
    // B.R.'s four routes hang beside each other under the mode's board —
    // CHAOS on ZAKU's lettered violet 8007 (HPA-770), LONG on PAC-HELO's
    // lettered green 8007 (HPA-1251).
    expect(signs(mode).map((o) => o.frame!.image)).toEqual([
      8006, 8006, 8007, 8007, 8001,
    ]);
    // A second tap within the 15-tick cooldown does not confirm the
    // overlapping route board immediately.
    for (let i = 0; i < 14; i++) mode.step();
    const mid = signs(mode).map(boxOf)[1];
    expect(mode.tap(mid.x + mid.w / 2, mid.y + mid.h / 2)).toBe(false);
    expect(mode.done).toBeNull();
    // Once the cooldown elapses, the ANOTHER route board lands its route.
    mode.step();
    expect(mode.tap(mid.x + mid.w / 2, mid.y + mid.h / 2)).toBe(true);
    expect(mode.done).toBe('br-another');
    expect(mode.tap(4, 394)).toBe(false);
  });

  it('forwards sounds queued by its finished background select', () => {
    const background = new CharacterSelect(undefined, true);
    background.done = ['ryuko', 'ryuko'];
    const mode = new ModeSelect(background);
    for (let i = 0; i < 10 && !mode.sounds.length; i++) mode.step();
    expect(mode.sounds).toContainEqual({ container: 'select', index: 1 });
  });

  it('pins MODE_BOARDS and the native route boards to the Chii sign actors and scripts', () => {
    const chii = scenarioOf('ryuko')[0] as Battle;
    const owners = chii.slots
      .filter(
        (s): s is NonNullable<typeof s> => s !== null && !(s.flags & 0x200),
      )
      .map((s) => ROSTER[s.player]);
    expect(owners.slice(0, 2)).toEqual(['zaku', 'pachelo']);
    expect(new Set(owners)).toEqual(new Set(['zaku', 'pachelo']));

    const spawnImage = (who: 'zaku' | 'pachelo', actorScript: number) => {
      const child = script(actorScript, who).events.find(
        (e) => e.op === 'spawn',
      );
      expect(child?.action).toBeDefined();
      return script(child!.action!, who).frames[0].image;
    };
    const otherLife = (who: 'zaku' | 'pachelo', actorScript: number) =>
      script(actorScript, who).events.find((e) => e.op === 'power')?.otherLife;

    // Mode boards match each Chii actor's Single Start sign script (75 -> 2 -> 8001).
    for (const [i, board] of MODE_BOARDS.entries()) {
      expect(board.who).toBe(owners[i]);
      expect(board.image).toBe(spawnImage(board.who, 75));
    }
    // Native route boards match script 80 (STORY, 5 -> 8005) and 83
    // (B.R., 8 -> 8006) and their exact power takes in zaku and pachelo —
    // only the SignRoute boards: the generated LONG route has no native
    // Chii sign or take (HPA-1251).
    const checkNative = (
      boards: readonly {
        who: 'zaku' | 'pachelo';
        image: number;
        route: string;
      }[],
      actorScript: 80 | 83,
    ) => {
      boards.forEach((board, r) => {
        expect(board.who).toBe(owners[r]);
        expect(board.image).toBe(spawnImage(board.who, actorScript));
        expect(-otherLife(board.who, actorScript)!).toBe(
          TAKES[board.route as keyof typeof TAKES],
        );
      });
    };
    checkNative([...routeBoards('ryuko', 'story')], 80);
    checkNative(
      routeBoards('ryuko', 'br').filter((b) => b.route in TAKES),
      83,
    );
    // The generated routes ride existing boards instead: boss B.R.
    // ANOTHER the PAC-HELO 8006 sign, CHAOS ZAKU's authored violet 8007
    // (HPA-770) and LONG PAC-HELO's authored green 8007 (HPA-1251).
    expect(routeBoards('zenka', 'br').map((b) => b.image)).toEqual([
      8006, 8007, 8007,
    ]);
    expect(routeBoards('ryuko', 'br').map((b) => b.image)).toEqual([
      8006, 8006, 8007, 8007,
    ]);
    // CHAOS keeps clear of every native sign: the image is ZAKU's own
    // authored 8007, no shared blank.
    expect(routeBoards('ryuko', 'br')[2]).toEqual({
      who: 'zaku',
      image: 8007,
      route: 'br-chaos',
    });
  });

  // A sign's drawn box, read off its object as the sprite draws it: the
  // display anchored centre-bottom, its scale growing from the top left.
  const boxOf = (o: { x: number; y: number; scale?: number }) => {
    const s = o.scale ?? 1;
    return {
      x: (o.x - 130) * 1.5,
      y: (o.y - 204) * 1.5,
      w: 390 * s,
      h: 306 * s,
    };
  };

  it('keeps every sign’s drawn box on-canvas and clear of the others', () => {
    // The pick's larger board must leave the others' boxes alone and stay
    // on the 960×720 canvas: the review caught the ~1.3× sign drawn
    // over the left board's tap area and past the canvas edge.
    const expectClear = (mode: ModeSelect) => {
      const boxes = signs(mode).map(boxOf);
      for (const b of boxes) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(960);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.y + b.h).toBeLessThanOrEqual(720);
      }
      // The route boards (the header board hangs above them) keep apart.
      const ordered = (mode.stage ? boxes.slice(0, -1) : boxes).sort(
        (a, b) => a.x - b.x,
      );
      for (let i = 1; i < ordered.length; i++)
        expect(ordered[i - 1].x + ordered[i - 1].w).toBeLessThanOrEqual(
          ordered[i].x,
        );
    };
    for (const pick of [0, 1]) {
      const mode = new ModeSelect(picked());
      mode.step();
      mode.choice = pick;
      mode.step();
      expectClear(mode);
      press(mode, { punch: true });
      // Every route pick's placement on the second step too.
      const count = signs(mode).length - (mode.stage ? 1 : 0);
      for (let route = 0; route < count; route++) {
        mode.choice = route;
        mode.step();
        expectClear(mode);
      }
    }
  });

  it('takes a tap on a board’s drawn edge through to its routes', () => {
    // A tap tests the same box the sign draws: its edge pixels pick the
    // board they cover — never the other sign (review, HPA-765): with
    // B.R. lit, (470,221) sat inside its drawn board but read STORY.
    for (const pick of [0, 1]) {
      const mode = new ModeSelect(picked());
      mode.step();
      mode.choice = pick;
      mode.step();
      const b = signs(mode).map(boxOf)[pick];
      // One pixel inside the lit board's inner top edge.
      const x = pick ? b.x + 1 : b.x + b.w - 1;
      expect(mode.tap(x, b.y + 1)).toBe(true);
      expect(mode.stage).toBe(1);
      // STORY's routes read 8005, B.R.'s 8006: the board tapped is the
      // mode whose routes opened.
      expect(
        signs(mode)
          .slice(0, 2)
          .map((o) => o.frame!.image),
      ).toEqual(Array(2).fill(pick ? 8006 : 8005));
    }
  });

  it('ignores taps in the boards’ gap and off them', () => {
    const mode = new ModeSelect(picked());
    mode.step();
    mode.choice = 1;
    mode.step();
    expect(mode.tap(470, 221)).toBe(false); // between the drawn boards
    expect(mode.tap(480, 394)).toBe(false); // the strip between them
    expect(mode.tap(480, 120)).toBe(false); // above them
    expect(mode.tap(4, 394)).toBe(false); // left of the first
    expect(mode.tap(956, 394)).toBe(false); // right of the last
    expect([mode.stage, mode.done]).toEqual([0, null]);
  });
});

// HPA-858: the bosses' selector — STORY confirms outright; B.R.
// opens its generated ANOTHER/CHAOS/LONG route step.
describe('mode select (authored, HPA-858 bosses)', () => {
  // A finished story select whose pick is the boss, for the menu to sit
  // over.
  const bossPicked = (who: (typeof BOSSES)[number]) => {
    const background = new CharacterSelect(undefined, true);
    background.done = [who, who];
    return background;
  };
  const signs = (mode: ModeSelect) =>
    mode.objects.filter((o) => o.alive && o.frame && o.container !== 'kgt');
  // A sign's drawn box, read off its object as the sprite draws it.
  const boxOf = (o: { x: number; y: number; scale?: number }) => {
    const s = o.scale ?? 1;
    return {
      x: (o.x - 130) * 1.5,
      y: (o.y - 204) * 1.5,
      w: 390 * s,
      h: 306 * s,
    };
  };
  // A fresh press: the tick before lets any held keys — and with them the
  // latch — go.
  const press = (mode: ModeSelect, input: Input) => run(mode, [{}, input]);

  it('confirms a boss’s first sign straight to STORY, with no route step', () => {
    for (const who of BOSSES) {
      const mode = new ModeSelect(bossPicked(who));
      mode.step({ punch: true }); // the pick's own button: the arm tick
      mode.choice = 0;
      press(mode, { punch: true });
      expect([mode.stage, mode.done]).toEqual([0, 'story']);
      // The mode boards stay up; no route boards opened.
      expect(signs(mode).map((o) => o.frame!.image)).toEqual([8001, 8001]);
    }
  });

  it('opens a boss’s B.R. sign onto its ANOTHER/CHAOS/LONG route step, by key and by tap', () => {
    for (const who of BOSSES) {
      const mode = new ModeSelect(bossPicked(who));
      mode.step();
      mode.choice = 1;
      press(mode, { punch: true });
      expect([mode.stage, mode.done]).toEqual([1, null]);
      // Three boards under the mode's smaller header: the generated
      // ANOTHER, CHAOS and LONG routes.
      expect(signs(mode).map((o) => o.frame!.image)).toEqual([
        8006, 8007, 8007, 8001,
      ]);
      mode.choice = 0;
      press(mode, { punch: true });
      expect(mode.done).toBe('boss-br');
    }
    // A tap on the LONG board lands the generated route.
    const tapped = new ModeSelect(bossPicked('shinz'));
    tapped.step();
    tapped.choice = 1;
    press(tapped, { punch: true });
    const long = signs(tapped).map(boxOf)[2];
    expect(tapped.tap(long.x + 1, long.y + 1)).toBe(true);
    expect(tapped.done).toBe('br-long');
  });

  it('backs a confirmed boss STORY pick out to the mode step, the pick kept', () => {
    const mode = new ModeSelect(bossPicked('shinz'));
    mode.step();
    mode.choice = 0;
    press(mode, { punch: true });
    expect(mode.done).toBe('story');
    mode.back();
    expect([mode.stage, mode.done, mode.choice]).toEqual([0, null, 0]);
    expect(signs(mode).map((o) => o.frame!.image)).toEqual([8001, 8001]);
    // The same sign confirms again.
    press(mode, { punch: true });
    expect(mode.done).toBe('story');
  });

  it('backs the boss B.R. route step out to the mode step, the pick kept', () => {
    const mode = new ModeSelect(bossPicked('shinz'));
    mode.step();
    mode.choice = 1;
    press(mode, { punch: true });
    expect([mode.stage, mode.done]).toEqual([1, null]);
    mode.back();
    expect([mode.stage, mode.done, mode.choice]).toEqual([0, null, 1]);
    expect(signs(mode).map((o) => o.frame!.image)).toEqual([8001, 8001]);
    // The same sign reopens the route step.
    press(mode, { punch: true });
    expect([mode.stage, mode.done]).toEqual([1, null]);
  });
});

// HPA-1251: the selector's generated routes — B.R. LONG beside ZERO and
// ANOTHER, the bosses' ANOTHER/CHAOS/LONG step — remembered by route value.
describe('mode select (HPA-1251 generated routes)', () => {
  // A finished story select whose pick is the given fighter, for the menu
  // to sit over.
  const picked = (who: Who = 'ryuko') => {
    if (who === 'ryuko') {
      const select = new CharacterSelect([[0, 0]], true);
      select.step();
      run(select, tap({ punch: true }));
      while (!select.done) select.step();
      return select;
    }
    const background = new CharacterSelect(undefined, true);
    background.done = [who, who];
    return background;
  };
  const signs = (mode: ModeSelect) =>
    mode.objects.filter((o) => o.alive && o.frame && o.container !== 'kgt');
  // A sign's drawn box, read off its object as the sprite draws it.
  const boxOf = (o: { x: number; y: number; scale?: number }) => {
    const s = o.scale ?? 1;
    return {
      x: (o.x - 130) * 1.5,
      y: (o.y - 204) * 1.5,
      w: 390 * s,
      h: 306 * s,
    };
  };
  const press = (mode: ModeSelect, input: Input) => run(mode, [{}, input]);
  // Confirm B.R. on the mode step (the first step() arms the screen).
  const toRoutes = (mode: ModeSelect) => {
    mode.step();
    mode.choice = 1;
    press(mode, { punch: true });
    expect(mode.stage).toBe(1);
  };

  it('offers STORY two routes, regular B.R. four and boss B.R. three; boss STORY confirms outright', () => {
    expect(routeBoards('ryuko', 'story').map((b) => b.route)).toEqual([
      'story-easy',
      'story-hard',
    ]);
    // CHAOS third as the ticket asks, LONG preserved behind it (HPA-770).
    expect(routeBoards('ryuko', 'br').map((b) => b.route)).toEqual([
      'br-zero',
      'br-another',
      'br-chaos',
      'br-long',
    ]);
    for (const boss of BOSSES) {
      expect(routeBoards(boss, 'br').map((b) => b.route)).toEqual([
        'boss-br',
        'br-chaos',
        'br-long',
      ]);
      // A boss's STORY picks on the mode step — no route boards at all.
      expect(routeBoards(boss, 'story')).toEqual([]);
    }
  });

  it('hangs PAC-HELO’s authored green 8007 board as the LONG sign', () => {
    expect(routeBoards('ryuko', 'br').at(-1)).toEqual({
      who: 'pachelo',
      image: 8007,
      route: 'br-long',
    });
    expect(routeBoards('dora', 'br').at(-1)).toEqual({
      who: 'pachelo',
      image: 8007,
      route: 'br-long',
    });
  });

  // A route's board index on the fighter's B.R. step, however many boards
  // the step offers — identified by route value, not pixels.
  const routeIndex = (who: Who, route: string) =>
    routeBoards(who, 'br').findIndex((b) => b.route === route);

  it('confirms B.R. CHAOS third and B.R. LONG behind it by key and by tap', () => {
    const mode = new ModeSelect(picked());
    toRoutes(mode);
    expect(signs(mode).map((o) => o.frame!.image)).toEqual([
      8006, 8006, 8007, 8007, 8001,
    ]);
    const chaos = routeIndex('ryuko', 'br-chaos');
    const long = routeIndex('ryuko', 'br-long');
    expect(chaos).toBe(2);
    expect(long).toBe(3);
    mode.choice = chaos;
    mode.step();
    // The lit violet board draws a size larger than its dim neighbours.
    expect(signs(mode)[chaos].scale).toBeGreaterThan(
      signs(mode)[chaos - 1].scale!,
    );
    // CHAOS's board is ZAKU's authored 8007 and LONG's PAC-HELO's; every
    // other route sign is a native Chii board (the header the mode's own
    // PAC-HELO 8001).
    expect(signs(mode).map((o) => o.container)).toEqual([
      'zaku',
      'pachelo',
      'zaku',
      'pachelo',
      'pachelo',
    ]);
    press(mode, { punch: true });
    expect(mode.done).toBe('br-chaos');

    // A tap on LONG's board lands its own route, not CHAOS.
    const tapped = new ModeSelect(picked());
    toRoutes(tapped);
    const box = signs(tapped).map(boxOf)[long];
    expect(tapped.tap(box.x + 1, box.y + 1)).toBe(true);
    expect(tapped.done).toBe('br-long');
  });

  it('steps any direction across the four B.R. boards, wrapping — no XOR', () => {
    const mode = new ModeSelect(picked());
    toRoutes(mode);
    const count = routeBoards('ryuko', 'br').length;
    expect(count).toBe(4);
    // Left/up step a board back, right/down forward — one each, wrapping,
    // so the chain ends where it started.
    const start = mode.choice;
    press(mode, { left: true });
    expect(mode.choice).toBe((start + count - 1) % count);
    press(mode, { jump: true }); // up
    expect(mode.choice).toBe((start + count - 2) % count);
    press(mode, { right: true });
    expect(mode.choice).toBe((start + count - 1) % count);
    press(mode, { crouch: true }); // down
    expect(mode.choice).toBe(start);
  });

  it('remembers the route by value: regular LONG resolves on the boss step and back', () => {
    // Regular B.R.: remember LONG.
    const regular = new ModeSelect(picked());
    toRoutes(regular);
    regular.choice = routeIndex('ryuko', 'br-long');
    press(regular, { punch: true });
    expect(regular.done).toBe('br-long');
    // A boss's three-board step resolves the remembered LONG where it
    // offers it — not an out-of-range index.
    const boss = new ModeSelect(picked('zenka'));
    toRoutes(boss);
    expect(boss.choice).toBe(routeIndex('zenka', 'br-long'));
    expect(boss.choice).toBe(2);
    expect(signs(boss)[2].scale).toBeGreaterThan(signs(boss)[1].scale!);
    // Back on a regular step the same value sits on its last board.
    const again = new ModeSelect(picked());
    toRoutes(again);
    expect(again.choice).toBe(routeIndex('ryuko', 'br-long'));
    // …and picking ANOTHER there is what the next boss step remembers —
    // absent from its boards, it falls back to the first (ANOTHER).
    again.choice = routeIndex('ryuko', 'br-another');
    press(again, { punch: true });
    expect(again.done).toBe('br-another');
    const last = new ModeSelect(picked('shinz'));
    toRoutes(last);
    expect(last.choice).toBe(0);
    press(last, { punch: true });
    expect(last.done).toBe('boss-br');
  });

  it('resolves remembered regular CHAOS on the boss step', () => {
    const regular = new ModeSelect(picked());
    toRoutes(regular);
    regular.choice = routeIndex('ryuko', 'br-chaos');
    press(regular, { punch: true });
    expect(regular.done).toBe('br-chaos');
    const boss = new ModeSelect(picked('zenka'));
    toRoutes(boss);
    expect(boss.choice).toBe(routeIndex('zenka', 'br-chaos'));
    expect(boss.choice).toBe(1);
    press(boss, { punch: true });
    expect(boss.done).toBe('br-chaos');
  });

  it('lays two, three and four boards on-canvas and clear of each other, lit and dim', () => {
    for (const count of [2, 3, 4]) {
      const { spots, scale, active } = signRow(count, 285);
      for (const pick of spots.keys()) {
        const boxes = spots.map((spot, i) => {
          const s = i === pick ? active : scale;
          return { x: spot.cx - 195 * s, y: spot.top, w: 390 * s, h: 306 * s };
        });
        for (const b of boxes) {
          expect(b.x, `${count} boards`).toBeGreaterThanOrEqual(0);
          expect(b.x + b.w, `${count} boards`).toBeLessThanOrEqual(960);
          expect(b.y, `${count} boards`).toBeGreaterThanOrEqual(0);
          expect(b.y + b.h, `${count} boards`).toBeLessThanOrEqual(720);
        }
        const ordered = [...boxes].sort((a, b) => a.x - b.x);
        for (let i = 1; i < ordered.length; i++)
          expect(
            ordered[i - 1].x + ordered[i - 1].w,
            `${count} boards`,
          ).toBeLessThanOrEqual(ordered[i].x);
      }
    }
  });
});

describe('mode select highlighted (HPA-1223)', () => {
  const picked = (who: Who = 'ryuko') => {
    const background = new CharacterSelect(undefined, true);
    background.done = [who, who];
    return background;
  };
  const press = (mode: ModeSelect, input: Input) => run(mode, [{}, input]);
  // Arm the screen, choose the mode sign at `index` and confirm it onto the
  // route step (a boss's STORY at index 0 confirms outright instead).
  const toRoutes = (mode: ModeSelect, index: number) => {
    mode.step();
    mode.choice = index;
    press(mode, { punch: true });
    expect(mode.stage).toBe(1);
  };

  it('names both mode signs on the first step', () => {
    const mode = new ModeSelect(picked());
    mode.step();
    mode.choice = 0;
    expect(mode.highlighted).toBe('story');
    mode.choice = 1;
    expect(mode.highlighted).toBe('br');
  });

  it('reads the same index by route on STORY, regular B.R. and boss B.R. boards', () => {
    const story = new ModeSelect(picked());
    toRoutes(story, 0);
    story.choice = 1;
    expect(story.highlighted).toBe('story-hard');

    const regular = new ModeSelect(picked());
    toRoutes(regular, 1);
    regular.choice = 1;
    expect(regular.highlighted).toBe('br-another');

    const boss = new ModeSelect(picked('zenka'));
    toRoutes(boss, 1);
    boss.choice = 1;
    expect(boss.highlighted).toBe('br-chaos');
    boss.choice = 2;
    expect(boss.highlighted).toBe('br-long');
    boss.choice = 0;
    expect(boss.highlighted).toBe('boss-br');
  });

  it('follows wrapping and the remembered route, and Back returns to the mode sign', () => {
    const mode = new ModeSelect(picked());
    toRoutes(mode, 1);
    mode.choice = 3;
    expect(mode.highlighted).toBe('br-long');
    press(mode, { right: true });
    expect(mode.choice).toBe(0);
    expect(mode.highlighted).toBe('br-zero');
    press(mode, { left: true });
    expect(mode.highlighted).toBe('br-long');
    press(mode, { punch: true });
    expect(mode.done).toBe('br-long');

    // The remembered route resolves by value on the next visit, boss boards
    // included, and Back hands back the confirmed mode sign.
    const boss = new ModeSelect(picked('shinz'));
    toRoutes(boss, 1);
    expect(boss.highlighted).toBe('br-long');
    boss.back();
    expect([boss.stage, boss.highlighted]).toEqual([0, 'br']);
  });
});

describe('continue screen (object type 13, 0x4084f0)', () => {
  const opened = () => {
    const screen = new Continue(continueDemo as Demo);
    screen.step();
    screen.step();
    return screen;
  };
  const cursor = (screen: Continue) => {
    const o = screen.objects.find((o) => o.container === 'kgt')!;
    return [o.x, o.y];
  };

  it('stands its cursor on YES, turns it over with a direction and chooses with a button', () => {
    const screen = opened();
    expect([cursor(screen), CONTINUE.items]).toEqual([
      [180, 158],
      [
        [180, 158],
        [180, 225],
      ],
    ]);
    // A held direction turns it once; the button waits for a release.
    run(screen, [
      { crouch: true },
      { crouch: true },
      { crouch: true, punch: true },
    ]);
    expect([screen.choice, screen.done, cursor(screen)]).toEqual([
      1,
      null,
      [180, 225],
    ]);
    run(screen, [{}, { punch: true }]);
    expect(screen.done).toBe('no');
    const yes = opened();
    yes.step({ kick: true });
    expect(yes.done).toBe('yes');
  });
});

// HPA-1082: Z-MEGA's cell (31) holds SHIN-Z too, and EX flips the form under
// the cursor.
describe('character select: two forms on one cell (HPA-1082)', () => {
  const Z_MEGA: [number, number] = [7, 3];
  const onZMega = (story = false) => {
    const select = new CharacterSelect([[...Z_MEGA], [...Z_MEGA]], story);
    select.step();
    return select;
  };
  // Whose face and lettering stand on a side.
  const faces = (select: CharacterSelect, side: number) => [
    ...new Set(
      select.objects
        .filter((o) => o.owner === side && o.container !== 'kgt')
        .map((o) => o.container),
    ),
  ];
  const tile = (select: CharacterSelect) =>
    select.twoForms.map(({ cell, forms, shown }) => [cell, forms, shown]);
  // 3-TIMES's cell, the other two-form one (HPA-1080), which these leave be.
  const TIMES = [29, ['times', 'fivetimes'], 0];
  const zMegaTile = (select: CharacterSelect) =>
    select.twoForms.find(({ cell }) => cell === 31)!.shown;

  it('flips the portrait, the chip and the tile on a fresh EX press, and back', () => {
    const select = onZMega();
    const forms = ['zmega', 'shinz'];
    expect(select.hover).toEqual([31, 31]);
    expect(tile(select)).toEqual([TIMES, [31, forms, 0]]);
    // The chip is the driven side's alone.
    expect([select.chip(0), select.chip(1)]).toEqual([{ forms, lit: 0 }, null]);
    // SHIN-Z's face takes the other's place at once.
    select.step({ ex: true });
    expect([select.hover[0], faces(select, 0)]).toEqual([31, ['shinz']]);
    expect(faces(select, 1)).toEqual(['zmega']);
    expect(select.chip(0)).toEqual({ forms, lit: 1 });
    expect(tile(select)).toEqual([TIMES, [31, forms, 1]]);
    // Held, it does not repeat.
    for (let t = 0; t < 120; t++) select.step({ ex: true });
    expect([select.chip(0)!.lit, faces(select, 0)]).toEqual([1, ['shinz']]);
    run(select, [{}, { ex: true }, {}]);
    expect([select.chip(0)!.lit, faces(select, 0)]).toEqual([0, ['zmega']]);
    expect(tile(select)).toEqual([TIMES, [31, forms, 0]]);
  });

  // 5-TIMES's aura (spec.json `ui.aura`): the ring of drawings behind him.
  it.each([0, 1])(
    'burns 5-TIMES’s aura behind him on side %i alone',
    (side) => {
      const select = new CharacterSelect(
        [
          [5, 3],
          [5, 3],
        ],
        false,
        null,
        true,
      );
      select.step();
      const ex = (): [Input, Input] =>
        side ? [{}, { ex: true }] : [{ ex: true }, {}];
      const aura = () =>
        select.objects.filter(
          ({ frame }) => frame && frame.image >= 8100 && frame.image < 8108,
        );
      select.step(...ex());
      const seen = new Set<number>();
      for (let t = 0; t < 80; t++) {
        select.step();
        const [flames, ...more] = aura();
        if (!flames) continue;
        seen.add(flames.frame!.image);
        const face = select.objects.find(
          (o) => o.owner === side && o.frame?.image === 113,
        );
        expect(more).toEqual([]);
        expect([flames.owner, flames.facing]).toEqual([side, side ? -1 : 1]);
        if (face) {
          expect([flames.x, flames.y]).toEqual([face.x, face.y]);
          expect(flames.z).toBeLessThan(face.z);
        }
      }
      expect(seen.size).toBe(8);
      // It goes out with him, as the form flips back.
      select.step(...ex());
      expect(aura()).toEqual([]);
    },
  );

  it('takes a button pressed on the tick after a flip, for each side', () => {
    const select = onZMega();
    select.step({ ex: true });
    select.step({ punch: true });
    expect(select.decided).toEqual([true, false]);
    run(select, [{}, { ex: true }]);
    select.step({ punch: true });
    expect(select.decided).toEqual([true, true]);
    while (!select.done) select.step();
    expect(select.done).toEqual(['shinz', 'shinz']);

    const joined = new CharacterSelect(
      [[...Z_MEGA], [...Z_MEGA]],
      false,
      null,
      true,
    );
    joined.step();
    joined.step({}, { ex: true });
    joined.step({}, { punch: true });
    expect(joined.decided).toEqual([false, true]);
  });

  it('never chooses and never joins 2P, whose EX drives the solo side too', () => {
    const select = onZMega();
    run(select, [...tap({ ex: true }), {}]);
    select.step({}, { ex: true });
    select.step();
    expect([select.joined, select.decided]).toEqual([false, [false, false]]);
    expect(faces(select, 0)).toEqual(['zmega']);
  });

  it('picks the lit form in the key’s palette, the 2P side starting on the base', () => {
    const select = onZMega();
    run(select, [{ ex: true }, { ex: true }]);
    // J chooses SHIN-Z while EX is still held: no fresh press for 2P.
    select.step({ ex: true, punch: true });
    run(select, [{ ex: true }, { ex: true }]);
    expect([select.decided, select.palettes]).toEqual([
      [true, false],
      [3, 0],
    ]);
    expect([select.chip(0), select.chip(1)!.lit]).toEqual([null, 0]);
    // EX now flips the 2P side alone, and the tile follows it.
    run(select, [{}, { ex: true }, {}]);
    expect([faces(select, 0), faces(select, 1)]).toEqual([
      ['shinz'],
      ['shinz'],
    ]);
    run(select, [{ ex: true }, {}]);
    expect([faces(select, 0), faces(select, 1)]).toEqual([
      ['shinz'],
      ['zmega'],
    ]);
    select.step({ punch: true });
    while (!select.done) select.step();
    expect(select.done).toEqual(['shinz', 'zmega']);
  });

  it('keeps each joined side its own form, the tile showing the one last lit', () => {
    const select = onZMega();
    run(select, [{}]);
    select.step({}, { punch: true });
    run(select, [{}, {}]);
    expect(select.joined).toBe(true);
    select.step({}, { ex: true });
    select.step();
    expect([select.chip(0)!.lit, select.chip(1)!.lit]).toEqual([0, 1]);
    expect([faces(select, 0), faces(select, 1)]).toEqual([
      ['zmega'],
      ['shinz'],
    ]);
    expect(zMegaTile(select)).toBe(1);
    // 1P leaves and comes back: entering lights its base on the tile.
    run(select, [{ right: true }, {}]);
    expect([select.chip(0), zMegaTile(select)]).toEqual([null, 1]);
    run(select, [{ left: true }, {}]);
    expect([faces(select, 0), zMegaTile(select)]).toEqual([['zmega'], 0]);
    // 2P leaves and comes back, to the form it left there.
    select.step({}, { right: true });
    select.step();
    select.step({}, { left: true });
    select.step();
    expect([faces(select, 1), zMegaTile(select)]).toEqual([['shinz'], 1]);
    // Leaving keeps the tile.
    select.step({}, { right: true });
    select.step();
    expect(zMegaTile(select)).toBe(1);
    select.step({}, { left: true });
    select.step();
    select.step({ punch: true });
    // Decided, a side's EX does nothing.
    run(select, [{ ex: true }, {}]);
    expect(faces(select, 0)).toEqual(['zmega']);
    select.step({}, { punch: true });
    while (!select.done) select.step();
    expect(select.done).toEqual(['zmega', 'shinz']);
    // A new visit starts on the base.
    expect(onZMega().chip(0)!.lit).toBe(0);
  });

  // His face turns to a locked silhouette in the original's VS single (global
  // 3 above 40, its action 78), which the export drops.
  it('shows SHIN-Z’s own face in VS single as in story', () => {
    for (const story of [false, true]) {
      const select = onZMega(story);
      run(select, [...tap({ ex: true }), {}]);
      for (let t = 0; t < 60; t++) select.step();
      expect(
        [76, 75].map((a) => shown(select, 'shinz', a)?.frame?.image),
      ).toEqual([318, 323]);
      expect(shown(select, 'shinz', 78)).toBeUndefined();
    }
  });

  it('flips story mode’s cursor too', () => {
    const select = onZMega(true);
    expect([select.chip(0)!.lit, select.chip(1)]).toEqual([0, null]);
    run(select, [...tap({ ex: true }), {}]);
    expect([select.chip(0)!.lit, faces(select, 0)]).toEqual([1, ['shinz']]);
    select.step({ punch: true });
    expect([select.chip(0), select.chip(1)]).toEqual([null, null]);
    while (!select.done) select.step();
    expect(select.done).toEqual(['shinz', 'shinz']);
  });

  it('offers no second form in TEAM VS, where SHIN-Z has no card', () => {
    const team = new CharacterSelect(
      [[...Z_MEGA], [0, 0]],
      false,
      teamDemo as Demo,
    );
    team.step();
    run(team, [...tap({ ex: true }), {}]);
    expect([team.twoForms, team.chip(0), team.hover[0]]).toEqual([
      [],
      null,
      31,
    ]);
    run(team, tap({ punch: true }));
    expect(team.members[0]).toEqual([31]);
    expect(team.teams[0].map(({ who }) => who)).toEqual(['zmega']);
  });
});
