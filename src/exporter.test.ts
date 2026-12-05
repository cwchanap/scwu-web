// The export pipeline's publication contract: the exporter fingerprint the
// Cloudflare builds check, the DOM art the scan publishes and the manifest it
// names. Python spawns need the handoff (`bun run assets` ran where these
// pass), so they skip on CI like the art tests.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STAGES } from './game/characters';
import { bytesOf, parsePack } from './game/packs';
import {
  heldPlacement,
  placement,
  type Frame as Placed,
} from './game/standing';
import { inflateSync } from 'node:zlib';
import {
  artFiles,
  exporterSha,
  itWithArt,
  shuwaArt,
  signArt,
} from './game/testing';
import manifest from './game/generated/assets-version.json';

const python = (expression: string) =>
  execFileSync('python3', ['-B', '-c', expression], {
    encoding: 'utf8',
  }).trim();

// The files a fingerprint copy of the checkout carries: the exporter, the
// shell build, the committed art it reads (the EN digits, DoraEmon's
// nameplate, SHUWA's tree and the signs' lettering), the sources dom_art()
// scans and the handoff parsers the script imports.
const fingerprintFiles = () => [
  'scripts/export_assets.py',
  'scripts/fingerprint.sh',
  'art/hud/en-700.png',
  'art/hud/en-800.png',
  'art/hud/en-900.png',
  'art/hud/en-1000.png',
  'art/dora/name.png',
  ...shuwaArt(),
  ...signArt(),
  'src/App.svelte',
  'src/Menu.svelte',
  'src/instructions/Instructions.svelte',
  'src/instructions/moves.ts',
  'src/instructions/page.ts',
  'src/profile/Profile.svelte',
  'src/profile/main.ts',
  'scwu-web-handoff/research/tools/scwu_images.py',
  'scwu-web-handoff/research/tools/scwu_animation.py',
];
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const copyFingerprintTree = (root: string) => {
  for (const name of fingerprintFiles()) {
    const target = join(root, name);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(repoRoot, name), target);
  }
};
// Every consumer's fingerprint of the copied tree: python's inputs() and
// exporter(), the TypeScript exporterSha, and scripts/fingerprint.sh on each
// of its two branches — the shasum branch forced by a PATH holding the
// pipeline's tools but no sha256sum, so its `command -v` fails on any
// platform.
const shellRun = (script: string, root: string, env?: NodeJS.ProcessEnv) => {
  const run = spawnSync('bash', ['-c', script], {
    encoding: 'utf8',
    cwd: root,
    env: env ? { ...process.env, ...env } : process.env,
  });
  expect(run.status).toBe(0);
  expect(run.stderr).toBe('');
  return run.stdout.trim();
};
const digests = (root: string, hashOverrides?: NodeJS.ProcessEnv) => {
  // python and the sed/grep extraction are the harness's own machinery and
  // a launcher host's python may itself shell out to ambient-PATH commands:
  // both always run on the ambient environment. The PATH restriction is
  // only for the shell hash invocations whose tool resolution is under test.
  const [inputs, exporter] = execFileSync(
    'python3',
    [
      '-B',
      '-c',
      'import sys; sys.path.insert(0, "scripts"); import export_assets; print(export_assets.inputs(), export_assets.exporter())',
    ],
    { encoding: 'utf8', cwd: root },
  )
    .trim()
    .split(' ');
  // Two shim dirs: one holding the hash pipeline's tools but no sha256sum
  // (forces fingerprint.sh's shasum branch on any host, and simulates a
  // shasum-only host for the hash invocations), one adding a test-only
  // sha256sum shim backed by shasum -a 256 — byte-compatible, so
  // fingerprint.sh's primary branch still runs where the real tool is missing.
  const shim = join(root, 'shim');
  const shimSha = join(root, 'shim-sha');
  if (!existsSync(shim)) {
    for (const dir of [shim, shimSha]) mkdirSync(dir, { recursive: true });
    for (const tool of ['bash', 'cat', 'find', 'sort', 'awk'])
      symlinkSync(shellRun(`command -v ${tool}`, root), join(shim, tool));
    const hasShasum = spawnSync('bash', ['-c', 'command -v shasum'], {
      encoding: 'utf8',
    });
    if (hasShasum.status === 0)
      symlinkSync(hasShasum.stdout.trim(), join(shim, 'shasum'));
    else {
      const sha256sumPath = shellRun('command -v sha256sum', root);
      const shimmedShasum = join(shim, 'shasum');
      writeFileSync(
        shimmedShasum,
        `#!/bin/sh\nif [ "\${1:-}" = "-a" ] && [ "\${2:-}" = "256" ]; then shift 2; fi\nexec "${sha256sumPath}" "$@"\n`,
      );
      chmodSync(shimmedShasum, 0o755);
    }
    const shimmed = join(shimSha, 'sha256sum');
    writeFileSync(shimmed, '#!/bin/sh\nexec shasum -a 256 "$@"\n');
    chmodSync(shimmed, 0o755);
  }
  const natural = shellRun('bash scripts/fingerprint.sh', root, hashOverrides);
  const shasumBranch = shellRun('bash scripts/fingerprint.sh', root, {
    ...hashOverrides,
    PATH: shim,
  });
  // Where the PATH the hash invocations see has no sha256sum, the test-only
  // shim stands in for fingerprint.sh's primary sha256sum branch.
  const detection = spawnSync('bash', ['-c', 'command -v sha256sum'], {
    encoding: 'utf8',
    env: { ...process.env, ...hashOverrides },
  });
  const shaEnv =
    detection.status === 0
      ? hashOverrides
      : {
          ...hashOverrides,
          PATH: `${shimSha}:${hashOverrides?.PATH ?? process.env.PATH}`,
        };
  const primary = shellRun(
    'command -v sha256sum >/dev/null && bash scripts/fingerprint.sh',
    root,
    shaEnv,
  );
  return {
    inputs: inputs!,
    exporter: exporter!,
    ts: exporterSha(root),
    natural,
    shasumBranch,
    primary,
  };
};
// The fingerprint's one value, whichever consumer computed it — and the
// channels that must move together without ever agreeing with exporter()
// (inputs() adds the handoff's names, sizes and times).
const expectAgreement = (d: ReturnType<typeof digests>) => {
  expect(d.ts, 'TS exporterSha').toBe(d.exporter);
  expect(d.natural, 'fingerprint.sh natural branch').toBe(d.exporter);
  expect(d.primary, 'fingerprint.sh sha256sum branch').toBe(d.exporter);
  expect(d.shasumBranch, 'fingerprint.sh shasum branch').toBe(d.exporter);
};

// The literal paths Menu.svelte names — the same broadened scan dom_art() runs
// (whole nested paths: a stage thumbnail is stages/<stage>/<image>.png).
const menuArt = () =>
  readFileSync(new URL('./Menu.svelte', import.meta.url), 'utf8').match(
    /(?:[a-z0-9]+\/)+[0-9]+\.png/g,
  ) ?? [];

// Each stage's thumbnail: its lowest-indexed frame; streetnight's is 4, the
// rest begin at 0 (generated stages.json).
const stageThumbnails = () =>
  Object.values(STAGES).map(
    (stage) =>
      stage.images.reduce((first, image) =>
        image.index < first.index ? image : first,
      ).filename,
  );

// The EN stock digits the Menu and HUD show: 100–600 from the source word
// (ui 18–23), 700–1000 the authored HPA-971 art (published en/7–10).
const EN_DIGITS = [
  'ui/18.png',
  'ui/19.png',
  'ui/20.png',
  'ui/21.png',
  'ui/22.png',
  'ui/23.png',
  'en/7.png',
  'en/8.png',
  'en/9.png',
  'en/10.png',
];

// The boot pack `bun run assets` wrote.
const bootPack = () =>
  parsePack(
    new Uint8Array(
      readFileSync(new URL('../public/assets/packs/boot.bin', import.meta.url)),
    ).buffer,
  );

