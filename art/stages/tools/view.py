"""Review pictures of the finished stages with cast sprites standing where the game puts them (feet on row 920 + dy).

  view.py   -> out/preview/full-<stage>.png (the whole stage), out/preview/view-<stage>.png (one camera view, 1.5x),
               out/preview/views.png (the four camera views, 2 x 2)

Reads game/<stage>.png and the fighters' idle drawings from the game's export (ASSETS, default public/assets, and
src/game/generated), so run `bun run assets` first. Nothing it reads from the export is committed.
"""
import json
import os
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
ASSETS = Path(os.environ.get("ASSETS", ROOT / "public/assets")).resolve()  # before main() changes folder
GENERATED = ROOT / "src/game/generated"
GROUND = 920
# Seats as in the 1 Dec review: (fighter, x, facing right), and the camera's left edge for the view.
SEATS = {
    "skybridge": (250, [("zmega", 345, 1), ("ryuko", 455, 1), ("sou", 660, 0), ("kate", 790, 0)]),
    "beach": (330, [("zmega", 420, 1), ("ryuko", 530, 1), ("chung", 740, 0), ("gon", 870, 0)]),
    "deck": (640, [("alpha", 720, 1), ("ryuko", 860, 1), ("zoma", 1050, 0), ("kiki", 1160, 0), ("shinz", 1250, 0)]),
    "rift": (320, [("zenka", 400, 1), ("ryuko", 560, 1), ("zaku", 740, 0), ("pachelo", 850, 0), ("dora", 1010, 0)]),
}


def idle(who):
    data = json.loads((GENERATED / ("assets.json" if who == "ryuko" else f"{who}.json")).read_text())
    frame = data["clips"]["idle"][0]
    return frame, Image.open(ASSETS / who / f"{frame['image']}.png").convert("RGBA")


def stand(world, seats):
    shadow = Image.new("RGBA", world.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(shadow)
    placed = []
    for who, x, right in seats:
        frame, im = idle(who)
        left = x + frame["dx"] - im.width // 2 if right else x + im.width // 2 - frame["dx"] - im.width
        top = GROUND + frame["dy"] - im.height
        if not right:
            im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        placed.append((im, left, top))
        draw.ellipse((x - im.width * 0.4, top + im.height - 8, x + im.width * 0.4, top + im.height + 6), fill=(0, 0, 0, 90))
    world.alpha_composite(shadow)
    for im, left, top in placed:
        world.alpha_composite(im, (left, top))
    return world


if __name__ == "__main__":
    os.chdir(ROOT / "art/stages")  # paths below are relative to art/stages
    Path("out/preview").mkdir(parents=True, exist_ok=True)
    views = []
    for stage, (cam, seats) in SEATS.items():
        world = stand(Image.open(f"game/{stage}.png").convert("RGBA"), seats)
        world.convert("RGB").save(f"out/preview/full-{stage}.png")
        view = world.crop((cam, 480, cam + 640, 960)).resize((960, 720), Image.Resampling.BILINEAR).convert("RGB")
        view.save(f"out/preview/view-{stage}.png")
        views.append(view)
    sheet = Image.new("RGB", (1928, 1448), (24, 24, 28))
    for i, v in enumerate(views):
        sheet.paste(v, (8 * (i % 2 + 1) + 960 * (i % 2) - 8, 8 * (i // 2 + 1) + 720 * (i // 2) - 8))
    sheet.save("out/preview/views.png")
    print("out/preview: full-*.png, view-*.png, views.png")
