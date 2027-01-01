// The export pipeline's publication contract: the exporter fingerprint the
// Cloudflare builds check, the DOM art the scan publishes and the manifest it
// names. Python spawns need the handoff (`bun run assets` ran where these
// pass), so they skip on CI like the art tests.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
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
import { CPU_NEEDS } from './game/rules/needs';
import { STAGE_CATALOG, STAGE_ORDER } from './game/stages';
import { bytesOf, parsePack } from './game/packs';
import {
  heldPlacement,
  placement,
  type Frame as Placed,
} from './game/standing';
import { inflateSync } from 'node:zlib';
import { exporterSha, itWithArt } from './game/testing';
import manifest from './game/generated/assets-version.json';

// Every authored fighter's key: a folder with game/spec.json (art/README.md),
// skipping dot-folders as the exporter's fighters() and the fingerprint do.
const authoredKeys = readdirSync('art')
  .filter(
    (key) => !key.startsWith('.') && existsSync(`art/${key}/game/spec.json`),
  )
  .sort();

const python = (expression: string) =>
  execFileSync('python3', ['-B', '-c', expression], {
    encoding: 'utf8',
  }).trim();

// Python's exporter() and inputs() import the handoff's parsers, which CI
// does not have (as itWithArt); the shell, exporterSha and the rule need none,
// so the fingerprint tests run everywhere and add Python where they can.
const withHandoff = !process.env.CI;

// export_assets.py's ZOMA_TWINS (RYUKO's twins, which her export keeps no
// table of), read from the script's source: importing it pulls in the
// handoff's parsers, which CI lacks.
const ZOMA_TWINS_PY = [
  'import ast',
  'ZOMA_TWINS = ast.literal_eval(next(n for n in ast.parse(pathlib.Path("scripts/export_assets.py").read_text(encoding="utf8")).body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", None) == "ZOMA_TWINS").value)',
];

// A fingerprint copy of the checkout: the exporter's scripts and all of art/
// (its game/ folders and the authoring files beside them, which are no
// input unless shared by an anchor table), plus, for Python, the sources dom_art() scans and the handoff
// parsers the script imports.
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const copyFingerprintTree = (root: string) => {
  for (const dir of ['scripts', 'art'])
    cpSync(join(repoRoot, dir), join(root, dir), { recursive: true });
  if (!withHandoff) return;
  for (const name of [
    'src/App.svelte',
    'src/Menu.svelte',
    'src/instructions/Instructions.svelte',
    'src/instructions/moves.ts',
    'src/instructions/page.ts',
    'src/profile/Profile.svelte',
    'src/profile/main.ts',
    'scwu-web-handoff/research/tools/scwu_images.py',
    'scwu-web-handoff/research/tools/scwu_animation.py',
  ]) {
    const target = join(root, name);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(repoRoot, name), target);
  }
};

// The rule the fingerprint states, worked out here on its own: the
// exporter's code (scripts/*.py) and every file under an art/<name>/game/
// folder, dotfiles, files in a dot-folder and symlinks aside, each list sorted
// by the path's bytes; one "<sha256>  <path>" line a file (sha256sum's), and
// the sha256 of those lines (the shell's LC_ALL=C; JavaScript's default sort compares
// UTF-16 units, where U+10000's surrogate lead sorts before U+E000).
const byBytes = (a: string, b: string) =>
  Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
const isFile = (root: string, name: string) =>
  !name.split('/').some((part) => part.startsWith('.')) &&
  lstatSync(join(root, name)).isFile();
const ruleSha = (root: string) => {
  const code = readdirSync(join(root, 'scripts'))
    .filter((name) => name.endsWith('.py'))
    .map((name) => `scripts/${name}`)
    .filter((name) => isFile(root, name))
    .sort(byBytes);
  const art = readdirSync(join(root, 'art'))
    .filter(
      (name) =>
        !name.startsWith('.') && existsSync(join(root, 'art', name, 'game')),
    )
    .flatMap((name) =>
      readdirSync(join(root, 'art', name, 'game'), {
        recursive: true,
        encoding: 'utf8',
      }).map((file) => `art/${name}/game/${file}`),
    )
    .filter((name) => isFile(root, name))
    .sort(byBytes);
  const sha = (bytes: Buffer | string) =>
    createHash('sha256').update(bytes).digest('hex');
  return sha(
    [
      ...code,
      ...art,
      ...art
        .filter((file) => file.endsWith('/game/anchors.json'))
        .flatMap((file) =>
          Object.entries(
            JSON.parse(readFileSync(join(root, file), 'utf8')) as Anchors,
          ).flatMap(([name, { source }]) =>
            source ? [`${dirname(dirname(file))}/${source}/${name}.png`] : [],
          ),
        ),
    ]
      .map((name) => `${sha(readFileSync(join(root, name)))}  ${name}\n`)
      .join(''),
  );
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
  // python runs on the ambient environment: only the shell hash invocations,
  // whose tool resolution is under test, get the restricted PATH.
  const [inputs, exporter] = withHandoff
    ? execFileSync(
        'python3',
        [
          '-B',
          '-c',
          'import sys; sys.path.insert(0, "scripts"); import export_assets; print(export_assets.inputs(), export_assets.exporter())',
        ],
        { encoding: 'utf8', cwd: root },
      )
        .trim()
        .split(' ')
    : [];
  // Two shim dirs: one holding the hash pipeline's tools but no sha256sum
  // (forces fingerprint.sh's shasum branch on any host, and simulates a
  // shasum-only host for the hash invocations), one adding a test-only
  // sha256sum shim backed by shasum -a 256 — byte-compatible, so
  // fingerprint.sh's primary branch still runs where the real tool is missing.
  const shim = join(root, 'shim');
  const shimSha = join(root, 'shim-sha');
  if (!existsSync(shim)) {
    for (const dir of [shim, shimSha]) mkdirSync(dir, { recursive: true });
    for (const tool of ['bash', 'cat', 'find', 'sort', 'awk', 'python3'])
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
    inputs,
    exporter,
    ts: exporterSha(root),
    natural,
    shasumBranch,
    primary,
    rule: ruleSha(root),
  };
};
// The fingerprint's one value, whichever consumer computed it, and the rule's
// own working; inputs() adds the handoff's names, sizes and times, so it moves
// with them but never equals them.
const expectAgreement = (d: ReturnType<typeof digests>) => {
  expect(d.ts, 'TS exporterSha').toMatch(/^[0-9a-f]{64}$/);
  if (withHandoff) expect(d.exporter, 'python exporter()').toBe(d.ts);
  expect(d.natural, 'fingerprint.sh natural branch').toBe(d.ts);
  expect(d.primary, 'fingerprint.sh sha256sum branch').toBe(d.ts);
  expect(d.shasumBranch, 'fingerprint.sh shasum branch').toBe(d.ts);
  expect(d.rule, 'the rule worked out in the test').toBe(d.ts);
};

