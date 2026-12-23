"""TOPPA's game drawings: one shared-palette PNG per drawing and its anchor (art/toppa/game/, HPA-1265, HPA-1267).

usage: python3 -I art/toppa/tools/game_art.py

DELTA's (art/delta/tools/game_art.py) runs the same code on his own folder: `main(root, copies, max_spread)`.

The game's exporter takes her drawings from `game/drawings/<name>.png` and `game/anchors.json`, which this makes from her
committed sprites (`sprites/<name>.png`, `sprites/anchors.json`) and effects (`fx/<name>.png`, `fx/anchors.json`): the same
pixels, nothing redrawn. It writes only the drawings the game folder uses, those `game/spec.json` maps to the donor's images
(`images`, `scriptImages`, `clipImages`), `game/moves.json` shows (`draw`) and the spec's `armour` block gives a twin; a
drawing the game does not use stays in `sprites/` or `fx/`. An effect's drawing (the hole, the dirt, the dust) is the same as a sprite's but for its colours: it is
on a palette of its own (so adding an effect never moves a body drawing's file), and it need not use the colours
`game/ui/palettes.json` lists, since the move that shows it says `own` and no colour scheme touches it.

- An anchor is the pixel the game puts on her position point. Her sprite anchors are the middle of her soles, but the
  donor's air and flight images hover above his position point (the apex of his jump 50 px, his launch poses 35: the `dy`
  of the image's first frame, which the exporter keeps its other frames relative to), and the hurt boxes follow his. So a
  drawing that stands in for such an image takes the sprite anchor moved down by that hover, and the exporter then places
  her where his image stood. The hover is the donor's first placement of the lowest-numbered image the spec maps to the
  drawing, worked out as the exporter works it out (`placedFirst`, then the donor's scripts, clips and idle program), from
  the donor's export in `src/game/generated` (`GENERATED` points elsewhere). A drawing that stands in for no image (the
  attacks' own) keeps its sprite anchor, and `moves.json` lifts its frames.

- One anchor serves all of a drawing's images, so the hovers of the images a drawing stands in for may differ by 3 px at
  most (`MAX_SPREAD`); the tool stops on a drawing whose images hover further apart. The spec maps the odd image to a second
  drawing name instead, which `COPIES` makes from the same sprite with its own anchor (`air-hit-up` for the launch pose
  203, which hovers 20 px where the air hit 202 hovers 35; `fly-low` for 206, 8 px where the flight 205 hovers 35).
  A twin drawing (the spec's `armour.twins`: the drawing the armour shows in place of a plain one) hovers as the
  plain drawing does, so the two land on the same spot.

- Every drawing is an 8-bit palette PNG on one shared palette (her effects' on theirs): index 0 is transparent, then each
  colour of all the drawings, sorted, from index 1. The engine reads black as clear, so none may be black; the edges are
  hard (alpha 0 or 255); and every colour of a body drawing is one `game/ui/palettes.json` gives (the eight colour
  schemes), or a scheme would leave it unchanged.
- The same sprites make the same files every time (nothing is random or dated). A drawing whose file already holds the same
  pixels on the same palette is left as it is, so a rebuild changes only the files whose drawing changed; a drawing the
  folder no longer uses is removed.
- `anchors.json` lists each drawing's anchor and size, one entry to a line (the layout prettier gives the file: an entry over 80 columns takes a line a key). A fighter
  whose game code wants a point of each body drawing (DELTA's armour flash, on his cord crystal) gives `main` a `crystal`
  function, which turns a drawing's RGBA pixels into that point `[x, y]` (pixels from the drawing's top left) or None, and the
  drawing's entry then has it as `"crystal"`: `{ "anchor": [..], "size": [..], "crystal": [x, y] }`.
"""
import json
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
GENERATED = Path(os.environ.get("GENERATED", ROOT.parent.parent / "src/game/generated"))
# The drawings made from another one's sprite, each with its own anchor: {drawing: sprite}.
COPIES = {"air-hit-up": "air-hit", "fly-low": "fly"}
# The most the hovers of the donor images one drawing stands in for may differ, in source px.
MAX_SPREAD = 3


