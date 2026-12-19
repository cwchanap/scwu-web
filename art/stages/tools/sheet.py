"""Layout and style images for one draw, written into out/ (never committed).

  sheet.py layout STAGE GAME_SIZE  -> out/layout/STAGE-3x2.png: the layout sketch padded to 1536 x 1024. A 4:3 stage sits in
                                      the middle with its edges mirrored outward; the 2:1 stage sits at the bottom under more sky.
  sheet.py style SRC DST           -> one of the game's backgrounds flattened onto dark grey (they are palette PNGs with a
                                      transparent colour).
"""
import sys
from pathlib import Path
from PIL import Image

W, H = 1536, 1024


def layout(stage, game):
    gw, gh = map(int, game.split("x"))
    im = Image.open(f"refs/{stage}.png").convert("RGB")
    sheet = Image.new("RGB", (W, H))
    if gw * 3 > gh * 4:  # the wide stage: full width, more sky above
        body = im.resize((W, W * gh // gw), Image.LANCZOS)
        top = H - body.height
        sheet.paste(im.crop((0, 0, im.width, im.height // 8)).resize((W, top), Image.LANCZOS), (0, 0))
        sheet.paste(body, (0, top))
    else:
        body = im.resize((H * gw // gh, H), Image.LANCZOS)
        pad = (W - body.width + 1) // 2
        sheet.paste(body.crop((0, 0, pad, H)).transpose(Image.FLIP_LEFT_RIGHT), (0, 0))
        sheet.paste(body.crop((body.width - pad, 0, body.width, H)).transpose(Image.FLIP_LEFT_RIGHT), (W - pad, 0))
        sheet.paste(body, ((W - body.width) // 2, 0))
    out = Path(f"out/layout/{stage}-3x2.png")
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out)


def style(src, dst):
    im = Image.open(src).convert("RGBA")
    flat = Image.new("RGBA", im.size, (40, 40, 48, 255))
    flat.alpha_composite(im)
    Path(dst).parent.mkdir(parents=True, exist_ok=True)
    flat.convert("RGB").save(dst)


if __name__ == "__main__":
    {"layout": layout, "style": style}[sys.argv[1]](*sys.argv[2:])
