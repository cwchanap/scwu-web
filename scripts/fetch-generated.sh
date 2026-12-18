#!/bin/bash
# Fetch main's generated data from the public R2 bucket into
# src/game/generated/, for Cloudflare's Workers Builds (scripts/build.sh), which
# has no hand-off and so cannot run `bun run assets`. CI's publish job leaves it
# there as generated.tar.gz on every push to main, stamped with the commit it
# was exported from (.commit, upload_r2.sh).
#
#   scripts/fetch-generated.sh
#
# A production build (WORKERS_CI_BRANCH=main) needs the one its own commit
# (WORKERS_CI_COMMIT_SHA) published and keeps retrying for FETCH_WAIT_SECONDS
# (default 0; build.sh sets 900), since the build starts on the push, alongside
# CI. Any other build takes main's latest: pull requests publish nothing, so a
# preview runs its own code on main's data and art. Needs VITE_ASSET_BASE, the
# bucket's public URL. Run from the repo root.
set -euo pipefail
: "${VITE_ASSET_BASE:?set VITE_ASSET_BASE to the public URL of the R2 bucket}"
want=
if [ "${WORKERS_CI_BRANCH:-}" = main ]; then
  want=${WORKERS_CI_COMMIT_SHA:?set WORKERS_CI_COMMIT_SHA to the commit being built}
fi

tarball=$(mktemp)
stage=$(mktemp -d)
trap 'rm -rf "$tarball" "$stage"' EXIT
while :; do
  # The query string skips a copy Cloudflare's cache may hold from before the
  # latest upload.
  if curl -fsSL --retry 3 -o "$tarball" "${VITE_ASSET_BASE%/}/generated.tar.gz?t=$(date +%s)$RANDOM"; then
    rm -rf "$stage" && mkdir "$stage"
    tar -xzf "$tarball" -C "$stage"
    got=$(cat "$stage/.commit" 2>/dev/null || true)
    if [ -z "$want" ] || [ "$got" = "$want" ]; then break; fi
    echo "generated.tar.gz in R2 is from ${got:-an unstamped export}, not $want"
  fi
  if [ "$SECONDS" -ge "${FETCH_WAIT_SECONDS:-0}" ]; then
    echo "R2 has no generated.tar.gz for commit ${want:-(any)}: CI's publish job uploads it on every push to main. If that run failed, re-run it, then retry this build; if a later push to main replaced it, that push's build deploys instead." >&2
    exit 1
  fi
  echo "waiting for CI's publish job to upload generated.tar.gz"
  sleep 20
done
# Replace, not merge: a file an older export left there must not survive.
rm -rf src/game/generated
mkdir -p src/game/generated
cp -R "$stage"/. src/game/generated
# HPA-1075: a PR that adds an authored fighter previews on main's data,
# which has no export of it yet. Stub it as {}; characters.ts leaves it out.
if [ -z "$want" ]; then
  shopt -s nullglob
  for spec in art/*/game/spec.json; do
    key=${spec#art/}; key=${key%%/*}
    out=src/game/generated/$key.json
    [ -e "$out" ] && continue
    # Broken metadata (missing, parse error, or invalid settings) must not stub.
    node -e '
const key = process.argv[1];
const invalid = () => {
  console.error(
    "preview: main\x27s authored.json failed validation; not stubbing"
  );
  process.exit(1);
};
let meta;
try {
  meta = require("./src/game/generated/authored.json");
} catch {
  invalid();
}
const originals = new Set([
  "ryuko", "zoma", "kiki", "chung", "amiro", "anmc", "giant", "suneo",
  "yo", "sin", "lizard", "kay", "dido", "sakuya", "alex", "sou", "hiso",
  "erus", "feng", "sean", "gon", "kate", "remu", "rear", "gigi", "sww",
  "ogi", "ziro", "masa", "times", "zenka", "zmega", "alpha", "shinz",
  "zaku", "pachelo", "golf", "asura", "ttro", "astroman", "yinan", "aya",
  "dora", "rario", "training",
]);
const controls = new Set([
  "left", "right", "jump", "crouch", "punch", "kick", "hitUp", "iori",
  "guard", "dash", "drill", "axe", "throw", "dst", "cpuIori", "ex",
  "getterBeam", "musashi", "changeAttack", "blackRush", "megaBeam",
]);
const plain = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v) => typeof v === "string";
const int = (v) => Number.isInteger(v);
const strs = (v) => Array.isArray(v) && v.every(str);
const modes = (v) =>
  Array.isArray(v) &&
  ((v.length === 1 && v[0] === "single") ||
    (v.length === 2 && v[0] === "single" && v[1] === "story"));
const valid = (e) =>
  plain(e) &&
  str(e.name) &&
  int(e.seat) &&
  modes(e.modes) &&
  originals.has(e.donor) &&
  int(e.nameImage) &&
  Array.isArray(e.keys) &&
  e.keys.every(
    (k) =>
      Array.isArray(k) &&
      k.length === 2 &&
      controls.has(k[0]) &&
      int(k[1])
  ) &&
  int(e.backDash) &&
  plain(e.labels) &&
  Object.entries(e.labels).every(
    ([control, label]) => controls.has(control) && str(label)
  ) &&
  strs(e.lowLifeSupers);
if (!plain(meta) || !Object.values(meta).every(valid)) invalid();
const reserved = new Set([
  "stage-catalog",
  "authored",
  "ui",
  "select",
  "t1",
  "t2",
]);
if (
  originals.has(key) ||
  reserved.has(key) ||
  key.startsWith("assets") ||
  key.startsWith("stages")
)
  process.exit(1);
process.exit(Object.hasOwn(meta, key) ? 1 : 0);
' "$key" || continue
    echo '{}' > "$out"
    echo "preview: main has no export of $key yet; stubbed $out"
  done
fi
