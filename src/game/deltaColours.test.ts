import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { script } from './animations';
import type { ObjectKey } from './animations';
import { CHARACTERS, phaseOf, swapsOf } from './characters';
import type { Who } from './characters';
import {
  GENERATED_PALETTE_BASE,
  GENERATED_PALETTE_COUNT,
  generatedColor,
} from './palettes';
import { itWithArt } from './testing';

// DELTA's colours (HPA-1011): his eight schemes (art/delta/game/ui/palettes.json)
// recolour his drawings, his portrait and the effects that wear his lance's
// colours, and the colour swaps of the rules (the two crystals' dark tell and
// white recall, BLASTER's lit vents) read the colours a drawing shows after its
// scheme (scene.ts: `swapped` runs on `paletted`'s result). So every swap's key
// must come through every scheme as it is, and no scheme may paint another colour
// onto one; the swaps' own colours must be none a scheme or a drawing has, or a
// tell would not read. scene.test.ts runs the same chain on the scene's textures.
const SCHEMES = 8;
// The lance's third tone in the disc LANCE WALL spins (fx.py BLADE): a shade of
// the white no scheme has a row for, so every scheme leaves it as it is.
const DISC_SHADE = 0x686070;
// His HUD face keeps its colours in every scheme and wears his crystals' green
// (the HUD never swaps it).
const { ui } = JSON.parse(readFileSync('art/delta/game/spec.json', 'utf8')) as {
  ui: { hudFaceImages: number[] };
};
const { palettes } = CHARACTERS.delta;
const swaps = swapsOf('delta')!;

// What scheme `scheme` paints `color`: its row of the table, or the colour itself
// (scene.ts paletted: a colour with no row is kept).
const paint = (scheme: number, color: number) =>
  palettes.find((row) => row[0] === color)?.[scheme] ?? color;

// The crystals' and the vents' colours, which the swaps turn, and what they turn
// them to.
const colors = Object.values(swaps.colors).flat();
const keys = new Set(colors.map(([from]) => from));
const targets = new Set(
  colors.map(([, to]) => to).filter((to) => !keys.has(to)),
);

