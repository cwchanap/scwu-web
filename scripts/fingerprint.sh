#!/bin/bash
# Print the exporter fingerprint, export_assets.py's exporter() reproduced from
# a git checkout: the script bytes, then the committed art it reads
# (authored_art(), in its order: AUTHORED_ART, then art/shuwa/game's then
# art/signs' files but dotfiles, NUL-enumerated and LC_ALL=C byte-sorted by
# path). It names this commit's bundle in the R2 bucket (bundles/<fingerprint>/,
# see upload_r2.sh). testing.ts's exporterSha is the same digest. Run from the
# repo root.
set -euo pipefail
files=(scripts/export_assets.py art/hud/en-700.png art/hud/en-800.png art/hud/en-900.png
  art/hud/en-1000.png art/dora/name.png)
while IFS= read -r -d '' file; do files+=("$file"); done < <(find art/shuwa/game -type f ! -name '.*' -print0 | LC_ALL=C sort -z)
while IFS= read -r -d '' file; do files+=("$file"); done < <(find art/signs -type f ! -name '.*' -print0 | LC_ALL=C sort -z)
if command -v sha256sum >/dev/null 2>&1; then
  cat "${files[@]}" | sha256sum
else
  cat "${files[@]}" | shasum -a 256
fi | awk '{print $1}'
