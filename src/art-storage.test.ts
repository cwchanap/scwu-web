import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Every PNG and WAV under art/ is a DVC payload, the game/ files the exporter
// reads included; Git holds their pointers and all text. A pointer may not
// cover text: not art/ or a subject as a whole, nor a whole game/ folder or
// its ui/ (the spec, palettes.json and the other JSON the exporter reads),
// nor a single file other than a PNG or WAV.
export function findArtStorageViolations(tracked: string[]): string[] {
  return tracked.filter(
    (path) =>
      /\.(png|wav)$/i.test(path) ||
      /^art\.dvc$/i.test(path) ||
      /^art\/[^/]+\/game(\/ui)?\.dvc$/i.test(path) ||
      (/^art\/.*\.[^./]+\.dvc$/i.test(path) &&
        !/\.(png|wav)\.dvc$/i.test(path)) ||
      (/^art\/[^/]+\.dvc$/i.test(path) && !/\.(png|wav)\.dvc$/i.test(path)),
  );
}

describe('findArtStorageViolations', () => {
  it.each([
    'art/shuwa/sprites/idle.PNG',
    'art/toppa/fx/boom.WAV',
    'art/newfighter/sprites/idle.png',
    'art/shuwa/game/drawings/idle.png',
    'art/hud/game/en-700.PNG',
    'art/shuwa/game/sound/voice-ko.wav',
    'art/shuwa/game.dvc',
    'art/shuwa/game/ui.dvc',
    'art/shuwa/game/spec.json.dvc',
    'art/toppa/game/ui/palettes.json.dvc',
    'art/shuwa/README.md.dvc',
    'art.dvc',
    'art.DVC',
    'art/shuwa.dvc',
  ])('flags %s', (path) => {
    expect(findArtStorageViolations([path])).toEqual([path]);
  });

  it.each([
    'art/shuwa/game/drawings.dvc',
    'art/shuwa/game/ui/tile.png.dvc',
    'art/shuwa/game/spec.json',
    'art/shuwa/sprites/idle.png.dvc',
    'art/shuwa/sprites/idle.PNG.dvc',
    'art/shuwa/refs.dvc',
    'art/shuwa/sprites/anchors.json',
  ])('allows %s', (path) => {
    expect(findArtStorageViolations([path])).toEqual([]);
  });
});

it('keeps every art binary in DVC and its pointers and text in Git', () => {
  const tracked = execFileSync(
    'git',
    ['ls-files', '-z', '--', 'art/', ':(icase)art.dvc'],
    {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      encoding: 'utf8',
    },
  )
    .split('\0')
    .filter(Boolean);
  expect(findArtStorageViolations(tracked)).toEqual([]);
});