describe("DELTA's colours (HPA-1011)", () => {
  it('turns two crystal greens and two vent greys, in every swap he has', () => {
    expect([...keys].sort((a, b) => a - b)).toEqual([
      0x18a048, 0x383850, 0x38e068, 0x606078,
    ]);
    // BLASTER's lit vents turn the greys, the memory's tell and the recall's
    // white the greens, and each together as one table (rules colorSwap).
    expect(Object.keys(swaps.colors).sort()).toEqual([
      'dark',
      'dark+vents',
      'vents',
      'white',
      'white+vents',
    ]);
    const spec = phaseOf('delta')!;
    expect(spec.swap).toBe('vents');
    expect(spec.tint).toBeDefined();
    // The lit shadow of the vents is the crystals' light green; a table has
    // each colour once, so it never turns that again.
    for (const [name, pairs] of Object.entries(swaps.colors))
      expect(new Set(pairs.map(([from]) => from)).size, name).toBe(
        pairs.length,
      );
  });

  it('gives every colour a row of eight schemes', () => {
    expect(palettes.length).toBeGreaterThan(0);
    for (const row of palettes) expect(row, `${row[0]}`).toHaveLength(SCHEMES);
  });

  it('keeps each crystal and vent colour as it is in all eight schemes, and paints none onto one', () => {
    for (let scheme = 0; scheme < SCHEMES; scheme++) {
      for (const key of keys)
        expect(paint(scheme, key), `scheme ${scheme} ${key.toString(16)}`).toBe(
          key,
        );
      // A colour a scheme turned into a key would be swapped with the key's
      // own pixels: the crystal's tell would read in his suit.
      for (const [from] of palettes)
        if (keys.has(paint(scheme, from)))
          expect(from, `scheme ${scheme}`).toBe(paint(scheme, from));
    }
  });

  it("gives the swaps' own colours to no scheme and no colour of the table, so a tell reads in every scheme", () => {
    const named = new Set(palettes.flat());
    for (const target of targets)
      expect(named.has(target), target.toString(16)).toBe(false);
  });

  // The drawings' own pixels (PIL, as the exporter's tests read them): each
  // image's count of every colour it shows. His portrait takes his schemes; the
  // effects (sparks, beams, the aura) keep their own colours, and so does his
  // HUD face; LANCE WALL's disc spins the lance's colours, so it wears them.
  describe('on his art', () => {
    const images = CHARACTERS.delta.images.filter((image) =>
      image.filename.startsWith('delta/'),
    );
    const worn = (own: boolean) =>
      images.filter((image) => Boolean(image.own) === own);
    const count = (files: string[]) =>
      JSON.parse(
        execFileSync(
          'python3',
          [
            '-c',
            [
              'import json, sys',
              'from PIL import Image',
              'out = {}',
              'for f in json.loads(sys.argv[1]):',
              '    im = Image.open("public/assets/" + f).convert("RGBA")',
              '    out[f] = {(r << 16) | (g << 8) | b: n for n, (r, g, b, a) in im.getcolors(1 << 24) if a == 255}',
              'print(json.dumps(out))',
            ].join('\n'),
            JSON.stringify(files),
          ],
          { encoding: 'utf8', maxBuffer: 1 << 28 },
        ),
      ) as Record<string, Record<string, number>>;

    itWithArt(
      'recolours every colour of his drawings and portrait, and carries each crystal and vent pixel through every scheme',
      () => {
        const schemed = worn(false);
        const shown = count(schemed.map((image) => image.filename));
        const rows = new Set(palettes.map((row) => row[0]));
        let carried = 0;
        for (const image of schemed) {
          const own = shown[image.filename];
          for (const color of Object.keys(own).map(Number))
            expect(
              rows.has(color) || color === DISC_SHADE,
              `${image.filename} ${color.toString(16)}`,
            ).toBe(true);
          for (const key of keys) carried += own[key] ?? 0;
          for (let scheme = 1; scheme < SCHEMES; scheme++) {
            // The pixels each key finds after the scheme are the pixels it
            // found before it: no scheme took one away or added one.
            const after: Record<number, number> = {};
            for (const [color, n] of Object.entries(own))
              after[paint(scheme, Number(color))] =
                (after[paint(scheme, Number(color))] ?? 0) + n;
            for (const key of keys)
              expect(
                after[key] ?? 0,
                `${image.filename} scheme ${scheme} ${key.toString(16)}`,
              ).toBe(own[key] ?? 0);
            // The swaps' colours are in no drawing of his.
            for (const target of targets) expect(after[target] ?? 0).toBe(0);
          }
        }
        // Many pixels of them, in drawings with and without the helmet.
        expect(carried).toBeGreaterThan(1000);
      },
    );

    itWithArt(
      'recolours the lance wall’s disc with the lance, in every scheme',
      () => {
        const disc = [
          ...new Set(
            script('17051' as ObjectKey, 'delta').frames.map(
              (frame) => frame.image,
            ),
          ),
        ];
        expect(disc.length).toBeGreaterThan(0);
        const wears = images.filter((image) => disc.includes(image.index));
        expect(wears.map((image) => Boolean(image.own))).toEqual(
          wears.map(() => false),
        );
        const shown = count(wears.map((image) => image.filename));
        for (const image of wears) {
          const own = shown[image.filename];
          // Its red, white and steel are the lance's, which a scheme repaints.
          const moves = (scheme: number) =>
            Object.keys(own).filter(
              (color) => paint(scheme, Number(color)) !== Number(color),
            ).length;
          expect(moves(0)).toBe(0);
          for (let scheme = 1; scheme < SCHEMES; scheme++)
            expect(
              moves(scheme),
              `${image.filename} scheme ${scheme}`,
            ).toBeGreaterThan(0);
        }
      },
    );

    // His HUD face is his helmet, one drawing under the three images the HUD's
    // face cycle shows (2000 to 2002), in every scheme and in BLASTER (hud.test.ts).
    itWithArt('draws his three HUD face images from one drawing', () => {
      const files = ui.hudFaceImages.map((index) =>
        readFileSync(`public/assets/delta/${index}.png`),
      );
      expect(ui.hudFaceImages).toEqual([2000, 2001, 2002]);
      for (const file of files)
        expect(
          file.equals(readFileSync('art/delta/game/ui/hud-face.png')),
        ).toBe(true);
    });

    itWithArt(
      'leaves his effects and his HUD face the colours they were drawn in',
      () => {
        const own = worn(true).filter(
          (image) => !ui.hudFaceImages.includes(image.index),
        );
        expect(own.length).toBeGreaterThan(30);
        const shown = count(own.map((image) => image.filename));
        // The swaps' keys are not in any of them, so a tell or the lit vents
        // never reach one.
        for (const image of own)
          for (const key of keys)
            expect(shown[image.filename][key] ?? 0, image.filename).toBe(0);
      },
    );
  });
});

// Authored (owner, 25 Dec 2026): a gauntlet's CPU seats wear the generated
// schemes, which keep each swap's key (scene.ts paletted). In none of them may
// another colour turn into a key, which the swap would then repaint, or into a
// swap's own colour, which would hide the tell.
describe('the generated schemes of every fighter with colour swaps', () => {
  const swapped = (Object.keys(CHARACTERS) as Who[]).filter((who) =>
    swapsOf(who),
  );

  it('covers SHUWA, TOPPA and DELTA', () => {
    expect(swapped).toEqual(
      expect.arrayContaining(['shuwa', 'toppa', 'delta']),
    );
  });

  it.each(swapped)('paints none of %s’s colours onto a swap’s', (who) => {
    const pairs = Object.values(swapsOf(who)!.colors).flat();
    const kept = new Set(pairs.map(([from]) => from));
    const used = new Set(pairs.flat());
    for (let i = 0; i < GENERATED_PALETTE_COUNT; i++) {
      const scheme = GENERATED_PALETTE_BASE + i;
      for (const [from] of CHARACTERS[who].palettes)
        if (!kept.has(from))
          expect(
            used.has(generatedColor(from, scheme)),
            `scheme ${scheme} ${from.toString(16)}`,
          ).toBe(false);
    }
  });
});
