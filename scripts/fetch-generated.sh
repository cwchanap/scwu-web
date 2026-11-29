#!/bin/bash
# Fetch this commit's export from the public R2 bucket, for builds that have no
# scwu-web-handoff/ and so cannot run `bun run assets`: CI (all of it) and
# Cloudflare's Workers Builds (scripts/build.sh, generated only).
#
#   scripts/fetch-generated.sh [generated] [fixtures]   # default: both
#
# generated.tar.gz is src/game/generated/ (build, check, e2e) and
# fixtures.tar.gz is src/game/__fixtures__/ (the unit tests' Python oracle
# traces). upload_r2.sh puts each export's pair under bundles/<fingerprint>/,
# so every commit fetches the one its own exporter and art made, and uploads
# from different branches never replace each other. CI's assets job uploads
# the bundle a commit lacks (ensure-bundle.sh). Needs VITE_ASSET_BASE, the
# bucket's public URL. FETCH_WAIT_SECONDS (default 0) keeps retrying a missing
# bundle that long: Workers Builds starts on the push, before CI has uploaded
# (build.sh). Run from the repo root.
set -euo pipefail
: "${VITE_ASSET_BASE:?set VITE_ASSET_BASE to the public URL of the R2 bucket}"
fingerprint=$(bash "$(dirname "$0")/fingerprint.sh")
base="${VITE_ASSET_BASE%/}/bundles/$fingerprint"
[ $# -gt 0 ] || set -- generated fixtures

for name in "$@"; do
  case "$name" in
    generated) dir=src/game/generated ;;
    fixtures) dir=src/game/__fixtures__ ;;
    *) echo "unknown bundle $name (generated or fixtures)" >&2; exit 2 ;;
  esac
  tarball=$(mktemp)
  # The query string skips a 404 Cloudflare's cache may hold from a fetch made
  # before the upload.
  until curl -fsSL --retry 3 -o "$tarball" "$base/$name.tar.gz?t=$(date +%s)$RANDOM"; do
    if [ "$SECONDS" -ge "${FETCH_WAIT_SECONDS:-0}" ]; then
      rm -f "$tarball"
      echo "No $name.tar.gz in R2 for fingerprint $fingerprint: CI's assets job uploads it for every pull request and push to main; if that job failed, re-run it (or run bun run assets && bun run upload:r2 from this commit), then re-run this." >&2
      exit 1
    fi
    echo "waiting for CI's assets job to upload bundles/$fingerprint/$name.tar.gz"
    sleep 20
  done
  mkdir -p "$dir"
  tar -xzf "$tarball" -C "$dir"
  rm -f "$tarball"
done