// The literal paths Menu.svelte names — the same broadened scan dom_art() runs
// (whole nested paths).
const menuArt = () =>
  readFileSync(new URL('./Menu.svelte', import.meta.url), 'utf8').match(
    /(?:[a-z0-9]+\/)+[0-9]+\.png/g,
  ) ?? [];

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
  itWithArt("is the value python's exporter() gives", () => {
    expect(
      python(
        'import sys; sys.path.insert(0, "scripts"); import export_assets; print(export_assets.exporter())',
      ),
    ).toBe(exporterSha());
  });

  it('is one value for testing.ts, fingerprint.sh and the rule', () => {
    const want = exporterSha();
    expect(want).toMatch(/^[0-9a-f]{64}$/);
    const shell = spawnSync('bash', ['scripts/fingerprint.sh'], {
      encoding: 'utf8',
    });
    expect(shell.status).toBe(0);
    expect(shell.stdout.trim()).toBe(want);
    expect(ruleSha(repoRoot)).toBe(want);
  });

  it('rejects a partial drawing list before pulling or fingerprinting assets', () => {
    const root = mkdtempSync(join(tmpdir(), 'shared-drawings-'));
    try {
      cpSync(join(repoRoot, 'scripts'), join(root, 'scripts'), {
        recursive: true,
      });
      execFileSync('git', ['init', '-q'], { cwd: root });
      mkdirSync(join(root, 'art/test/game'), { recursive: true });
      mkdirSync(join(root, 'art/test/fx'));
      writeFileSync(join(root, 'art/test/fx/first.png'), '');
      writeFileSync(
        join(root, 'art/test/game/anchors.json'),
        JSON.stringify({
          first: { source: 'fx' },
          second: { source: 'invalid' },
        }),
      );
      for (const script of ['pull_assets', 'fingerprint']) {
        const result = spawnSync('bash', [`scripts/${script}.sh`], {
          cwd: root,
          encoding: 'utf8',
          env: { ...process.env, DVC: 'echo' },
        });
        expect(result.stderr).toContain('Invalid shared drawing');
        expect(result.status).not.toBe(0);
        expect(result.stdout).toBe('');
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('covers the exporter, game folders and referenced shared drawings in an isolated copy', () => {
    // Edit a copy of the checkout, never the real tree. Each change must
    // move every consumer together (or none), and the rule's own working
    // must agree; then it is undone and the value comes back.
    const root = mkdtempSync(join(tmpdir(), 'exporter-fingerprint-'));
    try {
      copyFingerprintTree(root);
      const before = digests(root);
      // The copy is faithful: every consumer matches the real checkout's.
      expect(before.ts).toBe(exporterSha());
      expectAgreement(before);

      const path = (name: string) => join(root, name);
      const edit = (name: string) => {
        const original = readFileSync(path(name));
        writeFileSync(
          path(name),
          Buffer.concat([original, Buffer.from('\n# edit\n')]),
        );
        return () => writeFileSync(path(name), original);
      };
      const add = (name: string, remove = name) => {
        mkdirSync(dirname(path(name)), { recursive: true });
        writeFileSync(path(name), name);
        return () => rmSync(path(remove), { recursive: true, force: true });
      };
      const check = (label: string, moves: boolean, undo: () => void) => {
        const after = digests(root);
        expectAgreement(after);
        if (moves) {
          expect(after.ts, `${label} fingerprint`).not.toBe(before.ts);
          if (withHandoff)
            expect(after.inputs, `${label} inputs()`).not.toBe(before.inputs);
        } else expect(after.ts, label).toBe(before.ts);
        undo();
        expect(exporterSha(root), `${label} undone`).toBe(before.ts);
      };

      // The committed art the exporter reads, and its code.
      for (const name of [
        'art/hud/game/en-700.png',
        'art/saiba/sprites/still-1.png',
        'art/dora/game/name.png',
        'art/signs/game/br-chaos.png',
        'art/signs/game/br-long.png',
        'art/shuwa/game/spec.json',
        'scripts/export_assets.py',
        'scripts/authored.py',
      ])
        check(name, true, edit(name));
      // A new authored fighter's folder, a new stage picture (art/stages is
      // real now, so only the file is taken away again) and a new exporter
      // file join with no list edited.
      check(
        'a new fighter folder',
        true,
        add('art/newbie/game/spec.json', 'art/newbie'),
      );
      check('a new stage picture', true, add('art/stages/game/0.png'));
      check('a new exporter file', true, add('scripts/extra.py'));
      // Bytes moved from one file to the next, both paths unchanged.
      const shift = (from: string, to: string) => {
        const [a, b] = [readFileSync(path(from)), readFileSync(path(to))];
        writeFileSync(path(from), a.subarray(0, -1));
        writeFileSync(path(to), Buffer.concat([a.subarray(-1), b]));
        return () => {
          writeFileSync(path(from), a);
          writeFileSync(path(to), b);
        };
      };
      check(
        'a byte moved across a file boundary',
        true,
        shift('art/signs/game/br-chaos.png', 'art/signs/game/br-long.png'),
      );
      // A renamed folder or file, same bytes: a folder's name is an
      // authored fighter's key, so it changes the export.
      const rename = (from: string, to: string) => {
        renameSync(path(from), path(to));
        return () => renameSync(path(to), path(from));
      };
      check('a renamed fighter folder', true, rename('art/shuwa', 'art/shuwb'));
      check(
        'a renamed art file',
        true,
        rename('art/signs/game/br-long.png', 'art/signs/game/br-lonh.png'),
      );
      // Hostile names in a game folder: a space, a hash, an apostrophe,
      // deep nesting, and the code points whose order differs between
      // UTF-8 bytes and UTF-16 units.
      const hostile = [
        'art/signs/game/space name.png',
        'art/signs/game/hash#name.png',
        "art/signs/game/O'Connor.png",
        'art/signs/game/nested/deep/extra.png',
        'art/signs/game/edge-\u{e000}.png',
        'art/signs/game/edge-\u{10000}.png',
        'art/shuwa/game/edge-\u{e000}.png',
        'art/shuwa/game/edge-\u{10000}.png',
      ].map((name) => add(name));
      check('hostile names', true, () => hostile.forEach((undo) => undo()));
      rmSync(path('art/signs/game/nested'), { recursive: true });
      // A shasum-only host, simulated: the shell hash invocations see the
      // shim dir without sha256sum. Agreement holds, on the same value.
      const shasumOnly = digests(root, { PATH: join(root, 'shim') });
      expectAgreement(shasumOnly);
      expect(shasumOnly.ts).toBe(before.ts);

      // What the exporter does not read: authoring files beside game/,
      // a folder with no game/, other scripts, dotfiles and symlinks.
      for (const name of [
        'art/shuwa/README.md',
        'art/hud/README.md',
        'scripts/build.sh',
      ])
        check(name, false, edit(name));
      check(
        'an art folder with no game/',
        false,
        add('art/newbie/README.md', 'art/newbie'),
      );
      check('authoring art beside game/', false, add('art/shuwa/tools/x.png'));
      check('a dotfile', false, add('art/signs/game/.DS_Store'));
      check('a hidden exporter file', false, add('scripts/.scratch.py'));
      check(
        'a nested dotfile',
        false,
        add('art/shuwa/game/nested/.hidden.png', 'art/shuwa/game/nested'),
      );
      check(
        'a file in a dot-folder',
        false,
        add('art/shuwa/game/.cache/thumb.png', 'art/shuwa/game/.cache'),
      );
      symlinkSync(
        path('art/signs/game/br-chaos.png'),
        path('art/signs/game/linked.png'),
      );
      check('a symlink', false, () =>
        rmSync(path('art/signs/game/linked.png')),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('is worked out in fingerprint.sh alone, which every consumer runs', () => {
    const read = (name: string) =>
      readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
    const fp = read('scripts/fingerprint.sh');
    // One rule: the exporter's code and every art/*/game folder, NUL-safe
    // end to end (print0 enumeration, byte-order NUL sort, no unquoted
    // expansion of the file list), naming no file, fighter or sign.
    expect(fp).toContain("-name '*.py'");
    expect(fp).toContain('art/*/game');
    expect(fp).toContain('-print0');
    expect(fp).toContain('sort -z');
    expect(fp).toContain("! -path '*/.*'");
    expect(fp).not.toContain('$(find');
    for (const name of [...authoredKeys, 'br-chaos', 'br-long', 'en-700'])
      expect(fp.toLowerCase(), name).not.toContain(name);
    // One digest line a file, then the digest of those lines, from either
    // hash tool.
    expect(fp).toContain('digest "${files[@]}" | digest |');
    expect(fp).toMatch(
      /then\s+digest\(\) \{ sha256sum "\$@"; \}\s+else\s+digest\(\) \{ shasum -a 256 "\$@"; \}\s+fi/,
    );
    // Every consumer runs it rather than repeating the list.
    expect(read('scripts/export_assets.py')).toContain(
      'scripts/fingerprint.sh',
    );
    expect(read('src/game/testing.ts')).toContain('scripts/fingerprint.sh');
  });

  it('builds every art/<key>/game/spec.json, and no dot-folder', () => {
    // authored.fighters() needs no handoff (export_io and the standard
    // library), so this runs on CI too.
    const root = mkdtempSync(join(tmpdir(), 'exporter-fighters-'));
    try {
      copyFingerprintTree(root);
      for (const key of ['newbie', '.draft']) {
        mkdirSync(join(root, 'art', key, 'game'), { recursive: true });
        writeFileSync(join(root, 'art', key, 'game', 'spec.json'), '{}');
      }
      expect(
        execFileSync(
          'python3',
          [
            '-B',
            '-c',
            'import sys; sys.path.insert(0, "scripts"); import authored; print(" ".join(k for k, _ in authored.fighters()))',
          ],
          { encoding: 'utf8', cwd: root },
        ).trim(),
      ).toBe(['newbie', ...authoredKeys].sort().join(' '));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("refuses an authored fighter's spec that lacks a game setting, naming it", () => {
    // authored.game_settings, the one check of the settings, needs no
    // handoff either (standard library only), so this runs on CI too. Each
    // setting of a committed spec's `game` block is dropped in turn.
    const game = JSON.parse(
      readFileSync('art/shuwa/game/spec.json', 'utf8'),
    ).game;
    const refused = JSON.parse(
      python(
        [
          'import json, sys',
          'sys.path.insert(0, "scripts")',
          'import authored',
          `game = json.loads(${JSON.stringify(JSON.stringify(game))})`,
          'story = dict(route="ryuko", partner="toppa", skipDemos=[30, 31])',
          'spec = dict(name="NEWBIE", seat=43, player=57, donor="lender", story=story)',
          'def refusal(block, of=spec):',
          '    try:',
          '        authored.game_settings("NEWBIE", dict(of, game=block), 7)',
          '    except SystemExit as exit:',
          '        return str(exit)',
          'def refused(call):',
          '    try:',
          '        call()',
          '    except SystemExit as exit:',
          '        return str(exit)',
          'single = {k: v for k, v in spec.items() if k != "story"}',
          'print(json.dumps(dict(',
          '    all=authored.game_settings("NEWBIE", dict(spec, game=game), 7),',
          '    singleOnly=authored.game_settings("NEWBIE", dict(single, game=dict(game, modes=["single"])), 7)["modes"],',
          '    none=refusal(None),',
          '    unknown=refusal(dict(game, speed=1)),',
          '    invalid=refusal(dict(game, backDash="14")),',
          '    flag=refusal(dict(game, backDash=True)),',
          '    flagKey=refusal(dict(game, keys=[["dash", True]])),',
          '    stage=authored.game_settings("NEWBIE", dict(spec, game=dict(game, stage="spacenight")), 7)["stage"],',
          '    badStage=refusal(dict(game, stage=7)),',
          '    wind=authored.game_settings("NEWBIE", dict(spec, game=dict(game, wind=True)), 7)["wind"],',
          '    badWind=refusal(dict(game, wind=1)),',
          '    team=refusal(dict(game, modes=["single", "story", "team"])),',
          '    storyOnly=refusal(dict(game, modes=["story"])),',
          '    noStoryBlock=refusal(game, single),',
          '    noStoryMode=refusal(dict(game, modes=["single"])),',
          '    players=[refusal(game, dict(spec, player=p)) for p in (None, 49, "57", True)],',
          '    shared=refused(lambda: authored.write_game_settings(dict(a=dict(player=57), b=dict(player=57)))),',
          '    **{k: refusal({n: v for n, v in game.items() if n != k}) for k in game})))',
        ].join('\n'),
      ),
    );
    expect(refused.all).toEqual({
      name: 'NEWBIE',
      seat: 43,
      player: 57,
      donor: 'lender',
      nameImage: 7,
      ...game,
    });
    for (const setting of Object.keys(game))
      expect(refused[setting], setting).toBe(
        `NEWBIE's spec lacks game.${setting}; refusing to export.`,
      );
    expect(refused.none).toContain('has no game block');
    expect(refused.unknown).toContain("['speed']");
    expect(refused.invalid).toContain('game.backDash');
    // A JSON true is a Python int too, but no entry number.
    expect(refused.flag).toContain('game.backDash');
    expect(refused.flagKey).toContain('game.keys');
    // A home stage (HPA-1011) is optional, and a stage's key when there.
    expect(refused.stage).toBe('spacenight');
    expect(refused.badStage).toContain('game.stage');
    // So is the wind it brings (HPA-1051), a true or false.
    expect(refused.wind).toBe(true);
    expect(refused.badWind).toContain('game.wind');
    // VS single opens an authored seat, and story mode when the spec has a
    // story block (HPA-1072), no more: TEAM VS needs a card and a tile,
    // which the export does not make.
    expect(refused.singleOnly).toEqual(['single']);
    for (const mode of [
      refused.team,
      refused.storyOnly,
      refused.noStoryBlock,
      refused.noStoryMode,
    ])
      expect(mode).toContain('TEAM VS needs a card and a tile');
    expect(refused.noStoryBlock).toContain("must be ['single']");
    expect(refused.noStoryMode).toContain("must be ['single', 'story']");
    // Its player number (HPA-1082), past the originals' 50 and no one else's.
    for (const refusal of refused.players)
      expect(refusal).toContain('`player` number of 50 or more');
    expect(refused.shared).toContain('share a `player` number');
  });

  it('rejects malformed hitImpact sequences and voice pairs before export', () => {
    const out = JSON.parse(
      python(`
import json, sys
sys.path.insert(0, "scripts")
import authored
def check(**changes):
    impact = dict(chain=[[[7010, 1]]], heavy=[[7011, 2]], flinches=["a.wav", "b.wav"])
    impact.update(changes)
    try:
        authored.check_hit_impact("NEWBIE", impact, {7010, 7011})
    except SystemExit as error:
        return str(error)
print(json.dumps([
    check(), check(chain=[]), check(chain=[[]]), check(heavy=[]),
    check(heavy=[[7011]]), check(heavy=[[7012, 1]]),
    check(chain=[[[7010, 0]]]), check(heavy=[[7011, -1]]),
    check(heavy=[[7011, True]]), check(heavy=[[7011, 1.5]]),
    check(flinches=["a.wav"]), check(flinches=["a.wav", "b.wav", "c.wav"]),
    check(flinches=["a.wav", None]),
]))
`),
    );
    expect(out[0]).toBeNull();
    for (const error of out.slice(1))
      expect(error).toContain("NEWBIE's hitImpact");
  });

  it('refuses an authored stats.scale outside 1 to 100', () => {
    // authored.check_stats: standard library only, so this runs on CI too.
    const out = JSON.parse(
      python(
        [
          'import json, sys',
          'sys.path.insert(0, "scripts")',
          'import authored',
          'def call(stats):',
          '    try:',
          '        authored.check_stats("NEWBIE", dict(stats=stats))',
          '    except SystemExit as exit:',
          '        return str(exit)',
          'cases = dict(missing={}, low=dict(scale=1), high=dict(scale=100), zero=dict(scale=0),',
          '             negative=dict(scale=-1), over=dict(scale=101), boolean=dict(scale=True),',
          '             decimal=dict(scale=55.5), text=dict(scale="55"), nullValue=dict(scale=None))',
          'print(json.dumps({k: call(v) for k, v in cases.items()}))',
        ].join('\n'),
      ),
    );
    expect(out.missing).toBeNull();
    expect(out.low).toBeNull();
    expect(out.high).toBeNull();
    for (const key of [
      'zero',
      'negative',
      'over',
      'boolean',
      'decimal',
      'text',
      'nullValue',
    ])
      expect(out[key], key).toContain("NEWBIE's stats.scale is ");
  });

  it("builds an authored fighter's story from its route's scenario, and refuses a spec that cannot", () => {
    // authored.story_scenario (HPA-1072, art/shuwa/README.md's `story`): the
    // standard library only, so this runs on CI too. The route is a
    // registered donor whose finale (step 65) seats its partner (seat 1) as
    // the ally, with that partner in a brawl's slot too, a delayed partner
    // beside a delayed enemy, the Chii sign picks' life jump (condition 2)
    // beside an unconditional one with a stale value, an ending demo and a
    // shared one.
    const out = JSON.parse(
      python(
        [
          'import copy, json, pathlib, sys, tempfile',
          'sys.path.insert(0, "scripts")',
          'import authored',
          'slot = lambda player, flags=0, watch=0, below=0: dict(player=player, flags=flags, watch=watch, below=below)',
          'route = dict(life=510, scenario=[',
          '    dict(type=1, slots=[slot(34), slot(35, 0x104, 1, 10), None, slot(1, 0x305, 0, 153)]),',
          '    dict(type=3, condition=2, value=162, offset=61),',
          '    dict(type=3, condition=0, value=250, offset=17), dict(type=2, demo=30), dict(type=2, demo=25)]',
          '    + [dict(type=2, demo=25)] * 60 + [dict(type=1, slots=[slot(24)] * 6 + [slot(1)])])',
          'donors = dict(lender=(route, [], {}), bare=(dict(life=510, scenario=[]), [], {}),',
          '              boss=(dict(life=510, scenario=route["scenario"][:65]), [], {}),',
          '              lone=(dict(life=510, scenario=route["scenario"][:65] + [dict(type=1, slots=[slot(24)] * 6)]), [], {}))',
          'story = dict(route="lender", partner="toppa", skipDemos=[30])',
          'originals = {"lender", "bare", "boss", "lone", "masa", "times", "zmega", "rario", "yinan", "aya"}',
          'spec = dict(name="NEWBIE", stats=dict(life=480), story=story)',
          'def build_block(block):',
          '    try:',
          '        return authored.story_scenario("shuwa", dict(spec, story=block), donors, originals)',
          '    except SystemExit as exit:',
          '        return str(exit)',
          'def build(drop=(), **changes):',
          '    return build_block({k: v for k, v in dict(story, **changes).items() if k not in drop})',
          '# A path or another export with its file there (SHUWA exports before TOPPA): refused before any read.',
          'with tempfile.TemporaryDirectory() as tmp:',
          '    (pathlib.Path(tmp) / "shuwa.json").write_text(json.dumps(route))',
          '    (pathlib.Path(tmp) / "ui.json").write_text("{}")',
          '    authored.GENERATED = pathlib.Path(tmp)',
          '    paths = [build(route=r) for r in ("./shuwa", "shuwa", "ui", "../generated/shuwa")]',
          'print(json.dumps(dict(',
          '    built=build()[:5], finale=build()[65]["slots"][6],',
          '    route=route["scenario"][0]["slots"][3],',
          '    ghost=build(route="ghost"), bare=build(route="bare"), own=build(route="toppa"), self=build(partner="shuwa"),',
          '    nobody=build(partner="ghost"), unplayed=build(skipDemos=[31]),',
          '    folded=[build(route=r) for r in ("masa", "times", "zmega", "rario")], twins=[build(route=r) for r in ("yinan", "aya")],',
          '    unknown=build(mate=1), invalid=build(skipDemos=None), lacking=build(drop=["skipDemos"]),',
          '    flags=build(skipDemos=[True]), mixed=build(skipDemos=[30, "31"]), nested=build(skipDemos=[[30]]),',
          '    boss=build(route="boss"), lone=build(route="lone"),',
          '    blocks=[build_block(v) for v in (None, [], "ryuko")], paths=paths, coded=build_block("boss"))))',
        ].join('\n'),
      ),
    );
    // The route's partner is replaced by TOPPA's number in every slot, and the
    // delayed partner keeps its mark (the game rebuilds it), the ending demo
    // is demo 0 (the shared one stays), the life jump moves by 480 less 510
    // and the unconditional jump keeps its value.
    expect(out.built).toEqual([
      {
        type: 1,
        slots: [
          { player: 34, flags: 0, watch: 0, below: 0 },
          { player: 35, flags: 0x104, watch: 1, below: 10 },
          null,
          { player: 51, flags: 0x305, watch: 0, below: 153 },
        ],
      },
      { type: 3, condition: 2, value: 132, offset: 61 },
      { type: 3, condition: 0, value: 250, offset: 17 },
      { type: 2, demo: 0 },
      { type: 2, demo: 25 },
    ]);
    expect(out.finale).toEqual({ player: 51, flags: 0, watch: 0, below: 0 });
    // The route's own export is untouched.
    expect(out.route).toEqual({
      player: 1,
      flags: 0x305,
      watch: 0,
      below: 153,
    });
    expect(out.ghost).toContain(
      "story route 'ghost' is no recovered fighter's key",
    );
    expect(out.bare).toContain('story route bare is no fighter');
    // An authored fighter is no route, even once its export has a story;
    // nor is a path or another export's name, even with the file there
    // (checked against the keys before any file is read).
    expect(out.own).toContain(
      "story route 'toppa' is no recovered fighter's key",
    );
    expect(out.paths).toHaveLength(4);
    for (const refusal of out.paths)
      expect(refusal).toContain("is no recovered fighter's key");
    expect(out.self).toContain('story partner shuwa is no other authored');
    expect(out.nobody).toContain('story partner ghost is no other authored');
    expect(out.unplayed).toContain('skips demos [31]');
    // The B.R. code finds a folded or twin fighter's steps by the fighter's
    // own key, which is not the route's.
    for (const refusal of [...out.folded, ...out.twins])
      expect(refusal).toContain('is a folded or twin fighter');
    expect(out.unknown).toContain("['mate']");
    // The spec's `story` is checked as `game` is: a missing setting is
    // named, one of the wrong kind refused.
    expect(out.lacking).toBe(
      "NEWBIE's spec lacks story.skipDemos; refusing to export.",
    );
    expect(out.invalid).toContain('story.skipDemos');
    // A demo is a whole number: a boolean (True would match demo 1), a
    // string or a list is refused, not a crash.
    for (const refusal of [out.flags, out.mixed, out.nested])
      expect(refusal).toContain('is not a list of demos');
    // A story block that is no block of settings is refused, not a crash,
    // save "boss", a story the game's code builds (story.ts), which exports
    // no scenario.
    for (const refusal of out.blocks)
      expect(refusal).toContain('not a block of settings');
    expect(out.coded).toEqual([]);
    // A route whose story has no finale with an ally at step 65 (a boss's,
    // a sign fighter's) is no regular fighter: refused, not a crash.
    expect(out.boss).toContain('story route boss is no regular fighter');
    expect(out.lone).toContain('story route lone is no regular fighter');
  });

  it('grafts from a registered donor as from its generated file', () => {
    // A registered donor's export is the exporter's own dict, whose levels
    // have int keys; its generated file has string keys. A graft with no
    // level of its own takes the donor's either way (art/shuwa/README.md,
    // "Grafts"). Standard library only, so this runs on CI too.
    const out = JSON.parse(
      python(
        [
          'import json, pathlib, sys, tempfile',
          'sys.path.insert(0, "scripts")',
          'import authored',
          'donor = dict(life=510, levels={226: 3}, cpu=[], sounds=[], images=[], clips={},',
          '             scripts={"226": dict(frames=[], events=[], end="end", next=None)})',
          'g = dict(move="TEST", donor="lender", base=9000, actions=[226], images={})',
          'with tempfile.TemporaryDirectory() as tmp:',
          '    (pathlib.Path(tmp) / "lender.json").write_text(json.dumps(donor))',
          '    authored.GENERATED = pathlib.Path(tmp)',
          '    on_file = authored.graft(g, 480, {}, set(), "NEWBIE", {})',
          'registered = authored.graft(g, 480, {}, set(), "NEWBIE", {"lender": (donor, [], {})})',
          'print(json.dumps(dict(same=on_file == registered, levels=registered[4])))',
        ].join('\n'),
      ),
    );
    expect(out).toEqual({ same: true, levels: { '9226': 3 } });
  });

  it('exports a giant form only whole: with a lamp, its scripts and blows that reach', () => {
    // authored.form_data (HPA-1357, art/shuwa/README.md's `form`): the
    // standard library only, so this runs on CI too.
    const form = {
      grow: 1,
      stance: 2,
      walk: [1, 2],
      back: [1, 2],
      punch: 1,
      kick: 2,
      shrink: 1,
    };
    // A script with a box with a width, which a blow needs (rules/giant.ts's
    // reach), and one whose box only clears.
    const boxed = {
      events: [
        { op: 'box', w: 95 },
        { op: 'box', w: 0 },
      ],
    };
    const probe = (
      spec: object,
      scripts: object = { '1': boxed, '2': boxed },
    ) =>
      spawnSync(
        'python3',
        [
          '-B',
          '-c',
          [
            'import json, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            `spec = json.loads(${JSON.stringify(JSON.stringify(spec))})`,
            `scripts = json.loads(${JSON.stringify(JSON.stringify(scripts))})`,
            'print(json.dumps(authored.form_data("NEWBIE", spec, scripts)))',
          ].join('\n'),
        ],
        { encoding: 'utf8' },
      );
    const ok = probe({ form, lamp: {} });
    expect([ok.status, JSON.parse(ok.stdout)]).toEqual([0, form]);
    expect(JSON.parse(probe({ lamp: {} }).stdout)).toBeNull();
    const lampless = probe({ form });
    expect(lampless.status).not.toBe(0);
    expect(lampless.stderr).toContain("NEWBIE's form needs a lamp");
    const lacking = probe({ form, lamp: {} }, { '1': boxed } as never);
    expect(lacking.status).not.toBe(0);
    expect(lacking.stderr).toContain('which it lacks');
    // A refusal names what is wrong; a form with a field missing is not a
    // KeyError.
    const lost = probe({ form: { ...form, kick: undefined }, lamp: {} });
    expect(lost.status).not.toBe(0);
    expect(lost.stderr).toContain("form lacks ['kick']");
    expect(lost.stderr).not.toContain('KeyError');
    // The steps are two scripts each, which the runtime takes in turn.
    for (const [field, steps] of [
      ['walk', [1]],
      ['back', 1],
    ] as const) {
      const odd = probe({ form: { ...form, [field]: steps }, lamp: {} });
      expect(odd.status, field).not.toBe(0);
      expect(odd.stderr, field).toContain(
        `form ['${field}'] need two scripts each`,
      );
    }
    // A blow with no box with a width has no reach for the CPU giant to swing at.
    const blows = {
      '1': boxed,
      '2': boxed,
      '3': { events: [{ op: 'box', w: 0 }] },
      '4': { events: [{ op: 'sound' }] },
    };
    for (const [field, blow] of [
      ['punch', 3],
      ['kick', 4],
    ] as const) {
      const blind = probe(
        { form: { ...form, [field]: blow }, lamp: {} },
        blows,
      );
      expect(blind.status, field).not.toBe(0);
      expect(blind.stderr, field).toContain(
        `form ['${field}'] need a box with a width`,
      );
    }
    // A step needs none: only the blows swing.
    const walking = probe({ form: { ...form, walk: [3, 4] }, lamp: {} }, blows);
    expect(walking.status).toBe(0);
  });

  it("charges an authored fighter's gauge as a round opens to its spec's EN, and refuses what the script cannot give", () => {
    // authored.open_gauge: the standard library only, so this runs on CI too.
    const power = (selfPower: number, t: number) => ({
      op: 'power',
      selfPower,
      t,
    });
    const charge = [power(-300, 0), power(2, 0), power(2, 2)];
    const open = (opening: unknown, events: object[] = charge) =>
      spawnSync(
        'python3',
        [
          '-B',
          '-c',
          [
            'import json, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            `spec = json.loads(${JSON.stringify(JSON.stringify({ stats: { stocks: 5 }, opening }))})`,
            `scripts = {"39": {"events": json.loads(${JSON.stringify(JSON.stringify(events))})}}`,
            'authored.open_gauge("NEWBIE", spec, scripts, 3, 100)',
            'print(json.dumps(scripts["39"]["events"]))',
          ].join('\n'),
        ],
        { encoding: 'utf8' },
      );
    expect(JSON.parse(open({ script: 39, en: 400 }).stdout)).toEqual([
      power(-1000, 0),
      power(200, 0),
      power(200, 2),
    ]);
    expect(JSON.parse(open(undefined).stdout)).toEqual(charge);
    for (const [opening, message, events] of [
      [{ script: 39, en: 600 }, 'up to his 500'],
      [{ script: 39, en: 0 }, 'up to his 500'],
      [{ script: 39, en: 401 }, 'not an even share of 2 steps'],
      [{ script: 40, en: 400 }, 'script 40, which is no opening charge'],
      [{ script: 39, en: 400 }, 'no opening charge', [power(2, 0)]],
      [{ script: 39 }, 'not {script, en} of whole numbers'],
      [{ script: 39, en: true }, 'not {script, en} of whole numbers'],
    ] as const) {
      const refused = open(opening, events as object[] | undefined);
      expect(refused.status, message).not.toBe(0);
      expect(refused.stderr).toContain(message);
    }
  });

  it("gates an authored fighter's CPU entries on stocks, and refuses a gate he cannot honour", () => {
    // authored.gate_cpu (HPA-1114, art/shuwa/README.md's `cpuStocks`, the one
    // way to set a gate): the standard library only, so this runs on CI too.
    const entry = (commands: number[], rest: object = {}) => ({
      flags: 0,
      probability: 5,
      min: 0,
      max: 9,
      steps: commands.map((command) => ({
        direction: 0,
        command,
        duration: 1,
      })),
      ...rest,
    });
    // `donor` is the stocks the donor's export has, which a spec without
    // `stats.stocks` keeps (`data.update(spec["stats"])`).
    const gate = (spec: object, cpu: object[], donor = 1) =>
      spawnSync(
        'python3',
        [
          '-B',
          '-c',
          [
            'import json, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            `spec = json.loads(${JSON.stringify(JSON.stringify(spec))})`,
            `cpu = json.loads(${JSON.stringify(JSON.stringify(cpu))})`,
            'commands = {"keep": [2, 7], "new": {"3": {}}}',
            `print(json.dumps(authored.gate_cpu("NEWBIE", spec, cpu, commands, ${donor})))`,
          ].join('\n'),
        ],
        { encoding: 'utf8' },
      );
    const stocks = (out: ReturnType<typeof gate>) =>
      (JSON.parse(out.stdout) as { stocks?: number }[]).map((e) => e.stocks);
    const cpu = [
      entry([2]),
      entry([7]),
      entry([3]),
      entry([7, 2]),
      entry([2, 3]),
      entry([3, 2]),
    ];
    // Every entry that presses a gated command takes its gate (the highest,
    // when it presses two, in either order), the rest have none.
    const gated = gate(
      { stats: { stocks: 3 }, cpuStocks: { '2': 3, '3': 2 } },
      cpu,
    );
    expect([gated.status, stocks(gated)]).toEqual([
      0,
      [3, undefined, 2, 3, 3, 3],
    ]);
    // No gate in the spec: the table goes through as it came.
    const none = gate({ stats: { stocks: 3 } }, cpu.slice(0, 2));
    expect(JSON.parse(none.stdout)).toEqual(cpu.slice(0, 2));
    // A gate the fighter can never meet, one that is not a whole number (a
    // boolean is not a 1), or on a command he lacks or that is no number at
    // all, is refused with its own message, not a Python error.
    for (const [spec, message] of [
      [{ '2': 4 }, 'gate on [4] stocks, not 1 to his 3'],
      [{ '2': 0 }, 'gate on [0] stocks, not 1 to his 3'],
      [{ '2': 'x' }, "gate on ['x'] stocks, not 1 to his 3"],
      [{ '2': 1.5 }, 'gate on [1.5] stocks, not 1 to his 3'],
      [{ '2': true }, 'gate on [True] stocks, not 1 to his 3'],
      [{ '9': 1 }, "cpuStocks gate ['9'], which are not commands of his"],
      [{ x: 1 }, "cpuStocks gate ['x'], which are not commands of his"],
    ] as const) {
      const refused = gate({ stats: { stocks: 3 }, cpuStocks: spec }, [...cpu]);
      expect(refused.status, message).not.toBe(0);
      expect(refused.stderr, message).toContain(message);
      expect(refused.stderr, message).not.toContain('Traceback');
    }
    // An entry's own `stocks` is no way to gate: only `cpuStocks` is.
    const own = gate({ stats: { stocks: 3 }, cpuStocks: { '2': 3 } }, [
      entry([7], { stocks: 1 }),
    ]);
    expect(own.status).not.toBe(0);
    expect(own.stderr).toContain('carry their own stocks');
    // ... with no `cpuStocks` at all as well: the refusal does not wait for a
    // gate.
    const ownAlone = gate({ stats: { stocks: 3 } }, [
      entry([7], { stocks: 1 }),
    ]);
    expect(ownAlone.status).not.toBe(0);
    expect(ownAlone.stderr).toContain('carry their own stocks');
    // `cpuStocks` is an object when it is there: `null` (not "no gates"), a
    // list or a number is refused with a message, not a Python error. A
    // missing key is no gates (above).
    for (const [value, shown] of [
      [null, 'null'],
      [[2, 3], '[2, 3]'],
      [[], '[]'],
      [3, '3'],
      ['2', '"2"'],
    ] as const) {
      const refused = gate({ stats: { stocks: 3 }, cpuStocks: value }, [
        ...cpu,
      ]);
      const message = `cpuStocks is ${shown}, not an object of {command: stocks}`;
      expect(refused.status, shown).not.toBe(0);
      expect(refused.stderr, shown).toContain(message);
      expect(refused.stderr, shown).toContain('refusing to export');
      expect(refused.stderr, shown).not.toContain('Traceback');
    }
    // A spec without `stats.stocks` keeps the donor's (the export updates the
    // donor's data with the stats it has): no gates, and the table is as it
    // came, whatever the donor's stocks; with gates, the donor's is the most.
    for (const spec of [{ stats: { life: 480 } }, {}]) {
      const inherited = gate(spec, cpu.slice(0, 3));
      expect(inherited.status, JSON.stringify(spec)).toBe(0);
      expect(JSON.parse(inherited.stdout)).toEqual(cpu.slice(0, 3));
    }
    const inheritedGate = gate(
      { stats: { life: 480 }, cpuStocks: { '2': 5 } },
      cpu.slice(0, 2),
      5,
    );
    expect([inheritedGate.status, stocks(inheritedGate)]).toEqual([
      0,
      [5, undefined],
    ]);
    const tooMany = gate(
      { stats: { life: 480 }, cpuStocks: { '2': 6 } },
      cpu.slice(0, 2),
      5,
    );
    expect(tooMany.status).not.toBe(0);
    expect(tooMany.stderr).toContain('gate on [6] stocks, not 1 to his 5');
    expect(tooMany.stderr).not.toContain('Traceback');
  });

  it("checks an authored fighter's CPU entries' needs and during steps", () => {
    // authored.check_cpu (SCWU-81, art/shuwa/README.md's `cpu`): the standard
    // library only, so this runs on CI too. The fighter's scripts are 16031
    // and 16033.
    const check = (entry: object) =>
      spawnSync(
        'python3',
        [
          '-B',
          '-c',
          [
            'import json, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            `entry = json.loads(${JSON.stringify(JSON.stringify(entry))})`,
            'authored.check_cpu("NEWBIE", [entry], {16031, 16033})',
            'print(json.dumps(authored.CPU_NEEDS))',
          ].join('\n'),
        ],
        { encoding: 'utf8' },
      );
    const pressing = (step: object, rest: object = {}) => ({
      steps: [{ direction: 0, command: 18, duration: 1, ...step }],
      ...rest,
    });
    // The conditions the exporter knows are the game's.
    const plain = check(pressing({}));
    expect([plain.status, JSON.parse(plain.stdout)]).toEqual([0, CPU_NEEDS]);
    for (const good of [
      ...CPU_NEEDS.map((needs) => pressing({}, { needs })),
      pressing({}, { fixedTiming: true }),
      pressing({ during: [16031] }),
      pressing({ during: [16031, 16033] }),
    ])
      expect(check(good).status, JSON.stringify(good)).toBe(0);
    for (const [bad, message] of [
      [pressing({}, { fixedTiming: 1 }), 'fixedTiming must be true or false'],
      [pressing({}, { needs: 'mood' }), 'needs "mood", not one of'],
      [pressing({}, { needs: null }), 'needs null, not one of'],
      [pressing({}, { needs: ['hole'] }), 'needs ["hole"], not one of'],
      [pressing({ during: [] }), 'a during of [], not a list'],
      [pressing({ during: 16031 }), 'a during of 16031, not a list'],
      [pressing({ during: ['16031'] }), 'a during of ["16031"], not a list'],
      [pressing({ during: [true] }), 'a during of [true], not a list'],
      [pressing({ during: [16031, 99] }), 'during names [99], which it lacks'],
      [
        pressing({ command: 0, during: [16031] }),
        'has a during and presses no command',
      ],
    ] as const) {
      const refused = check(bad);
      expect(refused.status, message).not.toBe(0);
      expect(refused.stderr, message).toContain(message);
      expect(refused.stderr, message).toContain('refusing to export');
      expect(refused.stderr, message).not.toContain('Traceback');
    }
  });

  it("refuses a move that reaches a script the fighter lacks, a stock event's target too", () => {
    // authored.missing_targets: the standard library only, so this runs on
    // CI too. A stock event keeps its destination in `target` (0 for none),
    // where a handler, command, test and spawn keep theirs in `action`.
    const event = (op: string, destination: object) => ({
      op,
      offset: 0,
      t: 0,
      ...destination,
    });
    const moves = {
      '1': {
        end: 'end',
        events: [
          event('handler', { action: 2 }),
          event('stock', { target: 3, offset: 4 }),
          event('stock', { target: 0 }),
          event('stock', { target: 2 }),
          event('window', { action: 9 }),
        ],
      },
    };
    const lost = python(
      [
        'import json, sys',
        'sys.path.insert(0, "scripts")',
        'import authored',
        `moves = json.loads(${JSON.stringify(JSON.stringify(moves))})`,
        'print(json.dumps(authored.missing_targets(moves, {"1", "2"})))',
      ].join('\n'),
    );
    expect(JSON.parse(lost)).toEqual(['1 3+4']);
  });

  it('names no authored fighter or donor on the authored path', () => {
    // An authored fighter is a folder and a spec (art/README.md): no script
    // names one, and the authored code assumes no donor.
    for (const name of readdirSync('scripts')) {
      if (!statSync(`scripts/${name}`).isFile()) continue;
      const text = readFileSync(`scripts/${name}`, 'utf8').toLowerCase();
      for (const fighter of authoredKeys)
        expect(text, `${name} names ${fighter}`).not.toContain(fighter);
    }
    for (const name of ['scripts/authored.py', 'scripts/export_io.py'])
      expect(readFileSync(name, 'utf8').toLowerCase(), name).not.toContain(
        'ryuko',
      );
  });
});

// The authored stages (HPA-1236): art/stages/game/stages.json, in stage
// order after the 18 originals.
const authoredStages = JSON.parse(
  readFileSync('art/stages/game/stages.json', 'utf8'),
) as Record<string, { name: string; cueSource: string }>;

// Run the standalone exporter against the generated originals in a scratch
// directory. It needs only the game art and stage records available in CI.
const stageExport = (test: string) =>
  python(`
import json, sys, tempfile
from pathlib import Path
sys.path.insert(0, "scripts")
import authored_stages as stages
records = json.loads(Path("src/game/generated/stages.json").read_text(encoding="utf8"))
specs = json.loads((stages.FOLDER / "stages.json").read_text(encoding="utf8"))
originals = {s["cueSource"]: records[s["cueSource"]] for s in specs.values()}
for stage in originals.values():
    stage["scroll"] = {int(k): v for k, v in stage["scroll"].items()}
with tempfile.TemporaryDirectory() as tmp:
    stages.PUBLIC = Path(tmp)
${test}
`);

// The stage catalog (generated stage-catalog.json, src/game/stages.ts): the
// pinned 18-stage order with the authored stages after it, each stage's name
// and width, and the thumbnail derived from its lowest-indexed exported
// frame.
describe('stage catalog', () => {
  it('pins the 18 stages in export order, then the authored ones', () => {
    expect(STAGE_ORDER).toEqual([
      'court',
      'train',
      'sakuranight',
      'trainnight',
      'dojin',
      'japan',
      'park',
      'parknight',
      'sakura',
      'greek',
      'space',
      'boss',
      'office',
      'office2',
      'brboss',
      'gi',
      'spacenight',
      'streetnight',
      'skybridge',
      'beach',
      'deck',
      'rift',
      'hanami',
      'lasttrain',
      'orrery',
      'thunderbell',
    ]);
    expect(STAGE_ORDER.slice(18)).toEqual(Object.keys(authoredStages));
  });

  it('keeps each full record’s name and recovers the 1280-source-pixel width', () => {
    for (const stage of STAGE_ORDER.slice(0, 18)) {
      expect(STAGE_CATALOG[stage].name, stage).toBe(STAGES[stage].name);
      expect(STAGE_CATALOG[stage].width, stage).toBe(1280);
    }
  });

  it('takes an authored stage’s name from stages.json and its width from its picture', () => {
    for (const [stage, spec] of Object.entries(authoredStages)) {
      const key = stage as keyof typeof STAGES;
      const width = key === 'deck' ? 1920 : 1280;
      expect(STAGE_CATALOG[key].name, stage).toBe(spec.name);
      expect(STAGES[key].name, stage).toBe(spec.name);
      expect(STAGE_CATALOG[key].width, stage).toBe(width);
      expect(STAGES[key].images, stage).toEqual([
        {
          index: 0,
          width,
          height: 960,
          filename: `stages/${stage}/0.png`,
          own: true,
        },
      ]);
    }
  });

  it('shows an authored stage’s picture held at its top left, scrolled with the floor, and loops its own theme', () => {
    for (const [stage, spec] of Object.entries(authoredStages)) {
      const record = STAGES[stage as keyof typeof STAGES];
      const donor = STAGES[spec.cueSource as keyof typeof STAGES];
      const [picture, ...music] = record.objects;
      expect(picture!.z, stage).toBe(0xc);
      const scroll = record.scroll as Record<string, number[]>;
      expect(scroll[picture!.action], stage).toEqual([100, 100]);
      const scripts = record.scripts as Record<string, unknown>;
      expect(scripts[picture!.action], stage).toMatchObject({
        end: 'hold',
        events: [],
        frames: [{ image: 0, dx: 0, dy: 0, duration: 0 }],
      });
      // Keep the source’s playback timing and replace only the audio.
      expect(music.length, stage).toBeGreaterThan(0);
      const donorScripts = donor.scripts as Record<string, unknown>;
      const donorScroll = donor.scroll as Record<string, number[]>;
      for (const object of music) {
        expect(donor.objects, stage).toContainEqual(object);
        expect(scroll[object.action], stage).toEqual(
          donorScroll[object.action],
        );
      }
      for (const [key, script] of Object.entries(scripts))
        if (key !== String(picture!.action))
          expect(script, `${stage} ${key}`).toEqual(donorScripts[key]);
      const filename = `sounds/${stage}.mp3`;
      expect(record.sounds, stage).toEqual([
        {
          index: donor.sounds.find((sound) => sound.loop)!.index,
          loop: true,
          filename,
        },
      ]);
      expect(manifest.files, stage).toContain(filename);
    }
  });

  it('rejects a copied music script that cues a jingle alongside the loop', () => {
    expect(
      stageExport(`
    source = next(iter(originals.values()))
    source["sounds"].append(dict(index=99, loop=False))
    _, keys = stages.music_objects(source)
    source["scripts"][min(keys)]["events"].append(dict(op="sound", index=99))
    try:
        stages.export(originals)
    except SystemExit as error:
        print(error)
`),
    ).toContain('must cue exactly one playable sound and it must loop');
  });

  it('removes retired stage themes and keeps the current themes and WAVs', () => {
    const files = stageExport(`
    sounds = stages.PUBLIC / "sounds"
    sounds.mkdir()
    (sounds / "retired.mp3").touch()
    (sounds / "sakura-1.wav").touch()
    stages.export(originals)
    print(" ".join(sorted(path.name for path in sounds.iterdir())))
`);
    expect(files.split(' ')).toEqual(
      [
        'sakura-1.wav',
        ...Object.keys(authoredStages).map((key) => `${key}.mp3`),
      ].sort(),
    );
  });

  it('derives each thumbnail from the lowest-indexed exported frame (streetnight 4, the rest 0)', () => {
    expect(STAGE_CATALOG.court.thumbnail, 'court').toBe('stages/court/0.png');
    expect(STAGE_CATALOG.streetnight.thumbnail, 'streetnight').toBe(
      'stages/streetnight/4.png',
    );
    for (const stage of STAGE_ORDER) {
      const first = STAGES[stage].images.reduce((low, image) =>
        image.index < low.index ? image : low,
      );
      expect(STAGE_CATALOG[stage].thumbnail, stage).toBe(first.filename);
    }
  });

  it('publishes every catalog thumbnail in the manifest', () => {
    for (const stage of STAGE_ORDER)
      expect(manifest.files, stage).toContain(STAGE_CATALOG[stage].thumbnail);
  });
});

describe('DOM art publication', () => {
  it('publishes the EN digits in the manifest', () => {
    const published = manifest.files;
    for (const name of EN_DIGITS) expect(published, name).toContain(name);
  });

  it('names the digits from Menu.svelte’s literal table', () => {
    const named = menuArt();
    for (const name of EN_DIGITS) expect(named, name).toContain(name);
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
          ...new Uint8Array(readFileSync(`art/hud/game/${art}.png`)),
        ]);
      }
    },
  );
});

// Each authored fighter's export (export_authored) against its folder's spec
// (art/<key>/game, art/README.md) and its donor's export. The checks every
// authored fighter must pass run once for each folder (a new fighter adds
// none); the ones that pin one fighter's own numbers have a block of their
// own after them.
interface Frame {
  image: number;
}
interface Event {
  op: string;
  t?: number;
  mode?: number;
  min?: number;
  max?: number;
  vx?: number;
  damage?: number;
  slot?: number;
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
  sounds: { index: number; filename: string }[];
  commands: { entries: Record<'air' | 'near' | 'far' | 'crouch', number>[] };
  responses: number[];
  select: { actions: Record<string, number[][]>; face: number };
  palettes: number[][];
  start: number;
  jumps: number[];
  walks: number[];
  fall: number;
}
const json = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
type Anchors = Record<
  string,
  {
    anchor: [number, number];
    size: [number, number];
    crystal?: [number, number];
    source?: string;
  }
>;
// A move's frames (HPA-1359): the drawings they show, in order. An object's
// frame (SHUWA's ULTRA SLASH ring, HPA-1360) shows one of the donor's images
// at the export's own offsets instead.
type MoveFrame = { ticks: number } & (
  | { draw: string; at?: [number, number]; flip?: boolean }
  | { image: number; dx: number; dy: number }
);
interface Spec {
  donor: string;
  commands: { keep: number[] };
  images: Record<string, string>;
  scriptImages?: Record<string, Record<string, string>>;
  clipImages?: Record<string, Record<string, string>>;
  placedFirst?: string[];
  results?: Record<string, [number, number][]>;
  blockImpact?: Record<string, number>;
  fx?: number[];
  drop?: Record<string, number[]>;
  cutInputs: number[];
  form?: Record<string, number | number[]>;
  // A fighter who keeps his donor's drawings (HPA-1080): every donor image he
  // shows is his own file, and the named file places accents on it.
  keepDrawings?: string;
  ui: {
    // A donor whose face shows no close-up: the portrait's image and offset.
    portraitAt?: { image: number; dy: number };
    // The drawings that burn behind his select face (HPA-1080), images from
    // `image` on.
    aura?: { drawings: string; image: number; ticks: number; dy: number };
    portrait: string;
    name: string;
    tile: string;
    hudFace: string;
    hudFaceImages: number[];
    palettes: string;
  };
  grafts?: { base: number; images: Record<string, string> }[];
  swaps?: Record<string, Record<string, string>>;
  stats?: { life: number; stocks: number; chip: number; scale?: number };
  game?: { keys?: [string, number][]; stage?: string };
  guardWalk?: {
    key: string;
    raise: number;
    stance: number;
    walk: number;
    drop: number;
  };
  armour?: {
    twins: Record<string, string>;
    hurt: string[];
    linger: number;
    flash: { on: number; off: number; x: number; y: number };
  };
  memory?: {
    slots: number;
    learnAt: number;
    riposte: number;
    spark: number;
    slash: number;
    swipe: number;
    chime: string;
    clang: string;
    cut: string;
    burn: string;
    tell?: string;
  };
  sounds?: Record<string, string>;
  volumes?: Record<string, number>;
  cues?: { clip?: string; at: Record<string, number>; replace?: number }[];
  moves: string;
  wake?: object;
}
interface Authored {
  key: string;
  dir: string;
  spec: Spec;
  anchors: Anchors;
  moves: Record<string, { frames: MoveFrame[]; own?: boolean; loop?: number }>;
  donor: Export;
  own: Export;
}
// RYUKO's export is assets.json, every other donor's its own file.
const authored: Authored[] = authoredKeys.map((key) => {
  const dir = `art/${key}/game`;
  const spec = json<Spec>(`${dir}/spec.json`);
  return {
    key,
    dir,
    spec,
    anchors: json<Anchors>(`${dir}/anchors.json`),
    // moves.json is optional: without it the fighter keeps its donor's moves.
    moves: spec.moves
      ? json<{ moves: Authored['moves'] }>(`${dir}/${spec.moves}`).moves
      : {},
    donor: json<Export>(
      `src/game/generated/${spec.donor === 'ryuko' ? 'assets' : spec.donor}.json`,
    ),
    own: json<Export>(`src/game/generated/${key}.json`),
  };
});
const fighter = (key: string) => authored.find((f) => f.key === key)!;
const pngSize = (path: string) => {
  const bytes = readFileSync(path);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
};
const actionsOf = (entry: Export['commands']['entries'][number]) =>
  [entry.air, entry.near, entry.far, entry.crouch].filter(Boolean);
// The scripts a fighter's own timeline plays from `roots`:
// export_assets.py's fighter_scripts, every edge but a spawn (which makes an
// object).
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
        ['handler', 'random', 'input', 'test', 'command', 'pick'].includes(e.op)
      ) {
        if (e.action) todo.push(key(e.action, e.offset));
      } else if (e.op === 'call') todo.push(`${e.action}`);
      else if ((e.op === 'stock' || e.op === 'life') && e.target)
        todo.push(key(e.target, e.offset));
  }
  return seen;
}
// The scripts it can play: from its entries' actions, its reactions and its
// walks, jumps and fall (the Counter Hit comes with the guard reactions), and
// a form's scripts, which only the runtime enters (spec.json `form`).
const playable = ({ own, spec }: Authored) =>
  fighterScripts(own.scripts, [
    ...own.commands.entries.flatMap(actionsOf),
    ...own.responses.filter(Boolean),
    own.start,
    ...own.jumps,
    ...own.walks,
    own.fall,
    ...Object.values(spec.form ?? {}).flat(),
  ]);
// The images everything it can show shows.
const shownImages = (F: Authored) =>
  new Set([
    ...[...playable(F)].flatMap((key) =>
      F.own.scripts[key].frames.map((f) => f.image),
    ),
    ...Object.entries(F.own.clips)
      // The darkening panel behind a super is an object of the donor's.
      .filter(([name]) => name !== 'black')
      .flatMap(([, frames]) => frames.map((f) => f.image)),
    ...F.own.held.map((f) => f.image),
    ...F.own.idle.records
      .filter((r) => r[0] === 0x0c)
      .map((r) => (r[3] | (r[4] << 8)) & 8191),
  ]);
const moveDrawings = ({ moves }: Authored) => [
  ...new Set(
    Object.values(moves).flatMap(({ frames }) =>
      frames.flatMap((frame) => ('draw' in frame ? [frame.draw] : [])),
    ),
  ),
];
const graftImages = ({ spec }: Authored) =>
  (spec.grafts ?? []).flatMap(({ images }) => Object.values(images));
// The drawings of the moves that keep their own colours (`own`: an effect's).
const effectDrawings = ({ moves }: Authored) =>
  new Set(
    Object.values(moves)
      .filter((move) => move.own)
      .flatMap(({ frames }) =>
        frames.flatMap((frame) => ('draw' in frame ? [frame.draw] : [])),
      ),
  );
// The drawings that the images the donor shows twice swap in (`scriptImages`
// and `clipImages`), under the image numbers authored.py gives them: 10000 +
// the donor's.
const swapped = ({ spec }: Authored) =>
  new Map(
    [
      ...Object.values(spec.scriptImages ?? {}),
      ...Object.values(spec.clipImages ?? {}),
    ].flatMap((images) =>
      Object.entries(images).map(([m, d]) => [10000 + Number(m), d] as const),
    ),
  );
// Its own moves' drawings that no image shows, numbered from 20000.
const ownDrawings = (F: Authored) => {
  const shown = new Set([...Object.values(F.spec.images), ...graftImages(F)]);
  return moveDrawings(F).filter((d) => !shown.has(d));
};
// The donor's select programs (select.ts): its face slides the portrait in
// and jumps, at global 3 = 100, to its TEAM VS card, which an authored
// fighter has none of; the other program shows the *NAME. A spec with
// `ui.portraitAt` (HPA-1080) keeps the donor's face, a small figure, and its
// portrait is a picture of the VS card's.
function selectOf(donor: Export, at?: Spec['ui']['portraitAt']) {
  const { actions, face } = donor.select;
  const shownBy = (keys: string[]) => [
    ...new Set(
      keys.flatMap((k) =>
        actions[k]
          .filter((r) => r[0] === 0x0c)
          .map((r) => (r[3] | (r[4] << 8)) & 8191),
      ),
    ),
  ];
  const target = (r: number[]) => `${r[1] | (r[2] << 8)}`;
  const cards = new Set(
    actions[face]
      .filter((r) => r[0] === 0x1f && r[1] | (r[2] << 8))
      .map(target),
  );
  const portrait = at?.image ?? shownBy([`${face}`])[0];
  const [name] = shownBy(
    Object.keys(actions).filter((k) => k !== `${face}` && !cards.has(k)),
  );
  return { face: `${face}`, cards, portrait, name, target };
}
// Op 0x07's held poses draw from the image's corner (heldPlacement), the rest
// from its bottom centre (placement). A drawing's anchor stands for the point
// of the donor's image that its normal frames put it on, or, for an image the
// donor only shows held, its bottom centre. A frame the game draws flipped
// mirrors the image and that point, so each normal frame must land the anchor
// on the same point of the donor's image whatever its flips and whichever
// way the fighter faces. Returns the held poses a drawing stands in for, and
// the images of them that no normal frame places.
function placedHeld(F: Authored) {
  const { spec, anchors, donor, own } = F;
  const named = swapped(F);
  const size = new Map(
    donor.images.map((i) => [i.index, [i.width, i.height] as const]),
  );
  // The drawing it shows for a donor image, or for a swapped image's number.
  const drawing = (image: number) =>
    anchors[named.get(image) ?? spec.images[image]];
  const placed = (f: Frame) => f as Placed & { width: number; height: number };
  const point = new Map<number, [number, number]>();
  const pairs = [
    ...Object.keys(donor.clips).map((k) => [donor.clips[k], own.clips[k]]),
    ...Object.keys(donor.scripts).map((k) => [
      donor.scripts[k].frames,
      own.scripts[k]?.frames ?? [],
    ]),
  ];
  const at = (
    { left, top, flip_x, flip_y }: ReturnType<typeof heldPlacement>,
    [w, h]: readonly [number, number],
    [ax, ay]: readonly [number, number],
  ) => [flip_x ? left + w - ax : left + ax, flip_y ? top + h - ay : top + ay];
  // The donor's own frames name the point, not the export: the image's bottom
  // centre less the offset a frame gives it (the exporter takes the first). A
  // drawing placed consistently but off that point fails.
  const refs = new Map<number, string[]>();
  for (const [theirs] of pairs)
    for (const f of theirs) {
      const { image, dx, dy } = placed(f);
      const dims = size.get(image);
      if (!dims || !drawing(image)) continue;
      refs.set(image, [
        ...(refs.get(image) ?? []),
        `${Math.floor(dims[0] / 2) - dx},${dims[1] - dy}`,
      ]);
    }
  let flipped = 0;
  for (const [theirs, mine] of pairs)
    if (theirs.length === mine.length)
      theirs.forEach((f, i) => {
        const [her, him] = [placed(f), placed(mine[i])];
        // The donor's image, or the one it swaps for.
        if (him.image !== her.image && him.image !== her.image + 10000) return;
        if (!drawing(him.image)) return;
        const {
          anchor,
          size: [w, h],
        } = drawing(him.image);
        const [wd, hd] = size.get(her.image)!;
        // The point of the donor's image, from its corner, the anchor lands
        // on with the fighter facing right.
        const [px, py] = at(placement(him, w, h, 0, 0, false), [w, h], anchor);
        const theirs0 = placement(her, wd, hd, 0, 0, false);
        const found: [number, number] = [
          theirs0.flip_x ? theirs0.left + wd - px : px - theirs0.left,
          theirs0.flip_y ? theirs0.top + hd - py : py - theirs0.top,
        ];
        expect(point.get(her.image) ?? found, `${her.image}`).toEqual(found);
        expect(refs.get(her.image), `${her.image} ref`).toContain(found.join());
        point.set(her.image, found);
        for (const facingLeft of [false, true])
          expect(
            at(placement(him, w, h, 100, 50, facingLeft), [w, h], anchor),
            `${her.image} ${facingLeft}`,
          ).toEqual(
            at(placement(her, wd, hd, 100, 50, facingLeft), [wd, hd], found),
          );
        if (her.flip_x || her.flip_y) flipped++;
      });
  // The donor's kept animations show images flipped (Chuck's spin, launched
  // fighters), so the loop above reaches the mirrored cases.
  expect(flipped).toBeGreaterThan(0);
  const held = donor.held.filter((f) => drawing(f.image));
  donor.held.forEach((f, i) => {
    if (!drawing(f.image)) return;
    const [her, him] = [placed(f), placed(own.held[i])];
    const {
      anchor,
      size: [w, h],
    } = drawing(her.image);
    const [wd, hd] = size.get(her.image)!;
    expect(him.image).toBe(her.image);
    expect([him.width, him.height]).toEqual([w, h]);
    // The point its frames put the anchor on, else the one the donor's own
    // frames give the image (the exporter takes the first), else its bottom
    // centre.
    const ref = refs.get(her.image)?.[0].split(',').map(Number);
    const found: readonly [number, number] =
      point.get(her.image) ??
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
              found,
            ),
          );
        }
  });
  return {
    held,
    unplaced: held.map((f) => f.image).filter((image) => !point.has(image)),
  };
}

