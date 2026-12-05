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

const runHook = (directories: string[]) => {
  const root = mkdtempSync(join(tmpdir(), 'scwu-pre-commit-'));
  try {
    const bin = join(root, 'bin');
    const log = join(root, 'bun.log');
    mkdirSync(bin);
    const bun = join(bin, 'bun');
    writeFileSync(
      bun,
      '#!/bin/sh\nprintf \'%s CI=%s\\n\' "$*" "${CI-}" >> "$BUN_LOG"\n',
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
  it.each([[[]], [['src/game/generated']], [['src/game/__fixtures__']]])(
    'skips data-dependent checks with a clear message when export outputs are missing: %j',
    (directories) => {
      const run = runHook(directories);
      expect(run.status).toBe(0);
      expect(run.stderr).toBe('');
      expect(run.log).toBe('run format:check CI=\nrun lint CI=\n');
      expect(run.stdout).toContain('skipping');
      expect(run.stdout).toContain('src/game/generated');
      expect(run.stdout).toContain('src/game/__fixtures__');
      expect(run.stdout).toContain('CI');
    },
  );

  it('runs typecheck and CI-mode tests when generated data and fixtures are present', () => {
    const run = runHook(['src/game/generated', 'src/game/__fixtures__']);
    expect(run.status).toBe(0);
    expect(run.stderr).toBe('');
    expect(run.log).toBe(
      'run format:check CI=\nrun lint CI=\nrun check CI=\nrun test CI=true\n',
    );
    expect(run.stdout).not.toContain('skipping');
  });
});
