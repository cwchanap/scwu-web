#!/bin/bash
# Draw the B.R. stage backgrounds with the OpenAI Images edit API: one edit per drawing, the stage's layout sketch
# (refs/<stage>.png) as image 1 and two of the game's own backgrounds as images 2 and 3 for the look. Those two are read
# from the game's files (ASSETS, default public/assets) and flattened into out/style/; nothing from the game is committed.
#   bash art/stages/draw.sh all              # every stage in stages.txt
#   bash art/stages/draw.sh deck rift        # named stages
# VARIANTS names the drawings made of each stage (default "a b": two candidates). Needs OPENAI_API_KEY in the
# environment; the key is never printed. Writes out/raw/<stage>-<variant>.png beside this script, then
# `python3 art/stages/tools/finish.py` fits them to game size (out/stage/, out/preview/). IMAGE_MODEL overrides the model.
# ENGINE=codex draws with the codex agent instead of the API (no key needed, codex is signed in): the same prompt, the padded
# 3:2 layout sheet and the two style images go to `codex exec --model gpt-6-luna -c model_reasoning_effort=xhigh`, which makes
# a 1536x1024 picture with its own image tool; its log is out/raw/<stage>-<variant>.codex.log. Three drawings run at once.
set -uo pipefail
abs() { case $1 in /*) echo "$1" ;; *) echo "$PWD/$1" ;; esac; }
A=$(abs "${ASSETS:-$(dirname "$0")/../../public/assets}")
cd "$(dirname "$0")"
ENGINE=${ENGINE:-api}
if [ "$ENGINE" = codex ]; then
  command -v codex > /dev/null || { echo "codex is not on PATH"; exit 1; }
else
  : "${OPENAI_API_KEY:?OPENAI_API_KEY is not set}"
fi
[ $# -gt 0 ] || { echo "usage: draw.sh all|STAGE..."; exit 1; }
python3 -c 'import PIL' 2> /dev/null || { echo "python3 has no Pillow (pip install pillow)"; exit 1; }
export IMAGE_MODEL=${IMAGE_MODEL:-gpt-image-2.6-sunburst} OUT=out/raw ENGINE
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

# One drawing through the codex agent, from the padded 3:2 sheet (tools/finish.py crops the padding off again). codex saves
# into out/raw/new/, so a drawing already made is replaced only by a valid 3:2 picture.
draw_codex() {
  local k=$1 v=$2 s1 s2 got out="$PWD/$OUT/$1-$2.png" new="$PWD/$OUT/new/$1-$2.png" log="$OUT/$1-$2.codex.log"
  read -r _ _ _ s1 s2 < <(awk -v k="$k" '$1 == k' stages.txt)
  mkdir -p "${new%/*}"
  rm -f "$new"
  codex exec --model gpt-6-luna -c model_reasoning_effort=xhigh --skip-git-repo-check --sandbox workspace-write \
    -i "out/layout/$k-3x2.png" -i "out/style/${s1//\//-}" -i "out/style/${s2//\//-}" \
    -- "Make one image with your image generation tool, following the brief below exactly. The attached images are its references, in order: image 1 is the layout sketch, images 2 and 3 are the style references. The image must be 1536x1024 (landscape, 3:2), filled edge to edge like image 1. Do not draw it with code and do not edit its pixels afterwards. When it is done, copy the generated PNG to $new and reply with that path only.

$(cat "prompts/$k.txt")" > "$log" 2>&1
  [ -s "$new" ] || { rm -f "$new"; echo "FAILED $k-$v: codex saved no $new (see $log)"; return 1; }
  got=$(python3 -c 'import sys; from PIL import Image; im = Image.open(sys.argv[1]); im.load(); w, h = im.size; print("%dx%d" % (w, h)); sys.exit(abs(w * 2 - h * 3) > 0.02 * w * 2)' "$new") ||
    { echo "FAILED $k-$v: ${got:-not an image}, wanted a 3:2 picture; left at $new"; return 1; }
  mv -f "$new" "$out"
  echo "wrote $out ($got)"
}

# One drawing "<stage> <variant>": the stage's own shape first, then the padded 3:2 sheet if that size is refused.
draw() {
  local k=$1 v=$2 size
  if [ "$ENGINE" = codex ]; then draw_codex "$k" "$v"; return; fi
  read -r _ size _ < <(awk -v k="$k" '$1 == k' stages.txt)
  request "$k" "$size" "refs/$k.png" "$OUT/$k-$v.png" && return
  echo "retrying $k-$v at 1536x1024"
  request "$k" 1536x1024 "out/layout/$k-3x2.png" "$OUT/$k-$v.png"
}
export -f draw draw_codex request
jobs=()
for k in "${stages[@]}"; do for v in ${VARIANTS:-a b}; do jobs+=("$k $v"); done; done
if [ "$ENGINE" = codex ]; then echo "codex gpt-6-luna, ${#jobs[@]} drawings"; par=3; else echo "model $IMAGE_MODEL, ${#jobs[@]} drawings"; par=4; fi
printf '%s\n' "${jobs[@]}" | xargs -P "$par" -I{} bash -c 'draw {}'
