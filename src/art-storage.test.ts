import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Git holds the text files and DVC pointers under art/. Whole subjects,
// game/ and ui/ include metadata, so they cannot be directory targets.
const artBinary = /\.(png|wav|mp3)$/i;

export function findArtStorageViolations(tracked: string[]): string[] {
  return tracked.filter((path) => {
    if (!/\.dvc$/i.test(path)) return artBinary.test(path);
    const target = path.slice(0, -4);
    if (artBinary.test(target)) return false;
    return (
      /^art(?:\/[^/]+(?:\/game(?:\/ui)?)?)?$/i.test(target) ||
      /\.[^./]+$/.test(target)
    );
  });
}

describe('findArtStorageViolations', () => {
  it.each([
    'art/shuwa/sprites/idle.PNG',
    'art/toppa/fx/boom.WAV',
    'art/stages/game/deck.mp3',
    'art/stages/source/track.MP3',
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
    'art/stages/game/deck.mp3.dvc',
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
