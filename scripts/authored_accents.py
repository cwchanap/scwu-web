"""Authored (HPA-1080): a fighter who keeps his donor's drawings (spec.json `keepDrawings`, the spec's contract,
"Keeping the donor's drawings"): each donor image his body shows, filed as his own under its number, with the accents the
named file places on it (art/<key>/README.md, "Shared drawings"). Standard library only, as authored.py is."""
import json
import math
import struct
import sys
import zlib

from export_io import PUBLIC, rgba_png


def indexed_pixels(content, who):
    """An image of the cast's as the export writes it (8-bit indexed, unfiltered rows): its width and height, its colours
    as 0xRRGGBB, the palette indexes that draw nothing and its pixels' indexes, row after row."""
    width, height = struct.unpack(">II", content[16:24])
    if content[24:29] != bytes((8, 3, 0, 0, 0)):
        sys.exit(f"{who}'s donor image is not an 8-bit indexed PNG; refusing to export.")
    chunks, at = {}, 8
    while at < len(content):
        size = struct.unpack(">I", content[at:at + 4])[0]
        kind = content[at + 4:at + 8]
        chunks[kind] = chunks.get(kind, b"") + content[at + 8:at + 8 + size]
        at += size + 12
    raw = zlib.decompress(chunks[b"IDAT"])
    if any(raw[y * (width + 1)] for y in range(height)):
        sys.exit(f"{who}'s donor image has filtered rows; refusing to export.")
    plte = chunks[b"PLTE"]
    colours = [int.from_bytes(plte[i:i + 3], "big") for i in range(0, len(plte), 3)]
    clear = {i for i, a in enumerate(chunks.get(b"tRNS", b"")) if not a}
    return width, height, colours, clear, b"".join(raw[y * (width + 1) + 1:(y + 1) * (width + 1)] for y in range(height))


def inside(polygon, px, py):
    """The even-odd scanline rule: whether (px, py) is in the polygon [x1, y1, x2, y2, ...]."""
    hit = False
    points = list(zip(polygon[::2], polygon[1::2]))
    for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]):
        if (y1 > py) != (y2 > py) and px < x1 + (x2 - x1) * (py - y1) / (y2 - y1):
            hit = not hit
    return hit


def accented(content, accents, image, who):
    """The donor's image `image` (`content`, its PNG) with the accents, as an RGBA PNG: every opaque pixel's colour
    through the `base` mask, then on an image `poses` places, through each region (and its frame's trim) whose polygon,
    stated on the frame the poses start from, holds the pixel once taken back there. The last that matches wins."""
    width, height, colours, clear, pixels = indexed_pixels(content, who)
    masks = {name: {int(a, 16): int(b, 16) for a, b in mask.items()} for name, mask in accents["masks"].items()}
    pose = accents["poses"].get(str(image))
    areas = []
    if pose:
        dx, dy, degrees, scale = pose
        sign = -1 if scale < 0 else 1
        u = math.cos(degrees * math.pi / 180) / abs(scale)
        v = math.sin(degrees * math.pi / 180) / abs(scale)
        areas = accents["regions"] + accents["trim"].get(accents["trimByFrame"].get(str(image)), [])
    base = [masks["base"].get(c, c).to_bytes(3, "big") + b"\xff" for c in colours]
    # For each palette index, the areas that recolour it, last first: a pixel of any other colour needs no geometry.
    takes = [[(masks[mask][c].to_bytes(3, "big") + b"\xff", polygon) for mask, polygon in reversed(areas)
              if c in masks[mask]] for c in colours]
    out = bytearray(width * height * 4)
    for i, p in enumerate(pixels):
        if p in clear:
            continue
        colour = base[p]
        if takes[p]:
            x, y = i % width - dx, i // width - dy
            px, py = sign * (x * u + y * v), y * u - x * v
            colour = next((c for c, polygon in takes[p] if inside(polygon, px, py)), colour)
        out[i * 4:i * 4 + 4] = colour
    return rgba_png(width, height, bytes(out))


def kept_drawings(folder, setting, donor_images, shown, taken, who):
    """What a fighter who keeps his donor's drawings files of them: {image: (PNG, own)} for each of the donor's images
    (`donor_images`, the export's entries) that his body `shown`s or that the accents file `setting` places, but for those
    in `taken` (the ones his spec already maps). A body image takes the accents; one the donor draws in a palette of
    its own (a cameo's, an effect's: no colour scheme touches it) keeps its colours, unless the file places it."""
    accents = json.loads((folder / setting).read_text(encoding="utf8"))
    images = {i["index"]: i for i in donor_images}
    placed = {int(n) for n in accents["poses"]}
    if lost := sorted(placed - set(images)):
        sys.exit(f"{who}'s {setting} places the donor's images {lost}, which it has none of; refusing to export.")
    out = {}
    for image in sorted((set(shown) & set(images) | placed) - set(taken)):
        content = (PUBLIC / images[image]["filename"]).read_bytes()
        own = bool(images[image].get("own")) and image not in placed
        out[image] = (content if own else accented(content, accents, image, who), own)
    return out
