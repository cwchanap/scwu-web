# SCWU Web: remote-branch purge and `main` history rewrite — design

Status: executed 2026-12-12 (owner waived approval gate). Baseline:
`main` @ `506e139e` (tree `a1eb31860693915e3bb2ba0ccd5d37e15642bbeb`,
`scripts/fingerprint.sh` = `124ffbddb22ba0fffa2523f6f85439aac50208036a2c3fdec1cff74094f730b9`).
Executed result: rewritten `main` tip `0ebe62e7` (restore commit; tree and
fingerprint identical to baseline), scoped-lease force-push, then 79
non-`main` heads deleted — exactly one head as of 2026-12-12 (point-in-time:
Dependabot's weekly Monday runs in `.github/dependabot.yml` will create new
`dependabot/*` heads; disabling it was out of scope). Backups, both verified
ref-for-ref before any deletion: local mirror/bundle/local-`.git` copy at
`~/scwu-web-backup-2026-12-12/` (incl. local-only `chore/husky-no-assets`
and unreachable commits via the `.git` copy) and private archive repo
`cwchanap/scwu-web-pre-rewrite-backup-2026-12-12` (PR refs remapped to
`refs/backup/pull/*`). Residual: GitHub `refs/pull/*` (88) still retain old
objects server-side; fresh clones fetch only `main` (pack 11.07 MiB,
measured 2026-12-12). Retire backups only after collaborators reclone and
CI is green; suggested 2027-01-12.

## Intent and why

Owner request (2026-12-12): "purge all remote branch and do a history
rewrite", after being shown the DVC migration deliberately deferred both.
Chosen approach (owner, this conversation): **purge all non-`main` remote
branches + rewrite `main` history**, with a **verified mirror backup taken
first**. This is the separately-authorized revisit that
`docs/superpowers/plans/2026-12-08-dvc-asset-migration.md` §5 anticipated;
its prerequisites (two-point verified backups, exact strip/OID/ref audit,
scoped lease, rollback) are built into the steps below.

## Audit findings (2026-12-12, origin/main unless stated)

- Remote heads: 80 (`main` + 79). **0 open PRs**, 0 tags, 88 `refs/pull/*`.
  Only 2 of 79 non-`main` branches are ancestors of `main`; 77 carry commits
  not on `main` — mostly pre-squash originals whose content landed on `main`
  under different SHAs. Branch owners include `jack65786656/*` (collaborator).
- Fresh `--single-branch --branch main` clone pack: **9.51 MiB** (12,283
  objects). Mirror of all local refs: 31.08 MiB. Local `.git` pack: 99.63 MiB
  including unreachable objects. A default clone fetches all 80 heads, so
  purging heads is where the clone-size win is.
- Distinct PNG/WAV paths ever on `main`: 367. Outside `art/<subject>/game/**`
  there are exactly **13**: `public/achievements/*.png` (1 blob each, all at
  tip, introduced `7fb4a240`; 593 of 1105 `main` commits are its descendants).
  The authoring PNGs migrated to DVC (`art/shuwa|toppa|delta/**`,
  `docs/fighter-concepts/**`) are **not in `main`'s reachable history** at
  all — they live on the other branches / PR refs / the orphaned pre-rebase
  lineage (`9e2521b` is contained in no current branch).
- Inside `art/*/game/**`: 408 history blobs, 3.55 MiB, 321 files at tip —
  runtime inputs the exporter/fingerprint require in Git. Historical-only
  PNG/WAV blobs on `main` (not at tip): 89 blobs, 0.41 MiB.

Consequence, stated plainly: stripping outside-`game/` PNG/WAV from `main`
history removes no bytes (the 13 achievement blobs are the tip versions).
The rewrite's value is the purge + a clean, auditable `main` lineage;
expected `main` pack change from the strip itself is ~0 MiB. Stripping
`game/` history too would save at most 0.41 MiB and is rejected (below).

## Goals / non-goals / anti-goals

Goals: (1) remote heads reduced 80 → 1 (`main` only); (2) `main` history
rewritten with the outside-`game/` PNG/WAV class stripped, final tree
byte-identical to baseline; (3) every deleted ref/blob recoverable from the
pre-purge backup until the owner retires it; (4) verify tip parity
(tree hash, fingerprint, `test:fast`) and fresh-clone size after.

Non-goals: moving `art/*/game/**` runtime inputs to DVC/R2 (fingerprint v2,
CI redesign — deferred in the DVC plan §5); shrinking text history
(`docs/evidence.md` versions dominate uncompressed blob bytes but compress
in-pack); deleting GitHub `refs/pull/*` (not deletable via API — old objects
may remain server-side until GitHub GC/support purge); deleting this
checkout's local branches beyond remote-tracking cleanup.

Anti-goals / failure modes: losing any branch's unique commits without a
verified backup; a rewritten tip whose tree or fingerprint differs from
baseline; force-pushing without a scoped lease; deleting heads before the
rewritten `main` push succeeds.

## Approaches considered

1. **Purge branches only, no rewrite (rejected by owner).** Same backup and
   deletions, `main` SHAs untouched. Cheapest, but it is not what was asked:
   `main` history stays as-is.
