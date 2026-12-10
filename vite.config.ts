import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    tailwindcss(),
    svelte(),
    // Vite 8's dev server sent each JSON export with an inline source map
    // seven times its size (sou.json's 4.5 MB as 38 MB), whose text the page
    // kept (2.2 GB of heap): its JSON plugin's map comes out as none, and the
    // server then maps the whole module. It adds none to code that names its
    // own map, so each export names an empty one.
    {
      name: 'json-without-source-maps',
      apply: 'serve',
      enforce: 'post',
      transform: (code, id) =>
        /\.json($|\?)/.test(id)
          ? `${code}\n//# sourceMappingURL=data:application/json;base64,${btoa(
              '{"version":3,"sources":[],"names":[],"mappings":""}',
            )}`
          : null,
    },
  ],
  // The exports load as one JSON.parse each: as object literals they bring
  // source maps five times their size, which every test worker kept (2 GB).
  // The code imports them only by default.
  json: { stringify: true, namedExports: false },
  server: {
    fs: {
      deny: [
        '**/scwu-web-handoff/**',
        '**/.git/**',
        '**/.env*',
        '**/.dev.vars*',
      ],
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: false,
      },
    },
  },
  build: {
    rolldownOptions: {
      input: {
        main: 'index.html',
        instructions: 'instructions.html',
        profile: 'profile.html',
      },
      output: {
        codeSplitting: {
          groups: [
            { name: 'phaser', test: /node_modules\/phaser/ },
            // Every fighter's export lands in the one bundle (82 MB), but a
            // Worker serves no file over 25 MiB: cut the data into ~15 MiB
            // chunks.
            // assets-version.json is tiny, but assetBase.ts reads it on the
            // Instructions page too: in a data chunk it would pull ~12 MiB in.
            // Nor does authored.json (the authored fighters' names, seats
            // and keys, authored.ts) belong in one: the Menu reads it too.
            {
              name: 'data',
              test: /game\/generated\/(?!assets-version\.json|authored\.json).*\.json/,
              maxSize: 15 * 1024 * 1024,
            },
          ],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcovonly'],
      include: ['src/**/*.{ts,svelte}'],
      exclude: [
        'src/**/*.test.ts',
        'src/**/*.d.ts',
        // Components are never mounted by the node-environment unit tests
        // (their logic lives in pure .ts modules); Playwright covers them.
        'src/**/*.svelte',
        'src/game/generated/**',
        'src/game/__fixtures__/**',
        'src/game/testing.ts',
        'src/game/phaserStub.ts',
      ],
    },
    // Each file imports every fighter's export (44 MB of JSON); sharing a
    // worker's modules across files saves importing it again for each. Only
    // assetBase.test.ts changes module state, and it resets the registry
    // after each test.
    isolate: false,
    // The tests are deterministic simulations, so a slow one means a busy
    // machine, not a hang (the minute of every stage's objects takes 30 s
    // among match.test.ts's others).
    testTimeout: 120000,
  },
});
