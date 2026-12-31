#!/bin/bash
# Pull what the exporter reads from DVC: the hand-off
# (scwu-web-handoff/research.dvc) and the game art, every pointer Git tracks
# under an art/<name>/game/ folder and any drawing its anchors share
# (`dvc pull -j 4` takes everything). Extra arguments go to `dvc pull`; DVC
# names the dvc to run (default: the one on PATH, the pinned venv's).
set -euo pipefail
here=${BASH_SOURCE[0]%/*}
if [ "$here" = "${BASH_SOURCE[0]}" ]; then here=.; fi
CDPATH='' cd -- "$here/.."
. scripts/dvc_pointers.sh
pull=("${DVC:-dvc}" pull "$@" "${pointers[@]}")
if [[ ${GITHUB_ACTIONS:-} != true ]]; then exec "${pull[@]}"; fi

# Drive can exhaust the CI service account's per-minute quota mid-pull.
# Retry once on the same runner so DVC reuses the files already cached.
log=$(mktemp)
trap 'rm -f "$log"' EXIT
status=0
"${pull[@]}" 2>&1 | tee "$log" || status=$?
if (( status == 0 )); then exit 0; fi
grep -Eq 'rateLimitExceeded|userRateLimitExceeded|Units per minute per user' "$log" || exit "$status"
echo "Google Drive rate limit reached. Retrying the asset pull in 65 seconds." >&2
sleep 65
"${pull[@]}"
