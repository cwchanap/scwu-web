#!/bin/bash
# Mirror the export into the public R2 bucket the deployed game reads from. CI's
# publish job runs it on every push to main, on the export it made. Needs the
# AWS CLI and an R2 S3 API token, exported or in .env:
#
#   R2_ACCOUNT_ID=... R2_BUCKET=... AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=...
#   scripts/upload_r2.sh             # DRY_RUN=1 prints the plan and changes nothing
#
# Run by hand it needs a clean, committed tree, DVC (the pinned venv active)
# and the hand-off as HEAD's pointer pins it: it re-runs the export first if
# anything it reads changed since the last one (a dry run skips all of that and
# plans from the export on disk).
#
# Afterwards the bucket holds exactly:
# - assets/<file> for each file src/game/generated/assets-version.json lists
#   (the packs, the stage music and the DOM's art), with Cache-Control:
#   no-cache, so browsers revalidate by ETag and take a changed file on their
#   next load (assetBase.ts);
# - generated.tar.gz, src/game/generated/ plus a .commit stamp ($COMMIT, or the
#   checkout's HEAD), which Cloudflare's Workers Builds fetches
#   (fetch-generated.sh).
# Only files whose bytes changed go up: each is one PUT, so its ETag is the MD5
# of its bytes, which the listing returns. Every other key is deleted, last:
# files the export dropped, and whatever older layouts left (bundles/,
# <version>/ folders, root-level art).
set -euo pipefail
# Read the keys from the gitignored .env (KEY=value lines) when the shell has
# not exported them, so any shell can run `bun run upload:r2`.
if [ -z "${R2_ACCOUNT_ID:-}" ] && [ -f .env ]; then set -a; . ./.env; set +a; fi
: "${R2_ACCOUNT_ID:?set R2_ACCOUNT_ID}" "${R2_BUCKET:?set R2_BUCKET}"

export AWS_DEFAULT_REGION=auto
# Newer AWS CLIs checksum every upload; R2's S3 API supports only some
# checksum types, so ask for one only where the API requires it.
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
export R2_BUCKET R2_ENDPOINT="https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com"

# CI's publish job hands over the export it made for $COMMIT. Run by hand, the
# stamp is HEAD, so publish only what HEAD holds: refuse a dirty tree and a
# hand-off or game art that differs from HEAD's DVC pointers (gitignored, so git
# cannot see it), then bring the export up to date with them (a no-op when its
# .inputs still match). A dry run touches nothing and plans from the export as
# it is.
if [ -z "${COMMIT:-}" ] && [ -z "${DRY_RUN:-}" ]; then
  if [ -n "$(git status --porcelain)" ]; then
    echo "the working tree has uncommitted changes; commit or stash them, then rerun (DRY_RUN=1 still plans)" >&2
    exit 1
  fi
  if ! command -v dvc >/dev/null; then
    echo "dvc not found: activate the pinned DVC venv (AGENTS.md, \"Assets in DVC\"), then rerun" >&2
    exit 1
  fi
  pointers=(scwu-web-handoff/research.dvc)
  while IFS= read -r -d '' file; do pointers+=("$file"); done < <(git ls-files -z -- ':(glob)art/*/game/**/*.dvc')
  while IFS= read -r file; do pointers+=("$file.dvc"); done < <(python3 scripts/shared_drawings.py)
  handoff=$(dvc status --json "${pointers[@]}")
  if [ "$handoff" != "{}" ]; then
    echo "the hand-off or the game art does not match HEAD's DVC pointers: $handoff" >&2
    echo "run bun run assets:pull (or dvc add, dvc push and commit what you edited), then rerun" >&2
    exit 1
  fi
  python3 scripts/export_assets.py
fi
# An export that did not finish leaves no .inputs (export_assets.py removes it
# before writing and restores it after): the generated JSON could already be
# new while the packs and the manifest are still old.
if [ ! -f src/game/generated/.inputs ]; then
  echo "src/game/generated/.inputs is missing; the last export did not finish — rerun bun run assets" >&2
  exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# The CLI follows every page of the listing and returns one document.