def donor_images(spec):
    """[(donor image, drawing)] that spec.json maps: `images`, then the swaps of `scriptImages` and `clipImages`."""
    pairs = [(int(m), d) for m, d in spec["images"].items()]
    for key in ("scriptImages", "clipImages"):
        pairs += [(int(m), d) for images in spec.get(key, {}).values() for m, d in images.items()]
    return pairs


def used(spec, game):
    """The drawings the game folder shows: spec.json's mapped images, moves.json's frames and the armour's twins."""
    names = {d for _, d in donor_images(spec)} | set(spec.get("armour", {}).get("twins", {}).values())
    if "moves" in spec:
        moves = json.loads((game / spec["moves"]).read_text(encoding="utf8"))
        names |= {f["draw"] for move in moves["moves"].values() for f in move["frames"] if "draw" in f}
    return sorted(names)


def hovers(spec):
    """{donor image: dy of its first placement} in the order the exporter takes a reference placement (authored.py): the
    scripts spec.json's `placedFirst` names, the donor's other scripts, its clips, then its idle program's displays."""
    # RYUKO's export is assets.json, every other donor's its own file.
    donor = json.loads((GENERATED / f"{'assets' if spec['donor'] == 'ryuko' else spec['donor']}.json").read_text(encoding="utf8"))
    out = {}
    for s in [donor["scripts"][k] for k in spec.get("placedFirst", [])] + list(donor["scripts"].values()) + list(
            donor["clips"].values()):
        for f in s["frames"] if isinstance(s, dict) else s:
            out.setdefault(f["image"], f["dy"])
    for r in donor["idle"]["records"]:
        if r[0] == 0x0c:
            dy = r[7] | r[8] << 8
            out.setdefault((r[3] | r[4] << 8) & 8191, dy - 65536 * (dy > 32767))
    return out


