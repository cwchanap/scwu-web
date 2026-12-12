import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('keeps authoring binaries in DVC and runtime inputs in Git', () => {
  const tracked = execFileSync(
    'git',
    ['ls-files', '-z', '--', 'art/', 'art.dvc'],
    {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      encoding: 'utf8',
    },
  )
    .split('\0')
    .filter(Boolean);
  const isGame = (path: string) => /^art\/[^/]+\/game\//.test(path);
  const forbidden = tracked.filter(
    (path) => /\.(png|wav)$/i.test(path) && !isGame(path),
  );
  const runtimePointers = tracked.filter(
    (path) =>
      /\.dvc$/i.test(path) &&
      (isGame(path) ||
        /^art\/[^/]+\/game\.dvc$/i.test(path) ||
        path === 'art.dvc' ||
        (/^art\/[^/]+\.dvc$/i.test(path) && !/\.(png|wav)\.dvc$/i.test(path))),
  );
  expect(forbidden, 'authoring binary paths in Git').toEqual([]);
  expect(
    runtimePointers,
    'DVC pointers covering runtime inputs or whole art/subjects',
  ).toEqual([]);
});
