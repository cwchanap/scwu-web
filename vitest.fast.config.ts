import { statSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Keep the hook independent of the export, even through transitive imports.
const include = [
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
];

// Vitest silently skips missing entries. Validate the list before CLI filters
// narrow it, including when the full suite imports this config in CI.
for (const file of include) {
  const path = new URL(file, import.meta.url);
  if (!statSync(path, { throwIfNoEntry: false })?.isFile())
    throw new Error(`Missing fast test: ${file}`);
}

export default defineConfig({
  test: {
    include,
    maxWorkers: 1,
    isolate: false,
    // Match the full suite. Loading Vite plugins can exceed 5s under load.
    testTimeout: 120000,
  },
});
