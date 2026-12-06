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
import { bytesOf, parsePack } from './game/packs';
import {
  heldPlacement,
  placement,
  type Frame as Placed,
} from './game/standing';
import { inflateSync } from 'node:zlib';
import { exporterSha, itWithArt } from './game/testing';
import manifest from './game/generated/assets-version.json';

const python = (expression: string) =>
  execFileSync('python3', ['-B', '-c', expression], {
    encoding: 'utf8',
  }).trim();

// Python's exporter() and inputs() import the handoff's parsers, which CI
// does not have (as itWithArt); the shell, exporterSha and the rule need none,
// so the fingerprint tests run everywhere and add Python where they can.
const withHandoff = !process.env.CI;

// A fingerprint copy of the checkout: the exporter's scripts and all of art/
// (its game/ folders and the authoring files beside them, which are no
// input), plus, for Python, the sources dom_art() scans and the handoff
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
    [...code, ...art]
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

  it('covers the exporter code and every art/*/game folder, and nothing else, in an isolated copy', () => {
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
        'art/dora/game/name.png',
        'art/signs/game/br-chaos.png',
        'art/signs/game/br-long.png',
        'art/shuwa/game/spec.json',
        'scripts/export_assets.py',
        'scripts/authored.py',
      ])
        check(name, true, edit(name));
      // A new authored fighter's folder, a future authored stage's and a
      // new exporter file join with no list edited.
      check(
        'a new fighter folder',
        true,
        add('art/newbie/game/spec.json', 'art/newbie'),
      );
      check(
        'a new stage folder',
        true,
        add('art/stages/game/0.png', 'art/stages'),
      );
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
    for (const name of ['shuwa', 'toppa', 'br-chaos', 'br-long', 'en-700'])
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
    for (const name of [
      'scripts/fetch-generated.sh',
      'scripts/ensure-bundle.sh',
      'scripts/upload_r2.sh',
    ])
      expect(read(name), name).toContain('fingerprint.sh');
    expect(read('scripts/build.sh')).toContain('fetch-generated.sh');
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
      ).toBe('newbie shuwa');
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
          'spec = dict(name="NEWBIE", seat=43, donor="lender")',
          'def refusal(block):',
          '    try:',
          '        authored.game_settings("NEWBIE", dict(spec, game=block), 7)',
          '    except SystemExit as exit:',
          '        return str(exit)',
          'print(json.dumps(dict(',
          '    all=authored.game_settings("NEWBIE", dict(spec, game=game), 7),',
          '    none=refusal(None),',
          '    unknown=refusal(dict(game, speed=1)),',
          '    invalid=refusal(dict(game, backDash="14")),',
          '    flag=refusal(dict(game, backDash=True)),',
          '    flagKey=refusal(dict(game, keys=[["dash", True]])),',
          '    team=refusal(dict(game, modes=["single", "team"])),',
          '    story=refusal(dict(game, modes=["story"])),',
          '    **{k: refusal({n: v for n, v in game.items() if n != k}) for k in game})))',
        ].join('\n'),
      ),
    );
    expect(refused.all).toEqual({
      name: 'NEWBIE',
      seat: 43,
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
    // Only VS single opens an authored seat yet: TEAM VS needs a card and a
    // tile, story mode a scenario, which the export does not make.
    for (const mode of [refused.team, refused.story])
      expect(mode).toContain('TEAM VS needs a card and a tile');
    expect(refused.story).toContain('story mode a scenario');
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
      for (const fighter of ['shuwa', 'toppa'])
        expect(text, `${name} names ${fighter}`).not.toContain(fighter);
    }
    for (const name of ['scripts/authored.py', 'scripts/export_io.py'])
      expect(readFileSync(name, 'utf8').toLowerCase(), name).not.toContain(
        'ryuko',
      );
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
          ...new Uint8Array(readFileSync(`art/hud/game/${art}.png`)),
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
  drop: Record<string, number[]>;
  cutInputs: number[];
  form: Record<string, number | number[]>;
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

  it('shows only images his spec maps to a drawing or an fx', () => {
    const moves = shuwa.commands.entries.flatMap(actionsOf);
    const own = fighterScripts(shuwa.scripts, [
      ...moves,
      174,
      ...shuwa.responses.filter(Boolean),
      shuwa.start,
      ...shuwa.jumps,
      ...shuwa.walks,
      shuwa.fall,
      // The giant's scripts, which only the runtime enters (spec.json `form`).
      ...Object.values(spec.form).flat(),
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
    // His drawings take them; his effects, HUD face and lettering
    // keep their own colours.
    const own = new Map(shuwa.images.map((i) => [i.index, i.own === true]));
    for (const image of [...Object.keys(spec.images), 419])
      expect(own.get(Number(image)), `${image}`).toBe(false);
    for (const image of [...spec.fx, 2000, 2001, 2002, 464])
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
    // The exporter's own copies of the art: every authored fighter's images
    // (a folder with game/spec.json, art/README.md), the EN digits and
    // DoraEmon's name plate.
    const authored = readdirSync('art').filter((name) =>
      existsSync(`art/${name}/game/spec.json`),
    );
    const copies = (path: string) =>
      authored.some((name) => path.startsWith(`${name}/`)) ||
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
