# SCWU Web: DVC authoring-asset migration — design and implementation plan

Status: implemented on this PR. Baseline reviewed: [main @ 9e2521b](https://github.com/cwchanap/scwu-web/commit/9e2521bdb9c2bdcb6b9a3123579c3e03f8b81e44), 2026-12-11. Implement on this same PR; no second implementation PR.

Superseded in part (13 Dec 2026, owner): once CI pulled the hand-off from DVC (PR #89), the `art/*/game/**` exemption below was dropped. Every PNG/WAV under `art/`, runtime game art included, is now a DVC payload; CI pulls the game art with the hand-off (`scripts/pull_assets.sh`). `AGENTS.md`, "Assets in DVC", is the current rule.

Sources: [central Game Repo Slimming & DVC Migration Plan v2](https://docs.google.com/document/d/1MKEc9hkkty_HKuxxFdxRgTguSHZXxXJA0EsLyZBUUxI/edit?tab=t.0#heading=h.jqvxb0yc6ziv), [repository-specific design review](https://github.com/cwchanap/scwu-web/pull/78#pullrequestreview-6294341315), [follow-up review](https://github.com/cwchanap/scwu-web/pull/78#pullrequestreview-6302648357). This narrower, non-destructive rollout intentionally defers v2's runtime asset CI integration and history rewrite for this repository. It retains v2's Google Drive default, pinned tools, preservation of text, local auth, clean restoration, and remote retention rules.

## 1. Motivation and revised boundary

The review measured 68.6 MiB whole Git pack, with historical PNG/WAV blobs outside `art/*/game/` accounting for 49.2 MiB (1,037 blobs) versus 3.3 MiB (408 blobs) inside game/. These are reviewer-provided measurements, not independently verified pack savings. About 94% of the reported authored binary history is authoring material, so moving the runtime inputs would add substantial deployment complexity for little additional benefit.

The complete latest main tree (9e2521b) independently confirms 409 authoring PNG/WAV files (12,824,287 bytes, ~12.23 MiB) and 321 game/ PNG/WAV files (3,292,934 bytes, ~3.14 MiB). The earlier plan's count of 240 runtime files is stale. Counts are informative, not a fixed migration manifest.

**Goal:** stop future accumulation of authored reference/intermediate binary revisions in Git while preserving paths, bytes, and all existing gameplay/export/deploy behavior. Existing historical blobs deliberately remain reachable: this PR does not shrink the existing Git pack or guarantee smaller fresh clones. No new game content.

### Existing architecture and why it can stay unchanged

- scripts/fingerprint.sh hashes `scripts/*.py` and non-hidden regular files under `art/*/game/`. scripts/authored.py discovers `art/*/game/spec.json`. The original handoff is ignored and stays in private R2; generated JSON, fixtures and packs retain the existing R2 publication pipeline.
- .github/workflows/ci.yml already publishes the PR head and merge-result bundles, and CI/Workers fetch by that same fingerprint. All runtime inputs remain Git-tracked, so no fingerprint v2, new bundle key, raw-asset validator, DVC download, Drive secret, cache or concurrency change is needed. Keep all existing Codecov and Playwright jobs as-is.
- src/exporter.test.ts reads runtime inputs directly and reads art/toppa/sprites/anchors.json in an unskipped test. The latter is text and stays tracked. Its full-art scan ("cuts nothing under art/ from the game") is gated by itWithArt, which skips under CI as it already does. Ordinary gameplay validation (`bun run validate`) must work with only Git-tracked art and the existing private handoff; the full-art scan checks PNGs actually present and runtime art already supplies its minimum count. Hydrate reference art only for reference-art work, its full-art verification, and the one-time migration parity gate. Do not add new test skips or weaken assertions. Review all CI-active readers against the refreshed base during implementation and prove the unhydrated checkout works.

## 2. Storage policy

The durable rule is: PNG and WAV files (case-insensitive extensions) anywhere below `art/` **except** `art/<subject>/game/**` belong in DVC; all runtime inputs under `art/<subject>/game/**` and all textual art metadata remain in Git. Future authoring binary formats can be considered when actually introduced. Do not introduce extension-wide ignore rules.

| Path                                                                                                                                   | Treatment                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `art/*/game/**`                                                                                                                        | Keep in Git, byte-for-byte, including images, sound, specs, moves, palettes and anchors                         |
| art/delta/{check,refs}/; art/{shuwa,toppa}/refs/; art/shuwa/round7/{henshin,idle,specium,walk}/; art/{shuwa,toppa}/ui/schemes/         | DVC directory targets if verified binary-only; otherwise explicit binary targets                                |
| art/{delta,toppa}/{sprites,fx}/ and root PNGs of art/shuwa/round7/                                                                     | DVC individual binary targets; keep anchors.json, frames.json and other metadata in Git                         |
| Any additional current/future art/ PNG/WAV outside game/                                                                               | Apply the same rule at implementation time; prefer binary-only directories, explicit files in mixed directories |
| Other art/ text, prompts, tools, docs, Python scripts                                                                                  | Keep in Git                                                                                                     |
| public/achievements/, public/fonts/                                                                                                    | Keep in Git; directly served small inputs                                                                       |
| `scwu-web-handoff/`, `public/assets/`, `src/game/generated/`, `src/game/__fixtures__/`, `art/*/out/`, build outputs and test artifacts | Keep existing external/ignored behavior; never put original handoff or regenerated runtime outputs in DVC       |

No path reshuffling, encoding changes, or blanket `art/` ignore. Never DVC-track `art/` as a whole, `art/<subject>/` as a whole, or any part of `art/<subject>/game/` (including a directory target represented by a sibling `game.dvc`). Directory targets only when the entire subtree consists of eligible binary files; a new text file in a DVC directory requires splitting the target so text remains tracked. DVC metadata and its generated scoped .gitignore entries are committed; payloads remain in the working tree, not Git. Directory pointers reduce metadata count, not the number of unique remote objects.

### Remote and tooling

Keep the central plan's dedicated Personal Google Drive remote (gdrive_storage) with local developer OAuth desktop credentials. No CI Google Drive service account, GDRIVE_CREDENTIALS_DATA or new R2 permissions are needed. Use --local for client ID/secret and any developer auth overrides; keep credentials and .dvc/config.local out of Git. The owner provisions Drive API, folder ID and OAuth desktop client before migration; validate actual access. Keep gdrive_acknowledge_abuse true and jobs 4 as in v2. Do not reuse the original game handoff for DVC. Retain all uploaded versions; no remote/cloud GC.

Pin tested compatible dvc and dvc-gdrive versions in requirements-dvc.txt. Use uv for installation in an isolated environment (e.g. outside the repository):

    uv venv --python 3.12 "$DVC_VENV"
    uv pip install --python "$DVC_VENV/bin/python" -r requirements-dvc.txt

Set DVC_VENV to an absolute developer-local virtual environment path and activate the environment or invoke its dvc executable. No standalone pip install/upgrade in CI; no CI Python tooling installation at all is needed in this scope. If CI ever needs DVC, require pinned setup-uv, Python 3.12 and uv pip install from the same requirements file, not pip.

R2 is an alternative if the owner later changes the common backend policy. Do not switch merely to reuse current credentials: the chosen central default is Google Drive, and the existing private handoff bucket is not a new DVC dependency. Follow v2's full retained-revision fetch/push and verification procedure if a backend migration is ever necessary.

## 3. Single-PR implementation

### A. Refresh audit and baseline

- Update/rebase this draft onto current main before actual migration. Enumerate tracked files using the rule above (NUL-safe paths and case-insensitive extensions); count and generate exact SHA-256 manifest of eligible binary paths in a clean materialized checkout. Do not hardcode the snapshot of 409 files. Use the immediate pre-migration Git commit as the comparison baseline so unrelated merged art changes are not mistaken for migration regressions.
- Verify the working tree is clean or preserve pending local changes outside the repo. Record the baseline commit, current file inventory and sizes. The reviewer found no historical LFS configuration on any ref; latest main independently has no .gitattributes or .lfsconfig. A lightweight sanity check for actual payloads and LFS pointer stubs suffices. If unexpected LFS is found, stop and revisit the relevant v2 precautions; do not require git-lfs installation or a historical LFS backup workflow where none is present.
- Preserve the baseline commit in normal Git ancestry. No destructive cleanup, rewriting or external mirror requirement for this change. Record the existing fingerprint and asset version for the same runtime inputs; keep original handoff private and use existing export/preview infrastructure.

### B. Initialize DVC and migrate the authoring files

- Create pinned requirements-dvc.txt; install with uv. Initialize DVC and configure the dedicated remote; keep OAuth secrets local. Prefer standard DVC commands with no wrappers or pipelines. Test developer push and restoration from a clean temporary cache with actual credentials; use the migrated files for the real restore test rather than committing a smoke binary.
- Run git rm --cached (recursive for approved binary-only directories), leaving all working copies intact. Run dvc add on those targets. Check full staged inventory: no eligible binary remains in Git, no runtime input or text is removed, all approved paths are represented by DVC metadata, ignored outputs remain ignored. Record checksums and push DVC data before pushing Git pointers. If upload fails, do not publish pointers.
- Immediately after dvc init/add, with .dvc/cache/ and .dvc/tmp/ populated and local DVC config present, run `bun run format:check && bun run lint`. If either tool traverses DVC state, add `.dvc/` to .prettierignore and/or `.dvc/**` to eslint.config.js as needed; rerun both. Keep existing checks on authored source/JSON; do not broadly ignore art/. Ensure DVC-generated metadata/ignore files are not inadvertently reformatted into invalid pointers.
- Keep the base runtime game tree and scripts unchanged. No edits to scripts/fingerprint.sh, export/deploy scripts, CI YAML, Cloudflare configuration, runtime game logic or existing test skip rules.

### C. Add one storage guard to the existing Vitest suite

Add one small normal unit test (for example src/art-storage.test.ts) that checks the Git index, not the restored filesystem. It must run with CI=true, without DVC or Drive credentials, and enforce both directions of the boundary: no raw authoring PNG/WAV in Git outside game/, and no DVC pointers that could cover runtime game/ inputs. The latter protects fingerprint.sh from hashing different file sets in plain vs hydrated checkouts. Use git ls-files -z and explicitly set cwd to the repository root, independent of the runner's cwd. Example:

```ts
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('keeps authoring binaries in DVC and runtime inputs in Git', () => {
  const tracked = execFileSync(
    'git',
    ['ls-files', '-z', '--', 'art/', ':(icase)art.dvc'],
    {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      encoding: 'utf8',
    },
  )
    .split('\0')
    .filter(Boolean);
  const isGame = (path: string) => /^art\/[^/]+\/game\//.test(path);
  const forbidden = tracked.filter(
    (path) => /\.(png|wav)$/i.test(path) && !isGame(path),
  );
  const runtimePointers = tracked.filter(
    (path) =>
      /\.dvc$/i.test(path) &&
      (isGame(path) ||
        /^art\/[^/]+\/game\.dvc$/i.test(path) ||
        /^art\.dvc$/i.test(path) ||
        (/^art\/[^/]+\.dvc$/i.test(path) && !/\.(png|wav)\.dvc$/i.test(path))),
  );
  expect(forbidden, 'authoring binary paths in Git').toEqual([]);
  expect(
    runtimePointers,
    'DVC pointers covering runtime inputs or whole art/subjects',
  ).toEqual([]);
});
```

DVC's directory pointers sit beside their target, so a nested pointer-only check is not sufficient: game.dvc and whole-art/whole-subject directory pointers must also fail (root-level authoring PNG/WAV file pointers remain allowed). This is a path-rule guard, not a DVC metadata parser or new service. DVC pipelines are out of scope.

In a disposable checkout, stage forbidden authoring PNG/WAV (including uppercase extension and a new fighter), a file pointer inside game/, a nested directory pointer, a sibling game.dvc and whole-art/subject directory pointers to demonstrate failures; confirm runtime PNG/WAV, textual metadata and valid authoring pointers pass. Discard the scratch checkout; never push test files. The pre-commit gate (`.husky/pre-commit`) runs `bun run test:fast` unconditionally in every checkout, and this test is included in `vitest.fast.config.ts`, so the guard runs whether or not generated inputs are available; the existing CI test job runs it on the merge result. Reconcile open PRs that violate the rule with dvc add/push before merging; no coordinated freeze or closure of unrelated PRs.

### D. Document developer workflows

Update AGENTS.md and art/README.md, plus a short README clarification if needed. Fix wording that assumes all art/ is Git-tracked. Explain:

- Ordinary build/deploy/CI, gameplay development and local `bun run validate` need no DVC or Drive access; `art/*/game/` and textual metadata stay in Git. Existing private handoff/export prerequisites still apply. The existing itWithArt scan covers the files actually present; unhydrated reference PNGs are not available to scan, but are not necessary for ordinary gameplay validation.
- On clean clones used for reference-art authoring/editing or checking reference art against the existing full-art scan, install pinned DVC using uv, set local auth and run `dvc pull -j 4` first. Run one hydrated `bun run validate` as part of this migration's acceptance to retain the original reference-art coverage. Do not add a new predev/build auto-pull.
- In an active worktree use dvc status before restoring; preserve pending asset edits and run dvc add on the relevant targets. Do not force checkout over dirty DVC outputs. Run dvc push -j 4 successfully before git push of changed pointers. Commit text/metadata normally. No automatic remote GC. Keep local auth/key material outside Git.

## 4. Verification and acceptance

Single migration PR implementing this plan. Existing CI's build-and-lint, test and playwright jobs skip draft PRs; mark ready when implementation is ready for those gates. Do not count the draft assets job/preview alone as full acceptance. No human acceptance criterion, no new screenshot/audio harness, no special cache matrix or scratch revision branches.

- [ ] Fresh clone at the migrated commit with empty DVC cache: restore the approved authoring files via actual dvc pull, verify 100% SHA-256 path/byte parity against the immediate pre-migration snapshot; compare complete inventory, not just files that happened to restore. Confirm clean dvc status, no LFS pointer stubs, no credential files tracked, no private handoff/generated output in DVC.
- [ ] Exact Git-tree parity for `art/*/game/**`, scripts and other retained runtime inputs; scripts/fingerprint.sh returns the same value for the pre-migration baseline and both plain and hydrated migration checkouts. Existing asset-version.json/content version and R2 bundle are unchanged for identical handoff/runtime inputs. No changes to ci.yml, Workers configuration or fingerprint script. No DVC install/download or Drive credentials in CI/Workers.
- [ ] Storage guard passes in an ordinary unhydrated checkout with no DVC installed; rejects staged outside-game PNG/WAV (including uppercase extension and a new fighter) and runtime-covering DVC pointers (inside game/, sibling game.dvc and whole-art/subject targets); allows runtime binaries, JSON and valid authoring pointers. No eligible raw authoring binaries in Git after migration. DVC add/push required for new reference art.
- [ ] Existing CI passes with unhydrated reference art: assets, formatting/lint/check/build, coverage/unit tests, and both Playwright projects. Ordinary local `bun run validate` succeeds without DVC or Drive setup (existing private handoff present); run it once more after reference-art restoration for this migration, including the existing full-art scan. Verify formatting and lint in both unhydrated and populated DVC worktrees; no new skips or weakened checks.
- [ ] E2E and visual acceptance: reuse the existing Chromium smoke/mode-select scenario via browser MCP on the existing preview or local build and capture one representative screenshot for visual parity with the baseline. No separate manual gameplay pass, new scenario, custom screenshot-diff or audio harness; the unchanged fingerprint/content version and existing CI Playwright suites are the primary parity evidence. MCP performs this automated acceptance, not a human. One platform is sufficient; keep evidence outside the repo.
- [ ] Developer docs cover uv pins, authoring/runtime boundary, clean vs dirty worktrees, push-before-Git and no remote GC. DVC files and scoped ignores do not break tools or formatting/lint.

## 5. History retention and deferred work

**No Git history rewrite for this repository now.** The existing ~69 MiB pack is modest, and historical objects will also be retained through GitHub PR refs. Avoid force-pushes, write freeze, disrupting open PRs and requiring every developer/agent to reclone. Git ancestry retains all pre-migration art versions; DVC preserves new authoring revisions. The immediate benefit is slower future Git growth, not a smaller existing repository. Track clone/pack size if it becomes a problem. Only revisit history stripping if measured clone cost warrants it, with separately explicit owner authorization and the central v2 two-point verified external backups, exact strip/OID/ref audit, scoped lease/rollback and frozen post-rewrite verification. Do not execute any of those operations as part of this PR.

Defer moving game/ inputs unless they become a material contributor to repository growth; at that point re-evaluate metadata fingerprint and cache-first CI design. No CI cache, Drive service account, concurrency adjustment, R2 backend change, custom validator, asset packing, or history rewrite in this scope.

Implementation prerequisites were met for this PR: dedicated Drive folder/OAuth access, compatible tested uv-installed dependency pins, refreshed baseline and real restore/test evidence recorded on the PR. API inspection does not establish actual historical clone-size savings or remote access. The literal `bun run validate` with the handoff and non-draft CI remain pending acceptance gates (section 4).
