#!/bin/bash
# Print the exporter fingerprint. This is the one place it is worked out:
# export_assets.py's exporter() (part of the export's up-to-date stamp,
# .inputs) and testing.ts's exporterSha run this script.
#
# It covers the exporter's code (scripts/*.py) and every committed file under
# a game/ folder of art/ (art/<name>/game/: what the exporter reads, as
# art/README.md says), dotfiles, files in a dot-folder and symlinks aside.
# Each list is NUL-enumerated and LC_ALL=C byte-sorted by path. Every file
# gets one "<sha256>  <path>" line, and the fingerprint is the sha256 of those
# lines, so a file's bytes are bound to its path: a renamed file or folder
# moves it (a folder's name is an authored fighter's key), and so do bytes
# moved from one file to the next. A new exporter file or a new
# art/<name>/game/ folder joins with no edit here. Shared drawings follow
# in anchor-table order (scripts/shared_drawings.py). It reads the checkout it
# sits in, wherever it is run from.
set -euo pipefail
here=${BASH_SOURCE[0]%/*}
if [ "$here" = "${BASH_SOURCE[0]}" ]; then here=.; fi
CDPATH='' cd -- "$here/.."
files=()
while IFS= read -r -d '' file; do files+=("$file"); done < <(find scripts -maxdepth 1 -type f -name '*.py' ! -name '.*' -print0 | LC_ALL=C sort -z)
games=()
for dir in art/*/game; do
  if [ -d "$dir" ]; then games+=("$dir"); fi
done
if [ ${#games[@]} -eq 0 ]; then
  echo "fingerprint.sh: no art/*/game folder" >&2
  exit 1
fi
while IFS= read -r -d '' file; do files+=("$file"); done < <(find "${games[@]}" -type f ! -path '*/.*' -print0 | LC_ALL=C sort -z)
shared=$(python3 scripts/shared_drawings.py)
if [ -n "$shared" ]; then
  while IFS= read -r file; do files+=("$file"); done <<< "$shared"
fi
if command -v sha256sum >/dev/null 2>&1; then
  digest() { sha256sum "$@"; }
else
  digest() { shasum -a 256 "$@"; }
fi
digest "${files[@]}" | digest | awk '{print $1}'