2. **Purge + rewrite `main` (chosen).** As designed below.
3. **Fresh single-commit history (rejected by owner).** Orphan commit of
   today's tree: smallest pack, but destroys all history/blame and every
   SHA link for a ~9 MiB saving on an already-small pack.
4. **Purge + rewrite stripping every PNG/WAV incl. `game/` history**
   (rejected, builder's call): historical trees lose runtime drawings/sounds
   (exporter/tests at those commits break), gains ≤0.41 MiB, and re-adding
   334 tip files is needless churn. Revisit only if `game/` ever becomes a
   material pack contributor (DVC plan §5 trigger).

## Design (chosen)

Strip rule (exact, from audit): the 13 `public/achievements/*.png` paths.
No other outside-`game/` PNG/WAV path exists on `main`; the execution audit
re-derives the set and **aborts if it differs** (a new outside-`game/` binary
would mean the DVC guard was bypassed). `art/*/game/**` PNG/WAV (incl.
`art/hud|signs|dora/game/`) and all text are untouched.

Steps:

1. **Freeze and record.** Clean tree required; record baseline tip/tree/
   fingerprint, full `ls-remote` ref list (heads + pull refs) and every
   branch tip to the backup dir. Announce freeze; notify `jack65786656`
   that their heads will be deleted (backup preserved). No new pushes
   until step 6 completes.
2. **Backup, two points, verified (gate).**
   a. Bare mirror clone outside the repo
   (`~/scwu-web-backup-2026-12-12/mirror.git`) from origin, plus fetch of
   `refs/pull/*/head` into `refs/backup/pull/*/head` in the mirror;
   `git fsck` clean; ref-for-ref comparison against the recorded
   `ls-remote` list.
   b. Second point: push the mirror to a new **private** GitHub repo
   `cwchanap/scwu-web-pre-rewrite-backup-2026-12-12`; verify its
   `ls-remote` matches (a). Also save `git bundle --all` beside (a) as a
   portable copy. Any verification mismatch = stop, nothing deleted.
   (Builder's call; owner may substitute Drive/R2 for (b) — same rule:
   independent of origin and of this machine.)
3. **Rewrite in a fresh clone.** `git clone --mirror` of the _backup_
   (filter-repo requires a fresh clone), keep only `main`, expire reflogs,
   then `git filter-repo --invert-paths --path <each of the 13>` with
   commit-message/hash preservation defaults (no message edits). Save
   filter-repo's commit-map into the backup dir.
4. **Restore tip binaries.** From the backup, checkout the 13
   `public/achievements/*.png` blobs (byte-identical) onto the rewritten
   tip and commit them as one follow-up commit. **Gate:** resulting tree
   hash must equal baseline `113b7e2d…` and `scripts/fingerprint.sh` must
   return the baseline value; otherwise abort (nothing pushed yet).
5. **Verify rewritten tip.** `bun run test:fast` passes (tree identical ⇒
   same result as baseline; run it anyway). Record new tip SHA and pack
   size from a fresh single-branch clone of the rewrite worktree.
6. **Push, in this order, scoped lease.**
   a. `git push --force-with-lease=main:f4499230… origin main` (exact old
   tip in the lease; fails safely if `main` moved).
   b. Delete the 79 non-`main` heads (`git push origin --delete …`, batched;
   ignore already-gone errors per-branch, report any that fail).
   c. Locally: delete stale remote-tracking refs, expire reflogs,
   `git gc --prune=now` in this checkout only.
7. **Post-verify.** `ls-remote` shows exactly one head (`main` @ new tip);
   fresh default clone succeeds and fetches one branch; its pack size
   recorded; `test:fast` in the fresh clone (unhydrated DVC refs are fine —
   ordinary validation needs no Drive access); CI on the push goes green
   (fingerprint unchanged ⇒ Workers/R2 bundle unchanged).
8. **Rollback (until step 7 passes).** From backup (a): force-push bucket
   ref `main` back to `f4499230…` with lease on the new tip, and recreate
   any deleted heads from the recorded tip list. Rollback path is tested
   only by inspection of the recorded refs — no live fire drill.

Retention: backups (local mirror/bundle + archive repo) stay until the
owner confirms all collaborators have recloned and CI is green; suggested
retirement 30 days after the rewrite, then owner deletes archive repo and
local backup. **Call left to owner at approval:** archive-repo vs
Drive/R2 for point (b), and the retention interval.

## Risks and residuals

- All collaborators must reclone (or hard-reset) after step 6; old clones'
  pushes will be rejected by the lease. External links citing SHAs at/after
  `7fb4a240` (593 commits) break.
- `refs/pull/*` (88) still reference old objects on GitHub; fresh clones
  don't fetch them, but server-side storage is not reclaimed by this
  procedure. A support purge request is out of scope unless owner asks.
- Historical trees between `7fb4a240` and the restore commit lack the
  achievement PNGs (icons only; gameplay/export untouched — `game/` files
  remain in every tree).
- Deleting `jack65786656/*` heads before that owner has locally pushed
  anything unpushed _to those heads_ is safe only via the backup; the
  step-1 notice covers the social side, the backup covers the data side.

## Left to the builder

Exact batching of branch deletions, temp-clone paths, and log formatting;
whether `test:fast` also runs inside the fresh clone in step 7 (yes if
generated inputs are present there, skip otherwise — tip tree equality is
the parity proof either way).