def main(root=ROOT, copies=COPIES, max_spread=MAX_SPREAD, crystal=None, floor_ko=False):
    game, sprite_dir, fx_dir = root / "game", root / "sprites", root / "fx"
    spec = json.loads((game / "spec.json").read_text(encoding="utf8"))
    sprite_anchors = json.loads((sprite_dir / "anchors.json").read_text(encoding="utf8"))
    donor_dy = hovers(spec)
    stands_in = {}  # drawing -> the lowest-numbered donor image it stands in for that the donor places
    for image, drawing in sorted(donor_images(spec), key=lambda p: -p[0]):
        if image in donor_dy:
            stands_in[drawing] = image
    for plain, twin in spec.get("armour", {}).get("twins", {}).items():
        if plain in stands_in:
            stands_in[twin] = stands_in[plain]
    for n in stands_in:
        spread = sorted({donor_dy[i] for i, d in donor_images(spec) if d == n and i in donor_dy})
        if not spread:  # a twin: its plain drawing's
            continue
        if spread[-1] - spread[0] > max_spread:
            sys.exit(f"{n} stands in for donor images whose hovers are {spread}, more than {max_spread} px apart: "
                     "map the odd one to a second drawing (COPIES); nothing written")
    names = used(spec, game)
    fx_file = fx_dir / "anchors.json"  # none for a fighter without effects
    fx_anchors = json.loads(fx_file.read_text(encoding="utf8")) if fx_file.exists() else {}
    sprite = lambda n: copies.get(n, n)  # the sprite a drawing is made from
    effects = [n for n in names if sprite(n) not in sprite_anchors and n in fx_anchors]  # her fx/ drawings

    def anchor(n):
        if n in effects:
            return fx_anchors[n]
        a = sprite_anchors[sprite(n)]
        if floor_ko and n == "ko":  # Helmet and heels rest on the floor. The glove and wrench extend 3 px below them.
            return dict(a, anchor=[a["anchor"][0], a["size"][1] - 3])
        return dict(a, anchor=[a["anchor"][0], a["anchor"][1] - (donor_dy[stands_in[n]] if n in stands_in else 0)])

    source = lambda n: (fx_dir if n in effects else sprite_dir) / f"{sprite(n)}.png"
    if lost := [n for n in names if not source(n).exists() or (n not in effects and sprite(n) not in sprite_anchors)]:
        sys.exit(f"the game folder shows {lost}, which sprites/ and fx/ lack; nothing written")
    anchors = {n: anchor(n) for n in names}
    schemes = json.loads((game / "ui/palettes.json").read_text(encoding="utf8"))["colors"]
    allowed = {tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) for c in schemes}
    sprites = {n: np.asarray(Image.open(source(n)).convert("RGBA")) for n in names}
    for n, s in sprites.items():
        if list(s.shape[:2][::-1]) != anchors[n]["size"]:
            sys.exit(f"{n} is {s.shape[1]} x {s.shape[0]}, not the size its anchors.json gives; nothing written")
        if not set(np.unique(s[..., 3])) <= {0, 255}:
            sys.exit(f"{n} has soft edges; nothing written")
        colours = {tuple(int(v) for v in c) for c in s[s[..., 3] > 0][:, :3]}
        if (0, 0, 0) in colours:
            sys.exit(f"{n} has black, which the engine reads as clear; nothing written")
        if (odd := sorted(colours - allowed)) and n not in effects:
            sys.exit(f"{n} has colours {odd} that game/ui/palettes.json lacks; nothing written")
    # One palette for the body drawings, one for the effects: index 0 clear, then each colour, sorted.
    palettes = {}
    for group in (False, True):
        colours = sorted({tuple(int(v) for v in c) for n, s in sprites.items() if (n in effects) == group
                          for c in s[s[..., 3] > 0][:, :3]})
        if len(colours) > 255:
            sys.exit(f"the {'effect' if group else 'body'} drawings have {len(colours)} colours, 255 at most; nothing written")
        palettes[group] = ({c: i + 1 for i, c in enumerate(colours)}, [0, 0, 0] + [v for c in colours for v in c])
    (game / "drawings").mkdir(exist_ok=True)
    for stale in sorted((game / "drawings").glob("*.png")):
        if stale.stem not in sprites:
            stale.unlink()
    for n, s in sprites.items():
        index, palette = palettes[n in effects]
        pixels = np.zeros(s.shape[:2], np.uint8)
        ys, xs = np.nonzero(s[..., 3] > 0)
        pixels[ys, xs] = [index[tuple(int(v) for v in c)] for c in s[ys, xs, :3]]
        path = game / "drawings" / f"{n}.png"
        if path.exists():
            with Image.open(path) as old:
                if (old.mode == "P" and old.getpalette()[:len(palette)] == palette and not any(old.getpalette()[len(palette):])
                        and old.info.get("transparency") == 0 and np.array_equal(np.asarray(old), pixels)):
                    continue
        image = Image.fromarray(pixels, "P")
        image.putpalette(palette)
        image.save(path, transparency=0, optimize=True)
    points = {n: crystal(s) for n, s in sprites.items() if crystal and n not in effects}
    lines = []
    for i, n in enumerate(names):
        a = anchors[n]
        parts = [f'"anchor": [{a["anchor"][0]}, {a["anchor"][1]}]', f'"size": [{a["size"][0]}, {a["size"][1]}]']
        if points.get(n):
            parts.append(f'"crystal": [{points[n][0]}, {points[n][1]}]')
        line = f'  "{n}": {{ ' + ", ".join(parts) + " }"
        if len(line) + (i < len(names) - 1) > 80:  # prettier breaks an entry that does not fit in 80 columns
            line = f'  "{n}": {{\n' + ",\n".join("    " + p for p in parts) + "\n  }"
        lines.append(line)
    (game / "anchors.json").write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf8")
    print(f"{len(names)} drawings ({len(effects)} effects), {len(palettes[False][0])} + {len(palettes[True][0])} colours")


if __name__ == "__main__":
    main(floor_ko=True)
