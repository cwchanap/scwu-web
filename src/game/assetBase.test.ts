import { afterEach, describe, expect, it, vi } from 'vitest';
import version from './generated/assets-version.json';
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

  it('serves from /assets/ with no version when VITE_ASSET_BASE is unset', async () => {
    const base = await assetBaseWith(undefined);
    expect(base.endsWith('assets/')).toBe(true);
    expect(base).not.toContain(version.version);
  });

  it.each(['https://cdn.test', 'https://cdn.test/', 'https://cdn.test//'])(
    'serves from %s under the export version',
    async (remote) => {
      expect(version.version).toMatch(/^[0-9a-f]{16}$/);
      expect(await assetBaseWith(remote)).toBe(
        `https://cdn.test/${version.version}/`,
      );
    },
  );
});