describe('exporter fingerprint', () => {
  itWithArt('agrees between python, fingerprint.sh and testing.ts', () => {
    const want = exporterSha();
    const pythonValue = python(
      'import sys; sys.path.insert(0, "scripts"); import export_assets; print(export_assets.exporter())',
    );
    expect(pythonValue).toBe(want);
    const shell = spawnSync('bash', ['scripts/fingerprint.sh'], {
      encoding: 'utf8',
    });
    expect(shell.status).toBe(0);
    expect(shell.stdout.trim()).toBe(want);
    // No longer the old script-plus-name-PNG fingerprint: the authored EN art
    // is inside, so editing any of those files invalidates every consumer.
    const legacy = createHash('sha256');
    for (const name of ['scripts/export_assets.py', 'art/dora/name.png'])
      legacy.update(readFileSync(new URL(`../${name}`, import.meta.url)));
    expect(legacy.digest('hex')).not.toBe(want);
  });

  itWithArt('moves when an authored PNG is edited, in an isolated copy', () => {
    // The art-edit invalidation experiment: edit a copy of the checkout, not
    // the real art. export_assets.py needs the handoff parsers at import and
    // dom_art()'s scanned sources for inputs(), so the copy carries exactly
    // those; the fingerprints read nothing else.
    const realEn700 = readFileSync(
      new URL('../art/hud/en-700.png', import.meta.url),
    );
    const root = mkdtempSync(join(tmpdir(), 'exporter-art-edit-'));
    try {
      copyFingerprintTree(root);
      const before = digests(root);
      // The copy is faithful: every consumer matches the real checkout's.
      expect(before.exporter).toBe(exporterSha());
      expectAgreement(before);

      // Edit the authored PNG in the copy only.
      const victim = join(root, 'art/hud/en-700.png');
      writeFileSync(
        victim,
        Buffer.concat([readFileSync(victim), Buffer.from('art-edit')]),
      );

      const after = digests(root);
      expect(after.exporter, 'python exporter()').not.toBe(before.exporter);
      expect(after.inputs, 'python inputs()').not.toBe(before.inputs);
      expectAgreement(after);

      // The real art was only ever read.
      expect(
        readFileSync(new URL('../art/hud/en-700.png', import.meta.url)),
      ).toEqual(realEn700);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  itWithArt(
    'every consumer agrees across sign mutations with an apostrophe path and sibling-relative Python wrapper',
    () => {
      // The signs' experiment (HPA-770): one copied tree carrying distinct
      // nested contents and the hostile names the enumeration must survive
      // — a space, a hash, deep nesting — then CHAOS's and LONG's letterings
      // mutated in turn. Python inputs()/exporter(), the TypeScript
      // exporterSha, both build.sh branches and CI's want pipeline must read
      // the same bytes in the same order before and after each change, so a
      // lettering redraw — or a future sign joining the tree — invalidates
      // the Cloudflare builds' check with no per-file consumer edit.
      const root = mkdtempSync(join(tmpdir(), 'exporter-signs-'));
      // A host whose python3 is a launcher relying on ambient-PATH commands
      // (a version manager's shim, say): it invokes dirname, which the
      // restricted hash PATH does not carry. python and the extraction must
      // stay on the ambient PATH; only the shell hash invocations are
      // restricted.
      const launcherBin = join(root, 'launcher-bin');
      mkdirSync(launcherBin, { recursive: true });
      // Model a host wrapper that locates its interpreter alongside $0.
      // Symlinking this wrapper elsewhere makes that sibling lookup fail.
      const hostBin = join(root, "O'Connor host");
      mkdirSync(hostBin, { recursive: true });
      const hostPython = join(hostBin, 'python3');
      const systemPython = shellRun('command -v python3', root);
      writeFileSync(
        hostPython,
        '#!/bin/sh\ndir=$(dirname "$0")\nprintf "%s\\n" "$0" >> "$dir/calls"\nexec "$dir/python-real" "$@"\n',
      );
      writeFileSync(
        join(hostBin, 'python-real'),
        '#!/bin/sh\nexec "$EXPORTER_TEST_SYSTEM_PYTHON" "$@"\n',
      );
      chmodSync(hostPython, 0o755);
      chmodSync(join(hostBin, 'python-real'), 0o755);
      const realPython = join(root, "O'Connor", 'python3');
      mkdirSync(dirname(realPython), { recursive: true });
      writeFileSync(
        realPython,
        '#!/bin/sh\nexec "$EXPORTER_TEST_HOST_PYTHON" "$@"\n',
      );
      chmodSync(realPython, 0o755);
      const brokenLink = join(dirname(realPython), 'symlink-python3');
      symlinkSync(hostPython, brokenLink);
      writeFileSync(
        join(launcherBin, 'python3'),
        '#!/bin/sh\ndirname /x >/dev/null 2>&1 || exit 1\nexec "$EXPORTER_TEST_PYTHON" "$@"\n',
      );
      chmodSync(join(launcherBin, 'python3'), 0o755);
      const realPath = process.env.PATH;
      const previousPython = process.env.EXPORTER_TEST_PYTHON;
      const previousHostPython = process.env.EXPORTER_TEST_HOST_PYTHON;
      const previousSystemPython = process.env.EXPORTER_TEST_SYSTEM_PYTHON;
      process.env.PATH = `${launcherBin}:${realPath}`;
      process.env.EXPORTER_TEST_PYTHON = realPython;
      process.env.EXPORTER_TEST_HOST_PYTHON = hostPython;
      process.env.EXPORTER_TEST_SYSTEM_PYTHON = systemPython;
      try {
        expect(
          execFileSync(hostPython, ['--version'], { encoding: 'utf8' }),
        ).toMatch(/^Python 3\./);
        const linked = spawnSync(brokenLink, ['--version'], {
          encoding: 'utf8',
        });
        expect(linked.status, 'symlinked sibling-relative wrapper').not.toBe(0);
        expect(linked.stderr).toContain('python-real');
        expect(
          execFileSync(realPython, ['--version'], { encoding: 'utf8' }),
        ).toMatch(/^Python 3\./);
        expect(
          execFileSync('python3', ['-c', 'print("launcher-ok")'], {
            encoding: 'utf8',
          }).trim(),
        ).toBe('launcher-ok');
        copyFingerprintTree(root);
        for (const [name, bytes] of [
          ['art/signs/nested/deep/extra.png', 'nested'],
          ['art/signs/space name.png', 'space'],
          ['art/signs/hash#name.png', 'hash'],
          ['art/signs/edge-\u{e000}.png', 'private-use'],
          ['art/signs/edge-\u{10000}.png', 'astral'],
          ['art/shuwa/game/edge-\u{e000}.png', 'shuwa-private-use'],
          ['art/shuwa/game/edge-\u{10000}.png', 'shuwa-astral'],
        ] as const) {
          mkdirSync(dirname(join(root, name)), { recursive: true });
          writeFileSync(join(root, name), bytes);
        }

        const before = digests(root);
        expectAgreement(before);
        // The launcher really does rely on ambient commands: under the
        // restricted hash PATH it cannot even start.
        const restricted = spawnSync(
          join(launcherBin, 'python3'),
          ['--version'],
          {
            encoding: 'utf8',
            env: { ...process.env, PATH: join(root, 'shim') },
          },
        );
        expect(
          restricted.status,
          'launcher under the restricted PATH',
        ).not.toBe(0);
        // A shasum-only host, simulated: the shell hash invocations see the
        // shim dir without sha256sum, so detection falls back to the
        // test-only shim for the primary branch and the CI assignment —
        // while python (through the launcher) and the extraction stay on
        // the ambient PATH. Agreement holds.
        const shasumOnly = digests(root, { PATH: join(root, 'shim') });
        expectAgreement(shasumOnly);
        expect(shasumOnly.exporter, 'simulated host digest').toBe(
          before.exporter,
        );

        // Both committed letterings are inputs — present, never the only
        // ones, however many signs the tree grows to.
        for (const sign of ['art/signs/br-chaos.png', 'art/signs/br-long.png'])
          expect(signArt(), sign).toContain(sign);

        for (const sign of [
          'art/signs/br-chaos.png',
          'art/signs/br-long.png',
        ]) {
          const victim = join(root, sign);
          const original = readFileSync(victim);
          writeFileSync(victim, Buffer.concat([original, Buffer.from('e')]));
          const after = digests(root);
          expect(after.exporter, `${sign} exporter()`).not.toBe(
            before.exporter,
          );
          expect(after.inputs, `${sign} inputs()`).not.toBe(before.inputs);
          expectAgreement(after);
          writeFileSync(victim, original);
          expect(digests(root).exporter, `${sign} restored`).toBe(
            before.exporter,
          );
        }

        // A dotfile — even nested — is no input: nothing moves.
        writeFileSync(join(root, 'art/signs/.DS_Store'), 'x');
        writeFileSync(join(root, 'art/signs/nested/.hidden.png'), 'x');
        // A symlink is excluded consistently by Python, TS, build.sh and CI.
        symlinkSync(
          join(root, 'art/signs/br-chaos.png'),
          join(root, 'art/signs/linked.png'),
        );
        const dotted = digests(root);
        expect(dotted.exporter, 'dotfile and symlink exporter()').toBe(
          before.exporter,
        );
        expectAgreement(dotted);
        expect(artFiles(root, 'art/signs')).not.toContain(
          'art/signs/linked.png',
        );
        const hostCalls = readFileSync(join(hostBin, 'calls'), 'utf8')
          .trim()
          .split('\n');
        expect(hostCalls.length).toBeGreaterThan(2);
        expect(new Set(hostCalls)).toEqual(new Set([hostPython]));
      } finally {
        process.env.PATH = realPath;
        if (previousPython === undefined)
          delete process.env.EXPORTER_TEST_PYTHON;
        else process.env.EXPORTER_TEST_PYTHON = previousPython;
        if (previousHostPython === undefined)
          delete process.env.EXPORTER_TEST_HOST_PYTHON;
        else process.env.EXPORTER_TEST_HOST_PYTHON = previousHostPython;
        if (previousSystemPython === undefined)
          delete process.env.EXPORTER_TEST_SYSTEM_PYTHON;
        else process.env.EXPORTER_TEST_SYSTEM_PYTHON = previousSystemPython;
        rmSync(root, { recursive: true, force: true });
      }
    },
  );

  it('enumerates a fixture tree recursively and sorted, dotfiles excluded (TS)', () => {
    // The TypeScript consumer's own enumeration against a synthetic tree:
    // the same recursive, sorted, dotfile-free listing the python and shell
    // copies prove above.
    const root = mkdtempSync(join(tmpdir(), 'art-files-'));
    try {
      for (const name of [
        'art/signs/b.png',
        'art/signs/a.png',
        'art/signs/nested/c.png',
        'art/signs/nested/deep/d.png',
      ]) {
        mkdirSync(dirname(join(root, name)), { recursive: true });
        writeFileSync(join(root, name), 'x');
      }
      writeFileSync(join(root, 'art/signs/.DS_Store'), 'x');
      mkdirSync(join(root, 'art/signs/nested/.dotdir'), { recursive: true });
      writeFileSync(join(root, 'art/signs/nested/.dotdir/e.png'), 'x');
      writeFileSync(join(root, 'art/signs/nested/.hidden.png'), 'x');
      // Dotfiles drop out wherever they sit; a file inside a dot-directory
      // is no dotfile itself — the shell's `! -name '.*'` and python's
      // name test both keep it, as the SHUWA precedent always has.
      expect(artFiles(root, 'art/signs')).toEqual([
        'art/signs/a.png',
        'art/signs/b.png',
        'art/signs/nested/.dotdir/e.png',
        'art/signs/nested/c.png',
        'art/signs/nested/deep/d.png',
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('fingerprint.sh, fetch-generated.sh and build.sh share the one NUL-safe art pipeline', () => {
    const fp = readFileSync(
      new URL('../scripts/fingerprint.sh', import.meta.url),
      'utf8',
    );
    const build = readFileSync(
      new URL('../scripts/build.sh', import.meta.url),
      'utf8',
    );
    const fetch = readFileSync(
      new URL('../scripts/fetch-generated.sh', import.meta.url),
      'utf8',
    );
    expect(fetch).toContain('fingerprint.sh');
    expect(build).toContain('fetch-generated.sh');
    // NUL-safe end to end: print0 enumeration, byte-order NUL sort, no
    // unquoted expansion of the file list anywhere.
    expect(fp).toContain('-print0');
    expect(fp).toContain('sort -z');
    expect(fp).not.toContain('$(find');
    // The sign tree is in the one shared list, after SHUWA's, with no
    // per-file hardcoding of either lettering.
    expect(fp).toContain('art/signs');
    expect(fp.indexOf('art/shuwa/game')).toBeLessThan(fp.indexOf('art/signs'));
    expect(fp).not.toContain('br-chaos.png');
    expect(fp).not.toContain('br-long.png');
    // Both hash branches cat the same files array.
    const branches = [
      ...fp.matchAll(/cat "\$\{files\[@\]\}" \| (sha256sum|shasum -a 256)/g),
    ].map((m) => m[1]);
    expect(branches).toEqual(['sha256sum', 'shasum -a 256']);
  });
});

describe('DOM art publication', () => {
  it('publishes the EN digits and every stage thumbnail in the manifest', () => {
    const published = manifest.files;
    for (const name of EN_DIGITS) expect(published, name).toContain(name);
    for (const name of stageThumbnails())
      expect(published, name).toContain(name);
  });

  it('names the digits and thumbnails from Menu.svelte’s literal table', () => {
    const named = menuArt();
    for (const name of EN_DIGITS) expect(named, name).toContain(name);
    for (const name of stageThumbnails()) expect(named, name).toContain(name);
  });

  itWithArt(
    'has every scanned DOM path on disk, and the authored digits in the boot pack',
    () => {
      const named = JSON.parse(
        python(
          'import sys, json; sys.path.insert(0, "scripts"); import export_assets; print(json.dumps(export_assets.dom_art()))',
        ),
      ) as string[];
      expect(named).toEqual(expect.arrayContaining(EN_DIGITS));
      for (const name of named)
        expect(existsSync(`public/assets/${name}`), name).toBe(true);
      const boot = bootPack();
      for (const [stocks, art] of [
        [7, 'en-700'],
        [8, 'en-800'],
        [9, 'en-900'],
        [10, 'en-1000'],
      ] as const) {
        expect(boot.images[`en-${stocks}`], `en-${stocks}`).toBeDefined();
        expect([...bytesOf(boot, boot.images[`en-${stocks}`]!)]).toEqual([
          ...new Uint8Array(readFileSync(`art/hud/${art}.png`)),
        ]);
      }
    },
  );
});

// SHUWA's export (export_authored) against his spec (art/shuwa/game) and
// RYUKO's, the donor's, export.
interface Frame {
  image: number;
}
interface Event {
  op: string;
  action?: number;
  offset?: number;
  busy?: number;
  busyOffset?: number;
  target?: number;
}
interface Script {
  end: string;
  next: number;
  offset?: number;
  frames: Frame[];
  events: Event[];
}
interface Export {
  scripts: Record<string, Script>;
  clips: Record<string, Frame[]>;
  held: Frame[];
  idle: { records: number[][] };
  images: {
    index: number;
    width: number;
    height: number;
    filename: string;
    own?: boolean;
  }[];
  commands: { entries: Record<'air' | 'near' | 'far' | 'crouch', number>[] };
  responses: number[];
  select: { actions: Record<string, number[][]> };
  palettes: number[][];
  start: number;
  jumps: number[];
  walks: number[];
  fall: number;
}
const json = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const ART = 'art/shuwa/game';
const spec = json<{
  commands: { keep: number[] };
  images: Record<string, string>;
  scriptImages: Record<string, Record<string, string>>;
  fx: number[];
  blank: number[];
  drop: Record<string, number[]>;
  cutInputs: number[];
  ui: {
    portrait: string;
    name: string;
    tile: string;
    hudFace: string;
    palettes: string;
  };
  grafts: { base: number; images: Record<string, string> }[];
  swaps: Record<string, Record<string, string>>;
}>(`${ART}/spec.json`);
const anchors = json<
  Record<string, { anchor: [number, number]; size: [number, number] }>
>(`${ART}/anchors.json`);
// His own moves (HPA-1359): the drawings their frames show, in order. An
// object's frame (ULTRA SLASH's ring, HPA-1360) shows one of RYUKO's images
// at the export's own offsets instead.
type MoveFrame = { ticks: number } & (
  | { draw: string; at?: [number, number] }
  | { image: number; dx: number; dy: number }
);
const moves = json<{
  moves: Record<string, { frames: MoveFrame[] }>;
}>(`${ART}/moves.json`);
const moveDrawings = [
  ...new Set(
    Object.values(moves.moves).flatMap(({ frames }) =>
      frames.flatMap((frame) => ('draw' in frame ? [frame.draw] : [])),
    ),
  ),
];
const shownByHers = new Set([
  ...Object.values(spec.images),
  ...spec.grafts.flatMap(({ images }) => Object.values(images)),
]);
const ownDrawings = moveDrawings.filter((d) => !shownByHers.has(d));
const ryuko = json<Export>('src/game/generated/assets.json');
const shuwa = json<Export>('src/game/generated/shuwa.json');
const pngSize = (path: string) => {
  const bytes = readFileSync(path);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
};
const actionsOf = (entry: Export['commands']['entries'][number]) =>
  [entry.air, entry.near, entry.far, entry.crouch].filter(Boolean);
// The scripts his own timeline plays from `roots`: export_assets.py's
// fighter_scripts, every edge but a spawn (which makes an object).
function fighterScripts(scripts: Export['scripts'], roots: number[]) {
  const key = (action: number, offset = 0) =>
    offset ? `${action}+${offset}` : `${action}`;
  const seen = new Set<string>();
  const todo = roots.map((root) => `${root}`);
  while (todo.length) {
    const at = todo.pop()!;
    const script = scripts[at];
    if (!script || seen.has(at)) continue;
    seen.add(at);
    if (script.end === 'jump') todo.push(key(script.next, script.offset));
    for (const e of script.events)
      if (e.op === 'spawn') {
        if (e.busy) todo.push(key(e.busy, e.busyOffset));
      } else if (
        ['handler', 'random', 'input', 'test', 'command'].includes(e.op)
      ) {
        if (e.action) todo.push(key(e.action, e.offset));
      } else if (e.op === 'call') todo.push(`${e.action}`);
      else if ((e.op === 'stock' || e.op === 'life') && e.target)
        todo.push(key(e.target, e.offset));
  }
  return seen;
}

describe("SHUWA's authored export", () => {
  it('keeps only actions the donor has, as its kept entries name them', () => {
    for (const entry of spec.commands.keep)
      expect(actionsOf(shuwa.commands.entries[entry - 1]), `${entry}`).toEqual(
        actionsOf(ryuko.commands.entries[entry - 1]),
      );
    const kept = spec.commands.keep.flatMap((entry) =>
      actionsOf(ryuko.commands.entries[entry - 1]),
    );
    // Counter Hit (174), and the actions drop and scriptImages name.
    for (const action of [
      ...kept,
      174,
      ...Object.keys(spec.drop),
      ...Object.keys(spec.scriptImages),
    ])
      expect(`${action}` in ryuko.scripts, `${action}`).toBe(true);
  });

  it('shows only images his spec maps to a drawing, a blank or an fx', () => {
    const moves = shuwa.commands.entries.flatMap(actionsOf);
    const own = fighterScripts(shuwa.scripts, [
      ...moves,
      174,
      ...shuwa.responses.filter(Boolean),
      shuwa.start,
      ...shuwa.jumps,
      ...shuwa.walks,
      shuwa.fall,
    ]);
    const shown = new Set([
      ...[...own].flatMap((key) =>
        shuwa.scripts[key].frames.map((f) => f.image),
      ),
      ...Object.entries(shuwa.clips)
        // The darkening panel behind a super is an object of RYUKO's.
        .filter(([name]) => name !== 'black')
        .flatMap(([, frames]) => frames.map((f) => f.image)),
      ...shuwa.held.map((f) => f.image),
      ...shuwa.idle.records
        .filter((r) => r[0] === 0x0c)
        .map((r) => (r[3] | (r[4] << 8)) & 8191),
    ]);
    const mapped = new Set([
      0,
      8191,
      ...Object.keys(spec.images).map(Number),
      ...spec.fx,
      ...spec.blank,
      ...Object.values(spec.scriptImages).flatMap((images) =>
        Object.keys(images).map((image) => 10000 + Number(image)),
      ),
      // A graft's drawings, at its base + the donor's image.
      ...spec.grafts.flatMap(({ base, images }) =>
        Object.keys(images).map((image) => base + Number(image)),
      ),
      // His own moves' drawings that no image of hers shows, from 20000 up.
      ...ownDrawings.map((_, i) => 20000 + i),
    ]);
    expect([...shown].filter((image) => !mapped.has(image))).toEqual([]);
    const his = new Set(
      shuwa.images
        .filter((image) => image.filename.startsWith('shuwa/'))
        .map(({ index }) => index),
    );
    expect(
      [...shown].filter((image) => image && image !== 8191 && !his.has(image)),
    ).toEqual([]);
    // The moves he lacks are left out, and with her intro's input checks to
    // them cut (cutInputs), so is Chage Character (37), her EX mode, and
    // her EX Fire's repeat with down held (231's check at age 18 into 237
    // and 238), so SPECIUM fires once per press.
    const cut = new Set(spec.cutInputs);
    expect(cut).toEqual(new Set([37, 237, 238]));
    expect([...own].filter((key) => cut.has(parseInt(key)))).toEqual([]);
    expect(
      Object.values(shuwa.scripts).flatMap(({ events }) =>
        events.filter((e) => e.op === 'input' && cut.has(e.action!)),
      ),
    ).toEqual([]);
    expect(own.has('256')).toBe(false);
  });

  it('has every drawing and fx it names, anchored and sized', () => {
    const drawings = new Set([
      ...Object.values(spec.images),
      ...Object.values(spec.scriptImages).flatMap(Object.values),
      ...spec.grafts.flatMap(({ images }) => Object.values(images)),
      ...moveDrawings,
    ]);
    for (const name of drawings) {
      const path = `${ART}/drawings/${name}.png`;
      expect(existsSync(path), path).toBe(true);
      expect(pngSize(path), path).toEqual(anchors[name]?.size);
    }
    // Each fx is the donor image's exact size, so her offsets and boxes stay
    // true.
    const donor = new Map(ryuko.images.map((image) => [image.index, image]));
    for (const id of spec.fx) {
      const { width, height } = donor.get(id)!;
      expect(pngSize(`${ART}/fx/${id}.png`), `${id}`).toEqual([width, height]);
    }
    for (const id of spec.blank) expect(donor.has(id), `${id}`).toBe(true);
    for (const path of [
      spec.ui.portrait,
      spec.ui.name,
      spec.ui.tile,
      spec.ui.hudFace,
      spec.ui.palettes,
    ])
      expect(existsSync(`${ART}/${path}`), path).toBe(true);
    expect(pngSize(`${ART}/${spec.ui.tile}`)).toEqual([24, 60]);
  });

  it('seats his portrait and name in her select programs (HPA-1308)', () => {
    const images = new Map(shuwa.images.map((image) => [image.index, image]));
    // Her portrait (419) and *NAME (464) are his own art; the portrait takes
    // his schemes, the lettering keeps its colours.
    const size = (path: string) => pngSize(`${ART}/${path}`);
    expect(images.get(419)).toEqual({
      index: 419,
      width: size(spec.ui.portrait)[0],
      height: size(spec.ui.portrait)[1],
      filename: 'shuwa/419.png',
    });
    expect(images.get(464)).toMatchObject({
      filename: 'shuwa/464.png',
      own: true,
    });
    // Her face (67) and name (66), without her TEAM VS card (68), which her
    // face's op 0x1f no longer jumps to.
    const { actions } = shuwa.select;
    expect(Object.keys(actions)).toEqual(['66', '67']);
    expect(actions['67'].slice(0, 2)).toEqual([
      ryuko.select.actions['67'][0],
      [31, 0, ...ryuko.select.actions['67'][1].slice(2)],
    ]);
    expect(actions['67'].slice(2)).toEqual(ryuko.select.actions['67'].slice(2));
    expect(actions['66']).toEqual(ryuko.select.actions['66']);
  });

  it('gives his drawings and portrait his eight colour schemes (HPA-1308)', () => {
    const { colors } = json<{ colors: Record<string, string[]> }>(
      `${ART}/${spec.ui.palettes}`,
    );
    const rows = Object.values(colors).map((row) =>
      row.map((c) => parseInt(c, 16)),
    );
    expect(rows.length).toBe(31);
    // His rows, and hers for the colours he does not use (her objects).
    const mine = new Set(rows.map((row) => row[0]));
    const byColour = (table: number[][]) =>
      [...table].sort((a, b) => a[0] - b[0]);
    expect(byColour(shuwa.palettes)).toEqual(
      byColour([...ryuko.palettes.filter((row) => !mine.has(row[0])), ...rows]),
    );
    // His lamp's blues stay blue in every scheme (the clock swaps them).
    for (const blue of Object.keys(spec.swaps.red))
      expect(new Set(colors[blue])).toEqual(new Set([blue]));
    // His drawings take them; his effects, blanks, HUD face and lettering
    // keep their own colours.
    const own = new Map(shuwa.images.map((i) => [i.index, i.own === true]));
    for (const image of [...Object.keys(spec.images), 419])
      expect(own.get(Number(image)), `${image}`).toBe(false);
    for (const image of [...spec.fx, ...spec.blank, 2000, 2001, 2002, 464])
      expect(own.get(image), `${image}`).toBe(true);
  });

  it('holds his drawings where her held poses held hers', () => {
    // Op 0x07's held poses draw from the image's corner (heldPlacement), the
    // rest from its bottom centre (placement). A drawing's anchor stands for
    // the point of her image that his normal frames put it on, or, for an
    // image she only shows held, its bottom centre. A frame the game draws
    // flipped mirrors the image and that point, so each normal frame must
    // land his anchor on the same point of her image whatever its flips and
    // whichever way the fighter faces.
    const size = new Map(
      ryuko.images.map((i) => [i.index, [i.width, i.height] as const]),
    );
    const drawing = (image: number) => anchors[spec.images[image]];
    const placed = (f: Frame) =>
      f as Placed & { width: number; height: number };
    const donor = new Map<number, [number, number]>();
    const pairs = [
      ...Object.keys(ryuko.clips).map((k) => [ryuko.clips[k], shuwa.clips[k]]),
      ...Object.keys(ryuko.scripts).map((k) => [
        ryuko.scripts[k].frames,
        shuwa.scripts[k]?.frames ?? [],
      ]),
    ];
    const at = (
      { left, top, flip_x, flip_y }: ReturnType<typeof heldPlacement>,
      [w, h]: readonly [number, number],
      [ax, ay]: readonly [number, number],
    ) => [flip_x ? left + w - ax : left + ax, flip_y ? top + h - ay : top + ay];
    // Her own frames name the point, not his export: the image's bottom
    // centre less the offset a frame gives it (the exporter takes the first).
    // A drawing his frames place consistently but off that point fails.
    const refs = new Map<number, string[]>();
    for (const [hers] of pairs)
      for (const f of hers) {
        const { image, dx, dy } = placed(f);
        const dims = size.get(image);
        if (!dims || !drawing(image)) continue;
        refs.set(image, [
          ...(refs.get(image) ?? []),
          `${Math.floor(dims[0] / 2) - dx},${dims[1] - dy}`,
        ]);
      }
    let flipped = 0;
    for (const [hers, his] of pairs)
      if (hers.length === his.length)
        hers.forEach((f, i) => {
          const [her, him] = [placed(f), placed(his[i])];
          if (him.image !== her.image || !drawing(her.image)) return;
          const {
            anchor,
            size: [w, h],
          } = drawing(her.image);
          const [wd, hd] = size.get(her.image)!;
          // The point of her image, from its corner, his anchor lands on
          // with the fighter facing right.
          const [px, py] = at(
            placement(him, w, h, 0, 0, false),
            [w, h],
            anchor,
          );
          const hers0 = placement(her, wd, hd, 0, 0, false);
          const point: [number, number] = [
            hers0.flip_x ? hers0.left + wd - px : px - hers0.left,
            hers0.flip_y ? hers0.top + hd - py : py - hers0.top,
          ];
          expect(donor.get(her.image) ?? point, `${her.image}`).toEqual(point);
          expect(refs.get(her.image), `${her.image} ref`).toContain(
            point.join(),
          );
          donor.set(her.image, point);
          for (const facingLeft of [false, true])
            expect(
              at(placement(him, w, h, 100, 50, facingLeft), [w, h], anchor),
              `${her.image} ${facingLeft}`,
            ).toEqual(
              at(placement(her, wd, hd, 100, 50, facingLeft), [wd, hd], point),
            );
          if (her.flip_x || her.flip_y) flipped++;
        });
    // Her kept animations do show images flipped (Chuck's spin, launched
    // fighters), so the loop above reaches the mirrored cases.
    expect(flipped).toBeGreaterThan(0);
    const held = ryuko.held.filter((f) => drawing(f.image));
    expect(held).toHaveLength(13);
    // Images his frames do not place: 422, which she only shows held, and
    // p1-33 (33), which only her punch 1 frames show since his own punches
    // (HPA-1359) show his own drawings.
    expect(held.map((f) => f.image).filter((i) => !donor.has(i))).toEqual([
      422, 33,
    ]);
    ryuko.held.forEach((f, i) => {
      if (!drawing(f.image)) return;
      const [her, him] = [placed(f), placed(shuwa.held[i])];
      const {
        anchor,
        size: [w, h],
      } = drawing(her.image);
      const [wd, hd] = size.get(her.image)!;
      expect(him.image).toBe(her.image);
      expect([him.width, him.height]).toEqual([w, h]);
      // The point his frames put the anchor on, else the one her own frames
      // give the image (the exporter takes her first), else its bottom centre.
      const ref = refs.get(her.image)?.[0].split(',').map(Number);
      const point: readonly [number, number] =
        donor.get(her.image) ??
        (ref ? [ref[0], ref[1]] : [Math.floor(wd / 2), hd]);
      for (const holderLeft of [false, true])
        for (const flip_x of [false, true])
          for (const flip_y of [false, true]) {
            const pose = (p: Placed) => ({ ...p, flip_x, flip_y });
            expect(
              at(
                heldPlacement(pose(him), w, h, 100, 50, holderLeft),
                [w, h],
                anchor,
              ),
              `${i} ${holderLeft} ${flip_x} ${flip_y}`,
            ).toEqual(
              at(
                heldPlacement(pose(her), wd, hd, 100, 50, holderLeft),
                [wd, hd],
                point,
              ),
            );
          }
    });
  });

  // His own moves (HPA-1359) place each drawing by its anchor, moved by the
  // frame's `at` (x forward, y down), whichever way he faces.
  it('stands his own moves on their anchors, facing either way', () => {
    let checked = 0;
    for (const [key, move] of Object.entries(moves.moves)) {
      const his = shuwa.scripts[key].frames as (Placed & {
        width: number;
        height: number;
      })[];
      expect(
        his.map(({ duration }) => duration),
        key,
      ).toEqual(move.frames.map(({ ticks }) => ticks));
      move.frames.forEach((frame, i) => {
        if (!('draw' in frame)) {
          const { width, height } = ryuko.images.find(
            ({ index }) => index === frame.image,
          )!;
          expect(his[i], `${key} ${frame.image}`).toMatchObject({
            image: frame.image,
            dx: frame.dx,
            dy: frame.dy,
            width,
            height,
          });
          return;
        }
        const { draw, at = [0, 0] } = frame;
        const {
          anchor: [ax, ay],
          size: [w, h],
        } = anchors[draw];
        expect([his[i].width, his[i].height], `${key} ${draw}`).toEqual([w, h]);
        for (const facingLeft of [false, true]) {
          const { left, top, flip_x } = placement(
            his[i],
            w,
            h,
            100,
            50,
            facingLeft,
          );
          expect(
            [flip_x ? left + w - ax : left + ax, top + ay],
            `${key} ${draw} ${facingLeft}`,
          ).toEqual([100 + (facingLeft ? -at[0] : at[0]), 50 + at[1]]);
          checked++;
        }
      });
    }
    expect(checked).toBeGreaterThan(100);
  });

  itWithArt('cuts nothing under art/ from the game', () => {
    const sha = (path: string) =>
      createHash('sha256').update(readFileSync(path)).digest('hex');
    const art = new Map<string, string>();
    const sizes = new Set<number>();
    for (const name of readdirSync('art', {
      recursive: true,
      encoding: 'utf8',
    }))
      if (name.endsWith('.png')) {
        art.set(sha(`art/${name}`), `art/${name}`);
        sizes.add(statSync(`art/${name}`).size);
      }
    // The exporter's own copies of the art: his images, the EN digits and
    // DoraEmon's name plate.
    const copies = (path: string) =>
      path.startsWith('shuwa/') ||
      [
        'en/7.png',
        'en/8.png',
        'en/9.png',
        'en/10.png',
        'dora/247.png',
      ].includes(path);
    const found: string[] = [];
    for (const name of readdirSync('public/assets', {
      recursive: true,
      encoding: 'utf8',
    })) {
      const path = `public/assets/${name}`;
      const stat = statSync(path);
      if (stat.isFile() && sizes.has(stat.size) && art.has(sha(path)))
        if (!copies(name)) found.push(`${name} = ${art.get(sha(path))}`);
    }
    expect(art.size).toBeGreaterThan(100);
    expect(found).toEqual([]);
  });
});

// B.R. CHAOS's authored sign (HPA-770): ZAKU's blank frame 8004 hue-shifted
// to violet with HPA-1034's lettering composited centred, pinned as ZAKU's
// image 8007 at export. The checks below decode the PNGs and verify frame
// alpha pixel-for-pixel, selected shade/core/edge RGB samples, violet hue
// ordering across all saturated pixels, lettering centering bounds, and the
// SHA-256 match against Python `chaos_sign`.
interface Png {
  width: number;
  height: number;
  rgba: Uint8Array;
}
// A minimal PNG decoder: 8-bit non-interlaced, colour type 6 (RGBA) or 3
// (indexed, with tRNS) — the shapes the exporter writes and the lettering is
// drawn in.
const decodePng = (bytes: Buffer): Png => {
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  let pos = 8;
  let width = 0,
    height = 0,
    type = 0,
    interlace = 0;
  const idat: Buffer[] = [];
  let plte: Buffer | null = null;
  let trns: Buffer | null = null;
  while (pos < bytes.length) {
    const length = bytes.readUInt32BE(pos);
    const kind = bytes.subarray(pos + 4, pos + 8).toString('latin1');
    const payload = bytes.subarray(pos + 8, pos + 8 + length);
    if (kind === 'IHDR') {
      width = payload.readUInt32BE(0);
      height = payload.readUInt32BE(4);
      expect(payload[8]).toBe(8);
      type = payload[9];
      interlace = payload[12];
    } else if (kind === 'IDAT') idat.push(payload);
    else if (kind === 'PLTE') plte = payload;
    else if (kind === 'tRNS') trns = payload;
    pos += 12 + length;
  }
  expect(interlace, 'interlaced PNG').toBe(0);
  expect([3, 6], 'colour type').toContain(type);
  const bpp = type === 6 ? 4 : 1;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = new Uint8Array(width * height * bpp);
  let at = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[at++];
    const row = out.subarray(y * stride, (y + 1) * stride);
    const prev = y ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const x = raw[at++];
      const a = i >= bpp ? row[i - bpp] : 0;
      const b = prev ? prev[i] : 0;
      const c = i >= bpp && prev ? prev[i - bpp] : 0;
      let v: number;
      if (filter === 0) v = x;
      else if (filter === 1) v = x + a;
      else if (filter === 2) v = x + b;
      else if (filter === 3) v = x + ((a + b) >> 1);
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a),
          pb = Math.abs(p - b),
          pc = Math.abs(p - c);
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      } else throw new Error(`unknown filter ${filter}`);
      row[i] = v & 255;
    }
  }
  if (type === 6) return { width, height, rgba: out };
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const index = out[i];
    rgba[i * 4] = plte![index * 3];
    rgba[i * 4 + 1] = plte![index * 3 + 1];
    rgba[i * 4 + 2] = plte![index * 3 + 2];
    rgba[i * 4 + 3] = trns && index < trns.length ? trns[index] : 255;
  }
  return { width, height, rgba };
};

const pixelAt = (png: Png, x: number, y: number) => {
  const i = (y * png.width + x) * 4;
  return [...png.rgba.subarray(i, i + 4)];
};

describe("B.R. CHAOS's authored sign (HPA-770)", () => {
  const board = () => decodePng(readFileSync('public/assets/zaku/8007.png'));
  const frame = () => decodePng(readFileSync('public/assets/zaku/8004.png'));

  itWithArt(
    'is a 260×204 board whose alpha is the frame’s own, pixel for pixel',
    () => {
      const sign = board();
      expect([sign.width, sign.height]).toEqual([260, 204]);
      // Alpha is no colour: the recolor leaves it untouched everywhere —
      // the transparent corners exactly transparent, the interior exactly
      // opaque, nothing in between, exactly the blank frame’s coverage.
      const pink = frame();
      let transparent = 0;
      for (let i = 0; i < 260 * 204; i++) {
        const a = sign.rgba[i * 4 + 3];
        expect([0, 255], `pixel ${i} alpha binary`).toContain(a);
        expect(a, `pixel ${i} alpha`).toBe(pink.rgba[i * 4 + 3]);
        if (!a) transparent++;
      }
      expect(transparent).toBe(2164);
      expect(pixelAt(sign, 0, 0)).toEqual([0, 0, 0, 0]);
    },
  );

  itWithArt(
    'shifts the frame’s pinks to the mockup violets, shading intact',
    () => {
      const sign = board();
      const pink = frame();
      // Independently chosen anchors: HPA-765’s violet — the mid pink
      // (226,0,127) reads (88,0,226), the light pink (255,189,214)
      // (227,189,255) — white unsaturated and unchanged.
      expect(pixelAt(sign, 20, 0)).toEqual([88, 0, 226, 255]);
      expect(pixelAt(sign, 10, 0)).toEqual([227, 189, 255, 255]);
      expect(pixelAt(sign, 130, 30)).toEqual([255, 255, 255, 255]);
      // Shading across the whole frame: wherever a shade of pink was
      // painted — outside the lettering’s band x 30–230 × y 72–132 — that
      // shade’s violet reads back, one rounding step’s slack for the
      // shift’s own rounding, never a recomputation of it.
      const shades: [number[], number[]][] = [
        [
          [226, 0, 127],
          [88, 0, 226],
        ],
        [
          [255, 189, 214],
          [227, 189, 255],
        ],
        [
          [255, 231, 247],
          [238, 231, 255],
        ],
        [
          [255, 255, 255],
          [255, 255, 255],
        ],
      ];
      const counts = shades.map(() => 0);
      for (let y = 0; y < 204; y++)
        for (let x = 0; x < 260; x++) {
          if (x >= 30 && x < 230 && y >= 72 && y < 132) continue;
          const source = pixelAt(pink, x, y);
          if (source[3] !== 255) continue;
          shades.forEach(([from, to], index) => {
            if (source.slice(0, 3).every((v, c) => v === from[c])) {
              const actual = pixelAt(sign, x, y);
              for (let c = 0; c < 3; c++)
                expect(
                  Math.abs(actual[c] - to[c]),
                  `${x},${y} shade ${from} channel ${c}`,
                ).toBeLessThanOrEqual(1);
              expect(actual[3]).toBe(255);
              counts[index]++;
            }
          });
        }
      for (const [index, count] of counts.entries())
        expect(count, `shade ${shades[index]?.[0]} samples`).toBeGreaterThan(4);
      expect(counts[3], 'white interior samples').toBeGreaterThan(1000);
    },
  );

  itWithArt('reads violet everywhere — no pink survives the shift', () => {
    const sign = board();
    // The violet family orders its channels blue over red over green; the
    // pinks ordered red first. Near-white pixels sit out: their one-step
    // tints are no colour judgement ((255,254,255) spreads 1).
    for (let i = 0; i < 260 * 204; i++) {
      const r = sign.rgba[i * 4];
      const g = sign.rgba[i * 4 + 1];
      const b = sign.rgba[i * 4 + 2];
      if (!sign.rgba[i * 4 + 3]) continue;
      if (Math.max(r, g, b) - Math.min(r, g, b) <= 8) continue;
      expect(b, `pixel ${i} blue over red`).toBeGreaterThanOrEqual(r);
      expect(r, `pixel ${i} red over green`).toBeGreaterThanOrEqual(g);
    }
  });

  itWithArt(
    'composites the lettering source-over: opaque cores exact, edges over white',
    () => {
      const sign = board();
      // Opaque lettering cores carry the lettering’s own violet: the pink
      // core (241,97,167) reads (164,97,241) — green the shift’s untouched
      // axis — one rounding step’s slack.
      for (const [x, y, want] of [
        [91, 77, [164, 97, 241]],
        [92, 77, [161, 90, 239]],
      ] as const) {
        const actual = pixelAt(sign, x, y);
        for (let c = 0; c < 3; c++)
          expect(
            Math.abs(actual[c] - want[c]),
            `${x},${y} core channel ${c}`,
          ).toBeLessThanOrEqual(1);
        expect(actual[3]).toBe(255);
      }
      // Representative anti-aliased edges (source alpha 57/77/75 over the
      // opaque white interior): the blend stays opaque, lands near the
      // measured edge values, and never redder than the white beneath.
      for (const [x, y, want] of [
        [90, 76, [244, 236, 254]],
        [91, 76, [244, 236, 255]],
        [92, 76, [244, 236, 255]],
      ] as const) {
        const actual = pixelAt(sign, x, y);
        expect(actual[3], `${x},${y} edge alpha`).toBe(255);
        for (let c = 0; c < 3; c++)
          expect(
            Math.abs(actual[c] - want[c]),
            `${x},${y} edge channel ${c}`,
          ).toBeLessThanOrEqual(1);
        expect(
          actual[2],
          `${x},${y} edge blue over red`,
        ).toBeGreaterThanOrEqual(actual[0]);
      }
    },
  );

  itWithArt(
    'centres the lettering where the native signs centre theirs',
    () => {
      const sign = board();
      // The lettering ink — the interior's saturated violet pixels — bounds
      // the same centre as the native signs' (x ≈ 129, y ≈ 102 in the
      // 260×204 source, measured on ZAKU's 8006/8001).
      let minX = 260,
        maxX = -1,
        minY = 204,
        maxY = -1;
      for (let y = 40; y < 164; y++)
        for (let x = 30; x < 230; x++) {
          const [r, g, b, a] = pixelAt(sign, x, y);
          if (!a) continue;
          if (Math.max(r, g, b) - Math.min(r, g, b) > 100) {
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
          }
        }
      expect((minX + maxX) / 2).toBeGreaterThanOrEqual(127);
      expect((minX + maxX) / 2).toBeLessThanOrEqual(131);
      expect((minY + maxY) / 2).toBeGreaterThanOrEqual(100);
      expect((minY + maxY) / 2).toBeLessThanOrEqual(104);
    },
  );

  itWithArt(
    'carries the exact zaku-8007 metadata in zaku.json, own-palette',
    () => {
      const zaku = JSON.parse(
        readFileSync('src/game/generated/zaku.json', 'utf8'),
      ) as {
        images: {
          index: number;
          width: number;
          height: number;
          filename: string;
          own?: boolean;
        }[];
      };
      const entries = zaku.images.filter((image) => image.index === 8007);
      expect(entries).toEqual([
        {
          index: 8007,
          width: 260,
          height: 204,
          filename: 'zaku/8007.png',
          own: true,
        },
      ]);
      // Sorted into the native images, never overwriting them: 8004/8006 stay.
      const indexes = zaku.images.map((image) => image.index);
      expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
      for (const native of [8001, 8004, 8005, 8006])
        expect(indexes, `${native}`).toContain(native);
    },
  );

  itWithArt('preserves the native ZAKU and PAC-HELO boards', () => {
    // The blank ZAKU 8004 stays the pink indexed original; PAC-HELO's 8004
    // stays cyan — neither is rewritten or recoloured by the composite.
    const pink = frame();
    expect(pixelAt(pink, 20, 0).slice(0, 3)).toEqual([226, 0, 127]);
    const cyan = decodePng(readFileSync('public/assets/pachelo/8004.png'));
    expect(pixelAt(cyan, 10, 0).slice(0, 3)).toEqual([0, 255, 255]);
    // And the composite is none of the committed art verbatim.
    expect(readFileSync('public/assets/zaku/8007.png')).not.toEqual(
      readFileSync('public/assets/zaku/8004.png'),
    );
  });

  itWithArt('asserts zaku 8007 is unused by the native source art', () => {
    // The precondition on the real handoff: the container's own 8007 slot
    // is blank and no display record in ZAKU's programs shows it.
    const out = python(
      'import sys; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
        'data, c, p = ex.player(*ex.FIGHTERS["zaku"]["source"])\n' +
        'r = c.images[8007]\n' +
        'refs = sum(1 for pc in range(len(p.records)) if p.records[pc][0] == 0x0c and (p.records[pc][3] | (p.records[pc][4] << 8)) & 8191 == 8007)\n' +
        'print(r.width, r.height, refs)',
    );
    expect(out).toBe('0 0 0');
  });

  itWithArt(
    'refuses to export when the native source art collides with 8007',
    () => {
      // The guard itself: fed a reference to 8007, chaos_sign exits rather
      // than overwrite native art. Generated original data is not in git, so
      // this is the only failing-loud proof.
      const out = python(
        'import sys; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
          'data, c, p = ex.player(*ex.FIGHTERS["zaku"]["source"])\n' +
          'try:\n' +
          '    ex.chaos_sign(c, {8007})\n' +
          '    print("composed")\n' +
          'except SystemExit as e:\n' +
          '    print("exit", e.code)',
      );
      expect(out).toMatch(/^exit /);
      expect(out).toContain('8007');
    },
  );

  itWithArt('composes from the real container without colliding', () => {
    // On the real handoff the guard passes and the composite comes out the
    // exact bytes the export wrote.
    const out = python(
      'import sys, hashlib; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
        'data, c, p = ex.player(*ex.FIGHTERS["zaku"]["source"])\n' +
        'png, w, h = ex.chaos_sign(c, set())\n' +
        'print(w, h, hashlib.sha256(png).hexdigest())',
    );
    const [w, h, sha] = out.split(' ');
    expect([w, h]).toEqual(['260', '204']);
    const file = readFileSync('public/assets/zaku/8007.png');
    expect(sha).toBe(createHash('sha256').update(file).digest('hex'));
  });

  itWithArt(
    'rejects oversized sign lettering with its name and dimensions',
    () => {
      const out = python(
        'import sys; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
          'try:\n' +
          '    ex.sign_board((2, 3, bytes(24)), 0, (3, 4, bytes(48)), "oversized.png")\n' +
          'except ValueError as e:\n' +
          '    print(e)',
      );
      expect(out).toContain('oversized.png');
      expect(out).toContain('3x4');
      expect(out).toContain('2x3');
    },
  );

  itWithArt(
    'refuses to compose when art/signs/br-chaos.png is a symlink and invalidates up_to_date if 8007.png is missing',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'chaos-sign-symlink-'));
      try {
        mkdirSync(join(root, 'art/signs'), { recursive: true });
        writeFileSync(
          join(root, 'art/signs/real.png'),
          readFileSync('art/signs/br-chaos.png'),
        );
        symlinkSync(
          join(root, 'art/signs/real.png'),
          join(root, 'art/signs/br-chaos.png'),
        );
        const symlinkOut = python(
          'import sys; from pathlib import Path; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
            'data, c, p = ex.player(*ex.FIGHTERS["zaku"]["source"])\n' +
            `ex.ROOT = Path(${JSON.stringify(root)})\n` +
            'try:\n' +
            '    ex.chaos_sign(c, set())\n' +
            '    print("composed")\n' +
            'except SystemExit as e:\n' +
            '    print("exit", e.code)',
        );
        expect(symlinkOut).toMatch(/^exit /);
        expect(symlinkOut).toContain('symbolic link');

        mkdirSync(join(root, 'public/pachelo'), { recursive: true });
        mkdirSync(join(root, 'fixtures'), { recursive: true });
        mkdirSync(join(root, 'generated'), { recursive: true });
        writeFileSync(join(root, 'fixtures/stub.json'), '{}');
        writeFileSync(join(root, 'stamp'), 'k');
        writeFileSync(join(root, 'public/pachelo/8007.png'), 'x');
        const cacheOut = python(
          'import sys, json; from pathlib import Path; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
            `root = Path(${JSON.stringify(root)})\n` +
            'ex.PUBLIC = root / "public"\n' +
            'ex.FIXTURES = root / "fixtures"\n' +
            'ex.GENERATED = root / "generated"\n' +
            '(ex.GENERATED / "assets-version.json").write_text(json.dumps(dict(files=[], version=ex.assets_version([]))))\n' +
            'print(ex.up_to_date(root / "stamp", "k"))\n' +
            '(ex.PUBLIC / "zaku").mkdir(parents=True, exist_ok=True)\n' +
            '(ex.PUBLIC / "zaku/8007.png").write_bytes(b"x")\n' +
            'print(ex.up_to_date(root / "stamp", "k"))',
        );
        expect(cacheOut.split('\n')).toEqual(['False', 'True']);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );

  itWithArt(
    'keeps zaku/8007.png across export_images so identical re-exports preserve the file',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'zaku-8007-keep-'));
      try {
        const zakuDir = join(root, 'public/zaku');
        mkdirSync(zakuDir, { recursive: true });
        mkdirSync(join(root, 'generated'), { recursive: true });
        const boardPath = join(zakuDir, '8007.png');
        const stalePath = join(zakuDir, '9999.png');
        copyFileSync('public/assets/zaku/8007.png', boardPath);
        writeFileSync(stalePath, 'stale');
        const before = statSync(boardPath);
        python(
          'import sys, json; from pathlib import Path; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
            `root = Path(${JSON.stringify(root)})\n` +
            'ryuko_data = (ex.RESEARCH / "extracted/01 RYUKO.PLAYER").read_bytes()\n' +
            'rp = ex.Program(ex.Container(ryuko_data))\n' +
            'responses = json.loads((ex.GENERATED / "assets.json").read_text())["responses"]\n' +
            'ex.PUBLIC = root / "public"\n' +
            'ex.GENERATED = root / "generated"\n' +
            'ex.export_fighter(rp, responses, "zaku", **ex.FIGHTERS["zaku"])',
        );
        const after = statSync(boardPath);
        expect(existsSync(stalePath)).toBe(false);
        expect(after.ino).toBe(before.ino);
        expect(after.mtimeMs).toBe(before.mtimeMs);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );
});

describe("B.R. LONG's authored sign (HPA-1251)", () => {
  const board = () => decodePng(readFileSync('public/assets/pachelo/8007.png'));
  const frame = () => decodePng(readFileSync('public/assets/pachelo/8004.png'));

  itWithArt(
    'is the frame-sized green board with the frame’s exact alpha',
    () => {
      const sign = board();
      const cyan = frame();
      expect([sign.width, sign.height]).toEqual([260, 204]);
      for (let i = 0; i < 260 * 204; i++) {
        expect(sign.rgba[i * 4 + 3], `pixel ${i} alpha`).toBe(
          cyan.rgba[i * 4 + 3],
        );
        const [r, g, b] = [
          sign.rgba[i * 4],
          sign.rgba[i * 4 + 1],
          sign.rgba[i * 4 + 2],
        ];
        if (!sign.rgba[i * 4 + 3] || Math.max(r, g, b) - Math.min(r, g, b) <= 8)
          continue;
        expect(g, `pixel ${i} green over red`).toBeGreaterThanOrEqual(r);
        expect(g, `pixel ${i} green over blue`).toBeGreaterThanOrEqual(b);
      }
      expect(pixelAt(sign, 10, 0)).toEqual([59, 255, 0, 255]);
      expect(pixelAt(sign, 20, 0)).toEqual([0, 205, 12, 255]);
      // Lettering cores, one in B.R. and one in LONG, composited over the
      // white interior: their near-opaque pink inks shift to these greens.
      expect(pixelAt(sign, 95, 88)).toEqual([53, 210, 3, 255]);
      expect(pixelAt(sign, 180, 108)).toEqual([48, 209, 1, 255]);
    },
  );

  itWithArt(
    'carries the exact pachelo-8007 metadata in pachelo.json, own-palette',
    () => {
      const pachelo = JSON.parse(
        readFileSync('src/game/generated/pachelo.json', 'utf8'),
      ) as {
        images: {
          index: number;
          width: number;
          height: number;
          filename: string;
          own?: boolean;
        }[];
      };
      expect(pachelo.images.filter((image) => image.index === 8007)).toEqual([
        {
          index: 8007,
          width: 260,
          height: 204,
          filename: 'pachelo/8007.png',
          own: true,
        },
      ]);
      const indexes = pachelo.images.map((image) => image.index);
      expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
    },
  );

  itWithArt('asserts pachelo 8007 is unused by the native source art', () => {
    const out = python(
      'import sys; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
        'data, c, p = ex.player(*ex.FIGHTERS["pachelo"]["source"])\n' +
        'r = c.images[8007]\n' +
        'refs = sum(1 for pc in range(len(p.records)) if p.records[pc][0] == 0x0c and (p.records[pc][3] | (p.records[pc][4] << 8)) & 8191 == 8007)\n' +
        'print(r.width, r.height, refs)',
    );
    expect(out).toBe('0 0 0');
  });

  itWithArt(
    'refuses collisions and composes exactly from the real container',
    () => {
      const collision = python(
        'import sys; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
          'data, c, p = ex.player(*ex.FIGHTERS["pachelo"]["source"])\n' +
          'try:\n' +
          '    ex.long_sign(c, {8007})\n' +
          '    print("composed")\n' +
          'except SystemExit as e:\n' +
          '    print("exit", e.code)',
      );
      expect(collision).toMatch(/^exit /);
      const out = python(
        'import sys, hashlib; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
          'data, c, p = ex.player(*ex.FIGHTERS["pachelo"]["source"])\n' +
          'png, w, h = ex.long_sign(c, set())\n' +
          'print(w, h, hashlib.sha256(png).hexdigest())',
      );
      const [w, h, sha] = out.split(' ');
      expect([w, h]).toEqual(['260', '204']);
      expect(sha).toBe(
        createHash('sha256')
          .update(readFileSync('public/assets/pachelo/8007.png'))
          .digest('hex'),
      );
    },
  );

  itWithArt(
    'refuses a symlinked br-long lettering and requires the exported board for freshness',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'long-sign-symlink-'));
      try {
        mkdirSync(join(root, 'art/signs'), { recursive: true });
        writeFileSync(
          join(root, 'art/signs/real.png'),
          readFileSync('art/signs/br-long.png'),
        );
        symlinkSync(
          join(root, 'art/signs/real.png'),
          join(root, 'art/signs/br-long.png'),
        );
        const symlinkOut = python(
          'import sys; from pathlib import Path; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
            'data, c, p = ex.player(*ex.FIGHTERS["pachelo"]["source"])\n' +
            `ex.ROOT = Path(${JSON.stringify(root)})\n` +
            'try:\n' +
            '    ex.long_sign(c, set())\n' +
            '    print("composed")\n' +
            'except SystemExit as e:\n' +
            '    print("exit", e.code)',
        );
        expect(symlinkOut).toMatch(/^exit /);
        expect(symlinkOut).toContain('symbolic link');

        mkdirSync(join(root, 'public/zaku'), { recursive: true });
        mkdirSync(join(root, 'fixtures'), { recursive: true });
        mkdirSync(join(root, 'generated'), { recursive: true });
        writeFileSync(join(root, 'fixtures/stub.json'), '{}');
        writeFileSync(join(root, 'stamp'), 'k');
        writeFileSync(join(root, 'public/zaku/8007.png'), 'x');
        const cacheOut = python(
          'import sys, json; from pathlib import Path; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
            `root = Path(${JSON.stringify(root)})\n` +
            'ex.PUBLIC = root / "public"\n' +
            'ex.FIXTURES = root / "fixtures"\n' +
            'ex.GENERATED = root / "generated"\n' +
            '(ex.GENERATED / "assets-version.json").write_text(json.dumps(dict(files=[], version=ex.assets_version([]))))\n' +
            'print(ex.up_to_date(root / "stamp", "k"))\n' +
            '(ex.PUBLIC / "pachelo").mkdir(parents=True, exist_ok=True)\n' +
            '(ex.PUBLIC / "pachelo/8007.png").write_bytes(b"x")\n' +
            'print(ex.up_to_date(root / "stamp", "k"))',
        );
        expect(cacheOut.split('\n')).toEqual(['False', 'True']);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );

  itWithArt(
    'keeps pachelo/8007.png across export_images so identical re-exports preserve the file',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'pachelo-8007-keep-'));
      try {
        const pacheloDir = join(root, 'public/pachelo');
        mkdirSync(pacheloDir, { recursive: true });
        mkdirSync(join(root, 'generated'), { recursive: true });
        const boardPath = join(pacheloDir, '8007.png');
        const stalePath = join(pacheloDir, '9999.png');
        copyFileSync('public/assets/pachelo/8007.png', boardPath);
        writeFileSync(stalePath, 'stale');
        const before = statSync(boardPath);
        python(
          'import sys, json; from pathlib import Path; sys.path.insert(0, "scripts"); import export_assets as ex\n' +
            `root = Path(${JSON.stringify(root)})\n` +
            'ryuko_data = (ex.RESEARCH / "extracted/01 RYUKO.PLAYER").read_bytes()\n' +
            'rp = ex.Program(ex.Container(ryuko_data))\n' +
            'responses = json.loads((ex.GENERATED / "assets.json").read_text())["responses"]\n' +
            'ex.PUBLIC = root / "public"\n' +
            'ex.GENERATED = root / "generated"\n' +
            'ex.export_fighter(rp, responses, "pachelo", **ex.FIGHTERS["pachelo"])',
        );
        const after = statSync(boardPath);
        expect(existsSync(stalePath)).toBe(false);
        expect(after.ino).toBe(before.ino);
        expect(after.mtimeMs).toBe(before.mtimeMs);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );
});
