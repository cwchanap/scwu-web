#!/bin/bash
# Draw the B.R. stage backgrounds with the OpenAI Images edit API: one edit per drawing, the stage's layout sketch
# (refs/<stage>.png) as image 1 and two of the game's own backgrounds as images 2 and 3 for the look. Those two are read
# from the game's files (ASSETS, default public/assets) and flattened into out/style/; nothing from the game is committed.
#   bash art/stages/draw.sh all              # every stage in stages.txt
#   bash art/stages/draw.sh deck rift        # named stages
# VARIANTS names the drawings made of each stage (default "a b": two candidates). Needs OPENAI_API_KEY in the
# environment; the key is never printed. Writes out/raw/<stage>-<variant>.png beside this script, then
# `python3 art/stages/tools/finish.py` fits them to game size (out/stage/, out/preview/). IMAGE_MODEL overrides the model.
set -uo pipefail
abs() { case $1 in /*) echo "$1" ;; *) echo "$PWD/$1" ;; esac; }
A=$(abs "${ASSETS:-$(dirname "$0")/../../public/assets}")
cd "$(dirname "$0")"
: "${OPENAI_API_KEY:?OPENAI_API_KEY is not set}"
[ $# -gt 0 ] || { echo "usage: draw.sh all|STAGE..."; exit 1; }
python3 -c 'import PIL' 2> /dev/null || { echo "python3 has no Pillow (pip install pillow)"; exit 1; }
export IMAGE_MODEL=${IMAGE_MODEL:-gpt-image-2.6-sunburst} OUT=out/raw
mkdir -p "$OUT"
stages=()
for a in "$@"; do
  if [ "$a" = all ]; then stages+=($(awk '!/^#/ && NF { print $1 }' stages.txt)); continue; fi
  awk -v a="$a" '!/^#/ && $1 == a { found = 1 } END { exit !found }' stages.txt || { echo "unknown stage: $a"; exit 1; }
  stages+=("$a")
done
stages=($(printf '%s\n' "${stages[@]}" | awk '!seen[$0]++'))
for k in "${stages[@]}"; do
  read -r _ _ game s1 s2 < <(awk -v k="$k" '$1 == k' stages.txt)
  python3 tools/sheet.py layout "$k" "$game" || exit 1
  for s in "$s1" "$s2"; do
    [ -f "$A/stages/$s" ] || { echo "missing $A/stages/$s (run bun run assets)"; exit 1; }
    python3 tools/sheet.py style "$A/stages/$s" "out/style/${s//\//-}" || exit 1
  done
done

# One request: size, layout image, output file. Prints FAILED and returns 1 on an API error.
request() {
  local k=$1 size=$2 layout=$3 out=$4 s1 s2 tmp status
  read -r _ _ _ s1 s2 < <(awk -v k="$k" '$1 == k' stages.txt)
  tmp=$(mktemp)
  # The key reaches curl as config on stdin (printf is a builtin), so it is never in any process's arguments.
  printf 'header = "Authorization: Bearer %s"\n' "$OPENAI_API_KEY" |
    curl -sS --max-time 900 -K - https://api.openai.com/v1/images/edits \
      -F "model=$IMAGE_MODEL" -F "image[]=@$layout" -F "image[]=@out/style/${s1//\//-}" -F "image[]=@out/style/${s2//\//-}" \
      -F "prompt=<prompts/$k.txt" -F "size=$size" -F quality=high -o "$tmp"
  python3 -c '
import base64, json, sys
try:
    d = json.load(open(sys.argv[1]))
except ValueError:
    sys.exit("FAILED %s at %s: no JSON came back" % (sys.argv[3], sys.argv[4]))
if "error" in d:
    sys.exit("FAILED %s at %s: %s" % (sys.argv[3], sys.argv[4], d["error"].get("message")))
open(sys.argv[2], "wb").write(base64.b64decode(d["data"][0]["b64_json"]))
print("wrote", sys.argv[2], "at", sys.argv[4])
' "$tmp" "$out" "$(basename "$out" .png)" "$size"
  status=$?
  rm -f "$tmp"
  return $status
}

# One drawing "<stage> <variant>": the stage's own shape first, then the padded 3:2 sheet if that size is refused.
draw() {
  local k=$1 v=$2 size
  read -r _ size _ < <(awk -v k="$k" '$1 == k' stages.txt)
  request "$k" "$size" "refs/$k.png" "$OUT/$k-$v.png" && return
  echo "retrying $k-$v at 1536x1024"
  request "$k" 1536x1024 "out/layout/$k-3x2.png" "$OUT/$k-$v.png"
}
export -f draw request
jobs=()
for k in "${stages[@]}"; do for v in ${VARIANTS:-a b}; do jobs+=("$k $v"); done; done
echo "model $IMAGE_MODEL, ${#jobs[@]} drawings"
printf '%s\n' "${jobs[@]}" | xargs -P 4 -I{} bash -c 'draw {}'
