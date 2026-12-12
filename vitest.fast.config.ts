import { deepStrictEqual } from 'node:assert';
import { relative } from 'node:path';
import { defineConfig } from 'vitest/config';

// Keep the hook independent of the export, even through transitive imports.
const include = [
  'src/achievements/toast.test.ts',
  'src/game/cheats.test.ts',
  'src/game/input.test.ts',
  'src/game/packData.test.ts',
  'src/menu-contrast.test.ts',
  'src/preCommit.test.ts',
  'src/viteConfig.test.ts',
  'src/worker/config.test.ts',
];

export default defineConfig({
  test: {
    include,
    maxWorkers: 1,
    isolate: false,
    reporters: [
      'default',
      {
        // Vitest otherwise silently ignores a missing file in a list.
        onTestRunStart(specs) {
          const paths = specs.map(({ moduleId }) =>
            relative(process.cwd(), moduleId).replaceAll('\\', '/'),
          );
          deepStrictEqual(paths.sort(), [...include].sort());
        },
      },
    ],
  },
});
