#!/bin/bash
# Second pass on the chosen first-pass drawings (HPA-1235): redraw only what the review asked for.
#   ENGINE=codex bash art/stages/fix.sh placard deck      # named jobs, VARIANTS (default "a b") drawings of each
# Jobs, each one row of the table below (job, size asked for, prompt in prompts/fix-<job>.txt):
#   placard     the 最後尾 placard on Expo Skybridge, drawn into a 1024x1024 crop of the queue's left end
#   deck        Z Carrier Deck repainted sharp at its full 2:1 width (the first pass was 1536 wide, enlarged 1.25x)
#   deck-left   if the image tool cannot make a 2:1 picture: the deck's left 1440x960 as a 3:2 picture ...
#   deck-right  ... and its right 1440x960, whose left two thirds are copied from the chosen source/deck-left.png
#               (DECK_LEFT=out/fix/deck-left-b.png tries another), so draw and choose deck-left first, in its own call
# tools/fixes.py builds each job's input from source/ (the chosen first-pass drawings) into out/fix/in/, the drawing lands
# in out/fix/<job>-<variant>.png, and tools/build.py puts the chosen ones (copied into source/) into the game pictures.
# ENGINE=codex (default) draws with `codex exec --model gpt-6-luna -c model_reasoning_effort=xhigh` and its own image tool;
# ENGINE=api uses the OpenAI Images edit API (OPENAI_API_KEY, IMAGE_MODEL default gpt-image-2.6-sunburst).
set -uo pipefail
[ -z "${DECK_LEFT:-}" ] || case $DECK_LEFT in /*) export DECK_LEFT ;; *) export DECK_LEFT="$PWD/$DECK_LEFT" ;; esac
cd "$(dirname "$0")"
ENGINE=${ENGINE:-codex}
[ $# -gt 0 ] || { echo "usage: fix.sh JOB..."; exit 1; }
python3 -c 'import PIL' 2> /dev/null || { echo "python3 has no Pillow (pip install pillow)"; exit 1; }
if [ "$ENGINE" = codex ]; then command -v codex > /dev/null || { echo "codex is not on PATH"; exit 1; }
else : "${OPENAI_API_KEY:?OPENAI_API_KEY is not set}"; fi
export ENGINE IMAGE_MODEL=${IMAGE_MODEL:-gpt-image-2.6-sunburst}
size_of() { case $1 in placard) echo 1024x1024 ;; deck) echo 1920x960 ;; deck-left | deck-right) echo 1536x1024 ;; *) return 1 ;; esac; }
for j in "$@"; do size_of "$j" > /dev/null || { echo "unknown job: $j"; exit 1; }; done
if [[ " $* " == *" deck-left "* && " $* " == *" deck-right "* ]]; then
  echo "draw and choose deck-left first (source/deck-left.png), then deck-right in a second call: it copies that tile"; exit 1
fi
for j in "$@"; do python3 tools/fixes.py input "$j" || exit 1; done
mkdir -p out/fix/new

# One drawing "<job> <variant>". The result must have the asked shape (2% slack) or it is left in out/fix/new/.
fix() {
  local j=$1 v=$2 size w h in out new log got
  size=$(size_of "$j"); w=${size%x*}; h=${size#*x}
  in="$PWD/out/fix/in/$j.png" out="$PWD/out/fix/$j-$v.png" new="$PWD/out/fix/new/$j-$v.png" log="out/fix/$j-$v.log"
  rm -f "$new" "$log"
  if [ "$ENGINE" = codex ]; then
    codex exec --model gpt-6-luna -c model_reasoning_effort=xhigh --skip-git-repo-check --sandbox workspace-write -i "$in" \
      -- "Make one image with your image generation tool, following the brief below exactly. The attached image is image 1 of the brief. The new image must be ${w}x${h} pixels if your tool can make that size; if it cannot, make it as large as your tool allows in exactly the same ${w}:${h} shape, never another shape. Fill it edge to edge. Do not draw it with code and do not edit its pixels afterwards. When it is done, copy the generated PNG to $new and reply with that path only.

$(cat "prompts/fix-$j.txt")" > "$log" 2>&1
  else
    printf 'header = "Authorization: Bearer %s"\n' "$OPENAI_API_KEY" |
      curl -sS --max-time 900 -K - https://api.openai.com/v1/images/edits -F "model=$IMAGE_MODEL" -F "image[]=@$in" \
        -F "prompt=<prompts/fix-$j.txt" -F "size=$size" -F quality=high -o "$log" ||
      { echo "FAILED $j-$v: the request failed (see $log)"; return 1; }
    python3 -c 'import base64, json, sys; d = json.load(open(sys.argv[1])); "error" in d and sys.exit(d["error"].get("message")); open(sys.argv[2], "wb").write(base64.b64decode(d["data"][0]["b64_json"]))' "$log" "$new"
  fi
  [ -s "$new" ] || { echo "FAILED $j-$v: no drawing (see $log)"; return 1; }
  got=$(python3 -c 'import sys; from PIL import Image; im = Image.open(sys.argv[1]); im.load(); w, h = im.size; print("%dx%d" % (w, h)); sys.exit(abs(w * int(sys.argv[3]) - h * int(sys.argv[2])) > 0.02 * w * int(sys.argv[3]))' "$new" "$w" "$h") ||
    { echo "FAILED $j-$v: ${got:-not an image}, wanted the shape of $size; left at $new"; return 1; }
  mv -f "$new" "$out"
  echo "wrote $out ($got)"
}
export -f fix size_of
jobs=()
for j in "$@"; do for v in ${VARIANTS:-a b}; do jobs+=("$j $v"); done; done
echo "$ENGINE, ${#jobs[@]} drawings"
printf '%s\n' "${jobs[@]}" | xargs -P 3 -I{} bash -c 'fix {}'
