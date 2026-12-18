import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const build = resolve('scripts/build.sh');
const dirs: string[] = [];
function runBuild(config: string, vars: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'scwu-build-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'bin'));
  writeFileSync(join(dir, 'bin/bun'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  writeFileSync(join(dir, 'bin/bunx'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  writeFileSync(join(dir, 'wrangler.jsonc'), config);
  return spawnSync('bash', [build], {
    cwd: dir,
    env: { PATH: `${join(dir, 'bin')}:${process.env.PATH}`, ...vars },
    encoding: 'utf8',
  });
}
afterEach(() =>
  dirs
    .splice(0)
    .forEach((dir) => rmSync(dir, { recursive: true, force: true })),
);

describe('build client ID guard', () => {
  const config =
    '{ "url": "https://example.com", "vars": { "GOOGLE_CLIENT_ID": "client" }, "previews": { "vars": { "GOOGLE_CLIENT_ID": "client" } } }';
  it('accepts matching IDs in JSONC containing URLs', () => {
    expect(runBuild(config, { VITE_GOOGLE_CLIENT_ID: 'client' }).status).toBe(
      0,
    );
  });
  it('rejects missing Workers Builds IDs before fetching assets', () => {
    const result = runBuild(config, { WORKERS_CI: '1' });
    expect(result.stderr).toContain('VITE_GOOGLE_CLIENT_ID');
  });
  it('rejects missing or mismatched Worker IDs', () => {
    expect(
      runBuild(
        '{"vars":{},"previews":{"vars":{"GOOGLE_CLIENT_ID":"client"}}}',
        { VITE_GOOGLE_CLIENT_ID: 'client' },
      ).status,
    ).not.toBe(0);
    expect(
      runBuild(config.replaceAll('client', 'other'), {
        VITE_GOOGLE_CLIENT_ID: 'client',
      }).status,
    ).not.toBe(0);
    expect(
      runBuild(
        config.replace(
          '"GOOGLE_CLIENT_ID": "client" } }',
          '"GOOGLE_CLIENT_ID": "other" } }',
        ),
        { VITE_GOOGLE_CLIENT_ID: 'client' },
      ).status,
    ).not.toBe(0);
  });
});

// The Workers Builds fetch (scripts/build.sh under WORKERS_CI): a local server
// stands in for R2 and holds the generated.tar.gz CI's publish job leaves there,
// stamped with the commit it came from, and stub bun/bunx skip the rest of the
// build.
describe('Workers Builds generated data fetch', () => {
  const sandbox = (specs: string[] = []) => {
    const dir = mkdtempSync(join(tmpdir(), 'scwu-workers-'));
    mkdirSync(join(dir, 'bin'));
    writeFileSync(join(dir, 'bin/bun'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    writeFileSync(join(dir, 'bin/bunx'), '#!/bin/sh\nexit 0\n', {
      mode: 0o755,
    });
    writeFileSync(
      join(dir, 'wrangler.jsonc'),
      '{ "vars": { "GOOGLE_CLIENT_ID": "client" }, "previews": { "vars": { "GOOGLE_CLIENT_ID": "client" } } }',
    );
    for (const key of specs) {
      mkdirSync(join(dir, 'art', key, 'game'), { recursive: true });
      writeFileSync(join(dir, 'art', key, 'game/spec.json'), '{}');
    }
    return dir;
  };

  const validSettings = (overrides: Record<string, unknown> = {}) => ({
    name: 'SHUWA',
    seat: 42,
    modes: ['single'],
    donor: 'ryuko',
    nameImage: 0,
    keys: [['punch', 0]],
    backDash: 1,
    labels: { punch: 'Punch' },
    lowLifeSupers: [],
    ...overrides,
  });

  // The generated.tar.gz upload:r2 leaves for one commit of main.
  const tarball = (
    commit: string,
    authored: string[] | string = [],
    generated: Record<string, string> = {},
  ) => {
    const www = mkdtempSync(join(tmpdir(), 'scwu-www-'));
    writeFileSync(join(www, '.commit'), `${commit}\n`);
    writeFileSync(join(www, 'stages.json'), '{}');
    writeFileSync(
      join(www, 'authored.json'),
      typeof authored === 'string'
        ? authored
        : JSON.stringify(
            Object.fromEntries(
              authored.map((key) => [key, validSettings({ name: key })]),
            ),
          ),
    );
    for (const [name, content] of Object.entries(generated))
      writeFileSync(join(www, name), content);
    const out = join(www, 'generated.tar.gz');
    spawnSync('tar', [
      '-czf',
      out,
      '-C',
      www,
      '.commit',
      'stages.json',
      'authored.json',
      ...Object.keys(generated),
    ]);
    return { www, out };
  };

  async function runWorkersBuild(
    published: string,
    branch: string,
    commit: string,
    {
      specs = [],
      authored = [],
      generated: files = {},
    }: {
      specs?: string[];
      authored?: string[] | string;
      generated?: Record<string, string>;
    } = {},
  ) {
    const dir = sandbox(specs);
    const { www, out } = tarball(published, authored, files);
    const server = createServer((request, response) => {
      // fetch-generated.sh adds a cache-busting query string.
      const path = new URL(request.url ?? '/', 'http://bucket').pathname;
      if (path !== '/generated.tar.gz') {
        response.statusCode = 404;
        response.end();
        return;
      }
      response.setHeader('content-type', 'application/gzip');
      createReadStream(out).pipe(response);
    });
    await new Promise<void>((listening) =>
      server.listen(0, '127.0.0.1', listening),
    );
    const { port } = server.address() as AddressInfo;
    try {
      return await new Promise<{
        status: number | null;
        stdout: string;
        stderr: string;
        dir: string;
      }>((done) => {
        let stdout = '';
        let stderr = '';
        const child = spawn('bash', [resolve('scripts/build.sh')], {
          cwd: dir,
          env: {
            PATH: `${join(dir, 'bin')}:${process.env.PATH}`,
            WORKERS_CI: '1',
            WORKERS_CI_BRANCH: branch,
            WORKERS_CI_COMMIT_SHA: commit,
            VITE_ASSET_BASE: `http://127.0.0.1:${port}/`,
            VITE_GOOGLE_CLIENT_ID: 'client',
            // Fail a missing upload at once rather than wait for CI's.
            FETCH_WAIT_SECONDS: '0',
            no_proxy: '127.0.0.1,localhost',
            NO_PROXY: '127.0.0.1,localhost',
          },
        });
        child.stdout.on('data', (chunk) => (stdout += chunk));
        child.stderr.on('data', (chunk) => (stderr += chunk));
        child.on('close', (code) =>
          done({ status: code, stdout, stderr, dir }),
        );
      });
    } finally {
      server.close();
      rmSync(www, { recursive: true, force: true });
    }
  }

  const ours = 'a'.repeat(40);
  const other = 'b'.repeat(40);
  const generated = (dir: string, name: string) =>
    readFileSync(join(dir, 'src/game/generated', name), 'utf8');

  it("builds main on the data its own commit's CI published", async () => {
    const result = await runWorkersBuild(ours, 'main', ours);
    try {
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      expect(generated(result.dir, '.commit')).toBe(`${ours}\n`);
      expect(generated(result.dir, 'stages.json')).toBe('{}');
    } finally {
      rmSync(result.dir, { recursive: true, force: true });
    }
  });

  it("fails main while R2 holds another commit's data", async () => {
    const result = await runWorkersBuild(other, 'main', ours);
    try {
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(ours);
      expect(result.stderr).toContain('publish job');
    } finally {
      rmSync(result.dir, { recursive: true, force: true });
    }
  });

  it("builds a preview on main's latest data", async () => {
    const result = await runWorkersBuild(other, 'feature', ours);
    try {
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      expect(generated(result.dir, '.commit')).toBe(`${other}\n`);
    } finally {
      rmSync(result.dir, { recursive: true, force: true });
    }
  });

  it("stubs a preview's missing new fighter as {}", async () => {
    const result = await runWorkersBuild(other, 'feature', ours, {
      specs: ['rookie'],
    });
    try {
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      expect(generated(result.dir, 'rookie.json')).toBe('{}\n');
      expect(result.stdout).toBe(
        'preview: main has no export of rookie yet; stubbed src/game/generated/rookie.json\n',
      );
    } finally {
      rmSync(result.dir, { recursive: true, force: true });
    }
  });

  it('writes no preview stub on main', async () => {
    const result = await runWorkersBuild(ours, 'main', ours, {
      specs: ['rookie'],
    });
    try {
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      expect(
        existsSync(join(result.dir, 'src/game/generated/rookie.json')),
      ).toBe(false);
      expect(result.stdout).toBe('');
    } finally {
      rmSync(result.dir, { recursive: true, force: true });
    }
  });

  it("leaves a preview's listed missing fighter and kept export untouched", async () => {
    const kept = '{"name":"kept"}';
    const result = await runWorkersBuild(other, 'feature', ours, {
      specs: ['listed', 'kept'],
      authored: ['listed'],
      generated: { 'kept.json': kept },
    });
    try {
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      expect(
        existsSync(join(result.dir, 'src/game/generated/listed.json')),
      ).toBe(false);
      expect(generated(result.dir, 'kept.json')).toBe(kept);
      expect(result.stdout).toBe('');
    } finally {
      rmSync(result.dir, { recursive: true, force: true });
    }
  });

  it("writes no stub when main's authored.json is broken metadata", async () => {
    for (const authored of ['{', '[]', 'null', '"invalid"', '42']) {
      const result = await runWorkersBuild(other, 'feature', ours, {
        specs: ['rookie'],
        authored,
      });
      try {
        expect(result.status).toBe(0);
        expect(
          existsSync(join(result.dir, 'src/game/generated/rookie.json')),
        ).toBe(false);
        expect(result.stdout).toBe('');
        expect(result.stderr).toContain(
          "preview: main's authored.json failed validation; not stubbing",
        );
      } finally {
        rmSync(result.dir, { recursive: true, force: true });
      }
    }
  });

  it("writes no stub when main's authored.json has broken entries", async () => {
    for (const authored of [
      '{"shuwa":null}',
      '{"shuwa":"invalid"}',
      '{"shuwa":{}}',
      '{"shuwa":[]}',
      '{"shuwa":42}',
    ]) {
      const result = await runWorkersBuild(other, 'feature', ours, {
        specs: ['rookie'],
        authored,
      });
      try {
        expect(result.status).toBe(0);
        expect(
          existsSync(join(result.dir, 'src/game/generated/rookie.json')),
        ).toBe(false);
        expect(result.stdout).toBe('');
        expect(result.stderr).toContain(
          "preview: main's authored.json failed validation; not stubbing",
        );
      } finally {
        rmSync(result.dir, { recursive: true, force: true });
      }
    }
  });

  it("stubs when main's authored.json entries are valid", async () => {
    for (const entry of [
      validSettings({ extra: 'allowed' }),
      validSettings({ modes: ['single', 'story'] }),
      validSettings({
        donor: 'training',
        keys: [
          ['punch', 0],
          ['getterBeam', 1],
          ['megaBeam', 2],
        ],
        labels: { punch: 'Punch', megaBeam: 'Mega Beam' },
      }),
    ]) {
      const result = await runWorkersBuild(other, 'feature', ours, {
        specs: ['rookie'],
        authored: JSON.stringify({ shuwa: entry }),
      });
      try {
        expect(result.stderr).toBe('');
        expect(result.status).toBe(0);
        expect(generated(result.dir, 'rookie.json')).toBe('{}\n');
        expect(result.stdout).toBe(
          'preview: main has no export of rookie yet; stubbed src/game/generated/rookie.json\n',
        );
      } finally {
        rmSync(result.dir, { recursive: true, force: true });
      }
    }
  });

  it("writes no stub when main's authored.json has an unknown donor or control", async () => {
    const broken = [
      validSettings({ donor: 'not-a-fighter' }),
      validSettings({ donor: 'shuwa' }),
      validSettings({ keys: [['light', 0]] }),
      validSettings({
        keys: [
          ['punch', 0],
          ['light', 1],
        ],
      }),
      validSettings({ labels: { light: 'Punch' } }),
      validSettings({ labels: { punch: 'Punch', light: 'Light' } }),
    ];
    for (const entry of broken) {
      const result = await runWorkersBuild(other, 'feature', ours, {
        specs: ['rookie'],
        authored: JSON.stringify({ shuwa: entry }),
      });
      try {
        expect(result.status).toBe(0);
        expect(
          existsSync(join(result.dir, 'src/game/generated/rookie.json')),
        ).toBe(false);
        expect(result.stdout).toBe('');
        expect(result.stderr).toContain(
          "preview: main's authored.json failed validation; not stubbing",
        );
      } finally {
        rmSync(result.dir, { recursive: true, force: true });
      }
    }
  });

  it("writes no stub when main's authored.json has invalid settings", async () => {
    const broken = [
      { name: 'SHUWA' },
      validSettings({ name: 1 }),
      validSettings({ seat: 1.5 }),
      validSettings({ seat: '42' }),
      validSettings({ modes: ['team'] }),
      validSettings({ modes: [] }),
      validSettings({ modes: ['story'] }),
      validSettings({ modes: 'single' }),
      validSettings({ donor: 1 }),
      validSettings({ nameImage: '0' }),
      validSettings({ nameImage: 1.5 }),
      validSettings({ keys: [['punch', '0']] }),
      validSettings({ keys: [['punch', 0.5]] }),
      validSettings({ keys: [['punch']] }),
      validSettings({ keys: [['punch', 0, 1]] }),
      validSettings({ backDash: null }),
      validSettings({ labels: { punch: 1 } }),
      validSettings({ labels: [] }),
      validSettings({ lowLifeSupers: [1] }),
    ];
    for (const entry of broken) {
      const result = await runWorkersBuild(other, 'feature', ours, {
        specs: ['rookie'],
        authored: JSON.stringify({ shuwa: entry }),
      });
      try {
        expect(result.status).toBe(0);
        expect(
          existsSync(join(result.dir, 'src/game/generated/rookie.json')),
        ).toBe(false);
        expect(result.stdout).toBe('');
        expect(result.stderr).toContain(
          "preview: main's authored.json failed validation; not stubbing",
        );
      } finally {
        rmSync(result.dir, { recursive: true, force: true });
      }
    }
  });

  it('never stubs original fighters or reserved generated filenames', async () => {
    const result = await runWorkersBuild(other, 'feature', ours, {
      specs: ['assets', 'assets-version', 'stages', 'zoma'],
    });
    try {
      expect(result.status).toBe(0);
      expect(result.stderr).toBe('');
      expect(result.stdout).toBe('');
      expect(generated(result.dir, 'stages.json')).toBe('{}');
      for (const key of ['assets', 'assets-version', 'zoma'])
        expect(
          existsSync(join(result.dir, `src/game/generated/${key}.json`)),
        ).toBe(false);
    } finally {
      rmSync(result.dir, { recursive: true, force: true });
    }
  });

  it('stubs fighter names that merely share generated-file prefixes', async () => {
    const result = await runWorkersBuild(other, 'feature', ours, {
      specs: ['assetsmith', 'stageshifter'],
    });
    try {
      expect(result.status).toBe(0);
      expect(result.stderr).toBe('');
      for (const key of ['assetsmith', 'stageshifter']) {
        expect(
          existsSync(join(result.dir, `src/game/generated/${key}.json`)),
        ).toBe(true);
        expect(generated(result.dir, `${key}.json`)).toBe('{}\n');
      }
      expect(result.stdout).toBe(
        'preview: main has no export of assetsmith yet; stubbed src/game/generated/assetsmith.json\n' +
          'preview: main has no export of stageshifter yet; stubbed src/game/generated/stageshifter.json\n',
      );
    } finally {
      rmSync(result.dir, { recursive: true, force: true });
    }
  });
});

// The preview validator in scripts/fetch-generated.sh copies these lists from
// the TypeScript sources; drift must fail here.
describe('preview metadata schema parity', () => {
  const quoted = (text: string) =>
    [...text.matchAll(/'([^']+)'|"([^"]+)"/g)].map((m) => m[1] ?? m[2]);
  const script = readFileSync(resolve('scripts/fetch-generated.sh'), 'utf8');
  const list = (name: string) => {
    const body = script.match(
      new RegExp(`const ${name} = new Set\\(\\[([\\s\\S]*?)\\]\\);`),
    )?.[1];
    expect(body).toBeDefined();
    return quoted(body ?? '').sort();
  };

  it('lists the same original fighters as characters.ts', () => {
    const body = readFileSync(resolve('src/game/characters.ts'), 'utf8').match(
      /export const ORIGINALS = \{([\s\S]*?)\};/,
    )?.[1];
    expect(body).toBeDefined();
    const originals = (body ?? '')
      .replace(/\/\/.*$/gm, '')
      .split(',')
      .map((key) => key.trim())
      .filter(Boolean)
      .sort();
    expect(list('originals')).toEqual(originals);
  });

  it('lists the same controls as matchTypes.ts and matchWorld.ts', () => {
    const union =
      readFileSync(resolve('src/game/matchTypes.ts'), 'utf8').match(
        /export type Control =([\s\S]*?);/,
      )?.[1] ?? '';
    const supers =
      readFileSync(resolve('src/game/matchWorld.ts'), 'utf8').match(
        /export const SUPER_CONTROLS = \[([\s\S]*?)\]/,
      )?.[1] ?? '';
    expect(list('controls')).toEqual(
      [...new Set([...quoted(union), ...quoted(supers)])].sort(),
    );
  });
});
