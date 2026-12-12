import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const hook = fileURLToPath(new URL('../.husky/pre-commit', import.meta.url));

const runHook = (directories: string[], fail = '') => {
  const root = mkdtempSync(join(tmpdir(), 'scwu-pre-commit-'));
  try {
    const bin = join(root, 'bin');
    const log = join(root, 'bun.log');
    mkdirSync(bin);
    const bun = join(bin, 'bun');
    writeFileSync(
      bun,
      `#!/bin/sh
printf '%s CI=%s\\n' "$*" "$CI" >> "$BUN_LOG"
if [ -n "$FAIL" ] && [ "$*" = "$FAIL" ]; then exit 1; fi
`,
    );
    chmodSync(bun, 0o755);
    for (const directory of directories)
      mkdirSync(join(root, directory), { recursive: true });
    const run = spawnSync('sh', [hook], {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        BUN_LOG: log,
        FAIL: fail,
        CI: '',
        PATH: `${bin}:${process.env.PATH ?? ''}`,
      },
    });
    return {
      ...run,
      log: existsSync(log) ? readFileSync(log, 'utf8') : '',
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

describe('pre-commit hook', () => {
  const commands = ['run format:check', 'run lint', 'run test:fast'];
  const log = (steps: string[]) =>
    steps.map((step) => `${step} CI=\n`).join('');

  it.each([
    [[]],
    [['src/game/generated']],
    [['src/game/__fixtures__']],
    [['src/game/generated', 'src/game/__fixtures__']],
  ])(
    'runs only formatting, lint and fast tests with directories %j',
    (directories) => {
      const run = runHook(directories);
      expect(run.status).toBe(0);
      expect(run.stderr).toBe('');
      expect(run.stdout).toBe('');
      expect(run.log).toBe(log(commands));
    },
  );

  it.each(commands)('stops when bun %s fails', (command) => {
    const run = runHook([], command);
    expect(run.status).toBe(1);
    expect(run.log).toBe(log(commands.slice(0, commands.indexOf(command) + 1)));
  });
});