aws s3api list-objects-v2 --bucket "$R2_BUCKET" --endpoint-url "$R2_ENDPOINT" --output json >"$work/remote.json"

# The plan: the manifest's files whose MD5 the bucket lacks under assets/, and
# every key the mirror does not hold. The manifest must still describe the bytes
# on disk (assets_version() in export_assets.py; keep the two in step), or a
# half-written export would go up.
python3 - src/game/generated/assets-version.json "$work" <<'PY'
import hashlib, json, mimetypes, sys
from collections import Counter
from pathlib import Path

manifest = json.load(open(sys.argv[1]))
work = Path(sys.argv[2])
files = manifest["files"]
if not files:
    sys.exit("assets-version.json lists no files; rerun bun run assets")
version = hashlib.sha256()
local = {}
for name in files:
    try:
        data = Path("public/assets", name).read_bytes()
    except OSError:
        sys.exit(f"public/assets/{name} is missing; rerun bun run assets")
    version.update(name.encode("utf8"))
    version.update(data)
    local[f"assets/{name}"] = (hashlib.md5(data).hexdigest(), len(data))
if version.hexdigest()[:16] != manifest["version"]:
    sys.exit(f"public/assets does not hash to {manifest['version']}; rerun bun run assets")

listing = (work / "remote.json").read_text().strip()
remote = {item["Key"]: item["ETag"].strip('"') for item in (json.loads(listing) if listing else {}).get("Contents") or []}
upload = [key for key, (md5, _) in local.items() if remote.get(key) != md5]
delete = sorted(key for key in remote if key not in local and key != "generated.tar.gz")

with open(work / "upload", "wb") as out:
    for key in upload:
        kind = mimetypes.guess_type(key)[0] or "application/octet-stream"
        out.write(f"{key.removeprefix('assets/')}\0{kind}\0".encode("utf8"))
for n in range(0, len(delete), 1000):
    batch = [dict(Key=key) for key in delete[n : n + 1000]]
    (work / f"delete-{n // 1000:05}.json").write_text(json.dumps(dict(Objects=batch, Quiet=True)))

size = sum(local[key][1] for key in upload)
print(f"{len(local)} published files: {len(local) - len(upload)} unchanged, "
      f"{len(upload)} to upload ({size / 2**20:.1f} MiB); {len(delete)} keys to delete")
for key in upload[:20]:
    print(f"  + {key}")
for prefix, count in sorted(Counter(key.split("/")[0] + ("/" if "/" in key else "") for key in delete).items()):
    print(f"  - {prefix}: {count}")
PY

if [ -n "${DRY_RUN:-}" ]; then
  echo "DRY_RUN is set: nothing changed"
  exit 0
fi

# One PUT each (put-object, never a multipart upload), so the ETag stays the MD5.
if [ -s "$work/upload" ]; then
  xargs -0 -n 2 -P 8 sh -c 'aws s3api put-object --bucket "$R2_BUCKET" --endpoint-url "$R2_ENDPOINT" \
    --key "assets/$1" --body "public/assets/$1" --content-type "$2" --cache-control no-cache \
    --output text --query ETag >/dev/null' _ <"$work/upload"
fi

# The Workers build's input, once every file it names is up.
stage="$work/generated"
mkdir "$stage"
cp -R src/game/generated/. "$stage"
printf '%s\n' "${COMMIT:-$(git rev-parse HEAD)}" >"$stage/.commit"
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$work/generated.tar.gz" -C "$stage" .
aws s3 cp "$work/generated.tar.gz" "s3://$R2_BUCKET/generated.tar.gz" --endpoint-url "$R2_ENDPOINT" \
  --cache-control no-cache --only-show-errors

for batch in "$work"/delete-*.json; do
  [ -e "$batch" ] || break
  errors=$(aws s3api delete-objects --bucket "$R2_BUCKET" --endpoint-url "$R2_ENDPOINT" \
    --delete "file://$batch" --query 'Errors' --output json)
  if [ "$errors" != null ] && [ "$errors" != '[]' ]; then
    echo "$errors" >&2
    exit 1
  fi
done
echo "R2 now mirrors this export (assets version $(python3 -c 'import json; print(json.load(open("src/game/generated/assets-version.json"))["version"])'))"
