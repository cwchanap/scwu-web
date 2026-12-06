"""The style sheet his look was drawn from (poses.txt, batches key0 and key1): five fighters' idle sprites from the game,
none of them SHUWA or RYUKO, four times their size side by side on the drawings' flat blue. Made from the game's files like
the pose guides (tools/posref.py), so it is never committed.

usage: python3 -I tools/style.py [ASSETS [GENERATED]]   (default ../../public/assets and ../../src/game/generated) -> out/style.png
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
WHO = ("remu", "zenka", "sin", "sou", "zoma")  # older faces, and none of the fighters he was too like
ZOOM, GAP, WIDTH = 4, 40, 2048
BG = (40, 88, 156)


def idle(assets, generated, who):
    first = json.loads((generated / f"{who}.json").read_text())["clips"]["idle"][0]["image"]
    im = Image.open(assets / who / f"{first}.png").convert("RGBA")
    return im.resize((im.width * ZOOM, im.height * ZOOM), Image.NEAREST)


def main(assets=ROOT.parent.parent / "public" / "assets", generated=ROOT.parent.parent / "src" / "game" / "generated"):
    ims = [idle(Path(assets), Path(generated), w) for w in WHO]
    h = max(i.height for i in ims)
    sheet = Image.new("RGBA", (sum(i.width + GAP for i in ims) + GAP, h + 2 * GAP), BG + (255,))
    x = GAP
    for im in ims:
        sheet.alpha_composite(im, (x, GAP + h - im.height))
        x += im.width + GAP
    sheet = sheet.resize((WIDTH, round(sheet.height * WIDTH / sheet.width)), Image.NEAREST).convert("RGB")
    (ROOT / "out").mkdir(exist_ok=True)
    sheet.save(ROOT / "out" / "style.png")
    print("wrote", ROOT / "out" / "style.png", sheet.size)


if __name__ == "__main__":
    main(*sys.argv[1:3])
