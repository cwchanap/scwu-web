"""5-TIMES's boss aura on the select screen (HPA-1080): FRAMES looping drawings of flames and embers around his idle
figure, written to game/ui/aura/. Drawn by rule, not by hand: his silhouette smeared upwards, broken up by noise that
scrolls up a whole period a loop and cut into four flat tones, all colours of ui/palettes.json, so each scheme burns in
its own. Needs his exported idle images (scripts/export_assets.py) and numpy, scipy and Pillow:

    uv run --with numpy --with scipy --with pillow art/fivetimes/tools/aura.py
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "art/fivetimes/game/ui/aura"
IDLE = (113, 114, 115)
FRAMES = 8
W, H = 206, 330
# The drawing's row his feet stand on: spec.json's `ui.aura.dy` is the idle frames' dy (-8) and what lies under it.
FEET = H - 14
PERIOD = 96  # px the coarse noise climbs in a loop
REACH = 118  # px the flames climb over him
TONES = ((0x68, 0x08, 0x18), (0xB0, 0x18, 0x30), (0xD8, 0xA0, 0x20), (0xF8, 0xC8, 0x28))
LEVELS = (0.5, 0.62, 0.89, 1.06)
EMBERS = 16


def silhouette():
    mask = np.zeros((H, W), bool)
    for i in IDLE:
        a = np.array(Image.open(ROOT / f"public/assets/fivetimes/{i}.png").convert("RGBA"))[..., 3] > 0
        h, w = a.shape
        mask[FEET - h:FEET, W // 2 - w // 2:W // 2 - w // 2 + w] |= a
    return nd.binary_fill_holes(mask)


def noise(seed, sx, sy):
    n = nd.gaussian_filter(np.random.default_rng(seed).random((PERIOD, W + 80)), (sy, sx), mode=("wrap", "reflect"))
    return ((n - n.mean()) / n.std())[:, 40:40 + W]


def heat(mask):
    glow = nd.gaussian_filter(nd.binary_dilation(mask, iterations=9).astype(float), 4)
    out = np.zeros((H, W))
    for k in range(REACH):
        up = np.zeros((H, W))
        up[:H - k] = glow[k:]
        out = np.maximum(out, up * (1 - k / REACH) ** 0.8)
    rows = np.arange(H)[:, None]
    # Out before the drawing's top edge, and weaker under his feet.
    return out - np.clip((24 - rows) / 24, 0, 1) * 0.6 - np.clip((rows - FEET + 8) / 16, 0, 1) * 0.5 - 0.04


def flames(base, coarse, fine, t):
    rows = np.arange(H)
    field = base + 0.17 * coarse[(rows + PERIOD * t // FRAMES) % PERIOD] + 0.085 * fine[(rows + 2 * PERIOD * t // FRAMES) % PERIOD]
    out = np.zeros((H, W, 4), np.uint8)
    for tone, level in zip(TONES, LEVELS):
        labels, n = nd.label(nd.binary_opening(field > level))
        sizes = nd.sum_labels(labels > 0, labels, range(1, n + 1))
        out[np.isin(labels, 1 + np.flatnonzero(sizes >= 10))] = (*tone, 255)
    return out


def embers(out, t):
    rng = np.random.default_rng(5)
    ys, xs = np.mgrid[:H, :W]
    clear = out[..., 3] == 0
    for i in range(EMBERS):
        side = rng.uniform(8, 36)
        x, y = side if i % 2 else W - side, rng.uniform(110, FEET - 50)
        gone = (t + rng.integers(FRAMES)) % FRAMES / FRAMES
        size = rng.uniform(3.5, 6) * (1 - gone)
        far = abs(xs - x - 5 * np.sin(2 * np.pi * gone + i)) + abs(ys - y + 95 * gone)
        out[clear & (far <= size)] = (*TONES[1], 255)
        out[clear & (far <= size - 1.5)] = (*TONES[3], 255)


def main():
    base, coarse, fine = heat(silhouette()), noise(3, 7, PERIOD / 9), noise(8, 3.5, PERIOD / 9)
    OUT.mkdir(parents=True, exist_ok=True)
    palette = [0, 0, 0, *(v for tone in TONES for v in tone)]
    for t in range(FRAMES):
        out = flames(base, coarse, fine, t)
        embers(out, t)
        index = np.zeros((H, W), np.uint8)
        for n, tone in enumerate(TONES, 1):
            index[(out[..., 3] > 0) & (out[..., :3] == tone).all(-1)] = n
        image = Image.fromarray(index, "P")
        image.putpalette(palette)
        image.save(OUT / f"{t}.png", transparency=0, optimize=True)


if __name__ == "__main__":
    main()
