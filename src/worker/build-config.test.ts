import { spawnSync } from 'node:child_process';
import { createReadStream, readFileSync } from 'node:fs';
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
  const sandbox = () => {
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
    return dir;
  };

  // The generated.tar.gz upload:r2 leaves for one commit of main.
  const tarball = (commit: string) => {
    const www = mkdtempSync(join(tmpdir(), 'scwu-www-'));
    writeFileSync(join(www, '.commit'), `${commit}\n`);
    writeFileSync(join(www, 'stages.json'), '{}');
    const out = join(www, 'generated.tar.gz');
    spawnSync('tar', ['-czf', out, '-C', www, '.commit', 'stages.json']);
    return { www, out };
  };

  async function runWorkersBuild(
    published: string,
    branch: string,
    commit: string,
  ) {
    const dir = sandbox();
    const { www, out } = tarball(published);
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
        stderr: string;
        dir: string;
      }>((done) => {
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
        child.stderr.on('data', (chunk) => (stderr += chunk));
        child.on('close', (code) => done({ status: code, stderr, dir }));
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
});
