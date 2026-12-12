import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

export function findArtStorageViolations(tracked: string[]): string[] {
  const isGame = (path: string) => /^art\/[^/]+\/game\//.test(path);
  return tracked.filter(
    (path) =>
      (/\.(png|wav)$/i.test(path) && !isGame(path)) ||
      (/\.dvc$/i.test(path) &&
        (isGame(path) ||
          /^art\/[^/]+\/game\.dvc$/i.test(path) ||
          /^art\.dvc$/i.test(path) ||
          (/^art\/[^/]+\.dvc$/i.test(path) &&
            !/\.(png|wav)\.dvc$/i.test(path)))),
  );
}

describe('findArtStorageViolations', () => {
  it.each([
    'art/shuwa/sprites/idle.PNG',
    'art/toppa/fx/boom.WAV',
    'art/newfighter/sprites/idle.png',
    'art/shuwa/game/drawings/idle.png.dvc',
    'art/shuwa/game.dvc',
    'art.dvc',
    'art.DVC',
    'art/shuwa.dvc',
  ])('flags %s', (path) => {
    expect(findArtStorageViolations([path])).toEqual([path]);
  });

  it.each([
    'art/shuwa/game/drawings/idle.png',
    'art/shuwa/game/spec.json',
    'art/shuwa/sprites/idle.png.dvc',
    'art/shuwa/sprites/idle.PNG.dvc',
    'art/shuwa/refs.dvc',
    'art/shuwa/sprites/anchors.json',
  ])('allows %s', (path) => {
    expect(findArtStorageViolations([path])).toEqual([]);
  });
});

it('keeps authoring binaries in DVC and runtime inputs in Git', () => {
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
