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
exec "${DVC:-dvc}" pull "$@" "${pointers[@]}"
