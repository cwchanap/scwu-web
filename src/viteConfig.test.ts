import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isFileLoadingAllowed, resolveConfig } from 'vite';
import fast from '../vitest.fast.config';

const root = fileURLToPath(new URL('..', import.meta.url));
const loadConfig = () =>
  resolveConfig(
    { root, configFile: resolve(root, 'vite.config.ts'), logLevel: 'silent' },
    'serve',
  );

describe('Vitest defaults', () => {
  it('bounds run and watch workers without narrowing full discovery', async () => {
    expect((await loadConfig()).test).toMatchObject({
      include: ['src/**/*.test.ts'],
      maxWorkers: 2,
      isolate: false,
    });
  });

  it('keeps the one-worker hook suite explicit and separate', () => {
    expect(fast.test).toMatchObject({
      maxWorkers: 1,
      testTimeout: 120000,
      include: [
        'src/achievements/toast.test.ts',
        'src/art-storage.test.ts',
        'src/game/cheats.test.ts',
        'src/game/input.test.ts',
        'src/game/packData.test.ts',
        'src/game/palettes.test.ts',
        'src/menu-contrast.test.ts',
        'src/preCommit.test.ts',
        'src/viteConfig.test.ts',
        'src/worker/config.test.ts',
      ],
    });
  });
});

describe('dev server filesystem deny policy', () => {
  it('denies .dev.vars secret files while serving project files', async () => {
    const config = await loadConfig();
    // Vite 8.4 types isFileLoadingAllowed as an environment's config; the dev
    // server passes the top-level ResolvedConfig, which holds fs/safeModulePaths.
    const client = config as Parameters<typeof isFileLoadingAllowed>[0];
    for (const file of [
      '.dev.vars',
      '.dev.vars.local',
      '.dev.vars.preview',
      '.dev.vars.production',
      '.env',
      '.dvc/config.local',
    ]) {
      expect(isFileLoadingAllowed(client, resolve(root, file))).toBe(false);
    }
    expect(isFileLoadingAllowed(client, resolve(root, 'package.json'))).toBe(
      true,
    );
  });
});