describe.each(authored.map((f) => [f.key, f] as const))(
  "%s's authored export",
  (_key, F) => {
    const { key, dir, spec, anchors, moves, donor, own } = F;

    it('keeps only actions the donor has, as its kept entries name them', () => {
      for (const entry of spec.commands.keep)
        expect(actionsOf(own.commands.entries[entry - 1]), `${entry}`).toEqual(
          actionsOf(donor.commands.entries[entry - 1]),
        );
      const kept = spec.commands.keep.flatMap((entry) =>
        actionsOf(donor.commands.entries[entry - 1]),
      );
      // And the actions drop and scriptImages name, and the clips clipImages
      // names.
      for (const action of [
        ...kept,
        ...Object.keys(spec.drop ?? {}),
        ...Object.keys(spec.scriptImages ?? {}),
      ])
        expect(`${action}` in donor.scripts, `${action}`).toBe(true);
      for (const clip of Object.keys(spec.clipImages ?? {}))
        expect(clip in donor.clips, clip).toBe(true);
    });

    it('shows only images its spec maps to a drawing or an fx, and only its own', () => {
      const shown = shownImages(F);
      const mapped = new Set([
        0,
        8191,
        ...Object.keys(spec.images).map(Number),
        ...(spec.fx ?? []),
        ...swapped(F).keys(),
        // A graft's drawings, at its base + the donor's image.
        ...(spec.grafts ?? []).flatMap(({ base, images }) =>
          Object.keys(images).map((image) => base + Number(image)),
        ),
        // Its own moves' drawings that no image shows, from 20000 up.
        ...ownDrawings(F).map((_, i) => 20000 + i),
        // Or every image of its donor's, which it keeps (HPA-1080); they
        // must be filed as its own all the same, below.
        ...(spec.keepDrawings ? donor.images.map((i) => i.index) : []),
      ]);
      expect([...shown].filter((image) => !mapped.has(image))).toEqual([]);
      const its = new Set(
        own.images
          .filter((image) => image.filename.startsWith(`${key}/`))
          .map(({ index }) => index),
      );
      expect(
        [...shown].filter(
          (image) => image && image !== 8191 && !its.has(image),
        ),
      ).toEqual([]);
    });

    // The moves it lacks are left out, and with the input checks to them cut
    // (cutInputs), such as its intro's down-held jump into an EX mode it has
    // none of, nothing it plays reaches them.
    it("cuts the input checks its spec names, which the donor's export has", () => {
      const cut = new Set(spec.cutInputs);
      const checks = (scripts: Export['scripts']) =>
        Object.values(scripts).flatMap(({ events }) =>
          events.filter((e) => e.op === 'input' && cut.has(e.action!)),
        );
      expect([...playable(F)].filter((k) => cut.has(parseInt(k)))).toEqual([]);
      expect(checks(own.scripts)).toEqual([]);
      // Each cut names an input check the donor has (none when it cuts none).
      const named = new Set(checks(donor.scripts).map((e) => e.action));
      expect([...cut].filter((c) => !named.has(c))).toEqual([]);
    });

    // The donor shows one image in two roles, and a clip is one of them: the
    // swaps keep their original numbers + 10000 outside authored result and contact frames.
    it('numbers the images clipImages swaps, in those clips alone', () => {
      for (const [name, frames] of Object.entries(donor.clips)) {
        if (spec.results?.[name]) {
          expect(
            own.clips[name].map((f) => f.image),
            name,
          ).toEqual(spec.results[name].map(([image]) => image));
          continue;
        }
        const images = spec.clipImages?.[name] ?? {};
        const impact =
          spec.blockImpact &&
          /Block|^block|TimeStopGuard|^timeStopGuard/.test(name)
            ? spec.blockImpact[
                name.startsWith('air')
                  ? 'air'
                  : name.startsWith('crouch')
                    ? 'low'
                    : 'stand'
              ]
            : undefined;
        expect(
          own.clips[name].map((f) => f.image),
          name,
        ).toEqual(
          frames.map((f, index) =>
            impact && index < (frames.length === 5 ? 3 : 1)
              ? impact
              : `${f.image}` in images
                ? 10000 + f.image
                : f.image,
          ),
        );
      }
      if (spec.blockImpact) {
        expect(own.clips.block?.[0].image).toBe(spec.blockImpact.stand);
        expect(own.clips.crouchBlock?.[0].image).toBe(spec.blockImpact.low);
        expect(own.clips.airBlock?.[0].image).toBe(spec.blockImpact.air);
      }
    });

    it('has every drawing and fx it names, anchored and sized', () => {
      const drawings = new Set([
        ...Object.values(spec.images),
        ...swapped(F).values(),
        ...graftImages(F),
        ...moveDrawings(F),
      ]);
      for (const name of drawings) {
        const source = anchors[name]?.source;
        const path = source
          ? `${dir}/../${source}/${name}.png`
          : `${dir}/drawings/${name}.png`;
        expect(existsSync(path), path).toBe(true);
        expect(pngSize(path), path).toEqual(anchors[name]?.size);
      }
      // Each fx is the donor image's exact size, so the donor's offsets and
      // boxes stay true.
      const images = new Map(donor.images.map((image) => [image.index, image]));
      for (const id of spec.fx ?? []) {
        const { width, height } = images.get(id)!;
        expect(pngSize(`${dir}/fx/${id}.png`), `${id}`).toEqual([
          width,
          height,
        ]);
      }
      for (const path of [
        spec.ui.portrait,
        spec.ui.name,
        spec.ui.tile,
        spec.ui.hudFace,
        spec.ui.palettes,
      ])
        expect(existsSync(`${dir}/${path}`), path).toBe(true);
      expect(pngSize(`${dir}/${spec.ui.tile}`)).toEqual([24, 60]);
    });

    // Each number it shows a drawing under, the spec's and the swapped ones,
    // is exported under its own file, which the packs read (export_packs)...
    it('files each image number under its own PNG', () => {
      const files = new Map(own.images.map((i) => [i.index, i.filename]));
      for (const id of [
        ...Object.keys(spec.images).map(Number),
        ...swapped(F).keys(),
      ])
        expect(files.get(id), `${id}`).toBe(`${key}/${id}.png`);
    });

    // ...and that file is the drawing's own bytes (the exported art, which
    // CI's test job does not have).
    itWithArt(
      'exports each image number as the drawing the spec gives it',
      () => {
        for (const [id, name] of [
          ...Object.entries(spec.images),
          ...swapped(F).entries(),
        ])
          expect(
            readFileSync(`public/assets/${key}/${id}.png`).equals(
              readFileSync(`${dir}/drawings/${name}.png`),
            ),
            `${id} ${name}`,
          ).toBe(true);
      },
    );

    it("seats its portrait and name in its donor's select programs (HPA-1308)", () => {
      const { face, cards, portrait, name, target } = selectOf(
        donor,
        spec.ui.portraitAt,
      );
      const images = new Map(own.images.map((image) => [image.index, image]));
      // The donor's portrait and *NAME are its own art; the portrait takes
      // its schemes, the lettering keeps its colours.
      const [width, height] = pngSize(`${dir}/${spec.ui.portrait}`);
      expect(images.get(portrait)).toEqual({
        index: portrait,
        width,
        height,
        filename: `${key}/${portrait}.png`,
      });
      expect(images.get(name)).toMatchObject({
        filename: `${key}/${name}.png`,
        own: true,
      });
      // An aura (HPA-1080) is one program more, a ring of its drawings, which
      // the face calls behind itself right after its *NAME: its loop then
      // starts a record later.
      const actions = structuredClone(own.select.actions);
      const { aura } = spec.ui;
      if (aura) {
        const records = actions[face];
        const called = records.findIndex((r) => r[0] === 0x04) + 1;
        const [call] = records.splice(called, 1);
        const ring = `${call[2] | (call[3] << 8)}`;
        expect([call[0], call[13]]).toEqual([0x04, 0x4f]);
        for (const r of records)
          if (r[0] === 0x0a && target(r) === face) r[3]--;
        const drawings = readdirSync(`${dir}/${aura.drawings}`).filter((f) =>
          f.endsWith('.png'),
        );
        expect(drawings.length).toBeGreaterThan(1);
        const shown = actions[ring].slice(0, -1);
        expect(
          shown.map((r) => [r[0], r[1], r[3] | (r[4] << 8), r[7]]),
        ).toEqual(
          drawings.map((_, i) => [0x0c, aura.ticks, aura.image + i, aura.dy]),
        );
        expect(actions[ring].at(-1)!.slice(0, 4)).toEqual([
          0x0a,
          call[2],
          call[3],
          0,
        ]);
        // They take his schemes, as his drawings do.
        for (let i = 0; i < drawings.length; i++)
          expect(images.get(aura.image + i)!.own).toBeUndefined();
        delete actions[ring];
      }
      // The donor's programs without its TEAM VS card, which its face's op
      // 0x1f no longer jumps to.
      expect(actions).toEqual(
        Object.fromEntries(
          Object.entries(donor.select.actions)
            .filter(([k]) => !cards.has(k))
            .map(([k, records]) => [
              k,
              k === face
                ? records.map((r) =>
                    r[0] === 0x1f && cards.has(target(r))
                      ? [r[0], 0, 0, ...r.slice(3)]
                      : r,
                  )
                : records,
            ]),
        ),
      );
    });

    it('gives its drawings and portrait its eight colour schemes (HPA-1308)', () => {
      const { colors } = json<{ colors: Record<string, string[]> }>(
        `${dir}/${spec.ui.palettes}`,
      );
      const rows = Object.values(colors).map((row) =>
        row.map((c) => parseInt(c, 16)),
      );
      // Its rows, and the donor's for the colours it does not use (the
      // donor's objects).
      const mine = new Set(rows.map((row) => row[0]));
      const byColour = (table: number[][]) =>
        [...table].sort((a, b) => a[0] - b[0]);
      expect(byColour(own.palettes)).toEqual(
        byColour([
          ...donor.palettes.filter((row) => !mine.has(row[0])),
          ...rows,
        ]),
      );
      // Its drawings take them; its effects (the fx images and the drawings
      // of its moves marked `own`), HUD face and lettering keep their own
      // colours.
      const { portrait, name } = selectOf(donor, spec.ui.portraitAt);
      const flags = new Map(own.images.map((i) => [i.index, i.own === true]));
      // Python assigns images in file order. JS enumerates numeric move keys
      // in ascending order, so use the image each exported frame actually shows.
      for (const [key, move] of Object.entries(moves)) {
        const { frames } = own.scripts[key];
        move.frames.forEach((frame, i) => {
          if (!('draw' in frame)) return;
          const { image } = frames[i];
          expect(flags.get(image), `${key} ${frame.draw} (${image})`).toBe(
            move.own === true,
          );
        });
      }
      for (const image of [
        ...Object.keys(spec.images).map(Number),
        ...swapped(F).keys(),
        portrait,
      ])
        expect(flags.get(image), `${image}`).toBe(false);
      for (const image of [...(spec.fx ?? []), ...spec.ui.hudFaceImages, name])
        expect(flags.get(image), `${image}`).toBe(true);
      // A kept donor image takes them where the donor's did, and only there.
      if (spec.keepDrawings) {
        const theirs = new Map(donor.images.map((i) => [i.index, !!i.own]));
        for (const image of shownImages(F))
          if (
            theirs.has(image) &&
            image !== name &&
            !spec.ui.hudFaceImages.includes(image)
          )
            expect(flags.get(image), `${image}`).toBe(theirs.get(image));
      }
    });

    it("holds its drawings where the donor's held poses and frames held its images", () => {
      // Kept drawings stand where the donor's did: nothing is placed anew.
      if (spec.keepDrawings && !Object.keys(spec.images).length) {
        expect(own.held).toEqual(donor.held);
        const portraitOf = (f: object) => {
          const { dx, dy, width, height } = f as Record<string, number>;
          return { dx, dy, width, height };
        };
        for (const [k, { frames }] of Object.entries(donor.scripts))
          if (!(k in moves))
            expect(own.scripts[k].frames, k).toEqual(
              // But the VS card's picture, its portrait's in its place.
              frames.map((f, i) =>
                f.image === spec.ui.portraitAt?.image
                  ? { ...f, ...portraitOf(own.scripts[k].frames[i]) }
                  : f,
              ),
            );
        return;
      }
      const { held } = placedHeld(F);
      expect(held.length).toBeGreaterThan(0);
    });

    // Its own moves (HPA-1359) place each drawing by its anchor, moved by the
    // frame's `at` (x forward, y down), whichever way it faces.
    it('stands its own moves on their anchors, facing either way', () => {
      let checked = 0;
      for (const [moveKey, move] of Object.entries(moves)) {
        const its = own.scripts[moveKey].frames as (Placed & {
          width: number;
          height: number;
        })[];
        expect(
          its.map(({ duration }) => duration),
          moveKey,
        ).toEqual(move.frames.map(({ ticks }) => ticks));
        move.frames.forEach((frame, i) => {
          if (!('draw' in frame)) {
            const { width, height } = donor.images.find(
              ({ index }) => index === frame.image,
            )!;
            expect(its[i], `${moveKey} ${frame.image}`).toMatchObject({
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
          expect([its[i].width, its[i].height], `${moveKey} ${draw}`).toEqual([
            w,
            h,
          ]);
          for (const facingLeft of [false, true]) {
            const { left, top, flip_x } = placement(
              its[i],
              w,
              h,
              100,
              50,
              facingLeft,
            );
            expect(
              [flip_x ? left + w - ax : left + ax, top + ay],
              `${moveKey} ${draw} ${facingLeft}`,
            ).toEqual([100 + (facingLeft ? -at[0] : at[0]), 50 + at[1]]);
            checked++;
          }
        });
      }
      // Both facings of every frame that shows a drawing of its own.
      const drawn = Object.values(moves)
        .flatMap(({ frames }) => frames)
        .filter((frame) => 'draw' in frame).length;
      expect(checked).toBe(2 * drawn);
    });
  },
);

describe("SHUWA's authored export", () => {
  const { spec, dir, donor: ryuko, own: shuwa } = fighter('shuwa');

  it('keeps Counter Hit (174) and cuts Chage Character, her EX Fire repeat and what leads to them', () => {
    expect('174' in ryuko.scripts).toBe(true);
    // His own timeline reaches the Counter Hit through the guard reactions.
    const own = playable(fighter('shuwa'));
    expect(own.has('174')).toBe(true);
    // The moves he lacks are left out, and with her intro's input checks to
    // them cut (cutInputs), so is Chage Character (37), her EX mode, and
    // her EX Fire's repeat with down held (231's check at age 18 into 237
    // and 238), so SPECIUM fires once per press.
    expect(new Set(spec.cutInputs)).toEqual(new Set([37, 237, 238]));
    expect(own.has('256')).toBe(false);
  });

  it('seats his portrait (419) and name (464) in her select programs (HPA-1308)', () => {
    const images = new Map(shuwa.images.map((image) => [image.index, image]));
    const size = (path: string) => pngSize(`${dir}/${path}`);
    // Her portrait (419) and *NAME (464) are his own art; the portrait takes
    // his schemes, the lettering keeps its colours.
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

  it('gives his drawings and portrait his eight colour schemes, and keeps his lamp blue (HPA-1308)', () => {
    const { colors } = json<{ colors: Record<string, string[]> }>(
      `${dir}/${spec.ui.palettes}`,
    );
    expect(Object.values(colors).length).toBe(31);
    // His lamp's blues stay blue in every scheme (the clock swaps them).
    for (const blue of Object.keys(spec.swaps!.red))
      expect(new Set(colors[blue])).toEqual(new Set([blue]));
  });

  it('holds his 13 drawings where her held poses held hers', () => {
    const { held, unplaced } = placedHeld(fighter('shuwa'));
    expect(held).toHaveLength(13);
    // Images his frames do not place: 422, which she only shows held, and
    // p1-33 (33), which only her punch 1 frames show since his own punches
    // (HPA-1359) show his own drawings.
    expect(unplaced).toEqual([422, 33]);
  });
});

// DELTA's export against his moves and RYUKO's, his donor (HPA-1008): his
// stats, what he keeps of RYUKO and the armour block, which the exporter turns
// into the table the match rule reads (authored.py armour_data).
describe("DELTA's authored export", () => {
  const delta = fighter('delta');
  const { spec, dir, anchors, own, donor: ryuko } = delta;
  const armour = spec.armour!;
  const exported = json<{
    life: number;
    stocks: number;
    chip: number;
    scale: number;
    guardWalk?: Record<string, unknown>;
    memory?: Record<string, unknown>;
    soundVolumes?: Record<string, number>;
    swaps?: { images: number[]; colors: Record<string, [number, number][]> };
    armour: {
      twins: Record<string, number[]>;
      hurt: number[];
      linger: number;
      flash: { on: number; off: number; x: number; y: number };
      crystals: Record<string, [number, number]>;
    };
  }>('src/game/generated/delta.json');

  // The stage a select-screen pick of him opens on (HPA-1011, spec.json
  // `game.stage`), which the export checks against the stages it exported.
  it('has Space Night for his home stage, a stage of the catalog', () => {
    const game = spec.game!;
    expect(game.stage).toBe('spacenight');
    expect(
      json<Record<string, { name: string }>>(
        'src/game/generated/stage-catalog.json',
      )[game.stage!].name,
    ).toBe('Space Night');
    expect(
      json<Record<string, { stage?: string }>>(
        'src/game/generated/authored.json',
      ).delta.stage,
    ).toBe('spacenight');
  });

  it('takes his life, stocks, guard chip and desperation share from the spec: 550, five, 40 and 20%', () => {
    expect(spec.stats).toEqual({ life: 550, stocks: 5, chip: 40, scale: 20 });
    expect([
      exported.life,
      exported.stocks,
      exported.chip,
      exported.scale,
    ]).toEqual([550, 5, 40, 20]);
  });

  // His own scripts replace RYUKO's under the same key, or sit under a key her
  // export lacks, so none of hers is lost to them: his basic attacks (178 to
  // 201) are her numbers; the contact stage of a chain's second step is its
  // key +100 (her offsets stay under 100, +54 at most, and SHUWA's and TOPPA's
  // stages are +100 too), 180+100 for OTHER TIP and 188+100 for HIGH CUT, which the strike's
  // handlers (slots 2 and 3) enter; the armour's flash is 17001 and 17002, and
  // his skills' numbers are 17010 up (HPA-1009).
  it('numbers his own scripts clear of RYUKO’s: the stages +100, the flash from 17001', () => {
    const { moves } = delta;
    const stages = Object.keys(moves).filter((key) => key.includes('+'));
    expect(stages).toEqual(['180+100', '188+100']);
    for (const key of Object.keys(moves)) {
      const taken = key in ryuko.scripts;
      expect(taken, key).toBe(!stages.includes(key) && Number(key) < 17000);
    }
    expect(Object.keys(moves).filter((key) => Number(key) >= 17000)).toEqual(
      [
        // The armour's flash.
        17001, 17002,
        // His lance skills (HPA-1009): LUNGE, SPLIT and JOIN with the stage
        // that gates each press and JOIN's blocked end, PASS, BACK and ROUND
        // the same, CRASH INTRUDE's three passes and its landing once the
        // round is decided, LANCE WALL's four scripts and the objects that
        // draw a lane line.
        17010, 17011, 17012, 17013, 17014, 17015, 17016, 17017, 17020, 17021,
        17022, 17023, 17024, 17025, 17026, 17030, 17031, 17032, 17033, 17040,
        17041, 17042, 17043, 17050, 17051, 17052,
        // CRASH INTRUDE's trails, the dive's speed lines and its landing.
        17053, 17054, 17055, 17056,
        // His move memory's RIPOSTE, the spark of a catch, the slash of a cut
        // and the swipe after it (HPA-1009).
        17060, 17061, 17062, 17063, 17064, 17065,
        // The lance's own effects: the arcs, the join's spark and the streaks.
        17070, 17071, 17072, 17073, 17074, 17075, 17076,
        // The entrance walk and its non-attacking projection.
        17080, 17081,
        // His supers (HPA-1010): VOLTEKKA and its three beam objects,
        // FLASHBACK and its early end, FULL RECALL, PAYBACK with the tail
        // after a hit, the skid after a guard and the trail.
        17110, 17111, 17112, 17113, 17120, 17121, 17130, 17140, 17141, 17142,
        17143,
        // His crack at 30% life and BLASTER (HPA-1010): the crack, the ring
        // closing and the burst going out, the burst pose it reaches someone
        // in, the dazed stars and BLASTER's aura; BLASTER VOLTEKKA and its rays.
        17150, 17151, 17152, 17153, 17154, 17155, 17160, 17161, 17162,
        // His ECHO (HPA-1010) and its ring.
        17170, 17171, 17180, 17181,
      ].map(String),
    );
    // Each stage is entered from the strike it follows, on a hit and on a
    // block, and reads the third step's press (181 and 189). The step's own
    // gate, for a miss, lets go of those handlers before it hands over, or the
    // third step's strike would enter the stage again.
    for (const [stage, step] of [
      ['180+100', '180'],
      ['188+100', '188'],
    ]) {
      const { events } = own.scripts[step];
      const slots = events
        .filter((e) => e.op === 'handler')
        .map((e) => [e.slot, e.action, e.offset]);
      expect(slots, step).toEqual([
        [2, Number(step), 100],
        [3, Number(step), 100],
        [2, 0, 0],
        [3, 0, 0],
      ]);
      const ops = events.map((e) => e.op);
      expect(ops.lastIndexOf('handler'), step).toBeLessThan(
        ops.indexOf('command'),
      );
      expect(
        own.scripts[stage].events
          .filter((e) => e.op === 'command')
          .map((e) => e.action),
        stage,
      ).toEqual([181, 189]);
    }
  });

  // A stage is written out by hand as the rest of its step from the strike
  // (OTHER TIP's from tick 10, HIGH CUT's from 5), so it looks and ends as the
  // step would: its frames must stay the step's, moved to start at 0.
  it.each([
    ['180+100', '180', 10],
    ['188+100', '188', 5],
  ])(
    'keeps stage %s showing %s’s frames from its strike',
    (stage, step, from) => {
      // A frame without its timeline position (pc), its tick moved by `shift`.
      const rest = (frame: object, shift = 0) => {
        const { t, ...other } = Object.fromEntries(
          Object.entries(frame).filter(([key]) => key !== 'pc'),
        ) as { t: number };
        return { ...other, t: t - shift };
      };
      const tail = own.scripts[step].frames
        .map((frame) => rest(frame, from))
        .filter((frame) => frame.t >= 0);
      expect(own.scripts[stage].frames.map((frame) => rest(frame))).toEqual(
        tail,
      );
    },
  );

  // CRASH INTRUDE's passes wait for a press of H, and a pass entered once the
  // round is decided drops to 17033 (global 15, which its first check reads),
  // so its landing must be the landing they end in.
  it('lands CRASH INTRUDE decided as its passes land, and has each pass check the round first and as its warning ends', () => {
    type Landing = {
      image: number;
      duration: number;
      dx: number;
      dy: number;
      flip_x?: boolean;
    };
    type Check = Record<string, number | string>;
    // What each frame draws and for how long, not where in its move.
    const frames = (key: string) =>
      (own.scripts[key].frames as unknown as Landing[]).map(
        ({ image, duration, dx, dy, flip_x }) => ({
          image,
          duration,
          dx,
          dy,
          flip_x,
        }),
      );
    const events = (key: string) =>
      own.scripts[key].events as unknown as Check[];
    const tail = frames('17033');
    for (const [key, from] of [
      ['17030', 21],
      ['17031', 18],
    ] as const)
      expect(tail, key).toEqual(frames(key).slice(from));
    // The first event of the two passes a press enters is a check that the
    // round is over (global 15 at 100); a branch ends the tick's events, so a
    // decided round plays none of the pass. The first pass is the move's own
    // start, and has none at tick 0.
    for (const key of ['17031', '17032'])
      expect(events(key)[0], key).toMatchObject({
        op: 'test',
        t: 0,
        selector: 0x8f,
        compare: 1,
        value: 100,
        action: 17033,
      });
    // And again as each pass's warning ends: a round decided during the
    // warning (the clock, a blow) plays no sweep or dive either, so the check
    // is the first event of the tick of the sweep's first box and of the dive's
    // place.
    for (const [key, t] of [
      ['17030', 75],
      ['17031', 51],
      ['17032', 51],
    ] as const)
      expect(events(key).filter((e) => e.t === t)[0], key).toMatchObject({
        op: 'test',
        selector: 0x8f,
        compare: 1,
        value: 100,
        action: 17033,
      });
    for (const key of ['17030', '17031', '17032'])
      expect(
        events(key).filter((e) => e.op === 'test'),
        key,
      ).toHaveLength(key === '17030' ? 1 : 2);
    expect(
      events('17033').filter((e) => e.op === 'command' || e.op === 'box'),
    ).toEqual([]);
  });

  it('keeps Counter Hit (174) and cuts Chage Character (37), the EX entry and the specials', () => {
    expect('174' in ryuko.scripts).toBe(true);
    const keep = playable(delta);
    expect(keep.has('174')).toBe(true);
    // The input checks into RYUKO's EX mode are cut; his specials' scripts
    // (MUSASHI 256, DRILL 207, DST 214, IORI 246) are not his.
    expect(spec.cutInputs).toEqual([37]);
    for (const action of ['256', '207', '214', '246', '204'])
      expect(keep.has(action), action).toBe(false);
  });

  it('turns every plain drawing into an image with its twin, the twins numbered after the moves', () => {
    const { twins } = exported.armour;
    // Every image that shows a plain drawing, and no other (the clips'
    // swapped images, 10000 on, are hurt or armoured ones).
    const plain = Object.entries(spec.images)
      .filter(([, drawing]) => drawing in armour.twins)
      .map(([image]) => Number(image))
      .sort((a, b) => a - b);
    expect(
      Object.keys(twins)
        .map(Number)
        .sort((a, b) => a - b),
    ).toEqual(plain);
    expect(plain.length).toBe(49);
    // Each twin is an image of his own (20000 on: the moves' drawings in
    // order of first appearance, then the twins no move shows, which take the
    // next numbers), one per twin drawing, of the twin's size.
    const images = new Map(own.images.map((image) => [image.index, image]));
    const numbers = new Set(Object.values(twins).map(([image]) => image));
    expect(numbers.size).toBe(new Set(Object.values(armour.twins)).size);
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(20000);
    expect(Math.max(...numbers)).toBe(
      Math.max(...[...images.keys()].filter((index) => index < 30000)),
    );
    // The shift puts the twin's ground and facing anchors on the plain
    // drawing's: the exporter's rule, worked out again from the anchors.
    for (const image of plain) {
      const [twin, dx, dy, dxFlipped, width, height] = twins[image];
      const name = spec.images[image];
      const [ax, ay] = anchors[name].anchor;
      const [w, h] = anchors[name].size;
      const [bx, by] = anchors[armour.twins[name]].anchor;
      const [v, u] = anchors[armour.twins[name]].size;
      const half = (n: number) => Math.floor(n / 2);
      expect([dx, dy, dxFlipped, width, height], `${image} ${name}`).toEqual([
        half(v) - bx - (half(w) - ax),
        u - by - (h - ay),
        bx - (v - half(v)) - (ax - (w - half(w))),
        v,
        u,
      ]);
      expect(images.get(twin), `${image}`).toMatchObject({ width, height });
    }
  });

  it('lists as hurt the images of his hit, air, tumble, fly, down and KO drawings, the KO lie too', () => {
    const named = new Set(armour.hurt);
    const expected = [
      ...Object.entries(spec.images).filter(([, d]) => named.has(d)),
      ...Object.values(spec.clipImages!).flatMap((images) =>
        Object.entries(images)
          .filter(([, d]) => named.has(d))
          .map(([image, d]) => [`${10000 + Number(image)}`, d]),
      ),
    ].map(([image]) => Number(image));
    // The crack's two clutch drawings (HPA-1010) are no plain drawing and so have
    // no twin: his own moves' images, hurt as the hit is (he clutches his head
    // bare, and the burst after them puts the armour on).
    const clutch = own.scripts['17150'].frames.slice(0, 2).map((f) => f.image);
    expect(clutch).toHaveLength(2);
    expect(exported.armour.hurt).toEqual(
      [...expected, ...clutch].sort((a, b) => a - b),
    );
    // The KO lie (63, shown by the knockdown too) is its own image: 10063.
    expect(exported.armour.hurt).toContain(10063);
    expect(exported.armour.hurt.length).toBeGreaterThan(8);
  });

  it('gives the crystal of every drawing that has one, by image, for the flash to play on', () => {
    const { crystals } = exported.armour;
    // The anchors' point (pixels from the drawing's top left, so inside its
    // size) for each image of a drawing, and the twins' images too.
    let found = 0;
    for (const [image, drawing] of Object.entries(spec.images)) {
      const point = anchors[drawing].crystal;
      expect(crystals[image], `${image} ${drawing}`).toEqual(point);
      if (!point) continue;
      found++;
      const [w, h] = anchors[drawing].size;
      expect(
        [point[0] >= 0 && point[0] < w, point[1] >= 0 && point[1] < h],
        `${image} ${drawing}`,
      ).toEqual([true, true]);
    }
    expect(found).toBeGreaterThan(60);
    for (const [twin] of Object.values(exported.armour.twins))
      expect(crystals[twin], `${twin}`).toBeDefined();
    // The flash's own frames are no body: no crystal.
    const flash = [armour.flash.on, armour.flash.off].flatMap((key) =>
      (own.scripts[`${key}`].frames as unknown as { image: number }[]).map(
        (frame) => frame.image,
      ),
    );
    expect(flash.length).toBeGreaterThan(0);
    for (const image of flash)
      expect(crystals[image], `${image}`).toBeUndefined();
  });

  it('passes the linger and the flash through, the flash being two of his own objects', () => {
    expect(exported.armour.linger).toBe(40);
    expect(exported.armour.flash).toEqual(armour.flash);
    for (const key of [armour.flash.on, armour.flash.off]) {
      const script = own.scripts[`${key}`];
      expect(script, `${key}`).toBeDefined();
      // Three drawings of three ticks, no events: an effect on his chest.
      expect(
        (script.frames as unknown as { duration: number }[]).map(
          (f) => f.duration,
        ),
      ).toEqual([3, 3, 3]);
      expect(script.events).toEqual([]);
    }
  });

  // HPA-1009: the guard that walks (authored.py guard_data; the rule is
  // src/game/rules/guardwalk.ts) and the mirrored frames of CRASH INTRUDE's
  // second pass.
  it('passes his guard that walks through: LANCE WALL, on E, four scripts of his', () => {
    expect(spec.guardWalk).toEqual({
      key: 'ex',
      raise: 17040,
      stance: 17041,
      walk: 17042,
      drop: 17043,
    });
    expect(exported.guardWalk).toEqual(spec.guardWalk);
    // E is a command key, and its entry (LANCE WALL, the 16th) enters the
    // raise: the rule only picks the scripts from there.
    expect(spec.game!.keys).toContainEqual(['ex', 16]);
    expect(new Set(actionsOf(own.commands.entries[15]))).toEqual(
      new Set([17040]),
    );
    for (const key of ['raise', 'stance', 'walk', 'drop'] as const)
      expect(own.scripts[`${spec.guardWalk![key]}`], key).toBeDefined();
    // No other fighter's export has one.
    expect(
      json<{ guardWalk?: unknown }>('src/game/generated/assets.json').guardWalk,
    ).toBeUndefined();
  });

  it('mirrors the frames of his second pass and no others of CRASH INTRUDE’s', () => {
    const flips = (key: string) =>
      (own.scripts[key].frames as unknown as { flip_x?: boolean; t: number }[])
        .filter((frame) => frame.flip_x)
        .map(({ t }) => t);
    expect(flips('17030')).toEqual([]);
    expect(flips('17032')).toEqual([]);
    // The second pass comes back the other way: its 16 flight frames only.
    expect(flips('17031')).toHaveLength(16);
  });

  // A mirrored frame is placed so its anchor stays on the point it would
  // stand on unmirrored (the image mirrors about its anchor, not about its
  // centre), and `at` is not mirrored: x is forward either way. Its dx is
  // `at.x + ax - (w - w // 2)`, where an unmirrored frame's is
  // `w // 2 - ax + at.x`.
  it('places a mirrored frame by its anchor, `at` unmirrored', () => {
    const { moves } = delta;
    const frames = own.scripts['17031'].frames as unknown as {
      flip_x?: boolean;
      dx: number;
      t: number;
    }[];
    let flipped = 0;
    moves['17031'].frames.forEach((frame, i) => {
      if (!('draw' in frame)) return;
      const {
        anchor: [ax],
        size: [w],
      } = anchors[frame.draw];
      const x = frame.at?.[0] ?? 0;
      expect(frames[i].flip_x ?? false, `${i}`).toBe(!!frame.flip);
      expect(frames[i].dx, `${i}`).toBe(
        frame.flip
          ? x + ax - (w - Math.floor(w / 2))
          : Math.floor(w / 2) - ax + x,
      );
      if (frame.flip) flipped++;
    });
    expect(flipped).toBe(16);
  });

  it('refuses a guard that walks that is empty or lacks a field, has a script that is no whole number, names a script he lacks or has a key that does not enter its raise, and a mirrored frame that is no drawing', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'guard-'));
    try {
      cpSync(dir, join(tmp, 'game'), { recursive: true });
      const refused = JSON.parse(
        python(
          [
            'import json, pathlib, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            ...ZOMA_TWINS_PY,
            `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
            'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
            'authored.PUBLIC.mkdir()',
            'authored.GENERATED.mkdir()',
            'donor = json.loads(pathlib.Path("src/game/generated/assets.json").read_text(encoding="utf8"))',
            'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
            'twins = {str(r): r for r, _ in ZOMA_TWINS.values()}',
            'spec_path, moves_path = tmp / "game/spec.json", tmp / "game/moves.json"',
            'base = json.loads(spec_path.read_text(encoding="utf8"))',
            'moves = json.loads(moves_path.read_text(encoding="utf8"))',
            'def run(change_spec=lambda b: None, change_moves=lambda m: None):',
            '    spec, mv = json.loads(json.dumps(base)), json.loads(json.dumps(moves))',
            '    change_spec(spec["guardWalk"])',
            '    change_moves(mv["moves"])',
            '    spec_path.write_text(json.dumps(spec), encoding="utf8")',
            '    moves_path.write_text(json.dumps(mv), encoding="utf8")',
            '    try:',
            '        authored.export_authored("delta", tmp / "game", {"ryuko": (json.loads(json.dumps(donor)), roots, twins)})',
            '    except SystemExit as exit:',
            '        return str(exit)',
            '    return "exported"',
            'def lacks(g): del g["walk"]',
            'def empty(g): g.clear()',
            'def text(g): g["walk"] = str(g["walk"])',
            'def lost(g): g["drop"] = 99999',
            'def key(g): g["key"] = "dash"',
            'def image(m): m["17030"]["frames"][3]["flip"] = True',
            'print(json.dumps(dict(good=run(), lacks=run(lacks), empty=run(empty), text=run(text), lost=run(lost), key=run(key), image=run(change_moves=image))))',
          ].join('\n'),
        ),
      ) as Record<string, string>;
      expect(refused.good).toBe('exported');
      expect(refused.lacks).toContain("guardWalk lacks ['walk']");
      // A block that is there is checked, however empty; only an omitted key
      // is no guard. A script's number is a number, not the text of one.
      expect(refused.empty).toContain(
        "guardWalk lacks ['key', 'raise', 'stance', 'walk', 'drop']",
      );
      expect(refused.text).toContain("guardWalk has ['walk']");
      expect(refused.text).toContain('not whole numbers');
      expect(refused.lost).toContain('99999');
      expect(refused.key).toContain(
        "key 'dash' does not press a command entry that enters its raise",
      );
      // CRASH INTRUDE's blank frame (an image, no drawing) exports as it is
      // (`good`): a `flip` is the one thing wrong with it here.
      expect(refused.image).toContain('move 17030 shows image 8191');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  // HPA-1009: the move memory (authored.py memory_data; the rule is
  // src/game/rules/memory.ts) and the tell, the colour swap his crystals take
  // while he is not free.
  it('passes his move memory through: three moves, learned the second time, the riposte, the spark, the slash and the swipe his own', () => {
    expect(spec.memory).toEqual({
      slots: 3,
      learnAt: 2,
      riposte: 17060,
      spark: 17061,
      slash: 17062,
      swipe: 17063,
      parry: { stance: 17064, ticks: 24, strike: 17065 },
      stockParry: { stance: 17180, ticks: 60, strike: 17181 },
      // Clips of his own (HPA-1011), which the export numbers as it numbers
      // the cues' (the numbers are checked in deltaSounds.test.ts).
      chime: 'shard-learned.wav',
      clang: 'catch-clang.wav',
      cut: 'shot-cut.wav',
      burn: 'shards-burn.wav',
      tell: 'dark',
      // His full recall and its payback (HPA-1010).
      recall: {
        ticks: 500,
        above: 165,
        payback: 17140,
        flash: 40,
        bonus: 25,
        max: 3,
        swap: 'white',
        glow: { mode: 0, r: 10, g: 10, b: 10, fade: 0 },
      },
    });
    // The export passes the rest as written and gives each clip the number of
    // one of his own sounds (20000 on).
    const memory = exported.memory!;
    const unnumbered = { chime: 0, clang: 0, cut: 0, burn: 0 };
    expect({ ...memory, ...unnumbered }).toEqual({
      ...spec.memory,
      ...unnumbered,
    });
    const numbers = [
      memory.chime,
      memory.clang,
      memory.cut,
      memory.burn,
    ] as number[];
    expect(new Set(numbers).size).toBe(4);
    for (const n of numbers)
      expect(own.sounds.find((s) => s.index === n)?.filename, `${n}`).toBe(
        `sounds/delta-${n}.wav`,
      );
    for (const key of ['riposte', 'spark', 'slash', 'swipe'] as const)
      expect(own.scripts[`${spec.memory![key]}`], key).toBeDefined();
    // The riposte's first box is how far it reaches (150 ahead: 75 + 75 wide),
    // 45 damage, kind 0x43 for no guard (0x40), chip and a hit that knocks down.
    const box = own.scripts['17060'].events.find((e) => e.op === 'box')!;
    expect(box).toMatchObject({ x: 75, w: 75, kind: 67, damage: 45 });
    // The spark and the slash are his own objects, like the armour's flash;
    // the swipe is a move of his, on his armoured drawings `cut-1` and `cut-2`,
    // that the rule plays: it spawns nothing, since the rule spawns the slash.
    expect(delta.moves['17061'].own).toBe(true);
    expect(delta.moves['17062'].own).toBe(true);
    expect(delta.moves['17063'].own).toBeUndefined();
    expect(
      delta.moves['17063'].frames.flatMap((f) => ('draw' in f ? [f.draw] : [])),
    ).toEqual(['cut-1', 'cut-2']);
    expect(own.scripts['17063'].events).toEqual([]);
    // No other fighter's export has a memory.
    expect(
      json<{ memory?: unknown }>('src/game/generated/assets.json').memory,
    ).toBeUndefined();
    for (const other of ['shuwa', 'toppa'])
      expect(
        json<{ memory?: unknown }>(`src/game/generated/${other}.json`).memory,
        other,
      ).toBeUndefined();
  });

  it('swaps both crystals dark, from the drawings’ own colours, and no other colour of his', () => {
    expect(spec.swaps).toEqual({
      dark: { '38e068': '2a4838', '18a048': '182c20' },
      // The full recall's (HPA-1010): the same two greens, near white.
      white: { '38e068': 'f8fff8', '18a048': 'b8c8c0' },
      // BLASTER's (HPA-1010): the shoulder vents' two greys light green.
      vents: { '606078': '78f8a0', '383850': '38e068' },
    });
    // The export reads them as numbers (0xrrggbb), from the colour to the
    // colour: the cord's and the helmet brow's, the only two he turns.
    expect(exported.swaps!.colors.dark).toEqual([
      [0x38e068, 0x2a4838],
      [0x18a048, 0x182c20],
    ]);
    expect(exported.swaps!.colors.white).toEqual([
      [0x38e068, 0xf8fff8],
      [0x18a048, 0xb8c8c0],
    ]);
    expect(exported.swaps!.colors.vents).toEqual([
      [0x606078, 0x78f8a0],
      [0x383850, 0x38e068],
    ]);
    // BLASTER wears the vents with either crystal swap as one swap that has
    // the pairs of both, each from the drawing's own colours: the vents' lit
    // shadow is the crystals' light colour (38e068), so one swap run on the
    // other's output would darken it (the owner's review of the art, 6 Dec).
    for (const crystal of ['dark', 'white'])
      expect(exported.swaps!.colors[`${crystal}+vents`]).toEqual([
        ...exported.swaps!.colors[crystal],
        ...exported.swaps!.colors.vents,
      ]);
    expect(Object.keys(exported.swaps!.colors).sort()).toEqual([
      'dark',
      'dark+vents',
      'vents',
      'white',
      'white+vents',
    ]);
    // The swap lists the drawings that wear one of the two (HPA-1009's tell
    // is checked against the drawings themselves in deltaMemory.test.ts).
    expect(exported.swaps!.images.length).toBeGreaterThan(100);
  });

  it('keeps the crystals’ greens in every colour scheme and picks dark colours no scheme and no drawing of his has', () => {
    const { colors } = json<{ colors: Record<string, string[]> }>(
      'art/delta/game/ui/palettes.json',
    );
    // The schemes recolour the drawings; the swap reads the colour a drawing
    // shows then, so the greens must be the same in all eight.
    for (const green of Object.keys(spec.swaps!.dark))
      expect(new Set(colors[green]), green).toEqual(new Set([green]));
    const taken = new Set([
      ...Object.keys(colors),
      ...Object.values(colors).flat(),
    ]);
    for (const dark of Object.values(spec.swaps!.dark))
      expect(taken.has(dark), dark).toBe(false);
  });

  itWithArt(
    'wears the crystals in his drawings and the dark colours in none',
    () => {
      const dark = Object.values(spec.swaps!.dark).map((c) => parseInt(c, 16));
      const green = Object.keys(spec.swaps!.dark).map((c) => parseInt(c, 16));
      const files = own.images
        .filter((image) => image.filename.startsWith('delta/'))
        .map((image) => image.filename);
      // The pixels of each exported image (PIL, as the exporter writes them).
      const seen = JSON.parse(
        python(
          [
            'import json, sys',
            'from PIL import Image',
            `files = ${JSON.stringify(files)}`,
            'out = {}',
            'for f in files:',
            '    im = Image.open("public/assets/" + f).convert("RGBA")',
            '    out[f] = sorted({(r << 16) | (g << 8) | b for _, (r, g, b, a) in im.getcolors(1 << 24) if a == 255})',
            'print(json.dumps(out))',
          ].join('\n'),
        ),
      ) as Record<string, number[]>;
      for (const [file, colours] of Object.entries(seen))
        for (const colour of dark)
          expect(colours.includes(colour), `${file} ${colour}`).toBe(false);
      // Many of his drawings show the cord or the brow.
      expect(
        Object.values(seen).filter((colours) =>
          green.some((colour) => colours.includes(colour)),
        ).length,
      ).toBeGreaterThan(50);
    },
  );

  it('refuses a memory that is empty or lacks a field, has one that is no whole number or too many slots, names a script or a clip he lacks, a riposte with no box, a tell that is no swap and a setting that is none', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'memory-'));
    try {
      cpSync(dir, join(tmp, 'game'), { recursive: true });
      const refused = JSON.parse(
        python(
          [
            'import json, pathlib, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            ...ZOMA_TWINS_PY,
            `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
            'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
            'authored.PUBLIC.mkdir()',
            'authored.GENERATED.mkdir()',
            'donor = json.loads(pathlib.Path("src/game/generated/assets.json").read_text(encoding="utf8"))',
            'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
            'twins = {str(r): r for r, _ in ZOMA_TWINS.values()}',
            'spec_path, moves_path = tmp / "game/spec.json", tmp / "game/moves.json"',
            'base = json.loads(spec_path.read_text(encoding="utf8"))',
            'moves = json.loads(moves_path.read_text(encoding="utf8"))',
            'def run(change_memory=lambda m: None, change_moves=lambda m: None):',
            '    spec, mv = json.loads(json.dumps(base)), json.loads(json.dumps(moves))',
            '    change_memory(spec["memory"])',
            '    change_moves(mv["moves"])',
            '    spec_path.write_text(json.dumps(spec), encoding="utf8")',
            '    moves_path.write_text(json.dumps(mv), encoding="utf8")',
            '    try:',
            '        authored.export_authored("delta", tmp / "game", {"ryuko": (json.loads(json.dumps(donor)), roots, twins)})',
            '    except SystemExit as exit:',
            '        return str(exit)',
            '    return "exported"',
            'def lacks(m): del m["learnAt"]',
            'def zero(m): m["slots"] = 0',
            'def six(m): m["slots"] = 6',
            'def empty(m): m.clear()',
            'def fraction(m): m["learnAt"] = 1.5',
            'def lost(m): m["spark"] = 99999',
            'def no_slash(m): del m["slash"]',
            'def sound(m): m["clang"] = "no-such-clip.wav"',
            'def number(m): m["chime"] = 45',
            'def swap(m): m["tell"] = "no-such-swap"',
            'def extra(m): m["reach"] = 150',
            'def no_box(mv): mv["17060"] = dict(mv["17060"], events=[e for e in mv["17060"]["events"] if e["op"] != "box"])',
            'def clear_parry(mv): mv["17065"]["events"] = [{"t": 0, "op": "box"}]',
            'def parry_empty(m): m["parry"]["ticks"] = 0',
            'def parry_late(m): m["parry"]["strike"] = m["riposte"]',
            'def r_lacks(m): del m["recall"]["bonus"]',
            'def r_zero(m): m["recall"]["ticks"] = 0',
            'def r_extra(m): m["recall"]["speed"] = 2',
            'def r_lost(m): m["recall"]["payback"] = 99999',
            'def r_swap(m): m["recall"]["swap"] = "no-such-swap"',
            'def r_glow(m): m["recall"]["glow"] = dict(mode=0, r=10)',
            'def r_none(m): del m["recall"]',
            'print(json.dumps(dict(good=run(), lacks=run(lacks), empty=run(empty), zero=run(zero), six=run(six), fraction=run(fraction), lost=run(lost), sound=run(sound), number=run(number), swap=run(swap), extra=run(extra), box=run(change_moves=no_box), slash=run(no_slash), parry_clear=run(change_moves=clear_parry), parry_empty=run(parry_empty), parry_late=run(parry_late), r_lacks=run(r_lacks), r_zero=run(r_zero), r_extra=run(r_extra), r_lost=run(r_lost), r_swap=run(r_swap), r_glow=run(r_glow), r_none=run(r_none))))',
          ].join('\n'),
        ),
      ) as Record<string, string>;
      expect(refused.good).toBe('exported');
      expect(refused.lacks).toContain("memory lacks ['learnAt']");
      expect(refused.zero).toContain("['slots']");
      expect(refused.zero).toContain('not whole numbers from 1');
      // The HUD's row holds five shards at most; a block that is there is
      // checked, however empty.
      expect(refused.six).toContain('keeps 6 moves');
      expect(refused.six).toContain('5 shards');
      expect(refused.empty).toContain(
        "memory lacks ['slots', 'learnAt', 'riposte', 'spark', 'slash', 'swipe', 'chime', 'clang', 'cut', 'burn']",
      );
      expect(refused.fraction).toContain("['learnAt']");
      expect(refused.lost).toContain('99999');
      expect(refused.slash).toContain("memory lacks ['slash']");
      // A sound is a clip of his sound/ folder, not a donor's number.
      expect(refused.sound).toContain("plays the clips ['no-such-clip.wav']");
      expect(refused.number).toContain('plays the clips [45]');
      expect(refused.swap).toContain('not one of its swaps');
      expect(refused.extra).toContain("['reach']");
      expect(refused.box).toContain('has no box');
      expect(refused.parry_clear).toContain('immediate hit box');
      expect(refused.parry_empty).toContain('positive integers');
      expect(refused.parry_late).toContain('immediate hit box');
      // The full recall (HPA-1010) is optional, and checked when there.
      expect(refused.r_none).toBe('exported');
      expect(refused.r_lacks).toContain("recall lacks ['bonus']");
      expect(refused.r_zero).toContain("['ticks']");
      expect(refused.r_zero).toContain('not whole numbers from 1');
      expect(refused.r_extra).toContain("['speed']");
      expect(refused.r_lost).toContain('99999');
      expect(refused.r_swap).toContain('not one of its swaps');
      expect(refused.r_glow).toContain('whole numbers for');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('refuses a phase that lacks its mark or move, names a script, swap or table he lacks, fills the gauge beyond his stocks, sets a memory he lacks or one that shrinks his own, an armour he lacks, two swaps that recolour one colour, a move with no phase event, an aura that reaches what the spec cuts and a setting that is none', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'phase-'));
    try {
      cpSync(dir, join(tmp, 'game'), { recursive: true });
      const refused = JSON.parse(
        python(
          [
            'import json, pathlib, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            ...ZOMA_TWINS_PY,
            `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
            'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
            'authored.PUBLIC.mkdir()',
            'authored.GENERATED.mkdir()',
            'donor = json.loads(pathlib.Path("src/game/generated/assets.json").read_text(encoding="utf8"))',
            'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
            'twins = {str(r): r for r, _ in ZOMA_TWINS.values()}',
            'spec_path, moves_path = tmp / "game/spec.json", tmp / "game/moves.json"',
            'base = json.loads(spec_path.read_text(encoding="utf8"))',
            'moves = json.loads(moves_path.read_text(encoding="utf8"))',
            'def run(change=lambda s: None, change_moves=lambda m: None):',
            '    spec, mv = json.loads(json.dumps(base)), json.loads(json.dumps(moves))',
            '    change(spec)',
            '    change_moves(mv["moves"])',
            '    spec_path.write_text(json.dumps(spec), encoding="utf8")',
            '    moves_path.write_text(json.dumps(mv), encoding="utf8")',
            '    try:',
            '        authored.export_authored("delta", tmp / "game", {"ryuko": (json.loads(json.dumps(donor)), roots, twins)})',
            '    except SystemExit as exit:',
            '        return str(exit)',
            '    return "exported"',
            'def lacks(s): del s["phase"]["move"]',
            'def empty(s): s["phase"].clear()',
            'def zero(s): s["phase"]["at"] = 0',
            'def lost(s): s["phase"]["move"] = 99999',
            'def aura(s): s["phase"]["aura"] = 99999',
            'def cut_aura(s): s["phase"]["aura"] = s["cutInputs"][0]',
            'def many(s): s["phase"]["stocks"] = 9',
            'def tint(s): s["phase"]["tint"] = dict(mode=0, r=1)',
            'def swap(s): s["phase"]["swap"] = "no-such-swap"',
            'def tell(s): s["phase"]["swap"] = s["memory"]["tell"]',
            'def slots(s): s["phase"]["memory"]["slots"] = 6',
            'def shrink(s): s["phase"]["memory"]["slots"] = s["memory"]["slots"] - 1',
            'def no_memory(s): del s["memory"]',
            'def flag(s): s["phase"]["guard"] = 0',
            'def no_armour(s): del s["armour"]',
            'def extra(s): s["phase"]["reach"] = 1',
            'def cpu(s): s["phase"]["cpu"] = [dict(flags=0, probability=1, min=0, max=9, steps=[dict(command=99, a=0, b=0)])]',
            'def cpu_steps(s): s["phase"]["cpu"] = [dict(flags=0, probability=1, min=0, max=9, steps=[dict(a=0, b=0)])]',
            // SCWU-81: a CPU entry's `needs` and `during`, in either table.
            'def row(during, **rest): return dict(flags=0, probability=1, min=0, max=9, steps=[dict(direction=0, command=base["commands"]["keep"][0], duration=1, during=during)], **rest)',
            'def asks(s): s["phase"]["cpu"] = [row([17150], needs="hole")]',
            'def asks_mood(s): s["phase"]["cpu"] = [row([17150], needs="mood")]',
            'def own_during(s): s["cpu"] = [row([99999])]',
            'def clash(s): s["swaps"]["dark"]["606078"] = "000000"',
            'def no_event(mv): mv["17150"]["events"] = [e for e in mv["17150"]["events"] if e["op"] != "phase"]',
            'def none(s): del s["phase"]',
            'out = dict(good=run(), lacks=run(lacks), empty=run(empty), zero=run(zero), lost=run(lost), aura=run(aura), cut_aura=run(cut_aura), many=run(many), tint=run(tint), swap=run(swap), tell=run(tell), slots=run(slots), shrink=run(shrink), flag=run(flag), no_armour=run(no_armour), extra=run(extra), cpu=run(cpu), cpu_steps=run(cpu_steps), asks=run(asks), asks_mood=run(asks_mood), own_during=run(own_during), clash=run(clash), no_event=run(change_moves=no_event), no_memory=run(no_memory), none=run(none))',
            'print(json.dumps(out))',
          ].join('\n'),
        ),
      ) as Record<string, string>;
      expect(refused.good).toBe('exported');
      expect(refused.none).toBe('exported');
      expect(refused.lacks).toContain("phase lacks ['move']");
      expect(refused.empty).toContain("phase lacks ['at', 'move']");
      expect(refused.zero).toContain('not whole numbers from 1');
      expect(refused.lost).toContain('99999');
      expect(refused.aura).toContain('99999');
      // The aura is a script the phase plays like its move, whoever's it is, so
      // what the spec cuts is found in it (it is not pruned from his own).
      expect(refused.cut_aura).toContain('still reaches');
      expect(refused.many).toContain('more than the');
      expect(refused.tint).toContain('whole numbers for');
      expect(refused.swap).toContain('not one of its swaps');
      expect(refused.tell).toContain('also a swap another rule asks for');
      expect(refused.slots).toContain('keeps 6 moves');
      // A phase may grow his row (DELTA's 3 to 5), never shrink it: the moves
      // he holds past the new row would still answer, and not be shown.
      expect(refused.shrink).toContain('fewer than the 3 he holds');
      expect(refused.flag).toContain('not true or false');
      expect(refused.no_armour).toContain('keeps an armour he lacks');
      expect(refused.extra).toContain("['reach']");
      expect(refused.cpu).toContain('presses [99]');
      // A step with no command is refused with a message, not a KeyError.
      expect(refused.cpu_steps).toContain('press no command');
      // A phase's entry may ask of its fighter and wait on its move, as the
      // spec's may (SCWU-81), and both tables are checked.
      expect(refused.asks).toBe('exported');
      expect(refused.asks_mood).toContain('needs "mood"');
      expect(refused.own_during).toContain('during names [99999]');
      // The swap the phase wears next to another cannot recolour a colour that
      // one recolours too: the pair would be ambiguous.
      expect(refused.clash).toContain("swaps 'dark' and 'vents' both recolour");
      expect(refused.clash).toContain('606078');
      // His move must carry the event that puts him in the phase: without it
      // he would be safe through the move and never enter the phase.
      expect(refused.no_event).toContain('has no `phase` event');
      // Without his memory there is none for a phase to change.
      expect(refused.no_memory).toContain(
        'phase sets a memory, which he lacks',
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('refuses an echo that lacks a setting, names a script he lacks, starts on a script that is no step, gives a percent beyond 100 or a ready tick that is none, and a move that makes one with no echo block', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'echo-'));
    try {
      cpSync(dir, join(tmp, 'game'), { recursive: true });
      const refused = JSON.parse(
        python(
          [
            'import json, pathlib, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            ...ZOMA_TWINS_PY,
            `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
            'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
            'authored.PUBLIC.mkdir()',
            'authored.GENERATED.mkdir()',
            'donor = json.loads(pathlib.Path("src/game/generated/assets.json").read_text(encoding="utf8"))',
            'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
            'twins = {str(r): r for r, _ in ZOMA_TWINS.values()}',
            'spec_path = tmp / "game/spec.json"',
            'base = json.loads(spec_path.read_text(encoding="utf8"))',
            'def run(change=lambda s: None):',
            '    spec = json.loads(json.dumps(base))',
            '    change(spec)',
            '    spec_path.write_text(json.dumps(spec), encoding="utf8")',
            '    try:',
            '        authored.export_authored("delta", tmp / "game", {"ryuko": (json.loads(json.dumps(donor)), roots, twins)})',
            '    except SystemExit as exit:',
            '        return str(exit)',
            '    return "exported"',
            'def lacks(s): del s["echo"]["damage"]',
            'def extra(s): s["echo"]["reach"] = 1',
            'def window(s): s["echo"]["window"] = 0',
            'def percent(s): s["echo"]["damage"] = 101',
            'def tint(s): s["echo"]["tint"] = dict(mode=0, r=1)',
            'def empty(s): s["echo"]["moves"] = []',
            'def lost(s): s["echo"]["moves"][1]["steps"].append(99999)',
            'def starts(s): s["echo"]["moves"][1]["starts"] = [17012, 17011]',
            'def move(s): s["echo"]["moves"][1]["reach"] = 1',
            'def ready(s): s["echo"]["moves"][3]["ready"] = {"17033": 5, "5": 1}',
            'def late(s): s["echo"]["moves"][3]["ready"] = {"17030": -1}',
            'def none(s): del s["echo"]',
            'out = dict(good=run(), lacks=run(lacks), extra=run(extra), window=run(window), percent=run(percent), tint=run(tint), empty=run(empty), lost=run(lost), starts=run(starts), move=run(move), ready=run(ready), late=run(late), none=run(none))',
            'print(json.dumps(out))',
          ].join('\n'),
        ),
      ) as Record<string, string>;
      expect(refused.good).toBe('exported');
      expect(refused.lacks).toContain("echo lacks ['damage']");
      expect(refused.extra).toContain("['reach']");
      expect(refused.window).toContain('not a whole number from 1');
      expect(refused.percent).toContain('not a whole percent from 1 to 100');
      expect(refused.tint).toContain('whole numbers for');
      expect(refused.empty).toContain('not a list of moves');
      expect(refused.lost).toContain('99999');
      expect(refused.starts).toContain('which are not steps');
      expect(refused.move).toContain("['reach']");
      expect(refused.ready).toContain('not ticks (from 0)');
      expect(refused.late).toContain('not ticks (from 0)');
      // His ECHO makes one: without the block it has nothing to repeat.
      expect(refused.none).toContain('needs an echo block');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  // HPA-1011: spec.json `volumes`, a clip's volume the mixer plays it at.
  it('passes a clip’s volume through by its number, and refuses a volume that is no number from 0 to 1, a clip nothing plays and a map that is none', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'volumes-'));
    try {
      cpSync(dir, join(tmp, 'game'), { recursive: true });
      const refused = JSON.parse(
        python(
          [
            'import json, pathlib, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            ...ZOMA_TWINS_PY,
            `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
            'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
            'authored.PUBLIC.mkdir()',
            'authored.GENERATED.mkdir()',
            'donor = json.loads(pathlib.Path("src/game/generated/assets.json").read_text(encoding="utf8"))',
            'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
            'twins = {str(r): r for r, _ in ZOMA_TWINS.values()}',
            'spec_path = tmp / "game/spec.json"',
            'base = json.loads(spec_path.read_text(encoding="utf8"))',
            'def run(change=lambda s: None):',
            '    spec = json.loads(json.dumps(base))',
            '    change(spec)',
            '    spec_path.write_text(json.dumps(spec), encoding="utf8")',
            '    try:',
            '        authored.export_authored("delta", tmp / "game", {"ryuko": (json.loads(json.dumps(donor)), roots, twins)})',
            '    except SystemExit as exit:',
            '        return str(exit)',
            '    return "exported"',
            'def loud(s): s["volumes"]["lance-thrust.wav"] = 1.5',
            'def negative(s): s["volumes"]["join.wav"] = -0.1',
            'def text(s): s["volumes"]["join.wav"] = "0.5"',
            'def flag(s): s["volumes"]["join.wav"] = True',
            'def silent(s): s["volumes"]["join.wav"] = 0',
            'def lost(s): s["volumes"]["no-such-clip.wav"] = 0.5',
            'def unplayed(s): s["cues"] = [c for c in s["cues"] if c.get("clip") != "join.wav"]',
            'def memory(s): s["volumes"]["shard-learned.wav"] = 0.5',
            'def listed(s): s["volumes"] = [0.5]',
            'def none(s): del s["volumes"]',
            // voice-heavy.wav is the sound of 6, 10 and 12 (spec.json `sounds`),
            // which none of his `volumes` names.
            'def heavy(s): s["volumes"]["voice-heavy.wav"] = 0.4',
            'out = dict(good=run(), loud=run(loud), negative=run(negative), text=run(text), flag=run(flag), silent=run(silent), lost=run(lost), unplayed=run(unplayed), memory=run(memory), listed=run(listed), none=run(none))',
            'out["heavy"] = run(heavy)',
            'out["heavyVolumes"] = json.loads((authored.GENERATED / "delta.json").read_text(encoding="utf8"))["soundVolumes"]',
            'print(json.dumps(out))',
          ].join('\n'),
        ),
      ) as Record<string, string> & { heavyVolumes: Record<string, number> };
      expect(refused.good).toBe('exported');
      expect(refused.loud).toContain('"lance-thrust.wav": 1.5');
      expect(refused.loud).toContain('not numbers from 0 to 1');
      expect(refused.negative).toContain('not numbers from 0 to 1');
      expect(refused.text).toContain('not numbers from 0 to 1');
      expect(refused.flag).toContain('not numbers from 0 to 1');
      // Silent is a volume; a clip that no cue or memory plays is no clip.
      expect(refused.silent).toBe('exported');
      expect(refused.lost).toContain("name ['no-such-clip.wav']");
      expect(refused.unplayed).toContain("name ['join.wav']");
      // A memory's clip is played too.
      expect(refused.memory).toBe('exported');
      expect(refused.listed).toContain('not an object');
      // The map is optional: with none the export lowers nothing.
      expect(refused.none).toBe('exported');
      // A clip that `sounds` maps from several numbers is lowered under each
      // of them, beside the volumes he names for his own clips.
      expect(refused.heavy).toBe('exported');
      expect(
        Object.entries(spec.sounds!)
          .filter(([, clip]) => clip === 'voice-heavy.wav')
          .map(([n]) => n),
      ).toEqual(['6', '10', '12']);
      expect(refused.heavyVolumes).toMatchObject({ 6: 0.4, 10: 0.4, 12: 0.4 });
      expect(Object.keys(refused.heavyVolumes)).toHaveLength(
        Object.keys(exported.soundVolumes!).length + 3,
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  // HPA-1011: a cue with `replace` and no clip, which silences the donor's
  // voice he has no clip for (DELTA's intro name call, RYUKO's 45).
  it('silences a sound that a cue replaces with no clip, and refuses one that names no sound, a tick without it and a cue with nothing to do', () => {
    // The spec's cue: his entrance plays none of RYUKO's name call (45), which
    // her own scripts, and every other of his scripts, still cue.
    const silence = spec.cues!.find((cue) => !cue.clip)!;
    expect(silence.replace).toBe(45);
    for (const [key, t] of Object.entries(silence.at)) {
      const sounds = (who: Export) =>
        (who.scripts[key].events as (Event & { t: number; index: number })[])
          .filter((e) => e.op === 'sound' && e.t === t)
          .map((e) => e.index);
      expect(sounds(ryuko), key).toEqual([45]);
      expect(sounds(own), key).toEqual([]);
    }
    const tmp = mkdtempSync(join(tmpdir(), 'silence-'));
    try {
      cpSync(dir, join(tmp, 'game'), { recursive: true });
      const refused = JSON.parse(
        python(
          [
            'import json, pathlib, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            ...ZOMA_TWINS_PY,
            `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
            'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
            'authored.PUBLIC.mkdir()',
            'authored.GENERATED.mkdir()',
            'donor = json.loads(pathlib.Path("src/game/generated/assets.json").read_text(encoding="utf8"))',
            'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
            'twins = {str(r): r for r, _ in ZOMA_TWINS.values()}',
            'spec_path = tmp / "game/spec.json"',
            'base = json.loads(spec_path.read_text(encoding="utf8"))',
            'def run(change=lambda s: None):',
            '    spec = json.loads(json.dumps(base))',
            '    change(spec)',
            '    spec_path.write_text(json.dumps(spec), encoding="utf8")',
            '    try:',
            '        authored.export_authored("delta", tmp / "game", {"ryuko": (json.loads(json.dumps(donor)), roots, twins)})',
            '    except SystemExit as exit:',
            '        return str(exit)',
            '    return "exported"',
            'def silence(s): return next(c for c in s["cues"] if "clip" not in c)',
            'def other(s): silence(s)["replace"] = 44',
            'def late(s): silence(s)["at"]["32"] = 210',
            'def nothing(s): del silence(s)["replace"]',
            'def lost(s): silence(s)["at"]["99999"] = 0',
            'out = dict(good=run(), other=run(other), late=run(late), nothing=run(nothing), lost=run(lost))',
            'print(json.dumps(out))',
          ].join('\n'),
        ),
      ) as Record<string, string>;
      expect(refused.good).toBe('exported');
      expect(refused.other).toContain('finds no sound 44 at 32 211');
      expect(refused.late).toContain('finds no sound 45 at 32 210');
      expect(refused.nothing).toContain('has no clip and replaces no sound');
      expect(refused.lost).toContain('names 99999 at 0, which it lacks');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('refuses a veto, or a stock event that refuses, that is not on its move’s first tick: the match reads them as the command enters and ignores them after', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'veto-'));
    try {
      cpSync(dir, join(tmp, 'game'), { recursive: true });
      const refused = JSON.parse(
        python(
          [
            'import json, pathlib, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            ...ZOMA_TWINS_PY,
            `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
            'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
            'authored.PUBLIC.mkdir()',
            'authored.GENERATED.mkdir()',
            'donor = json.loads(pathlib.Path("src/game/generated/assets.json").read_text(encoding="utf8"))',
            'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
            'twins = {str(r): r for r, _ in ZOMA_TWINS.values()}',
            'moves_path = tmp / "game/moves.json"',
            'moves = json.loads(moves_path.read_text(encoding="utf8"))',
            'def run(change=lambda m: None):',
            '    mv = json.loads(json.dumps(moves))',
            '    change(mv["moves"])',
            '    moves_path.write_text(json.dumps(mv), encoding="utf8")',
            '    try:',
            '        authored.export_authored("delta", tmp / "game", {"ryuko": (json.loads(json.dumps(donor)), roots, twins)})',
            '    except SystemExit as exit:',
            '        return str(exit)',
            '    return "exported"',
            'def event(m, op): return next(e for e in m["17170"]["events"] if e["op"] == op)',
            'def late_veto(m): event(m, "veto")["t"] = 1',
            'def late_refuse(m): event(m, "stock").update(refuse=True, t=1)',
            'def refuse_at_least(m): event(m, "stock").update(refuse=True, atLeast=True)',
            'out = dict(good=run(), late_veto=run(late_veto), late_refuse=run(late_refuse), refuse_at_least=run(refuse_at_least))',
            'print(json.dumps(out))',
          ].join('\n'),
        ),
      ) as Record<string, string>;
      expect(refused.good).toBe('exported');
      expect(refused.late_veto).toContain('not on its first tick');
      expect(refused.late_refuse).toContain('not on its first tick');
      expect(refused.refuse_at_least).toContain('refuses only a stock it pays');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('refuses an armour that names a drawing it lacks, a plain or twin drawing that is hurt too, a negative linger and a flash that is no move of his', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'armour-'));
    try {
      cpSync(dir, join(tmp, 'game'), { recursive: true });
      const refused = JSON.parse(
        python(
          [
            'import json, pathlib, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            ...ZOMA_TWINS_PY,
            `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
            'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
            'authored.PUBLIC.mkdir()',
            'authored.GENERATED.mkdir()',
            'donor = json.loads(pathlib.Path("src/game/generated/assets.json").read_text(encoding="utf8"))',
            'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
            'twins = {str(r): r for r, _ in ZOMA_TWINS.values()}',
            'base = json.loads((tmp / "game/spec.json").read_text(encoding="utf8"))',
            'def run(change):',
            '    block = json.loads(json.dumps(base["armour"]))',
            '    change(block)',
            '    (tmp / "game/spec.json").write_text(json.dumps(dict(base, armour=block)), encoding="utf8")',
            '    try:',
            '        authored.export_authored("delta", tmp / "game", {"ryuko": (json.loads(json.dumps(donor)), roots, twins)})',
            '    except SystemExit as exit:',
            '        return str(exit)',
            '    return "exported"',
            'def lost(b): b["twins"]["idle"] = "no-such-drawing"',
            'def clash(b): b["hurt"].append("idle")',
            'def flash(b): b["flash"]["on"] = 99999',
            'def donors(b): b["flash"]["off"] = 174',
            'def twin(b): b["hurt"].append(next(iter(b["twins"].values())))',
            'def linger(b): b["linger"] = -1',
            'print(json.dumps(dict(good=run(lambda b: None), lost=run(lost), clash=run(clash), flash=run(flash), donors=run(donors), twin=run(twin), linger=run(linger))))',
          ].join('\n'),
        ),
      ) as Record<string, string>;
      expect(refused.good).toBe('exported');
      expect(refused.lost).toContain("armour names ['no-such-drawing']");
      expect(refused.clash).toContain('both plain and hurt');
      expect(refused.flash).toContain('flash names');
      expect(refused.flash).toContain('99999');
      // A script of the donor's (Counter Hit, 174) is a script of his, but no
      // move of his: the flash is his own.
      expect(refused.donors).toContain('not moves of his');
      expect(refused.donors).toContain('174');
      expect(refused.twin).toContain('both a twin and hurt');
      // -1 would make the rule's linger count end at once: no armour at all.
      expect(refused.linger).toContain('linger -1');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('holds his drawings where RYUKO’s held poses held his', () => {
    const { held, unplaced } = placedHeld(delta);
    expect(held.length).toBeGreaterThan(5);
    // The images his frames do not place: 422, shown only held, and 33, which
    // only RYUKO's punch 1 frames show (his punches show his own drawings).
    expect(unplaced).toEqual([422, 33]);
  });
});

// TOPPA's export against her moves (HPA-1265) and CHUNG's, her donor's: what
// is hers alone.
describe("TOPPA's authored export", () => {
  const { spec, moves, donor: chung, own: toppa } = fighter('toppa');

  it('keeps only entries CHUNG has, with her own moves under his numbers', () => {
    // Not his EX entry (13, `--TYPE--`), nor any other he has and she does
    // not keep.
    expect(spec.commands.keep).not.toContain(13);
    expect(actionsOf(chung.commands.entries[12]).length).toBeGreaterThan(0);
    expect(actionsOf(toppa.commands.entries[12])).toEqual([]);
    // Her basic attacks (181 to 222) are his scripts' numbers; her skills
    // and what they spawn (16001 up, HPA-1267) are numbers his lack.
    for (const key of Object.keys(moves))
      expect(`${key.split('+')[0]}` in chung.scripts, key).toBe(
        Number(key.split('+')[0]) < 16000,
      );
    // Her guards reach his Counter Hit (177), which shows her backhand.
    expect(playable(fighter('toppa')).has('177')).toBe(true);
  });

  it('cuts his Change EX (35), and every input check that enters it', () => {
    expect(spec.cutInputs).toEqual([35]);
  });

  it('cuts his costume spawn from flattened and display-frame events', () => {
    type Event = { op?: string; action?: number };
    const eventsOf = (frame: { events?: Event[] }) => frame.events ?? [];
    for (const script of Object.values(toppa.scripts)) {
      expect(script.events).not.toContainEqual(
        expect.objectContaining({ op: 'spawn', action: 36 }),
      );
      for (const frame of script.frames)
        expect(eventsOf(frame as { events?: Event[] })).not.toContainEqual(
          expect.objectContaining({ op: 'spawn', action: 36 }),
        );
    }
    for (const frames of Object.values(toppa.clips))
      for (const frame of frames)
        expect(eventsOf(frame as { events?: Event[] })).not.toContainEqual(
          expect.objectContaining({ op: 'spawn', action: 36 }),
        );
  });

  // The held poses that her drawings stand in for are CHUNG's. Images no
  // normal frame of hers places: 199, which he only shows held, and 136, which
  // only his punch 1 frames show since her own punches show her drawings.
  it('holds her drawings where his held poses held his', () => {
    const { held, unplaced } = placedHeld(fighter('toppa'));
    expect(held.map((f) => f.image)).toEqual([
      201, 203, 202, 205, 207, 113, 202, 203, 199, 201, 208, 202, 136,
    ]);
    expect(unplaced).toEqual([199, 136]);
  });

  it('centres air hits, sweeps and knockouts on the same launch anchor', () => {
    for (const clip of [
      'airHit',
      'airHitHeavy',
      'sweep',
      'launchAway',
      'ko',
      'koAgain',
    ]) {
      expect(toppa.clips[clip][0], clip).toMatchObject({ image: 202, dx: 7 });
    }
    expect(toppa.clips.sweep.slice(0, 3)).toMatchObject([
      { dx: 7 },
      { dx: -3 },
      { dx: 7 },
    ]);
  });

  // Her sprites anchor on her soles, but his air and flight images hover above
  // his position point (the dy of the image's first placement, as the
  // exporter takes it: placedFirst, scripts, clips, then idle), so a
  // drawing standing in for one takes its sprite's anchor moved down by that
  // hover, and lands where his image stood (game_art.py). One anchor serves
  // all of a drawing's images, so images that hover alike share a drawing and
  // the odd one takes a copy of its own (same pixels).
  it('grounds the flat KO and keeps the original offsets for other poses', () => {
    const F = fighter('toppa');
    const { dir, spec, anchors, donor } = F;
    const sprites = json<Anchors>('art/toppa/sprites/anchors.json');
    const hover = new Map<number, number>();
    const first = (image: number, dy: number) =>
      hover.has(image) || hover.set(image, dy);
    for (const frames of [
      ...(spec.placedFirst ?? []).map((key) => donor.scripts[key].frames),
      ...Object.values(donor.scripts).map((script) => script.frames),
      ...Object.values(donor.clips),
    ])
      for (const f of frames as (Frame & { dy: number })[])
        first(f.image, f.dy);
    for (const r of donor.idle.records)
      if (r[0] === 0x0c)
        first((r[3] | (r[4] << 8)) & 8191, ((r[7] | (r[8] << 8)) << 16) >> 16);
    // Include substitutions in scripts and clips, such as the En300 grab.
    const stands = new Map<string, number[]>();
    for (const [image, name] of [
      ...Object.entries(spec.images),
      ...Object.values(spec.scriptImages ?? {}).flatMap((images) =>
        Object.entries(images),
      ),
      ...Object.values(spec.clipImages ?? {}).flatMap((images) =>
        Object.entries(images),
      ),
    ])
      if (hover.has(Number(image)))
        stands.set(name, [...(stands.get(name) ?? []), Number(image)]);
    // The copies game_art.py makes: the same pixels, a hover of their own.
    const copies: Record<string, string> = {
      'air-hit-up': 'air-hit',
      'fly-low': 'fly',
    };
    for (const [name, images] of stands) {
      const hovers = images.map((image) => hover.get(image)!);
      expect(
        Math.max(...hovers) - Math.min(...hovers),
        name,
      ).toBeLessThanOrEqual(3);
      // Only the glove and wrench extend below the floor in the KO pose.
      if (name === 'ko') {
        expect(anchors.ko.anchor).toEqual([94, 58]);
        expect(F.own.clips.down.at(-1)).toMatchObject({
          image: 10208,
          height: 61,
          dy: 3,
        });
        continue;
      }
      // The hover of the lowest-numbered image.
      const lifted = hover.get(Math.min(...images))!;
      const sprite = copies[name] ?? name;
      expect(anchors[name].anchor, name).toEqual([
        sprites[sprite].anchor[0],
        sprites[sprite].anchor[1] - lifted,
      ]);
    }
    for (const [copy, sprite] of Object.entries(copies))
      expect(readFileSync(`${dir}/drawings/${copy}.png`), copy).toEqual(
        readFileSync(`${dir}/drawings/${sprite}.png`),
      );
    // The launch poses 202 and 203 and the flights 205 and 206 hover apart.
    expect([202, 203, 205, 206].map((image) => hover.get(image))).toEqual([
      0, -20, -35, -8,
    ]);
    expect(stands.get('air-hit')).toEqual([202]);
    expect(stands.get('en300-held')).toEqual([202, 202]);
    for (const script of ['105', '107']) {
      const held = toppa.scripts[script].frames.filter(
        (f) => f.image === 10202,
      );
      expect(held).toMatchObject([
        { dx: 7, dy: 0 },
        { dx: 7, dy: 0 },
      ]);
    }
    expect(sprites.hit.anchor[1]).toBe(sprites.hit.size[1]);
    expect(stands.get('air-hit-up')).toEqual([203]);
    expect(stands.get('fly')).toEqual([205]);
    expect(stands.get('fly-low')).toEqual([206]);
  });

  // The drawings folder holds those the spec and her moves name and no more
  // (game_art.py writes it).
  it('holds her drawings folder to the drawings it names', () => {
    const F = fighter('toppa');
    const names = new Set([
      ...Object.values(F.spec.images),
      ...swapped(F).values(),
      ...moveDrawings(F),
    ]);
    expect(readdirSync(`${F.dir}/drawings`).sort()).toEqual(
      [...names].map((name) => `${name}.png`).sort(),
    );
  });

  // HPA-1267, part 1 (the holes): BORE and MOLE RUN are entries 7 and 8 of her
  // table, MOLE RUN also on F (the key SHUWA's ULTRA CATCH takes), both skills
  // (level 31), and each press the donor's entries of those numbers had.
  it('puts BORE (↓↓G) and MOLE RUN (↓↓H) in entries 7 and 8, MOLE RUN on F too', () => {
    const entries = toppa.commands.entries as unknown as Record<
      string,
      unknown
    >[];
    // ↓, let go, ↓, then the button: SHUWA's RECHARGE is pressed the same way.
    const down = 0x3004;
    const neutral = 0x3001;
    // BORE's window is 24, shorter than the 30 it had: the half-time BORE of
    // SPIRAL ON lasts 25 ticks, and a move shorter than its command's window
    // would enter again as it ended.
    expect(entries[6]).toEqual({
      name: 'BORE',
      window: 24,
      air: 0,
      near: 16001,
      far: 16001,
      crouch: 16001,
      steps: [down, neutral, down, 0x2080],
    });
    expect(entries[7]).toEqual({
      name: 'MOLE RUN',
      window: 30,
      air: 0,
      near: 16020,
      far: 16020,
      crouch: 16020,
      steps: [down, neutral, down, 0x2010],
    });
    const { game } = spec as unknown as {
      game: { keys: [string, number][]; labels: Record<string, string> };
    };
    // E is SPIRAL ON (HPA-1267, part 3).
    expect(game.keys).toEqual([
      ['iori', 8],
      ['dash', 14],
      ['ex', 3],
    ]);
    expect(game.labels).toEqual({ iori: 'Mole run', ex: 'Spiral on' });
    const { levels } = toppa as unknown as { levels: Record<string, number> };
    expect([levels['16001'], levels['16020']]).toEqual([31, 31]);
  });

  // The events the floor mark rule reads (authored.py MOVE_EVENTS; src/game/
  // rules/marks.ts), as her moves write them.
  describe('the holes (HPA-1267)', () => {
    type At = Record<string, number> & { op: string; t: number };
    const events = (key: number | string, op?: string) =>
      (toppa.scripts[key].events as unknown as At[]).filter(
        (e) => !op || e.op === op,
      );
    const frames = (key: number | string) =>
      toppa.scripts[key].frames as unknown as (Frame & {
        t: number;
        duration: number;
        body: unknown[];
      })[];
    const length = (key: number | string) =>
      frames(key).reduce((sum, f) => sum + f.duration, 0);
    const objects = [
      16010, 16011, 16012, 16013, 16014, 16015, 16016, 16017,
    ] as const;

    it('bores in 49 ticks, a hole where she stands: the mark at 12, the dust with it', () => {
      expect(length(16001)).toBe(49);
      expect(events(16001, 'mark')).toMatchObject([
        { t: 12, action: 16010, offset: 0, z: 50 },
      ]);
      expect(events(16001, 'spawn')).toMatchObject([
        { t: 12, action: 16014, flags: 6, z: 82 },
      ]);
      // She can be hit all the while: a body in every frame.
      expect(frames(16001).every((f) => f.body.length > 0)).toBe(true);
      // She steps back from the hole as she finishes.
      expect(events(16001, 'motion').map((e) => [e.t, e.vx])).toEqual([
        [0, 0],
        [36, -400],
        [48, 0],
      ]);
    });

    it('draws the hole in two layers that open, stay open and close', () => {
      const images = (key: number) => frames(key).map((f) => f.image);
      for (const [open, shut, ticks] of [
        [16010, 16011, [6, 6, 6, 10]],
        [16012, 16013, [6, 6, 6, 10]],
      ] as const) {
        expect(frames(open).map((f) => f.duration)).toEqual(ticks);
        expect(new Set(images(open)).size).toBe(4);
        expect(images(shut)).toEqual(images(open).reverse());
        // It loops on its last frame; the closing is what its mark's close
        // enters (handler slot 6).
        expect(toppa.scripts[open]).toMatchObject({ end: 'loop', loop: 3 });
        expect(toppa.scripts[shut].end).toBe('end');
        expect(events(open, 'handler')).toMatchObject([
          { t: 0, slot: 6, action: shut },
        ]);
      }
      // The back rim spawns the front's, in front of the fighters.
      expect(events(16010, 'spawn')).toMatchObject([
        { t: 0, action: 16012, flags: 6, z: 82 },
      ]);
      expect(events(16012, 'spawn')).toEqual([]);
      // Its first event on the loop is past the last (the loop plays no
      // event again).
      expect(toppa.scripts[16010]).toMatchObject({ loopEvent: 2 });
      expect(toppa.scripts[16012]).toMatchObject({ loopEvent: 1 });
    });

    it('draws what the holes need with her own drawings that keep their colours', () => {
      const effects = effectDrawings(fighter('toppa'));
      expect([...effects].sort()).toEqual(
        [
          ...['hole-back', 'hole-front'].flatMap((n) =>
            [1, 2, 3, 4].map((i) => `${n}-${i}`),
          ),
          'dirt-1',
          'dirt-2',
          'dirt-3',
          'puff-1',
          'puff-2',
          'puff-3',
          // The bit and its blast (part 2).
          ...['bit', 'bit-deep'].flatMap((n) =>
            [1, 2, 3].map((i) => `${n}-${i}`),
          ),
          ...[1, 2, 3, 4].map((i) => `boom-${i}`),
          // The supers (part 3): the aura, the column of the blast, the
          // dynamite and the drills.
          ...[1, 2, 3, 4].flatMap((i) => [`aura-${i}`, `column-${i}`]),
          ...[1, 2, 3].map((i) => `dynamite-${i}`),
          ...['1', '1-up', '2', '3'].flatMap((n) =>
            ['a', 'b', 'c'].map((c) => `drill-${n}-${c}`),
          ),
        ].sort(),
      );
      const own = new Map(toppa.images.map((i) => [i.index, i]));
      for (const key of objects) {
        for (const f of frames(key)) {
          expect(own.get(f.image), `${key}`).toMatchObject({ own: true });
          // They hold no body: nobody can hit them.
          expect(f.body, `${key}`).toEqual([]);
        }
        // Each is its own move, `own` in moves.json.
        expect(moves[key].own, `${key}`).toBe(true);
      }
      // Her skills' own body drawings take her colour schemes.
      for (const f of frames(16020).filter((f) => f.image !== 8191))
        expect(own.get(f.image)?.own, `${f.image}`).toBeFalsy();
    });

    it('goes under the floor at MOLE RUN’s dive and shows nothing until the pop', () => {
      // 12 ticks of dive, 28 under the floor, then the pop at 40.
      const under = frames(16020).filter((f) => f.image === 8191);
      expect(under.map((f) => [f.t, f.duration, f.body])).toEqual([
        [12, 28, []],
      ]);
      expect(events(16020, 'box').map((e) => e.t)).toEqual([0, 40, 52]);
      // Each later step: two ticks sinking, the rest under, the pop at 30.
      for (const key of [16023, 16025]) {
        const hidden = frames(key).filter((f) => f.image === 8191);
        expect(hidden.map((f) => [f.t, f.duration, f.body])).toEqual([
          [2, 28, []],
        ]);
        expect(events(key, 'box').map((e) => e.t)).toEqual([0, 30, 42]);
      }
    });

    it('picks her mark as the press lands, places her under the floor and again just before the pop', () => {
      // The first step takes the hole nearest the opponent, the others the
      // other than the one last taken; each jumps to the boot tap with none.
      for (const [key, which, place] of [
        [16020, 0, [12, 39]],
        [16023, 1, [2, 29]],
        [16025, 1, [2, 29]],
      ] as const) {
        expect(events(key, 'pick')).toMatchObject([
          { t: 0, which, action: 16026, offset: 0 },
        ]);
        expect(events(key, 'place').map((e) => e.t)).toEqual(place);
      }
      expect(events(16026, 'pick')).toEqual([]);
    });

    it('shows the dust at the exit hole 25 ticks before she comes up', () => {
      // An object first shows the tick after it spawns: the dust spawns at
      // the tick before the 25 ticks it shows.
      for (const [key, dust, pop] of [
        [16020, 14, 40],
        [16023, 4, 30],
        [16025, 4, 30],
      ] as const) {
        expect(
          events(key, 'spawn').filter((e) => e.action === 15 + 16000),
        ).toMatchObject([{ t: dust, flags: 6, z: 82 }]);
        expect(pop - (dust + 1)).toBe(25);
        // She is placed at the hole before the dust spawns.
        expect(Math.min(...events(key, 'place').map((e) => e.t))).toBeLessThan(
          dust,
        );
      }
    });

    it('strikes for 18, 18 and 30, the last launching, and chains on each hit', () => {
      for (const [key, damage, ids, hit] of [
        [16020, 18, [3, 3, 4, 25, 26, 4], 16021],
        [16023, 18, [3, 3, 4, 25, 26, 4], 16024],
        [16025, 30, [19, 19, 17, 25, 26, 17], 16027],
      ] as const) {
        expect(events(key, 'box').filter((e) => e.damage)).toMatchObject([
          { kind: 3, damage },
        ]);
        expect(events(key, 'responses').map((e) => e.ids)).toEqual([ids]);
        // A hit goes on in its own script, a block into the wedge.
        expect(events(key, 'handler').map((e) => [e.slot, e.action])).toEqual([
          [2, hit],
          [3, 16022],
        ]);
      }
      // The next press is read for 20 ticks, after the hit (H, as her
      // punches' chain presses it); the last step has none.
      for (const [key, next] of [
        [16021, 16023],
        [16024, 16025],
      ] as const)
        expect(events(key, 'command')).toMatchObject([
          { t: 8, action: next, window: 20, steps: [0x3001, 0x2010] },
        ]);
      expect(events(16027, 'command')).toEqual([]);
      expect(events(16022, 'command')).toEqual([]);
    });

    it('wedges, taps and recovers with a body in every frame', () => {
      for (const key of [16022, 16026]) {
        expect(frames(key).every((f) => f.body.length > 0)).toBe(true);
        expect(events(key, 'box').every((e) => !e.damage)).toBe(true);
      }
      expect(length(16022)).toBe(60);
      // The tap's dust, one at each tap of the boot.
      expect(events(16026, 'spawn').map((e) => [e.t, e.action])).toEqual([
        [12, 16017],
        [30, 16017],
      ]);
    });

    // The exporter refuses the new fields it cannot place: a loop frame that
    // is no frame of the move, a mark event with a field it lacks. Each is
    // tried on a copy of her folder.
    it('refuses a loop outside the move’s frames, a mark event with a field of its own and a drawing shared by an effect and a body', () => {
      const { key, dir } = fighter('toppa');
      const tmp = mkdtempSync(join(tmpdir(), 'holes-'));
      try {
        cpSync(dir, join(tmp, 'game'), { recursive: true });
        const refused = JSON.parse(
          python(
            [
              'import json, pathlib, sys',
              'sys.path.insert(0, "scripts")',
              'import authored',
              `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
              'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
              'authored.PUBLIC.mkdir()',
              'authored.GENERATED.mkdir()',
              'donor = json.loads(pathlib.Path("src/game/generated/chung.json").read_text(encoding="utf8"))',
              'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
              'path = tmp / "game/moves.json"',
              'base = json.loads(path.read_text(encoding="utf8"))',
              'def run(change):',
              '    moves = json.loads(json.dumps(base))',
              '    change(moves["moves"])',
              '    path.write_text(json.dumps(moves), encoding="utf8")',
              '    try:',
              `        authored.export_authored(${JSON.stringify(key)}, tmp / "game", {"chung": (json.loads(json.dumps(donor)), roots, donor["twins"])}, {"chung"})`,
              '    except SystemExit as exit:',
              '        return str(exit)',
              '    return "exported"',
              'def far(m): m["16010"]["loop"] = 9',
              'def word(m): m["16010"]["loop"] = "last"',
              'def field(m): m["16001"]["events"][4]["bad"] = 1',
              'def lost(m): m["16001"]["events"][4]["action"] = 99999',
              'def mixed(m): m["16121"]["frames"][0]["draw"] = "fire-1"',
              'print(json.dumps(dict(good=run(lambda m: None), far=run(far), word=run(word), field=run(field), lost=run(lost), mixed=run(mixed))))',
            ].join('\n'),
          ),
        ) as Record<string, string>;
        expect(refused.good).toBe('exported');
        for (const bad of [refused.far, refused.word])
          expect(bad).toContain('move 16010 has loop');
        expect(refused.field).toContain('move 16001 has an event');
        expect(refused.lost).toContain('99999');
        // One drawing is either an effect that keeps its colours or a body
        // drawing the schemes recolour, not both (they share an image number).
        expect(refused.mixed).toContain('fire-1');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  // HPA-1265: a throw's grip and release, `apply` and `hold`, are events a
  // move's data may write (authored.py MOVE_EVENTS).
  it('grips and releases with her throw: apply and hold events', () => {
    const events = toppa.scripts['222'].events as unknown as {
      op: string;
      response?: number;
      pose?: number;
    }[];
    expect(events.filter((e) => e.op === 'hold').map((e) => e.pose)).toEqual([
      7, 7, 7, 4,
    ]);
    // The release is a hit that plants (part 2), not the throw's launch.
    expect(
      events.filter((e) => e.op === 'apply').map((e) => e.response),
    ).toEqual([30, 3]);
  });

  // HPA-1267, part 2 (the skills): the events the stuck charge and the planted
  // state read (authored.py MOVE_EVENTS; src/game/rules/charge.ts, stun.ts),
  // as her moves write them.
  describe('the skills (HPA-1267, part 2)', () => {
    type At = Record<string, number> & { op: string; t: number };
    const events = (key: number | string, op?: string) =>
      (toppa.scripts[key].events as unknown as At[]).filter(
        (e) => !op || e.op === op,
      );
    const frames = (key: number | string) =>
      toppa.scripts[key].frames as unknown as (Frame & {
        t: number;
        duration: number;
        body: unknown[];
      })[];
    const length = (key: number | string) =>
      frames(key).reduce((sum, f) => sum + f.duration, 0);
    // Each strike: its damage and the responses it lands with.
    const strike = (key: number) => {
      const [hit] = events(key, 'box').filter((e) => e.damage);
      return [hit.damage, events(key, 'responses')[0]?.ids];
    };
    const LIGHT = [1, 1, 2, 22, 23, 2];

    it('puts DRILL, DIG and DRILL TOSS in entries 4, 5 and 9 with a 30-tick window', () => {
      const entries = toppa.commands.entries as unknown as Record<
        string,
        unknown
      >[];
      const [down, forward, back] = [0x3004, 0x3002, 0x3006];
      const any = 0x3000;
      expect(entries[3]).toEqual({
        name: 'DRILL',
        window: 30,
        air: 0,
        near: 16030,
        far: 16030,
        crouch: 16030,
        steps: [any, down, any, forward, 0x2080],
      });
      expect(entries[4]).toEqual({
        name: 'DIG',
        window: 30,
        air: 0,
        near: 16050,
        far: 16050,
        crouch: 16050,
        steps: [any, down, any, back, 0x2010],
      });
      const { levels, cpu } = toppa as unknown as {
        levels: Record<string, number>;
        cpu: {
          stocks?: number;
          needs?: string;
          steps: { command: number; during?: number[] }[];
        }[];
      };
      expect(entries[8]).toEqual({
        name: 'DRILL TOSS',
        window: 30,
        air: 0,
        near: 16080,
        far: 16080,
        crouch: 16080,
        steps: [any, down, any, back, 0x2080],
      });
      expect([levels['16030'], levels['16050'], levels['16080']]).toEqual([
        31, 31, 31,
      ]);
      expect(strike(16081)).toEqual([18, LIGHT]);
      // The donor's rows the export keeps (the first 24) press none of her
      // new entries (1 to 9), and her own ten (HPA-1269, SCWU-81, `cpu` in
      // the spec) press all nine and her G and H (18 and 19), with a step of
      // nothing (0) in the H chain; GIGA DRILL (1) and FIRE IN THE HOLE (2)
      // wait for one stock.
      const pressed = (rows: typeof cpu) =>
        rows.flatMap((row) => row.steps.map((s) => s.command));
      expect(cpu).toHaveLength(34);
      expect(pressed(cpu.slice(0, 24)).length).toBeGreaterThan(0);
      for (let entry = 1; entry <= 9; entry++)
        expect(pressed(cpu.slice(0, 24))).not.toContain(entry);
      expect(
        [...new Set(pressed(cpu.slice(24)))].sort((a, b) => a - b),
      ).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 18, 19]);
      // H H H, BORE, DRILL, DIG, DRILL TOSS, GIGA DRILL, MOLE RUN, FIRE IN THE HOLE,
      // SPIRAL ON and HEAVEN PIERCER, in that order (where two match, the later wins).
      expect(cpu.slice(24).map((row) => [row.stocks, row.needs])).toEqual([
        [undefined, undefined],
        [undefined, undefined],
        [undefined, undefined],
        [undefined, undefined],
        [undefined, undefined],
        [1, undefined],
        [undefined, 'hole'],
        [1, 'hole'],
        [undefined, 'lowLife'],
        [3, 'piercer'],
      ]);
      expect(
        cpu.flatMap((row) =>
          row.steps.flatMap((s) => (s.during ? [s.during] : [])),
        ),
      ).toEqual([
        [16031, 16033, 16034],
        [16051, 16053],
        [16021, 16024, 16133, 16135, 16137],
      ]);
      expect(cpu.slice(0, 24).filter((row) => row.stocks)).toEqual([]);
    });

    it('strikes for 12, 14 and 18 (DRILL, PACK, BLAST) and 12, 16 and 24 (DIG)', () => {
      expect(strike(16030)).toEqual([12, LIGHT]);
      expect(strike(16033)).toEqual([14, LIGHT]);
      expect(strike(16050)).toEqual([12, LIGHT]);
      expect(strike(16052)).toEqual([16, LIGHT]);
      expect(strike(16060)).toEqual([24, [3, 3, 4, 22, 23, 4]]);
      // The two that go off: 18 not packed, 32 and a launch packed; a guard
      // takes the time-stop guards, which freeze nobody.
      expect(strike(16072)).toEqual([18, [3, 3, 4, 78, 79, 80]]);
      expect(strike(16073)).toEqual([32, [19, 19, 17, 78, 79, 80]]);
    });

    it('sticks the bit on a DRILL hit, taps it home on a PACK hit and sets it off', () => {
      expect(events(16031, 'stick')).toMatchObject([
        { t: 0, action: 16070, x: 0, y: -75, z: 83 },
      ]);
      expect(events(16034, 'alter')).toMatchObject([{ t: 0, action: 16071 }]);
      expect(events(16040, 'setoff')).toMatchObject([{ t: 10 }]);
      // DRILL with her bit in goes to BLAST at once (variable 32 is the
      // stuck charge, the one the rule reads).
      expect(events(16030, 'test')).toMatchObject([
        { t: 0, selector: 96, compare: 1, value: 1, action: 16040 },
      ]);
      // The two bits go off in the blast that goes with each, and let go
      // and drop when they fall off.
      expect(events(16070, 'handler').map((e) => [e.slot, e.action])).toEqual([
        [7, 16072],
        [6, 16074],
      ]);
      expect(events(16071, 'handler').map((e) => [e.slot, e.action])).toEqual([
        [7, 16073],
        [6, 16074],
      ]);
    });

    it('chains each step on a hit, G for the first, H for the second, within 20 ticks', () => {
      const G = [0x3001, 0x2080];
      const H = [0x3001, 0x2010];
      for (const [key, action, steps] of [
        [16031, 16033, G],
        [16033, 16040, G],
        [16034, 16040, G],
        [16051, 16052, H],
        [16053, 16060, H],
      ] as const)
        expect(events(key, 'command')).toMatchObject([
          { t: key === 16033 ? 18 : 8, action, window: 20, steps },
        ]);
      // A guarded DRILL ends there; the others go on as a guard or a hit.
      expect(events(16032, 'command')).toEqual([]);
      expect(events(16060, 'handler').map((e) => [e.slot, e.action])).toEqual([
        [2, 16061],
        [3, 16062],
      ]);
      expect(events(16050, 'handler').map((e) => [e.slot, e.action])).toEqual([
        [2, 16051],
        [3, 16051],
      ]);
    });

    it('plants on the TOPPA! hit: a new hole under him, then the planting', () => {
      expect(events(16061, 'mark')).toMatchObject([
        { t: 0, action: 16010, z: 50, at: 1 },
      ]);
      expect(events(16061, 'plant')).toMatchObject([{ t: 0, ticks: 0 }]);
      // The hole opens before he is planted in it: the order of the events.
      const order = events(16061).map((e) => e.op);
      expect(order.indexOf('mark')).toBeLessThan(order.indexOf('plant'));
      // The guarded one plants nothing and opens nothing.
      expect(events(16062, 'plant')).toEqual([]);
      expect(events(16062, 'mark')).toEqual([]);
      expect(length(16062)).toBe(60);
      // SCREW-IN plants too, at the end of the hold: a hit, then the plant.
      expect(events(222, 'plant')).toMatchObject([{ t: 40, ticks: 0 }]);
      // The blow lands first, so a lethal throw is a KO and plants nobody.
      const throwing = events(222)
        .filter((e) => e.t === 40)
        .map((e) => e.op);
      expect(throwing.indexOf('power')).toBeLessThan(throwing.indexOf('plant'));
      expect(events(222, 'apply').map((e) => [e.t, e.response])).toEqual([
        [0, 30],
        [40, 3],
      ]);
    });

    it('draws the bit in four 2-tick frames that spin and hold through a freeze', () => {
      for (const key of [16070, 16071]) {
        expect(frames(key).map((f) => f.duration)).toEqual([2, 2, 2, 2]);
        expect(toppa.scripts[key]).toMatchObject({ end: 'loop', loop: 1 });
        expect(moves[key].own).toBe(true);
      }
      // Its blasts reach the stuck victim at once.
      for (const key of [16072, 16073]) {
        expect(events(key, 'box').map((e) => [e.t, e.kind])).toEqual([
          [0, 4],
          [4, 0],
        ]);
      }
    });

    it('refuses the new events with a field they lack', () => {
      const { key, dir } = fighter('toppa');
      const tmp = mkdtempSync(join(tmpdir(), 'skills-'));
      try {
        cpSync(dir, join(tmp, 'game'), { recursive: true });
        const refused = JSON.parse(
          python(
            [
              'import json, pathlib, sys',
              'sys.path.insert(0, "scripts")',
              'import authored',
              `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
              'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
              'authored.PUBLIC.mkdir()',
              'authored.GENERATED.mkdir()',
              'donor = json.loads(pathlib.Path("src/game/generated/chung.json").read_text(encoding="utf8"))',
              'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
              'path = tmp / "game/moves.json"',
              'base = json.loads(path.read_text(encoding="utf8"))',
              'def run(change):',
              '    moves = json.loads(json.dumps(base))',
              '    change(moves["moves"])',
              '    path.write_text(json.dumps(moves), encoding="utf8")',
              '    try:',
              `        authored.export_authored(${JSON.stringify(key)}, tmp / "game", {"chung": (json.loads(json.dumps(donor)), roots, donor["twins"])}, {"chung"})`,
              '    except SystemExit as exit:',
              '        return str(exit)',
              '    return "exported"',
              'def plant(m): m["16061"]["events"][1]["bad"] = 1',
              'def stick(m): m["16031"]["events"][1]["bad"] = 1',
              'def lost(m): m["16034"]["events"][1]["action"] = 99999',
              'print(json.dumps(dict(good=run(lambda m: None), plant=run(plant), stick=run(stick), lost=run(lost))))',
            ].join('\n'),
          ),
        ) as Record<string, string>;
        expect(refused.good).toBe('exported');
        expect(refused.plant).toContain('move 16061 has an event');
        expect(refused.stick).toContain('move 16031 has an event');
        expect(refused.lost).toContain('99999');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  // HPA-1267, part 3 (the supers and SPIRAL ON): the entries, the events the
  // stock, life, fuse, close and state rules read (authored.py MOVE_EVENTS;
  // src/game/rules/marks.ts, timed.ts) and the swap the timed state wears.
  describe('the supers (HPA-1267, part 3)', () => {
    type At = Record<string, number> & { op: string; t: number };
    const events = (key: number | string, op?: string) =>
      (toppa.scripts[key].events as unknown as At[]).filter(
        (e) => !op || e.op === op,
      );
    const frames = (key: number | string) =>
      toppa.scripts[key].frames as unknown as (Frame & {
        t: number;
        duration: number;
      })[];
    const length = (key: number | string) =>
      frames(key).reduce((sum, f) => sum + f.duration, 0);
    // Whether the script holds through a freeze (`freeze: "hold"`).
    const freeze = (key: number | string) =>
      (toppa.scripts[key] as unknown as { freeze?: string }).freeze;
    const swaps = (
      toppa as unknown as {
        swaps?: { colors: Record<string, number[][]>; state: string };
      }
    ).swaps;

    it('puts GIGA DRILL, FIRE IN THE HOLE and SPIRAL ON in entries 1, 2 and 3, at the supers’ level', () => {
      const entries = toppa.commands.entries as unknown as Record<
        string,
        unknown
      >[];
      // ↓→↓→ and the button, the quarter circles twice, as CHUNG's super is.
      const [any, down, forward, back] = [0x3000, 0x3004, 0x3002, 0x3006];
      const circle = (side: number) => [
        any,
        down,
        any,
        side,
        any,
        down,
        any,
        side,
      ];
      for (const [i, name, key, side, button] of [
        [0, 'GIGA DRILL', 16100, forward, 0x2080],
        [1, 'FIRE IN THE HOLE', 16110, back, 0x2010],
        [2, 'SPIRAL ON', 16150, forward, 0x2010],
        [5, 'HEAVEN PIERCER', 16200, back, 0x2080],
      ] as const)
        expect(entries[i]).toEqual({
          name,
          window: 50,
          air: 0,
          near: key,
          far: key,
          crouch: key,
          steps: [...circle(side), button],
        });
      // The supers are level 41 (the donor's), the skills 31; every one of
      // them a command of her own, none the CPU's.
      const { levels } = toppa as unknown as { levels: Record<string, number> };
      for (const key of [16100, 16102, 16103, 16110, 16120, 16150, 16152])
        expect(levels[key], `${key}`).toBe(41);
    });

    it('spends every stock on GIGA DRILL: 3 sets the 3 stock drill, 2 the 2, 1 her own, none NO SUPER', () => {
      expect(events(16100, 'stock')).toMatchObject([
        { t: 0, atLeast: true, min: 3, target: 16103 },
        { t: 0, atLeast: true, min: 2, target: 16102 },
        { t: 0, min: 0, add: -99, target: 276 },
      ]);
      // Each size takes every stock she holds (a raised cap holds more than three), and stops at the refusal.
      for (const key of [16102, 16103])
        expect(events(key, 'stock')).toMatchObject([
          { t: 0, min: 0, add: -99, target: 276 },
        ]);
      // The first has the freeze and flash of CHUNG's 305 (SHUWA's too).
      for (const key of [16100, 16102, 16103])
        expect(
          events(key, 'freeze').map((e) => [e.t, e.add]),
          `${key}`,
        ).toEqual([
          [0, 10],
          [5, 40],
        ]);
    });

    it('binds each drill to her charge, so a blow on her ends it', () => {
      for (const key of [16106, 16107, 16108])
        expect(events(key, 'bind'), `${key}`).toMatchObject([{ t: 0 }]);
    });

    it('draws the drills for 100, 170 and 250: their hits of 10, 7 and 8 and the blow that launches', () => {
      // hits, damage each, the last blow.
      for (const [key, hits, damage, last] of [
        [16106, 8, 10, 20],
        [16107, 20, 7, 30],
        [16108, 26, 8, 42],
      ] as const) {
        const boxes = events(key, 'box').filter((e) => e.damage);
        expect(boxes.map((e) => [e.t, e.damage, e.kind])).toEqual([
          [0, damage, 6],
          [3 * hits, last, 4],
        ]);
        expect(hits * damage + last, `${key}`).toBe(
          { 16106: 100, 16107: 170, 16108: 250 }[key],
        );
        // It holds through the freeze and keeps its own colours.
        expect(freeze(key)).toBe('hold');
        expect(moves[key].own).toBe(true);
        // The hits are rapid, the last launches, the guards are the time
        // stop's.
        expect(events(key, 'responses').map((e) => e.ids)).toEqual([
          [20, 20, 21, 78, 79, 80],
          [19, 19, 17, 78, 79, 80],
        ]);
      }
      // She drives the drill forward: at 600 for her own, at 2000 for the
      // two and three stock ones, which carry him to the wall.
      for (const [key, vx] of [
        [16100, 600],
        [16102, 2000],
        [16103, 2000],
      ] as const)
        expect(events(key, 'motion').filter((e) => e.vx)).toMatchObject([
          { vx },
        ]);
      // The screen-height one (the GIGA DRILL BREAK) is taller than the 2.
      const height = (key: number) => {
        const [box] = events(key, 'box').filter((e) => e.damage);
        return box.h;
      };
      expect(height(16106)).toBeLessThan(height(16107));
      expect(height(16107)).toBeLessThan(height(16108));
    });

    it('puts the dynamite down her nearest hole, lights a 1 s fuse as it starts and blasts a column of 90 from each hole', () => {
      expect(events(16110, 'stock')).toMatchObject([
        { t: 0, min: 0, add: -1, target: 276 },
      ]);
      // With no hole the stick is lobbed instead: the pick jumps to 16120.
      expect(events(16110, 'pick')).toMatchObject([
        { t: 0, which: 2, action: 16120 },
      ]);
      // The fuse is lit after the pick (a pick that finds no hole leaves for
      // the lob before it), as the move starts: she holds the lit stick.
      expect(events(16110, 'fuse')).toMatchObject([
        { t: 0, ticks: 100, action: 16114, z: 83 },
      ]);
      const ops = events(16110).map((e) => e.op);
      expect(ops.indexOf('fuse')).toBeGreaterThan(ops.indexOf('pick'));
      expect(events(16113, 'place').map((e) => e.t)).toEqual([0]);
      // The column: one hit of 90 that launches, held through a freeze (the
      // time stop's guards guard it), closing its hole as it ends.
      expect(
        events(16114, 'box')
          .filter((e) => e.damage)
          .map((e) => [e.t, e.damage, e.kind]),
      ).toEqual([[4, 90, 4]]);
      expect(events(16114, 'responses')[0].ids).toEqual([
        19, 19, 17, 78, 79, 80,
      ]);
      expect(freeze(16114)).toBe('hold');
      expect(events(16114, 'close').map((e) => e.t)).toEqual([
        length(16114) - 1,
      ]);
      // The lob is 60 and nothing else.
      expect(
        events(16122, 'box')
          .filter((e) => e.damage)
          .map((e) => e.damage),
      ).toEqual([60]);
    });

    it('starts SPIRAL ON for 8 s, or 0 (until the round ends) at 30% life or less, and spawns the aura', () => {
      // 8 s is 800 ticks. The paid one is refused with the state already
      // running or lasting (variable 33 is the state) and without a stock.
      expect(events(16150, 'state')).toMatchObject([{ t: 35, ticks: 800 }]);
      expect(events(16152, 'state')).toMatchObject([{ t: 35, ticks: 0 }]);
      expect(events(16150, 'test')).toMatchObject([
        { t: 0, selector: 0x40 + 33, compare: 1, value: 2, action: 276 },
        { t: 0, selector: 0x40 + 33, compare: 1, value: 1, action: 276 },
      ]);
      expect(events(16150, 'stock')).toMatchObject([
        { t: 0, min: 0, add: -1, target: 276 },
      ]);
      // At 30% of her 440 life, 132, the free one: the one `life` below
      // event, and the free one has none to jump again.
      expect(events(16150, 'life')).toMatchObject([
        { t: 0, target: 16152, below: true, value: 132 },
      ]);
      expect(events(16152, 'life')).toEqual([]);
      expect((spec as unknown as { game: object }).game).toMatchObject({
        lowLifeSupers: ['16150'],
      });
      // Both cast the aura at her position, an object of her own.
      for (const key of [16150, 16152])
        expect(
          events(key, 'spawn').filter((e) => e.action === 16160),
        ).toMatchObject([{ t: 35, x: 0, y: 0 }]);
    });

    it('turns the lenses red while it runs: a swap her timed state wears', () => {
      // 78d8f0 to e82030 and 2890c0 to a81020, in the export's numbers.
      expect(swaps).toMatchObject({
        colors: {
          spiral: [
            [0x78d8f0, 0xe82030],
            [0x2890c0, 0xa81020],
          ],
        },
        state: 'spiral',
      });
      // Not a 'red' or the clock's 'blue' swap of the donor's.
      expect(Object.keys(swaps!.colors)).toEqual(['spiral']);
    });

    it('changes four things with it: BLAST launches, TOPPA! plants 1.6 s, MOLE RUN pops five times, BORE takes half the time', () => {
      // The ordinary moves test the state (variable 33, above 0) and go to
      // the SPIRAL ON variant.
      for (const [key, variant] of [
        [16001, 16130],
        [16061, 16131],
        [16072, 16132],
        [16024, 16133],
      ] as const)
        expect(events(key, 'test')).toMatchObject([
          { t: 0, selector: 0x40 + 33, compare: 2, value: 0, action: variant },
        ]);
      expect(events(16131, 'plant')).toMatchObject([{ t: 0, ticks: 160 }]);
      expect(events(16061, 'plant')).toMatchObject([{ t: 0 }]);
      // BLAST always launches: the not packed one's strike, as the packed.
      expect(events(16132, 'responses')).toEqual(events(16073, 'responses'));
      // Five pops: the third, fourth and fifth, the fifth the one that
      // launches, in their own windows, each window 20 ticks.
      expect(events(16133, 'command')).toMatchObject([
        { action: 16134, window: 20 },
      ]);
      expect(events(16135, 'command')).toMatchObject([
        { action: 16136, window: 20 },
      ]);
      expect(events(16137, 'command')).toMatchObject([
        { action: 16025, window: 20 },
      ]);
      // BORE takes 25 ticks, not 49, and its command window is 24, shorter.
      expect([length(16001), length(16130)]).toEqual([49, 25]);
      // Every pop she comes up from is under the floor (variable 36).
      for (const key of [16020, 16023, 16025, 16134, 16136])
        expect(
          events(key, 'variable').filter((e) => e.index === 36),
        ).toHaveLength(2);
    });

    it('draws the aura: its own colours, 16 ticks, ending the tick the state does', () => {
      expect(freeze(16160)).toBe('hold');
      expect(moves[16160].own).toBe(true);
      expect(length(16160)).toBe(16);
      // It tests the state (variable 33) and her hiding (variable 36) every
      // tick of its round: gone with the first, nothing under the floor.
      for (let t = 0; t < 16; t++) {
        const at = events(16160, 'test').filter((e) => e.t === t);
        expect(at).toMatchObject([
          { selector: 0x40 + 33, compare: 1, value: 0, action: 16161 },
          { selector: 0x40 + 36, compare: 1, value: 1, action: 16162 },
        ]);
      }
      expect(frames(16161).map((f) => f.image)).toEqual([8191]);
      expect(frames(16162).map((f) => f.image)).toEqual([8191]);
    });

    it('refuses a new event with a field it lacks and a state swap that is none of her swaps', () => {
      const { key, dir } = fighter('toppa');
      const tmp = mkdtempSync(join(tmpdir(), 'supers-'));
      try {
        cpSync(dir, join(tmp, 'game'), { recursive: true });
        const refused = JSON.parse(
          python(
            [
              'import json, pathlib, sys',
              'sys.path.insert(0, "scripts")',
              'import authored',
              `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
              'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
              'authored.PUBLIC.mkdir()',
              'authored.GENERATED.mkdir()',
              'donor = json.loads(pathlib.Path("src/game/generated/chung.json").read_text(encoding="utf8"))',
              'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
              'moves_path, spec_path = tmp / "game/moves.json", tmp / "game/spec.json"',
              'base_moves = json.loads(moves_path.read_text(encoding="utf8"))',
              'base_spec = json.loads(spec_path.read_text(encoding="utf8"))',
              'def run(change_moves=lambda m: None, change_spec=lambda s: None):',
              '    moves, spec = json.loads(json.dumps(base_moves)), json.loads(json.dumps(base_spec))',
              '    change_moves(moves["moves"])',
              '    change_spec(spec)',
              '    moves_path.write_text(json.dumps(moves), encoding="utf8")',
              '    spec_path.write_text(json.dumps(spec), encoding="utf8")',
              '    try:',
              `        authored.export_authored(${JSON.stringify(key)}, tmp / "game", {"chung": (json.loads(json.dumps(donor)), roots, donor["twins"])}, {"chung"})`,
              '    except SystemExit as exit:',
              '        return str(exit)',
              '    return "exported"',
              'def fuse(m): [e for e in m["16110"]["events"] if e["op"] == "fuse"][0]["bad"] = 1',
              'def state(m): [e for e in m["16150"]["events"] if e["op"] == "state"][0]["bad"] = 1',
              'def swap(s): s["stateSwap"] = "none"',
              'print(json.dumps(dict(good=run(), fuse=run(fuse), state=run(state), swap=run(change_spec=swap))))',
            ].join('\n'),
          ),
        ) as Record<string, string>;
        expect(refused.good).toBe('exported');
        expect(refused.fuse).toContain('move 16110 has an event');
        expect(refused.state).toContain('move 16150 has an event');
        expect(refused.swap).toContain('stateSwap');
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });
});

// clipImages (authored.py, art/shuwa/README.md "The game's spec"): the export
// refuses a clip its donor lacks, an image the clip does not show and an image
// that two swaps give two drawings. Each is tried on a copy of the first
// folder with a clipImages image that another of the donor's clips shows too,
// with the donor's committed export.
describe("authored.py's clipImages", () => {
  const pick = authored.flatMap((F) =>
    Object.entries(F.spec.clipImages ?? {}).flatMap(([clip, images]) =>
      Object.entries(images).flatMap(([image, drawing]) => {
        const other = Object.keys(F.donor.clips).find(
          (name) =>
            name !== clip &&
            F.donor.clips[name].some((f) => `${f.image}` === image),
        );
        return other ? [{ F, clip, image, drawing, other }] : [];
      }),
    ),
  )[0];

  it('refuses a clip the donor lacks, an image the clip does not show and an image with two drawings', () => {
    const { F, clip, image, drawing, other } = pick;
    const { key, dir, spec } = F;
    // Another drawing to give the image in the other clip.
    const instead = Object.values(spec.images).find((d) => d !== drawing)!;
    const tmp = mkdtempSync(join(tmpdir(), 'clip-images-'));
    try {
      cpSync(dir, join(tmp, 'game'), { recursive: true });
      const refused = JSON.parse(
        python(
          [
            'import json, pathlib, sys',
            'sys.path.insert(0, "scripts")',
            'import authored',
            ...ZOMA_TWINS_PY,
            `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
            'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
            'authored.PUBLIC.mkdir()',
            'authored.GENERATED.mkdir()',
            `donor = json.loads(pathlib.Path("src/game/generated/${spec.donor === 'ryuko' ? 'assets' : spec.donor}.json").read_text(encoding="utf8"))`,
            'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
            // Ryuko's export keeps no twins table: main() derives hers from ZOMA_TWINS.
            'twins = donor["twins"] if "twins" in donor else {str(r): r for r, _ in ZOMA_TWINS.values()}',
            'base = json.loads((tmp / "game/spec.json").read_text(encoding="utf8"))',
            'for graft in base.get("grafts", []):',
            '    file = graft["donor"] + ".json"',
            '    (authored.GENERATED / file).write_bytes((pathlib.Path("src/game/generated") / file).read_bytes())',
            'def run(clips):',
            '    (tmp / "game/spec.json").write_text(json.dumps(dict(base, clipImages=clips)), encoding="utf8")',
            '    try:',
            `        authored.export_authored(${JSON.stringify(key)}, tmp / "game", {base["donor"]: (json.loads(json.dumps(donor)), roots, twins)}, {base["donor"]})`,
            '    except SystemExit as exit:',
            '        return str(exit)',
            '    return "exported"',
            `clip, image, drawing, other, instead = ${JSON.stringify([clip, image, drawing, other, instead])}`,
            'print(json.dumps(dict(',
            '    good=run(base["clipImages"]),',
            '    unknown=run({"noSuchClip": {image: drawing}}),',
            '    notShown=run({clip: {"99999": drawing}}),',
            '    twice=run({clip: {image: drawing}, other: {image: instead}}))))',
          ].join('\n'),
        ),
      ) as Record<string, string>;
      expect(refused.good).toBe('exported');
      expect(refused.unknown).toContain(
        'clipImages names noSuchClip, which is not a clip of',
      );
      expect(refused.notShown).toContain(
        `gives ${clip} drawings for [99999], which the clip does not show`,
      );
      expect(refused.twice).toContain(`give image ${image} the drawings`);
      expect(refused.twice).toContain(drawing);
      expect(refused.twice).toContain(instead);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

// Art that stays out of the game: the game's files are the exporter's copies.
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
  // The exporter's own copies of the art: every authored fighter's images (a
  // folder with game/spec.json, art/README.md), the EN digits and DoraEmon's
  // name plate.
  const copies = (path: string) =>
    authoredKeys.some((name) => path.startsWith(`${name}/`)) ||
    Object.keys(authoredStages).some(
      (stage) => path === `stages/${stage}/0.png`,
    ) ||
    ['en/7.png', 'en/8.png', 'en/9.png', 'en/10.png', 'dora/247.png'].includes(
      path,
    );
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
    'refuses to compose when art/signs/game/br-chaos.png is a symlink and invalidates up_to_date if 8007.png is missing',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'chaos-sign-symlink-'));
      try {
        mkdirSync(join(root, 'art/signs/game'), { recursive: true });
        writeFileSync(
          join(root, 'art/signs/game/real.png'),
          readFileSync('art/signs/game/br-chaos.png'),
        );
        symlinkSync(
          join(root, 'art/signs/game/real.png'),
          join(root, 'art/signs/game/br-chaos.png'),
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
        mkdirSync(join(root, 'art/signs/game'), { recursive: true });
        writeFileSync(
          join(root, 'art/signs/game/real.png'),
          readFileSync('art/signs/game/br-long.png'),
        );
        symlinkSync(
          join(root, 'art/signs/game/real.png'),
          join(root, 'art/signs/game/br-long.png'),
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

// 5-TIMES's export (HPA-1080): 3-TIMES's, with its own numbers, its drawings
// kept with the Commander accents placed on them (art/fivetimes/README.md,
// "Shared drawings") and the spec's patches of 3-TIMES's scripts.
describe("5-TIMES's authored export", () => {
  const five = fighter('fivetimes');
  const { spec, dir, donor: times, own } = five;
  type Data = Export & {
    life: number;
    stocks: number;
    chip: number;
    scale: number;
    resultScripts: Record<string, string>;
    cpu: { steps: { command: number }[] }[];
    scripts: Record<
      string,
      { events: (Event & Record<string, unknown> & { t: number })[] }
    >;
  };
  const data = own as Data;
  const donor = times as Data;

  it('has 400 life, five stocks, 30% chip and a 70% desperation cut', () => {
    expect([data.life, data.stocks, data.chip, data.scale]).toEqual([
      400, 5, 30, 30,
    ]);
  });

  it('leaves a wake at a run, a back dash and the high jump, and calls it with CATCH UP', () => {
    const events = (key: string, op: string) =>
      data.scripts[key].events.filter((e) => e.op === op);
    for (const [key, gap, t] of [
      ['6', false, 30],
      ['11', true, 0],
      ['12', true, 0],
      ['327', true, 0],
    ] as const)
      expect(events(key, 'wake'), key).toEqual([{ op: 'wake', gap, t }]);
    expect(events('18001', 'rally')).toMatchObject([{ damage: 50, t: 8 }]);
    // The four entrance clips precede the two wake effects.
    expect((data as { wake?: unknown }).wake).toEqual({
      ...spec.wake,
      sounds: { leave: 20004, return: 20005 },
    });
  });

  it("changes only the patched scripts and opening, and keeps 3-TIMES's life marks and rolling win", () => {
    const changed = Object.keys(donor.scripts).filter(
      (k) =>
        JSON.stringify(data.scripts[k]) !== JSON.stringify(donor.scripts[k]),
    );
    expect(changed.sort()).toEqual(
      [
        // Walk and back walk, the run and the CPU's.
        '2',
        '3',
        '11',
        // Where the wake is left: the high jump's peak and the back dash (the
        // run and the CPU's dash are above and below).
        '6',
        '12',
        // The opening charge. Both fighters have 400 life, so the reaction
        // scripts that check the life marks stay the same.
        '71',
        // The Commander replaces the guest entrance in every opening.
        '51',
        '52+11',
        '52+16',
        '53',
        // The VS card: no strangers, and one for the 2P too.
        ...['50', '50+8', '50+10', '50+12', '86', '86+4', '87', '87+4'],
        // His cues' round-start and victory lines, at their own gain.
        ...['44', '45+5', '46', '46+7', '46+9', '46+11'],
        ...['49', '49+4', '49+7', '52', '52+4', '52+8', '64', '65', '94'],
        // Five axe swings, SB's lighter grenades and their flashes (241–242).
        '208',
        '238',
        ...Object.keys(donor.scripts).filter((key) =>
          /^24[0-6](?:\+|$)/.test(key),
        ),
        // Grenade release, flight and detonation, and FIRE's cast.
        ...[
          '211',
          '212',
          '212+10',
          '212+17',
          '212+24',
          '212+31',
          '213',
          '213+7',
        ],
        '226',
        // RED WAKE and COMET RISE, his own scripts in their place, and the
        // crescent COMET RISE casts, including its fading tail.
        '221',
        '233',
        '230',
        ...[8, 14, 20, 27].map((o) => `230+${o}`),
        // NO SUPER holds the final pose longer after a failed cancel.
        '235',
        // FIRE's crescent, in every timeline of it that moves.
        '227',
        ...[16, 24, 32, 40, 48, 56, 65, 73, 81, 89, 97].map((o) => `227+${o}`),
        // FIRE's dimmed hit and guard flashes.
        '228',
        '228+2',
        '327',
      ].sort(),
    );
    expect(data.resultScripts).toEqual(donor.resultScripts);
    expect(data.resultScripts).toEqual({ win: '94' });
  });

  it('puts his specials in the place of 3-TIMES’s, with their damage and afterimages', () => {
    const entries = (of: Data) =>
      (
        of as unknown as {
          commands: {
            entries: { name: string; near: number; steps: number[] }[];
          };
        }
      ).commands.entries;
    const mine = entries(data);
    // Both double motions precede their single-motion counterparts.
    for (const [entry, name, near] of [
      [1, 'FIVE-POINT COMET', 18090],
      [2, 'FIVE TIMES FASTER', 18070],
      [3, 'SB', 238],
      [16, '---cpu---', 18090],
      [4, 'COMET RISE', 233],
      [6, 'SKY CLEAVER', 18110],
      [7, 'FIVEFOLD REBIRTH', 18120],
      [10, 'CATCH UP', 18001],
      [19, 'Dash F', 11],
      [8, 'PIN 5', 18080],
      [9, 'ONE to FIVE!', 18020],
      [13, 'RED WAKE', 221],
    ] as const)
      expect(mine[entry - 1]).toMatchObject({ name, near });
    expect(mine[3].steps).toEqual(entries(donor)[3].steps);
    expect(mine[12].steps).toEqual(entries(donor)[5].steps);
    // RED WAKE's donor CPU row follows it to entry 13 in its original slot.
    expect(data.cpu[18].steps[0].command).toBe(13);

    const events = (key: string, op: string) =>
      data.scripts[key].events.filter((e) => e.op === op);
    // The last of the five rising crescents launches.
    expect(events('233', 'spawn').map((e) => e.action)).toEqual([
      313, 230, 230, 230, 230, 18012,
    ]);
    for (const [key, damage] of [
      ['208', 15],
      ['212', 15],
      ['213', 15],
      ['227', 20],
      ['221', 50],
      ['230', 20],
      ['18012', 20],
      ['18020', 16],
      ['18030', 16],
      ['18040', 16],
      ['18050', 22],
    ] as const)
      expect(
        [...new Set(events(key, 'box').map((e) => e.damage))].filter(Boolean),
        key,
      ).toEqual([damage]);
    for (const [key, t] of [
      ['221', 0],
      ['233', 8],
      ['18020', 0],
      ['18030', 0],
      ['18040', 0],
    ] as const)
      expect(events(key, 'wake'), key).toEqual([{ op: 'wake', gap: false, t }]);
    expect(events('18060', 'rally')).toMatchObject([
      { damage: 24, last: [17, 17, 18, 25, 26, 27], t: 2 },
    ]);
    // FOUR's comes of the leap's top, not of a tick of the script.
    expect(events('18050', 'wake')).toEqual([]);
    expect(events('18050', 'vault')).toEqual([
      { op: 'vault', ticks: 24, rise: 160, past: 110, wake: true, t: 4 },
    ]);
  });

  it('walks and runs 1.3 times as fast, and flies FIRE 15% faster', () => {
    const speeds = (of: Data, key: string) => [
      ...new Set(
        of.scripts[key].events
          .filter((e) => e.op === 'motion' && e.vx && e.vx !== 30000)
          .map((e) => e.vx),
      ),
    ];
    for (const [key, theirs, mine] of [
      ['2', [350], [455]],
      ['3', [-300], [-390]],
      // The run's and the CPU dash's, with their skid as it was.
      ['11', [800, 200], [1040, 200]],
      ['327', [800, 200], [1040, 200]],
      ['227', [1200], [1380]],
      ['227+97', [1200], [1380]],
    ] as const)
      expect([speeds(donor, key), speeds(data, key)], key).toEqual([
        theirs,
        mine,
      ]);
  });

  it("opens the grenade's window on contact, which a box nothing reaches arms", () => {
    const windows = (of: Data, key: string) =>
      of.scripts[key].events
        .filter((e) => e.op === 'window')
        .map(({ mode, min, max, t }) => [t, mode, min, max]);
    expect(windows(donor, '211')).toEqual([
      [0, 0, 30, 50],
      [15, 0, 30, 50],
    ]);
    expect(windows(data, '211')).toEqual([
      [0, 1, 30, 50],
      [15, 1, 30, 50],
    ]);
    const boxes = (of: Data) =>
      of.scripts['211'].events.filter((e) => e.op === 'box');
    expect(boxes(donor)).toEqual([]);
    expect(boxes(data)).toEqual([
      {
        op: 'box',
        slot: 0,
        x: 0,
        y: 30000,
        w: 1,
        h: 1,
        kind: 1,
        damage: 0,
        t: 0,
      },
    ]);
  });

  it("keeps 3-TIMES's whole-body figure on the select screen, in his own drawings", () => {
    const { actions, face } = own.select;
    const figure = actions[`${face}`]
      .filter((r) => r[0] === 0x0c)
      .map((r) => (r[3] | (r[4] << 8)) & 8191);
    expect(figure).toEqual([113, 114, 115]);
    for (const image of figure)
      expect(own.images.find((i) => i.index === image)?.filename).toBe(
        `fivetimes/${image}.png`,
      );
  });

  it('shows his own portrait and name on the VS card, in place of the strangers', () => {
    const [width, height] = pngSize(`${dir}/${spec.ui.portrait}`);
    // Inside the frame of the card's 220 x 240 ground (2004, 2005).
    expect([width <= 216, height <= 236]).toEqual([true, true]);
    for (const card of ['86', '87']) {
      // In VS (global 3 = 50) 3-TIMES's jumps to a stranger's picture, 88.
      const strangers = (of: Data) =>
        of.scripts[card].events.filter(
          (e) => e.op === 'test' && e.action === 88,
        );
      expect([strangers(donor).length, strangers(data).length]).toEqual([2, 0]);
      const { frames, events } = own.scripts[card] as unknown as {
        frames: Record<string, number>[];
        events: Record<string, unknown>[];
      };
      const pictures = frames.filter((f) => f.image !== 0);
      expect(pictures.length).toBeGreaterThan(0);
      for (const f of pictures)
        expect(f).toMatchObject({ image: 2003, dx: 0, dy: -2, width, height });
      // *NAME, his lettering.
      expect(events.some((e) => e.op === 'spawn' && e.action === 93)).toBe(
        true,
      );
    }
    // 3-TIMES's 2P has no card in VS (50), or the 1P's (50 + 10); his does.
    for (const key of ['50', '50+8', '50+10', '50+12'])
      expect(
        own.scripts[key].events.filter(
          (e) => e.op === 'spawn' && [86, 87].includes(e.action as number),
        ),
        key,
      ).toMatchObject([
        { action: 87, offset: 0, x: 640, y: 450, t: 0 },
        { action: 87, offset: 12, x: 640, y: 450, t: 0 },
      ]);
  });

  it("files every image of 3-TIMES's body it shows as its own", () => {
    const mine = new Map(own.images.map((i) => [i.index, i]));
    for (const image of times.images)
      if (shownImages(five).has(image.index) && image.index !== 8191)
        expect(mine.get(image.index)?.filename, `${image.index}`).toBe(
          `fivetimes/${image.index}.png`,
        );
  });

  // Pixels picked by hand well inside and well outside the shapes of
  // accents.json: the source colour, and what the README's rule makes of it.
  // 113 is the frame the shapes are drawn on, 203 lies turned a quarter, 208
  // is mirrored and 3001 is half as big again.
  itWithArt('places the Commander accents on the shared frames', () => {
    for (const [image, x, y, before, after] of [
      [113, 97, 111, 'a01010', '680818'], // the base red
      [113, 83, 21, 'c82020', 'f8c828'], // the gold crest
      [113, 108, 87, 'c82020', '504050'], // graphite
      [113, 70, 35, '583830', '980838'], // the visor's glass
      [113, 64, 66, 'f0a098', 'f0a098'], // skin, kept
      [203, 35, 28, 'f0a098', 'f848a0'],
      [203, 8, 32, 'c82020', 'f8c828'],
      [208, 21, 35, 'c84860', '980838'],
      [208, 35, 15, 'a01010', 'd8a020'],
      [3001, 128, 32, 'c82020', 'f8c828'],
      [3001, 62, 56, 'a01010', '302830'],
      [128, 207, 99, 'f8d028', 'f8c828'], // the axe blade, as his own
      [129, 162, 82, 'f89018', 'd8a020'], // drawings have it
      [137, 211, 153, 'f89018', 'f89018'], // the muzzle flame, kept
    ] as const) {
      const colour = (folder: string) => {
        const [r, g, b, a] = pixelAt(
          decodePng(readFileSync(`public/assets/${folder}/${image}.png`)),
          x,
          y,
        );
        expect(a).toBe(255);
        return ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
      };
      expect(
        [colour('times'), colour('fivetimes')],
        `${image} ${x} ${y}`,
      ).toEqual([before, after]);
    }
  });

  itWithArt(
    'keeps every silhouette, and the pictures 3-TIMES draws in their own palettes',
    () => {
      const theirs = new Map(times.images.map((i) => [i.index, i]));
      let accented = 0;
      const kept: number[] = [];
      for (const image of own.images) {
        if (!image.filename.startsWith('fivetimes/')) continue;
        const source = theirs.get(image.index);
        if (!source || [139, 2001, 2003].includes(image.index)) continue;
        const read = (name: string) => readFileSync(`public/assets/${name}`);
        if (image.own) {
          expect(read(image.filename), image.filename).toEqual(
            read(source.filename),
          );
          kept.push(image.index);
          continue;
        }
        const [a, b] = [source, image].map((i) => decodePng(read(i.filename)));
        expect([b.width, b.height]).toEqual([a.width, a.height]);
        for (let at = 3; at < a.rgba.length; at += 4)
          if (a.rgba[at] !== b.rgba[at])
            throw new Error(`${image.filename}'s silhouette differs at ${at}`);
        accented++;
      }
      // The opening still references 264 during its hidden setup.
      // The five guest portraits from the old entrance are unreachable.
      expect(accented).toBe(43);
      expect(kept).toEqual([264]);
    },
  );

  // Exports him from a copy of his folder by the Python `lines`, which call
  // `run` with a change to his spec or to his accents file: what they print.
  function exported(lines: string[]) {
    const tmp = mkdtempSync(join(tmpdir(), 'kept-'));
    try {
      cpSync(dir, join(tmp, 'game'), { recursive: true });
      return python(
        [
          'import json, pathlib, sys',
          'sys.path.insert(0, "scripts")',
          'import authored',
          `tmp = pathlib.Path(${JSON.stringify(tmp)})`,
          'authored.PUBLIC, authored.GENERATED = tmp / "public", tmp / "generated"',
          'authored.PUBLIC.mkdir()',
          'authored.GENERATED.mkdir()',
          'donor = json.loads(pathlib.Path("src/game/generated/times.json").read_text(encoding="utf8"))',
          'roots = [r for r in donor["responses"] if r] + [donor["start"], *donor["jumps"], *donor["walks"], donor["fall"]]',
          'spec_path, accents_path = tmp / "game/spec.json", tmp / "game/accents.json"',
          'spec_text, accents_text = spec_path.read_text(encoding="utf8"), accents_path.read_text(encoding="utf8")',
          'def run(change=lambda s: None, place=lambda a: None):',
          '    spec, accents = json.loads(spec_text), json.loads(accents_text)',
          '    change(spec)',
          '    place(accents)',
          '    spec_path.write_text(json.dumps(spec), encoding="utf8")',
          '    accents_path.write_text(json.dumps(accents), encoding="utf8")',
          '    try:',
          '        authored.export_authored("fivetimes", tmp / "game", {"times": (json.loads(json.dumps(donor)), roots, donor["twins"])})',
          '    except SystemExit as exit:',
          '        return str(exit)',
          '    return "exported"',
          ...lines,
        ].join('\n'),
      ) as string;
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }

  itWithArt(
    "shows a donor's drawing in a move of its own, and refuses patches, accents and portraits that fit nothing",
    () => {
      const refused = JSON.parse(
        exported([
          // Its punch as a move of its own too, showing the axe swing
          // (127).
          'move = dict(frames=[dict(image=127, dx=-5, dy=3, ticks=10, body=[])], events=[])',
          'moves = json.loads((tmp / "game/moves.json").read_text(encoding="utf8"))',
          'moves["moves"]["208"] = move',
          '(tmp / "game/moves.json").write_text(json.dumps(moves), encoding="utf8")',
          'good = run()',
          'made = json.loads((tmp / "generated/fivetimes.json").read_text(encoding="utf8"))',
          'frame = made["scripts"]["208"]["frames"][0]',
          'print(json.dumps(dict(good=good,',
          '    frame=[frame[k] for k in ("image", "dx", "dy", "width", "height")],',
          '    image=next(i for i in made["images"] if i["index"] == 127),',
          '    patch=run(lambda s: s["patch"].append(dict(script="2", op="motion", vx=1, set=dict(vx=2)))),',
          '    script=run(lambda s: s["patch"].append(dict(script="999", add=dict(op="sound", index=1, t=0)))),',
          // An event to add that the match does not know, with a field that
          // is not its own, or on no tick of the script.
          '    adds=[run(lambda s: s["patch"].append(dict(script="2", add=add))) for add in (',
          '        dict(op="wakes", t=0), dict(op="wake", gaps=True, t=0), dict(op="wake"), dict(op="wake", t=9999), 7)],',
          '    pose=run(place=lambda a: a["poses"].update({"9999": [0, 0, 0, 1]})),',
          '    portrait=run(lambda s: s["ui"]["portraitAt"].update(image=419)),',
          '    auras=[run(lambda s: s["ui"]["aura"].update(at)) for at in (',
          '        dict(image=2003), dict(image=8190), dict(drawings="ui/none"))],',
          '    portraits=[run(lambda s: s["ui"].update(portraitAt=at)) for at in (',
          '        "x", dict(image=2003), dict(image=2003, dy="1"), dict(image=2003, dy=True), dict(image=2003, dy=1, dx=1))],',
          // The wake: events with no block, a setting out of range and a
          // script it lacks.
          '    noWake=run(lambda s: s.pop("wake")),',
          '    wakeMost=run(lambda s: s["wake"].update(most=0)),',
          '    wakeDash=run(lambda s: s["wake"].update(dash=999)))))',
        ]),
      ) as Record<string, unknown>;
      expect(refused.good).toBe('exported');
      const { width, height } = times.images.find((i) => i.index === 127)!;
      expect(refused.frame).toEqual([127, -5, 3, width, height]);
      expect(refused.image).toEqual({
        index: 127,
        width,
        height,
        filename: 'fivetimes/127.png',
      });
      expect(refused.patch).toContain('matches no event of TIMES');
      expect(refused.script).toContain('matches no event of TIMES');
      expect(refused.pose).toContain("places the donor's images [9999]");
      expect(refused.adds).toEqual(
        Array(5).fill(
          expect.stringContaining(
            'patch of script 2 has an event the exporter cannot take',
          ),
        ),
      );
      expect(refused.portrait).toContain('ui.portraitAt');
      expect(refused.auras).toEqual(
        Array(3).fill(expect.stringContaining('ui.aura is')),
      );
      expect(refused.portraits).toEqual(
        Array(5).fill(expect.stringContaining('ui.portraitAt is')),
      );
      expect(refused.noWake).toContain('needs a wake block');
      expect(refused.wakeMost).toContain("wake has ['most']");
      expect(refused.wakeDash).toContain('wake names [999]');
    },
  );

  itWithArt(
    'refuses a pace, sounds, cues and a move set down that fit nothing',
    () => {
      const refused = JSON.parse(
        exported([
          // HPA-1081: the pace and the sounds of the wake, a cue of the
          // donor's sound at its own gain, and a move set down.
          'def wake(**change): return run(lambda s: s["wake"].update(change))',
          'def cue(**change): return run(lambda s: s["cues"][0].update(change))',
          'def placed(value):',
          '    path = tmp / "game/moves.json"',
          '    was = path.read_text(encoding="utf8")',
          '    changed = json.loads(was)',
          '    changed["moves"]["18081"]["placed"] = value',
          '    path.write_text(json.dumps(changed), encoding="utf8")',
          '    try:',
          '        return run()',
          '    finally:',
          '        path.write_text(was, encoding="utf8")',
          'print(json.dumps(dict(',
          '    faster=[wake(faster=f) for f in (dict(scale=0, scripts=[2]), dict(scale=1.5, scripts=[]), dict(scale=1.5))],',
          '    fasterScript=wake(faster=dict(scale=1.5, scripts=[999])),',
          '    sounds=[wake(sounds=v) for v in (dict(leave="wake-leave.wav"), dict(leave="wake-leave.wav", **{"return": "none.wav"}))],',
          '    cues=[cue(index=99999), cue(clip="victory.wav")],',
          '    gain=[cue(gain=g) for g in (2, -0.1, "0.5", True)],',
          '    voice=cue(voice=False),',
          '    patched=run(lambda s: s["patch"].append(dict(script="2", add=dict(op="sound", index=30, gain=3, t=0)))),',
          '    placed=placed("yes"))))',
        ]),
      ) as Record<'fasterScript' | 'voice' | 'patched' | 'placed', string> &
        Record<'faster' | 'sounds' | 'cues' | 'gain', string[]>;
      const all = (refusals: string[], says: string) =>
        expect(refusals).toEqual(
          refusals.map(() => expect.stringContaining(says)),
        );
      all(refused.faster, 'wake faster is');
      expect(refused.fasterScript).toContain('wake faster names [999]');
      all(refused.sounds, 'wake sounds are');
      all(refused.cues, 'names sound');
      all(refused.gain, 'not a number from 0 to 1');
      expect(refused.voice).toContain('has a voice of false, not true');
      expect(refused.patched).toContain('has a gain of 3');
      expect(refused.placed).toContain("has placed 'yes', not true");
    },
  );
});

// SAIBA's export (HPA-1051): RYUKO's, with her numbers, her own basic attacks
// and the wind she brings.
describe("SAIBA's authored export", () => {
  const { spec, moves, own, donor: ryuko } = fighter('saiba');
  const events = (key: string, op: string) =>
    own.scripts[key].events.filter((e) => e.op === op) as unknown as Record<
      string,
      number
    >[];

  it('takes her life, stocks, guard chip and desperation share from the spec: 520, five, 30 and 55', () => {
    const data = own as Export & {
      life: number;
      stocks: number;
      chip: number;
      scale: number;
    };
    expect(spec.stats).toEqual({ life: 520, stocks: 5, chip: 30, scale: 55 });
    expect([data.life, data.stocks, data.chip, data.scale]).toEqual([
      520, 5, 30, 55,
    ]);
  });

  it('keeps the crown and collar in the spec across both forms', () => {
    // The drawing builder replaces anchors.json on every full rebuild.
    const { headPivots } = spec as Spec & {
      headPivots: Record<string, number[]>;
    };
    const exported = (own as Export & { headPivots: Record<number, number[]> })
      .headPivots;
    expect(headPivots.idle).toEqual([110, 0, 6]);
    expect(exported[3]).toEqual(headPivots.idle);
    expect(headPivots['still-1']).toEqual([193, 36, 3]);
    expect(exported[own.scripts['19000'].frames[0].image]).toEqual(
      headPivots['still-1'],
    );
  });

  it('brings the wind and opens on the Greek temple', () => {
    const entry = json<Record<string, { wind?: boolean; stage?: string }>>(
      'src/game/generated/authored.json',
    ).saiba;
    expect(entry.wind).toBe(true);
    expect(entry.stage).toBe('greek');
  });

  it('adds ten ground commands and the CPU’s own for SANCTUS to her basics and movement', () => {
    expect(
      own.commands.entries.flatMap((entry, i) =>
        actionsOf(entry).length ? [i + 1] : [],
      ),
    ).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
    ]);
  });

  // Which clip plays where is saibaSounds.test.ts's.
  it('adds her own sounds to the donor’s, the cues’ clips in order', () => {
    expect(own.sounds.map((s) => s.index)).toEqual([
      ...ryuko.sounds.map((s) => s.index),
      ...Array.from({ length: 33 }, (_, i) => 20000 + i),
    ]);
    expect(events('19104', 'sound')).toHaveLength(1);
  });

  it('gives each attack its damage', () => {
    const damage = Object.fromEntries(
      Object.keys(moves)
        .map((key) => [
          key,
          events(key, 'box')
            .filter((e) => e.w && e.damage)
            .map((e) => e.damage),
        ])
        .filter(([, hits]) => hits.length),
    );
    expect(damage).toEqual({
      '178': [30],
      '180': [30],
      '181': [54],
      '182': [28],
      '183': [28],
      '184': [28],
      '185': [28],
      '186': [14],
      '188': [17],
      '189': [25],
      '191': [20],
      '192': [20],
      '193': [20],
      '194': [44],
      '200': [40],
      '19005': [16],
      '19006': [18],
      '19007': [30],
      '19012': [20],
      '19020': [12, 26],
      '19027': [28],
      '19031': [20],
      '19033': [70],
      '19040': [20],
      '19110': [14],
      '19111': [14],
      '19120': [110],
      '19123': [40],
      '19142': [260],
    });
  });

  // GO IN PEACE (HPA-1051): the turn downwind comes with him in front of her
  // body, and the release 30 ticks later takes 50. She turns again for it, in
  // case the wind was changed during the lift.
  it('turns downwind on the throw, then lets him go and takes 50', () => {
    expect(events('197', 'turn')).toEqual([
      { op: 'turn', downwind: 1, t: 14 },
      { op: 'turn', downwind: 1, t: 44 },
    ]);
    expect(events('197', 'hold').filter((e) => e.t === 14)).toMatchObject([
      { x: 0, y: -90 },
    ]);
    expect(events('197', 'power')).toMatchObject([{ otherLife: -50, t: 44 }]);
  });
});
