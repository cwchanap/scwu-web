import { afterEach, describe, expect, it, vi } from 'vitest';
// Vitest needs a static dependency to rerun this file when assetBase changes.
import './assetBase';

// Give each env value its own module URL. A worker-wide vi.resetModules()
// would make later game tests load the entire roster again.
let instance = 0;
const assetBaseWith = async (remote: string | undefined) => {
  vi.stubEnv('VITE_ASSET_BASE', remote);
  const url = `./assetBase.ts?test=${instance++}`;
  return (await import(/* @vite-ignore */ url)).ASSET_BASE;
};

describe('ASSET_BASE', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("serves from this site's /assets/ when VITE_ASSET_BASE is unset", async () => {
    expect(await assetBaseWith(undefined)).toBe('/assets/');
  });

  it.each(['https://cdn.test', 'https://cdn.test/', 'https://cdn.test//'])(
    "serves from %s's assets/ mirror",
    async (remote) => {
      expect(await assetBaseWith(remote)).toBe('https://cdn.test/assets/');
    },
  );
});
