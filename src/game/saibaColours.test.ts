import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { script } from './animations';
import type { ObjectKey } from './animations';
import { CHARACTERS } from './characters';
import { itWithArt } from './testing';

// SAIBA's colours (HPA-1053): her eight schemes (art/saiba/game/ui/palettes.json)
// recolour her coat, skirt and boots, and her robe's trim and cuirass, in both
// forms and on her portrait. Her wings, halo and the two cats are never repainted.
const SCHEMES = 8;
const { palettes, images } = CHARACTERS.saiba;
const rows = new Map(palettes.map((row) => [row[0], row]));
// A colour some scheme repaints.
const worn = (color: number) => new Set(rows.get(color)).size > 1;
const PORTRAIT = 419;

const hers = images.filter((image) => image.filename.startsWith('saiba/'));
// The drawings that take a scheme; the others (`own`) keep their colours.
const schemed = hers.filter((image) => !image.own);
const named = (key: string) =>
  new Set(script(key as ObjectKey, 'saiba').frames.map((frame) => frame.image));

// Each file's opaque pixels of every colour (PIL, as the exporter's tests read
// them), those of its top `rows` rows alone when given.
const count = (files: string[], top = 0) =>
  JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        [
          'import json, sys',
          'from PIL import Image',
          'out = {}',
          'top = int(sys.argv[2])',
          'for f in json.loads(sys.argv[1]):',
          '    im = Image.open("public/assets/" + f).convert("RGBA")',
          '    im = im.crop((0, 0, im.width, top or im.height))',
          '    out[f] = {(r << 16) | (g << 8) | b: n for n, (r, g, b, a) in im.getcolors(1 << 24) if a}',
          'print(json.dumps(out))',
        ].join('\n'),
        JSON.stringify(files),
        `${top}`,
      ],
      { encoding: 'utf8', maxBuffer: 1 << 28 },
    ),
  ) as Record<string, Record<string, number>>;
const wornPixels = (own: Record<string, number>) =>
  Object.entries(own).reduce((n, [c, k]) => n + (worn(Number(c)) ? k : 0), 0);

describe('SAIBA’s colours (HPA-1053)', () => {
  it('gives every colour a row of eight schemes, and each scheme its own coat and trim', () => {
    for (const row of palettes) expect(row, `${row[0]}`).toHaveLength(SCHEMES);
    // The robe trim's gold, a shade off the halo's F8C830, which stays.
    expect(new Set(rows.get(0xf8c030)).size).toBe(SCHEMES);
    expect(worn(0xf8c830)).toBe(false);
  });

  itWithArt('recolours both forms and her portrait in every scheme', () => {
    // Her idle, the sword chain's first cut and three six-wing moves.
    const forms = [
      new Set([CHARACTERS.saiba.clips.idle[0].image]),
      ...['178', '19000', '19005', '19045'].map(named),
    ].map((drawings) => schemed.filter((image) => drawings.has(image.index)));
    const portrait = schemed.find((image) => image.index === PORTRAIT)!;
    const shown = count(
      [portrait, ...forms.flat()].map((image) => image.filename),
    );
    // No colour of theirs is missing from the table.
    for (const [file, own] of Object.entries(shown))
      for (const color of Object.keys(own).map(Number))
        expect(rows.has(color), `${file} ${color.toString(16)}`).toBe(true);
    expect(wornPixels(shown[portrait.filename])).toBeGreaterThan(4000);
    for (const form of forms) {
      expect(form.length).toBeGreaterThan(0);
      for (const { filename } of form)
        expect(wornPixels(shown[filename]), filename).toBeGreaterThan(300);
    }
  });

  itWithArt(
    'never repaints an effect, a cat, the wings’ burst or the halo',
    () => {
      const own = hers.filter((image) => image.own);
      expect(own.length).toBeGreaterThan(80);
      const shown = count(own.map((image) => image.filename));
      for (const image of own)
        expect(wornPixels(shown[image.filename]), image.filename).toBe(0);
      // Both cats, as they run and as they cling, are among them.
      for (const key of ['19110', '19111'])
        for (const index of named(key))
          expect(
            index === 8191 || own.some((image) => image.index === index),
            `${key} ${index}`,
          ).toBe(true);
      // The portrait's top 74 rows are halo, sword and wing tips.
      const { filename } = hers.find((image) => image.index === PORTRAIT)!;
      expect(wornPixels(count([filename], 74)[filename])).toBe(0);
    },
  );
});
