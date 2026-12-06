#!/bin/bash
# Print the exporter fingerprint. This is the one place it is worked out:
# export_assets.py's exporter() and testing.ts's exporterSha run this script,
# and it names a commit's bundle in the R2 bucket (bundles/<fingerprint>/, see
# upload_r2.sh, fetch-generated.sh and ensure-bundle.sh).
#
# It is one sha256 over the exporter's code (scripts/*.py), then every
# committed file under a game/ folder of art/ (art/<name>/game/: what the
# exporter reads, as art/README.md says), dotfiles and symlinks aside. Each
# list is NUL-enumerated and LC_ALL=C byte-sorted by path. A new exporter file
# or a new art/<name>/game/ folder joins with no edit here. It reads the
# checkout it sits in, wherever it is run from.
set -euo pipefail
here=${BASH_SOURCE[0]%/*}
if [ "$here" = "${BASH_SOURCE[0]}" ]; then here=.; fi
cd "$here/.."
files=()
while IFS= read -r -d '' file; do files+=("$file"); done < <(find scripts -maxdepth 1 -type f -name '*.py' -print0 | LC_ALL=C sort -z)
games=()
for dir in art/*/game; do
  if [ -d "$dir" ]; then games+=("$dir"); fi
done
if [ ${#games[@]} -eq 0 ]; then
  echo "fingerprint.sh: no art/*/game folder" >&2
  exit 1
fi
while IFS= read -r -d '' file; do files+=("$file"); done < <(find "${games[@]}" -type f ! -name '.*' -print0 | LC_ALL=C sort -z)
if command -v sha256sum >/dev/null 2>&1; then
  cat "${files[@]}" | sha256sum
else
  cat "${files[@]}" | shasum -a 256
fi | awk '{print $1}'
