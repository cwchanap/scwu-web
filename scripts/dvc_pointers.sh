# Sourced by pull_assets.sh and upload_r2.sh with set -e. Finish each
# listing before reading it so a failed producer cannot pass a partial
# set of pointers to DVC. Git paths stay NUL-delimited.
pointers=(scwu-web-handoff/research.dvc)
list=$(mktemp)
trap 'rm -f "$list"' EXIT
git ls-files -z -- ':(glob)art/*/game/**/*.dvc' > "$list"
while IFS= read -r -d '' file; do pointers+=("$file"); done < "$list"
python3 scripts/shared_drawings.py > "$list"
while IFS= read -r file; do pointers+=("$file.dvc"); done < "$list"
rm -f "$list"
trap - EXIT
