"""TOPPA's effects (step 5), drawn in code as their own sprites, in the cast's effect style: flat colours, hard pixel edges,
1 px coloured outlines, no glow or gradient.

usage: python3 -I tools/fx.py [OUT_DIR]   (default fx/)
Writes OUT_DIR/<effect>-<frame>.png and OUT_DIR/anchors.json (the point the game places; README, step 5). Every
colour is a multiple of 8. The same code makes the same pixels every time (fixed seeds), so a build needs no input file.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent


def hx(s):
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


# Her drill's steel (the ticket's drill colours) and the hard hat's yellow for the hazard collar
STEEL = hx("d8d8e0"), hx("9898a8"), hx("505060")
HAZARD = hx("f8c820"), hx("282830"), hx("885808")
# Dirt: a light lip so a hole reads on a dark floor, a dark inside so it reads on a light one
DIRT = hx("d8b080"), hx("a06838"), hx("784828"), hx("482818")
PIT = hx("402018"), hx("181010")
DUST = hx("c8b898"), hx("988868"), hx("685840")
FIRE = hx("f8f8f0"), hx("f8e048"), hx("f89820"), hx("d84818"), hx("882010")
DYNAMITE = hx("d03028"), hx("902018"), hx("501010")
LABEL = hx("f8f0d8"), hx("c8c0a8")
FUSE = hx("584838")
AURA = hx("88f870"), hx("30c040"), hx("107830")


def canvas(w, h):
    return np.zeros((h, w, 4), np.uint8)


def put(c, mask, col):
    c[mask] = (*col, 255)


def edge(mask):
    """The pixels of mask that touch a pixel outside it (4-neighbour): where its 1 px outline goes."""
    return mask & ~ndi.binary_erosion(mask, border_value=0)


def trim(c, anchor):
    """Crop to the drawn pixels; returns the sprite and its anchor moved with it."""
    ys, xs = np.nonzero(c[..., 3])
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return c[y0:y1, x0:x1], (anchor[0] - x0, anchor[1] - y0)


# --- drills ---------------------------------------------------------------------------------------------------------------

def cone(c, x0, cy, length, d, phase, flutes=5.5, keep=1.0):
    """A drill bit pointing right from x0: its base d px across, its spiral flutes turned by phase (0..1). keep < 1 draws
    only the base end (the rest is inside the opponent). Returns the cone's mask."""
    h, w = c.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(float)
    t = (x - x0 + 0.5) / length
    half = d / 2 * (1 - t)
    m = (t >= 0) & (t <= keep) & (np.abs(y + 0.5 - cy) <= half) & (half >= 0.5)
    v = np.arcsin(np.clip((y + 0.5 - cy) / np.maximum(half, 1e-6), -1, 1)) / np.pi  # -0.5 top .. 0.5 bottom
    s = (t * flutes + v + phase) % 1
    band = m & (s < 0.34)
    light = m & ~band & (y + 0.5 - cy < 0.3 * half)
    put(c, m, STEEL[1])
    put(c, light, STEEL[0])
    lead = band & ~np.roll(band, 1, axis=1)  # the leading edge of each flute, a 1 px line
    put(c, lead & m, STEEL[2])
    return m


