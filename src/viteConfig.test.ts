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
        'src/game/runSeed.test.ts',
        'src/i18n/i18n.test.ts',
        'src/menu-contrast.test.ts',
        'src/preCommit.test.ts',
        'src/viteConfig.test.ts',
        'src/worker/config.test.ts',
      ],
    });
  });
});

describe('build data chunk group', () => {
  it('keeps the light JSON modules out of the data chunks and the big data in', async () => {
    const config = await loadConfig();
    const rolldown = config.build.rolldownOptions;
    const output = (Array.isArray(rolldown) ? rolldown[0] : rolldown)
      .output as {
      codeSplitting?: {
        groups?: { name?: string; test?: RegExp }[];
      };
    };
    const group = output.codeSplitting?.groups?.find(
      (candidate) => candidate.name === 'data',
    );
    expect(group, 'the data group').toBeDefined();
    const { test } = group!;
    expect(test).toBeInstanceOf(RegExp);
    expect(test!.test('src/game/generated/authored.json')).toBe(false);
    expect(test!.test('src/game/generated/stage-catalog.json')).toBe(false);
    expect(test!.test('src/game/generated/stages.json')).toBe(true);
    expect(test!.test('src/game/generated/zoma.json')).toBe(true);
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
