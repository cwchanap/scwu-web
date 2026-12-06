#!/bin/bash
# Draw SHUWA's poses with the OpenAI Images edit API: one edit per pose, SHUWA's key drawing as image 1 and,
# where poses.txt names one, the donor's sprite for the same pose as image 2. Those guides are cut from the game's
# files (ASSETS, default public/assets, and GENERATED, default src/game/generated), so they are made here into
# out/posrefs/ and never committed.
#   bash art/shuwa/draw.sh b2            # a whole batch (b1 b2 b3 b4 b5 giant ui)
#   bash art/shuwa/draw.sh p1-33 k1-72   # single poses; batches and poses can be mixed
# Needs OPENAI_API_KEY in the environment; the key is never printed. Writes out/raw/<pose>.png beside this script.
# IMAGE_MODEL overrides the model (default gpt-image-2.6-sunburst).
# DIR=art/toppa draws another fighter's poses with this same script: its poses.txt, prompts/, refs/ and tools/posref.py
# (and tools/donor_data.py) are used, and its drawings land in its own out/raw/. A form may name several refs joined by +
# (concept+shuwa sends refs/concept.png and refs/shuwa.png as images 1 and 2; the guide, if any, follows them).
# ENGINE=codex draws each pose with the codex agent instead of the API (no key needed, codex is signed in): the same prompt,
# key drawing and guide go to `codex exec --model gpt-6-luna -c model_reasoning_effort=xhigh`, which makes the image with its
# own image tool and saves it as out/raw/<pose>.png; its log is out/raw/<pose>.codex.log. Three poses run at once.
set -uo pipefail
# A relative ASSETS or GENERATED is read from where the command runs, so both are made absolute before the cd.
abs() { case $1 in /*) echo "$1" ;; *) echo "$PWD/$1" ;; esac; }
A=$(abs "${ASSETS:-$(dirname "$0")/../../public/assets}")
G=$(abs "${GENERATED:-$(dirname "$0")/../../src/game/generated}")
cd "${DIR:-$(dirname "$0")}" || exit 1
ENGINE=${ENGINE:-api}
if [ "$ENGINE" = codex ]; then
  command -v codex > /dev/null || { echo "codex is not on PATH"; exit 1; }
  # every drawing is checked with Pillow, so a missing one is found before codex draws anything
  python3 -I -c 'import PIL' 2> /dev/null || { echo "python3 has no Pillow (pip install pillow)"; exit 1; }
else
  : "${OPENAI_API_KEY:?OPENAI_API_KEY is not set}"
fi
[ $# -gt 0 ] || { echo "usage: draw.sh BATCH|POSE..."; exit 1; }
export IMAGE_MODEL=${IMAGE_MODEL:-gpt-image-2.6-sunburst} OUT=out/raw ENGINE
mkdir -p "$OUT"
poses=()
for a in "$@"; do
  m=$(awk -v a="$a" '!/^#/ && ($1 == a || $2 == a) { print $1 }' poses.txt)
  [ -n "$m" ] || { echo "unknown batch or pose: $a"; exit 1; }
  poses+=($m)
done
poses=($(printf '%s\n' "${poses[@]}" | awk '!seen[$0]++')) # a pose named on its own and in its batch is drawn once
# Guides are remade for every pose drawn, so a changed export is always picked up. The donor data they need is made
# once, before the first guided pose, so drawing only unguided poses needs no export.
data=
for k in "${poses[@]}"; do
  read -r _ _ guide form size < <(awk -v k="$k" '$1 == k' poses.txt)
  [ "$guide" = - ] && continue
  [ -n "$data" ] || { python3 -I tools/donor_data.py "$G" out/data || exit 1; data=1; }
  python3 -I tools/posref.py "$A/${guide%-*}" "${guide%-*}" "${guide##*-}" "$form" "$size" || exit 1
done

# One pose through the codex agent: the references are attached in the order the prompt names them (image 1, image 2).
draw_codex() {
  local k=$1 guide=$2 form=$3 size=$4 out="$PWD/$OUT/$1.png" new="$PWD/$OUT/new/$1.png" log="$OUT/$1.codex.log" got
  local imgs=() order="" f n=0
  for f in ${form//+/ }; do imgs+=(-i "refs/$f.png"); n=$((n + 1)); order="$order${order:+, }image $n is refs/$f.png"; done
  [ $n -gt 1 ] || order="image 1 is the fighter's key drawing"
  [ "$guide" = - ] || { imgs+=(-i "out/posrefs/$guide.png"); order="$order, image $((n + 1)) is the pose and size guide"; }
  # codex saves into out/raw/new/, a folder the UI scripts' portrait-*.png and face-*.png globs of out/raw do not reach, so a drawing
  # already accepted is replaced only by a valid one and a rejected one is never built from
  mkdir -p "${new%/*}"
  rm -f "$new"
  codex exec --model gpt-6-luna -c model_reasoning_effort=xhigh --skip-git-repo-check --sandbox workspace-write \
    "${imgs[@]}" -- "Make one image with your image generation tool, following the brief below exactly. The attached images are its references ($order). The image must be ${size} ($([ "${size%x*}" -lt "${size#*x}" ] && echo portrait || echo landscape)). Do not draw it with code and do not edit its pixels afterwards. When it is done, copy the generated PNG to $new and reply with that path only.

$(cat "prompts/$k.txt")" > "$log" 2>&1
  [ -s "$new" ] || { rm -f "$new"; echo "FAILED $k: codex saved no $new (see $log)"; return 1; }
  # load() decodes the pixels, so a PNG with damaged data is refused too, not only one that does not open
  got=$(python3 -I -c 'import sys; from PIL import Image; im = Image.open(sys.argv[1]); im.load(); print("x".join(map(str, im.size)))' "$new") || { rm -f "$new"; echo "FAILED $k: $new is not an image"; return 1; }
  # the sprite build places a drawing by the size poses.txt names, so a drawing of another size is left to look at, not accepted
  [ "$got" = "$size" ] || { echo "FAILED $k: drew $got, poses.txt says $size; left at $new, the accepted drawing is unchanged"; return 1; }
  mv -f "$new" "$out"
  echo "wrote $out ($got)"
}

draw() {
  local k guide form size tmp status
  read -r k _ guide form size < <(awk -v k="$1" '$1 == k' poses.txt)
  if [ "$ENGINE" = codex ]; then draw_codex "$k" "$guide" "$form" "$size"; return; fi
  local imgs=() f
  for f in ${form//+/ }; do imgs+=(-F "image[]=@refs/$f.png"); done
  [ "$guide" = - ] || imgs+=(-F "image[]=@out/posrefs/$guide.png")
  tmp=$(mktemp)
  # The key reaches curl as config on stdin (printf is a builtin), so it is never in any process's arguments.
  printf 'header = "Authorization: Bearer %s"\n' "$OPENAI_API_KEY" |
    curl -sS -K - https://api.openai.com/v1/images/edits \
      -F "model=$IMAGE_MODEL" "${imgs[@]}" -F "prompt=<prompts/$k.txt" -F "size=$size" -F quality=high -o "$tmp"
  python3 -c '
import base64, json, sys
d = json.load(open(sys.argv[1]))
if "error" in d:
    sys.exit("FAILED %s: %s" % (sys.argv[3], d["error"].get("message")))
open(sys.argv[2], "wb").write(base64.b64decode(d["data"][0]["b64_json"]))
print("wrote", sys.argv[2])
' "$tmp" "$OUT/$k.png" "$k"
  status=$?
  rm -f "$tmp"
  return $status
}
export -f draw draw_codex
if [ "$ENGINE" = codex ]; then echo "codex gpt-6-luna, ${#poses[@]} poses"; par=3; else echo "model $IMAGE_MODEL, ${#poses[@]} poses"; par=4; fi
printf '%s\n' "${poses[@]}" | xargs -P "$par" -I{} bash -c 'draw {}'