def drill(d, length, phase):
    """GIGA DRILL's drill pointing right: grip, hazard collar, then the bit. d is the bit's base across."""
    lip = max(2, d // 24)
    ch = d + 2 * lip
    collar = max(8, d // 8)
    grip = max(14, d // 9)
    gh = max(10, d // 5)
    w, h = grip + collar + length + 2, ch + 2
    cy = h / 2
    c = canvas(w, h)
    y, x = np.mgrid[0:h, 0:w]
    gm = (x >= 1) & (x < grip + 1) & (np.abs(y + 0.5 - cy) <= gh / 2)
    put(c, gm, STEEL[1])
    put(c, gm & (y + 0.5 < cy - gh * 0.1), STEEL[0])
    cm = (x >= grip + 1) & (x < grip + 1 + collar) & (np.abs(y + 0.5 - cy) <= ch / 2)
    sw = max(3, d // 12)
    put(c, cm, HAZARD[0])
    put(c, cm & (((x + y) // sw) % 2 == 1), HAZARD[1])
    bm = cone(c, grip + 1 + collar, cy, length, d, phase)
    for m, ln in ((gm, STEEL[2]), (cm, HAZARD[2]), (bm, STEEL[2])):
        put(c, edge(m), ln)
    return c, (1 + grip // 2, int(cy))


def drills():
    """Three sizes: her own height, twice it, and screen height (GIGA DRILL BREAK, 480 game px), three spin frames each,
    pointing right. Each size is drawn at its own size, never scaled. Her own size also points up, raised overhead before
    the charge (the bigger two would leave the screen raised)."""
    out = {}
    for n, (d, length) in {1: (176, 200), 2: (352, 400), 3: (480, 560)}.items():
        for f, phase in zip("abc", (0, 1 / 3, 2 / 3)):
            c, a = drill(d, length, phase)
            out[f"drill-{n}-{f}"] = (c, a)
            if n == 1:
                up = np.rot90(c).copy()  # pointing up: the grip at the bottom
                out[f"drill-{n}-up-{f}"] = (up, (a[1], c.shape[1] - 1 - a[0]))
    return out


def bits():
    """The bit DRILL leaves stuck in the opponent, spinning (three frames), and after PACK driven deeper."""
    out = {}
    for name, keep in (("bit", 0.7), ("bit-deep", 0.4)):
        for f, phase in zip("123", (0, 1 / 3, 2 / 3)):
            c = canvas(34, 16)
            m = cone(c, 7, 8, 26, 13, phase, flutes=2.2, keep=keep)
            y, x = np.mgrid[0:16, 0:34]
            shank = (x >= 1) & (x < 7) & (np.abs(y + 0.5 - 8) <= 3.5)
            put(c, shank, STEEL[1])
            put(c, shank & (y < 7), STEEL[0])
            put(c, edge(m), STEEL[2])
            put(c, edge(shank), STEEL[2])
            right = int(np.nonzero(m.any(0))[0].max())
            out[f"{name}-{f}"] = trim(c, (right, 8))
    return out


# --- holes, dirt, dust ----------------------------------------------------------------------------------------------------

def ellipse(h, w, cx, cy, a, b):
    y, x = np.mgrid[0:h, 0:w]
    return ((x + 0.5 - cx) / a) ** 2 + ((y + 0.5 - cy) / b) ** 2 <= 1


def holes():
    """A hole as two layers: back (the dark inside and the far lip) and front (the near lip, drawn over a fighter standing
    in it). Four frames opening; closing plays them backwards. Same canvas and anchor for every frame."""
    W, H = 112, 34
    cx, cy = W / 2, H / 2
    out = {}
    for f, s in zip("1234", (0.3, 0.55, 0.8, 1.0)):
        a, b = 44 * s, 11 * s
        r = max(2, round(7 * s))
        inner = ellipse(H, W, cx, cy, a, b)
        outer = ellipse(H, W, cx, cy, a + r, b + r * 0.55)
        rim = outer & ~inner
        y = np.mgrid[0:H, 0:W][0] + 0.5
        back, front = canvas(W, H), canvas(W, H)
        put(back, inner, PIT[1])
        put(back, inner & ~ellipse(H, W, cx, cy + b * 0.45, a * 0.92, b * 0.85), PIT[0])  # the far wall
        far, near = rim & (y <= cy), rim & (y > cy)
        put(back, far, DIRT[1])
        put(back, far & ~ellipse(H, W, cx, cy + 1, a + r - 1, b + r * 0.55 - 1), DIRT[0])  # light top edge
        put(back, far & ellipse(H, W, cx, cy, a + 1, b + 1), DIRT[2])
        put(back, edge(outer) & (y <= cy), DIRT[3])
        put(front, near, DIRT[1])
        put(front, near & ellipse(H, W, cx, cy, a + 1.2, b + 1.2), DIRT[0])  # the lip's light edge, by the hole
        put(front, near & ~ellipse(H, W, cx, cy - 1, a + r - 0.5, b + r * 0.55 - 0.5), DIRT[2])
        put(front, edge(outer) & (y > cy), DIRT[3])
        out[f"hole-back-{f}"] = (back, (int(cx), int(cy)))
        out[f"hole-front-{f}"] = (front, (int(cx), int(cy)))
    return out


def clod(c, x, y, r, rng):
    """A lump of dirt: a rough round blob, light top, dark bottom, outlined."""
    h, w = c.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    ang = np.arctan2(yy + 0.5 - y, xx + 0.5 - x)
    rr = r * (1 + 0.25 * np.cos(3 * ang + rng.uniform(0, 6)))
    m = np.hypot(xx + 0.5 - x, yy + 0.5 - y) <= rr
    if not m.any():
        return
    put(c, m, DIRT[1])
    put(c, m & (yy + 0.5 < y - r * 0.2), DIRT[0])
    put(c, m & (yy + 0.5 > y + r * 0.35), DIRT[2])
    put(c, edge(m), DIRT[3])


def dirt():
    """Dirt thrown up out of a hole as it opens or as she comes up: three frames, lumps flying up and out and falling."""
    rng = np.random.default_rng(1260)
    lumps = [(rng.uniform(np.radians(50), np.radians(130)), rng.uniform(90, 190), rng.uniform(3, 7)) for _ in range(24)]
    W, H = 180, 170
    out = {}
    for f, t in zip("123", (0.35, 0.7, 1.0)):
        c = canvas(W, H)
        r2 = np.random.default_rng(7)
        if f == "1":  # the burst at the hole's mouth
            for k in range(9):
                clod(c, W / 2 + r2.uniform(-20, 20), H - 9 - r2.uniform(0, 26), r2.uniform(6, 10), r2)
        for ang, v, r in lumps:
            x = W / 2 + np.cos(ang) * v * t * 0.7
            y = H - 8 - np.sin(ang) * v * t + 150 * t * t * 0.5
            clod(c, x, y, r * (1.1 - 0.35 * t), r2)
        out[f"dirt-{f}"] = trim(c, (W // 2, H - 1))
    return out


def puffs():
    """A small dust puff on the floor: where she will come up (three frames, growing and breaking up)."""
    out = {}
    for f, (s, broken) in zip("123", ((0.55, 0), (0.85, 0), (1.0, 0.35))):
        W, H = 56, 32
        c = canvas(W, H)
        yy, xx = np.mgrid[0:H, 0:W] + 0.5
        m = np.zeros((H, W), bool)
        lumps = ((-12, -7, 8), (0, -11, 10), (12, -7, 8), (-20, -4, 5), (20, -4, 5))
        if broken:  # drifting apart: three smaller lumps, lifted off the floor
            lumps = ((-17, -9, 6), (1, -15, 7), (17, -9, 6))
        for dx, dy, r in lumps:
            m |= np.hypot(xx - (W / 2 + dx * s), yy - (H - 1 + dy * s)) <= r * s
        m &= yy <= H - 1
        put(c, m, DUST[1])
        put(c, m & ndi.shift(m, (3, 0), order=0, cval=0) & (yy < H - 1 - 6 * s), DUST[0])
        put(c, edge(m), DUST[2])
        out[f"puff-{f}"] = trim(c, (W // 2, H - 1))
    return out


# --- dynamite, blasts -----------------------------------------------------------------------------------------------------

def spark(c, x, y, size, turn):
    """A star of sparks: white middle, yellow and orange points."""
    h, w = c.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w] + 0.5
    ang = np.arctan2(yy - y, xx - x) + turn
    d = np.hypot(xx - x, yy - y)
    star = d <= size * (0.45 + 0.55 * np.abs(np.cos(2.5 * ang)) ** 3)
    put(c, star, FIRE[2])
    put(c, star & (d <= size * 0.55), FIRE[1])
    put(c, d <= max(1.0, size * 0.25), FIRE[0])


def dynamite():
    """A stick of dynamite with its fuse lit: three frames of sparks at the fuse's end."""
    out = {}
    for f, (size, turn) in zip("123", ((6, 0.0), (8, 0.6), (5, 1.2))):
        W, H = 30, 48
        c = canvas(W, H)
        x0, y0, sw, sh = 10, 18, 11, 28
        y, x = np.mgrid[0:H, 0:W]
        stick = (x >= x0) & (x < x0 + sw) & (y >= y0) & (y < y0 + sh)
        put(c, stick, DYNAMITE[1])
        put(c, stick & (x < x0 + sw * 0.55), DYNAMITE[0])
        band = stick & (y >= y0 + 10) & (y < y0 + 17)
        put(c, band, LABEL[1])
        put(c, band & (x < x0 + sw * 0.55), LABEL[0])
        put(c, edge(stick), DYNAMITE[2])
        for i in range(9):  # the fuse: a short curl up and to the right
            fx_, fy = x0 + sw // 2 + round(4 * np.sin(i / 3)), y0 - 1 - i
            c[fy, fx_] = (*FUSE, 255)
        spark(c, x0 + sw // 2 + 4 * np.sin(8 / 3) + 0.5, y0 - 10, size, turn)
        out[f"dynamite-{f}"] = trim(c, (x0 + sw // 2, y0 + sh // 2))
    return out


def gaps(h, w, n, rmin, rmax, seed, weight=None):
    """Round gaps for an effect breaking up: n random circles (placed where weight is high, if given)."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w] + 0.5
    m = np.zeros((h, w), bool)
    for _ in range(n):
        x, y = rng.uniform(0, w), rng.uniform(0, h)
        if weight is not None and rng.uniform() > weight(y):
            continue
        m |= np.hypot(xx - x, yy - y) <= rng.uniform(rmin, rmax)
    return m


def burst(c, cx, cy, radius, spikes, seed, layers=(1.0, 0.7, 0.42, 0.2), cols=(FIRE[3], FIRE[2], FIRE[1], FIRE[0]),
          holes=0.0):
    h, w = c.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w] + 0.5
    ang = np.arctan2(yy - cy, xx - cx)
    d = np.hypot(xx - cx, yy - cy)
    rng = np.random.default_rng(seed)
    ph = rng.uniform(0, 6, 3)
    jag = 0.78 + 0.22 * np.cos(spikes * ang + ph[0]) + 0.08 * np.cos(2 * spikes * ang + ph[1])
    outer = d <= radius * jag
    if holes:
        outer &= ~gaps(h, w, int(60 * holes), radius * 0.12, radius * 0.28, seed + 1)
    for s, col in zip(layers, cols):
        put(c, outer & (d <= radius * s * jag), col)
    put(c, edge(outer), FIRE[4])
    return outer


def booms():
    """BLAST's small blast: four frames, a flash, the fireball, breaking up, smoke."""
    out = {}
    W = H = 96
    for f, (r, holes) in zip("1234", ((14, 0), (34, 0), (40, 0.3), (42, 0.55))):
        c = canvas(W, H)
        if f == "4":  # smoke: dust-coloured lumps
            rng = np.random.default_rng(11)
            yy, xx = np.mgrid[0:H, 0:W] + 0.5
            m = np.zeros((H, W), bool)
            for _ in range(7):
                m |= np.hypot(xx - W / 2 - rng.uniform(-24, 24), yy - H / 2 - rng.uniform(-24, 18)) <= rng.uniform(7, 12)
            put(c, m, DUST[1])
            put(c, m & ndi.shift(m, (3, 0), order=0, cval=0), DUST[0])
            put(c, edge(m), DUST[2])
        else:
            layers = (1.0, 0.55, 0.3, 0.15) if f == "3" else (1.0, 0.7, 0.42, 0.2)
            burst(c, W / 2, H / 2, r, 7, 5, layers=layers, holes=holes)
        out[f"boom-{f}"] = trim(c, (W // 2, H // 2))
    return out


def columns():
    """The column of fire and dirt that comes up out of a hole: four frames, rising, full, flickering, breaking up."""
    out = {}
    W, H = 110, 300
    for f, (top, flick, holes) in zip("1234", ((130, 0, 0), (270, 0, 0), (285, 1, 0), (260, 2, 0.38))):
        c = canvas(W, H)
        yy, xx = np.mgrid[0:H, 0:W] + 0.5
        u = (H - yy) / top  # 0 at the hole, 1 at the column's top
        rng = np.random.default_rng(20 + flick)
        ph = rng.uniform(0, 6, 4)
        half = 30 * (0.75 + 0.35 * u) * (1 - np.clip((u - 0.78) / 0.22, 0, 1) ** 1.5)
        wob = 4 * np.sin(u * 9 + ph[0]) + 2 * np.sin(u * 23 + ph[1])
        tongue = 1 + 0.18 * np.cos(xx / 6 + ph[2])  # a jagged top: tongues of flame
        m = (u >= 0) & (u <= tongue) & (np.abs(xx - W / 2 - wob * u) <= half)
        if holes:
            m &= ~gaps(H, W, 70, 5, 12, 33, weight=lambda y: (H - y) / H)  # breaks up from the top down
        d = np.abs(xx - W / 2 - wob * u) / np.maximum(half, 1)
        put(c, m, FIRE[3])
        put(c, m & (d < 0.75) & (u < 0.95 * tongue), FIRE[2])
        put(c, m & (d < 0.45) & (u < 0.85 * tongue), FIRE[1])
        put(c, m & (d < 0.18) & (u < 0.7 * tongue), FIRE[0])
        put(c, edge(m), FIRE[4])
        r2 = np.random.default_rng(40 + int(f))
        for _ in range(9 if f != "1" else 5):  # dirt thrown up with it
            clod(c, W / 2 + r2.uniform(-46, 46), H - top * r2.uniform(0.35, 1.0), r2.uniform(2.5, 5), r2)
        out[f"column-{f}"] = trim(c, (W // 2, H - 1))
    return out


# --- SPIRAL aura ----------------------------------------------------------------------------------------------------------

def auras():
    """SPIRAL ON's green aura, drawn behind her: a band of green flame round a fighter her size, open in the middle, its
    tongues licking upward. Four frames that loop."""
    out = {}
    W, H = 160, 270
    cx, foot = W / 2, H - 4
    for f, k in zip("1234", range(4)):
        c = canvas(W, H)
        yy, xx = np.mgrid[0:H, 0:W] + 0.5
        u = (foot - yy) / 190  # 0 at her feet, 1 at the top of her hard hat
        base = ((xx - cx) / 60) ** 2 + ((u - 0.5) / 0.6) ** 2 <= 1
        rng = np.random.default_rng(90)
        m = base.copy()
        for i in range(16):  # tongues round the upper part, each rising and thinning frame by frame
            a = np.pi * (0.08 + 0.84 * i / 15) + rng.uniform(-0.05, 0.05)  # 0 right .. pi left
            age = (k / 4 + rng.uniform(0, 1)) % 1
            tall = rng.uniform(22, 44) * (0.55 + 0.45 * np.sin(np.pi * age))
            bx, by = cx + 58 * np.cos(a), foot - 190 * (0.5 + 0.58 * np.sin(a)) + 12
            tx, ty = bx + 0.35 * tall * np.cos(a), by - tall * (0.6 + 0.4 * np.sin(a)) - 10 * age
            wid = rng.uniform(7, 11) * (1 - 0.4 * age)
            t = np.clip(((xx - bx) * (tx - bx) + (yy - by) * (ty - by)) / ((tx - bx) ** 2 + (ty - by) ** 2), 0, 1)
            m |= np.hypot(xx - bx - t * (tx - bx), yy - by - t * (ty - by)) <= wid * (1 - t)
        m &= u >= 0
        hole = ndi.binary_erosion(m, iterations=11)
        band = m & ~hole & (u > 0.03)  # open at the floor: it rises from her feet
        m &= u > 0.03
        put(c, band, AURA[1])
        put(c, band & ndi.binary_dilation(hole, iterations=3), AURA[0])  # bright on the inside, by her
        put(c, edge(m), AURA[2])
        out[f"aura-{f}"] = trim(c, (int(cx), int(foot)))
    return out


def main(out=ROOT / "fx"):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    every = {}
    for make in (drills, bits, holes, dirt, puffs, dynamite, booms, columns, auras):
        every.update(make())
    anchors = {}
    for name, (c, a) in sorted(every.items()):
        Image.fromarray(c).save(out / f"{name}.png", optimize=True)
        anchors[name] = dict(anchor=[int(a[0]), int(a[1])], size=[int(c.shape[1]), int(c.shape[0])])
    rows = [f'  "{k}": {{ "anchor": [{v["anchor"][0]}, {v["anchor"][1]}], "size": [{v["size"][0]}, {v["size"][1]}] }}'
            for k, v in anchors.items()]
    (out / "anchors.json").write_text("{\n" + ",\n".join(rows) + "\n}\n")
    cols = {tuple(px[:3]) for c, _ in every.values() for px in c.reshape(-1, 4) if px[3]}
    bad = [col for col in cols if any(v % 8 for v in col)]
    if bad:
        sys.exit(f"colours not on multiples of 8: {bad}")
    print(f"{len(every)} effect sprites, {len(cols)} colours -> {out}")


if __name__ == "__main__":
    main(*sys.argv[1:2])
