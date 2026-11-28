// The export pipeline's publication contract: the exporter fingerprint the
// Cloudflare builds check, the DOM art the scan publishes and the manifest it
// names. Python spawns need the handoff (`bun run assets` ran where these
// pass), so they skip on CI like the art tests.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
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
const copyFingerprintTree = (root: string) => {
  for (const name of fingerprintFiles()) {
    const target = join(root, name);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(new URL(`../${name}`, import.meta.url), target);
  }
};
// The three fingerprints of the copied tree: python's inputs()/exporter()
// and the shell script_sha.
const fingerprints = (root: string) => {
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
  const shell = spawnSync('bash', ['scripts/fingerprint.sh'], {
    encoding: 'utf8',
    cwd: root,
  });
  expect(shell.status).toBe(0);
  return {
    inputs: inputs!,
    exporter: exporter!,
    shell: shell.stdout.trim(),
  };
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
      const before = fingerprints(root);
      // The copy is faithful: its exporter() matches the real checkout's.
      expect(before.exporter).toBe(exporterSha());
      expect(before.shell).toBe(before.exporter);

      // Edit the authored PNG in the copy only.
      const victim = join(root, 'art/hud/en-700.png');
      writeFileSync(
        victim,
        Buffer.concat([readFileSync(victim), Buffer.from('art-edit')]),
      );

      const after = fingerprints(root);
      expect(after.exporter, 'python exporter()').not.toBe(before.exporter);
      expect(after.inputs, 'python inputs()').not.toBe(before.inputs);
      expect(after.shell, 'fingerprint.sh').not.toBe(before.shell);
      expect(after.shell).toBe(after.exporter);

      // The real art was only ever read.
      expect(
        readFileSync(new URL('../art/hud/en-700.png', import.meta.url)),
      ).toEqual(realEn700);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  itWithArt(
    'moves when either sign lettering is edited, in an isolated copy',
    () => {
      // The signs' mutation experiment (HPA-770): CHAOS's new input and the
      // existing LONG one both feed every fingerprint, so a lettering redraw
      // invalidates the Cloudflare builds' check with no per-file edit.
      const root = mkdtempSync(join(tmpdir(), 'exporter-sign-edit-'));
      try {
        copyFingerprintTree(root);
        for (const name of signArt()) {
          const before = fingerprints(root);
          expect(before.exporter).toBe(exporterSha());
          const victim = join(root, name);
          const original = readFileSync(victim);
          writeFileSync(victim, Buffer.concat([original, Buffer.from('e')]));
          const after = fingerprints(root);
          expect(after.exporter, `${name} exporter()`).not.toBe(
            before.exporter,
          );
          expect(after.inputs, `${name} inputs()`).not.toBe(before.inputs);
          expect(after.shell, `${name} script_sha`).not.toBe(before.shell);
          expect(after.shell).toBe(after.exporter);
          writeFileSync(victim, original);
        }
        // The sign tree held both letterings, so the loop above ran for
        // CHAOS and LONG.
        expect(signArt().sort()).toEqual([
          'art/signs/br-chaos.png',
          'art/signs/br-long.png',
        ]);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );

  itWithArt(
    'enumerates the sign tree recursively and sorted, dotfiles excluded',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'exporter-sign-tree-'));
      try {
        copyFingerprintTree(root);
        const before = fingerprints(root);
        // A nested file joins the enumeration and moves every fingerprint.
        mkdirSync(join(root, 'art/signs/nested/deep'), { recursive: true });
        writeFileSync(join(root, 'art/signs/nested/deep/extra.png'), 'x');
        const nested = fingerprints(root);
        for (const key of ['exporter', 'inputs', 'shell'] as const)
          expect(nested[key], `nested ${key}`).not.toBe(before[key]);
        // A dotfile — even nested — is no input: nothing moves again.
        writeFileSync(join(root, 'art/signs/.DS_Store'), 'x');
        writeFileSync(join(root, 'art/signs/nested/.hidden.png'), 'x');
        const dotted = fingerprints(root);
        for (const key of ['exporter', 'inputs', 'shell'] as const)
          expect(dotted[key], `dotfile ${key}`).toBe(nested[key]);
      } finally {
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

  it("build.sh's branches and CI's fetch-generated.sh hash the same files as the shared digest", () => {
    // The three shell consumers list the fingerprint's files inline. Their
    // cat pipelines — build.sh's sha256sum and shasum branches alike and
    // the CI fetch's want — must be the same text, so the sign tree rides
    // all of them with no per-file edit; the agreement test above proves
    // the pipeline's bytes match python's and the shared digest.
    const build = readFileSync(
      new URL('../scripts/build.sh', import.meta.url),
      'utf8',
    );
    const cats = [
      ...build.matchAll(
        /cat (scripts\/export_assets\.py.+) \| (?:sha256sum|shasum -a 256)$/gm,
      ),
    ].map((m) => m[1]);
    expect(cats).toHaveLength(2);
    expect(cats[0], "build.sh's two branches differ").toBe(cats[1]);
    const fetch = readFileSync(
      new URL('../.github/scripts/fetch-generated.sh', import.meta.url),
      'utf8',
    );
    const want =
      /want=\$\(cat (scripts\/export_assets\.py.+) \| sha256sum/.exec(fetch);
    expect(want, 'CI fetch-generated.sh want pipeline').not.toBeNull();
    expect(want![1]).toBe(cats[0]);
    // The sign tree is in the one shared list, after SHUWA's, with no
    // per-file hardcoding of either lettering.
    expect(cats[0]).toContain('art/signs');
    expect(cats[0]).not.toContain('br-chaos.png');
    expect(cats[0]).not.toContain('br-long.png');
    // And the shell pipeline's bytes hash to the shared digest here and
    // now — the real checkout, whichever branch this platform takes.
    const shell = spawnSync(
      'bash',
      ['-c', `cat ${cats[0]} | shasum -a 256 | awk '{print $1}'`],
      { encoding: 'utf8' },
    );
    expect(shell.status).toBe(0);
    expect(shell.stdout.trim()).toBe(exporterSha());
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
  lamp: { colors: Record<string, string> };
}>(`${ART}/spec.json`);
const anchors = json<
  Record<string, { anchor: [number, number]; size: [number, number] }>
>(`${ART}/anchors.json`);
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
    // and 238), so SPECIUM fires once per lamp charge.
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
    // His lamp's blues stay blue in every scheme.
    for (const blue of Object.keys(spec.lamp.colors))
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
    expect(held.map((f) => f.image).filter((i) => !donor.has(i))).toEqual([
      422,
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
      const point = donor.get(her.image) ?? [Math.floor(wd / 2), hd];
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
// image 8007 at export. The oracle below decodes the PNGs and reimplements
// the rotation/compositing independently, so the exporter's own math is not
// trusted on its own word.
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

// colorsys's rgb_to_hls/hls_to_rgb, ported line for line: python and JS share
// IEEE doubles, so the same operations round identically — banker's rounding
// included (python's round()), and python's floored modulo, which correcting
// a negative remainder by one addition reproduces exactly ((x + n) % n would
// round twice and drift a ulp).
const pyRound = (x: number) => {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
};
const pymod = (x: number, n: number) => {
  const m = x % n;
  return m < 0 ? m + n : m;
};
const rgbToHls = (r: number, g: number, b: number) => {
  const maxc = Math.max(r, g, b);
  const minc = Math.min(r, g, b);
  const sumc = maxc + minc;
  const rangec = maxc - minc;
  const l = sumc / 2;
  if (minc === maxc) return [0, l, 0] as const;
  const s = l <= 0.5 ? rangec / sumc : rangec / (2 - maxc - minc);
  const rc = (maxc - r) / rangec;
  const gc = (maxc - g) / rangec;
  const bc = (maxc - b) / rangec;
  let h: number;
  if (r === maxc) h = bc - gc;
  else if (g === maxc) h = 2 + rc - bc;
  else h = 4 + gc - rc;
  return [pymod(h / 6, 1), l, s] as const;
};
const hlsV = (m1: number, m2: number, hue: number) => {
  hue = pymod(hue, 1);
  if (hue < 1 / 6) return m1 + (m2 - m1) * hue * 6;
  if (hue < 0.5) return m2;
  if (hue < 2 / 3) return m1 + (m2 - m1) * (2 / 3 - hue) * 6;
  return m1;
};
const hlsToRgb = (h: number, l: number, s: number) => {
  if (s === 0) return [l, l, l] as const;
  const m2 = l <= 0.5 ? l * (1 + s) : l + s - l * s;
  const m1 = 2 * l - m2;
  return [hlsV(m1, m2, h + 1 / 3), hlsV(m1, m2, h), hlsV(m1, m2, h - 1 / 3)];
};
// The independent oracle of the exporter's hue rotation: shift degrees in
// HLS, lightness/saturation/alpha untouched.
const rotateHue = (r: number, g: number, b: number, shift: number) => {
  const [h, l, s] = rgbToHls(r / 255, g / 255, b / 255);
  const rotated = pymod(h * 360 + shift, 360) / 360;
  const [rr, gg, bb] = hlsToRgb(rotated, l, s);
  return [pyRound(rr * 255), pyRound(gg * 255), pyRound(bb * 255)] as const;
};
const pixelAt = (png: Png, x: number, y: number) => {
  const i = (y * png.width + x) * 4;
  return [...png.rgba.subarray(i, i + 4)];
};

describe("B.R. CHAOS's authored sign (HPA-770)", () => {
  const board = () => decodePng(readFileSync('public/assets/zaku/8007.png'));
  const frame = () => decodePng(readFileSync('public/assets/zaku/8004.png'));
  const lettering = () => decodePng(readFileSync('art/signs/br-chaos.png'));

  itWithArt(
    'is the 260×204 violet composite, centred lettering, alpha kept',
    () => {
      const sign = board();
      expect([sign.width, sign.height]).toEqual([260, 204]);
      const pink = frame();
      const letters = lettering();
      expect([letters.width, letters.height]).toEqual([200, 60]);
      const x0 = (260 - 200) / 2;
      const y0 = (204 - 60) / 2;
      expect([x0, y0]).toEqual([30, 72]);
      // Every pixel: the frame hue-shifted -63°, the lettering given the same
      // shift and composited source-over centred — independently recomputed.
      let checked = 0;
      for (let y = 0; y < 204; y++)
        for (let x = 0; x < 260; x++) {
          const i = (y * 260 + x) * 4;
          const [fr, fg, fb, fa] = pink.rgba.subarray(i, i + 4);
          const [rr, rg, rb] = rotateHue(fr, fg, fb, -63);
          let expect_ = [rr, rg, rb, fa];
          const lx = x - x0,
            ly = y - y0;
          if (lx >= 0 && lx < 200 && ly >= 0 && ly < 60) {
            const li = (ly * 200 + lx) * 4;
            const sa = letters.rgba[li + 3];
            if (sa) {
              const [lr, lg, lb] = rotateHue(
                letters.rgba[li],
                letters.rgba[li + 1],
                letters.rgba[li + 2],
                -63,
              );
              const inv = 255 - sa;
              const da = fa;
              const oa = sa + (da * inv) / 255;
              expect_ = [
                pyRound((lr * sa + (rr * da * inv) / 255) / oa),
                pyRound((lg * sa + (rg * da * inv) / 255) / oa),
                pyRound((lb * sa + (rb * da * inv) / 255) / oa),
                pyRound(oa),
              ];
            }
          }
          expect(pixelAt(sign, x, y), `pixel ${x},${y}`).toEqual(expect_);
          checked++;
        }
      expect(checked).toBe(260 * 204);
    },
  );

  itWithArt(
    'keeps the white interior, shifts the frame violet, preserves alpha',
    () => {
      const sign = board();
      const pink = frame();
      // The transparent corners stay exactly transparent (alpha preserved).
      expect(pixelAt(sign, 0, 0)[3]).toBe(0);
      expect(pixelAt(sign, 0, 0)).toEqual(pixelAt(pink, 0, 0));
      // The frame's palette spots away from the lettering: exact violets.
      const spots: [number, number, number[]][] = [
        // mid pink (226,0,127) -> violet (88,0,226)
        [20, 0, [88, 0, 226, 255]],
        // light pink (255,189,214) -> (227,189,255)
        [10, 0, [227, 189, 255, 255]],
      ];
      for (const [x, y, want] of spots) {
        const source = pixelAt(pink, x, y);
        expect(
          rotateHue(source[0], source[1], source[2], -63),
          `${x},${y}`,
        ).toEqual(want.slice(0, 3));
        expect(pixelAt(sign, x, y), `sign ${x},${y}`).toEqual(want);
      }
      // The white interior is unsaturated: unchanged by the shift. A spot
      // inside the board clear of the lettering (x 30–230, y 72–132).
      expect(pixelAt(pink, 130, 30)).toEqual([255, 255, 255, 255]);
      expect(pixelAt(sign, 130, 30)).toEqual([255, 255, 255, 255]);
      // No pink survives: every coloured pixel's hue sits in the violet band
      // (the composite's saturated hues measure exactly 240–280), never the
      // pink one. Near-white pixels sit out: their 1-ulp tints give the HLS
      // saturation a meaningless denominator ((255,254,255) reads s 1.0).
      for (let i = 0; i < 260 * 204; i++) {
        const [r, g, b, a] = sign.rgba.subarray(i * 4, i * 4 + 4);
        if (!a) continue;
        const [h, l, s] = rgbToHls(r / 255, g / 255, b / 255);
        if (s < 0.2 || l > 0.95) continue;
        expect(h * 360, `pixel ${i} hue`).toBeGreaterThan(230);
        expect(h * 360, `pixel ${i} hue`).toBeLessThan(295);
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
          const [, , s] = rgbToHls(r / 255, g / 255, b / 255);
          if (s > 0.5) {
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
});
