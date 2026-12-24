"""SAIBA's effects, drawn in code as their own sprites, in the cast's effect style: flat colours, hard pixel edges, 1 px
coloured outlines, no glow or gradient (a soft band is a checkerboard of one flat colour).

usage: python3 -I tools/effects.py [OUT_DIR]   (default fx/)
Writes OUT_DIR/<effect>-<frame>.png and adds each one's anchor (the point the game places; README, "Effects") to
OUT_DIR/anchors.json. The birds and the cats are not here: they are drawn (tools/beasts.py). No effect shares a name with a drawing in sprites/. Every colour is one of her fixed
ones, which no colour scheme changes. The same code makes the same pixels every time (fixed seeds).
Every effect is drawn for a wind that blows to the right; the game mirrors it for the other way. Angles are in degrees on the
screen: 0 downwind (right), 90 straight down, -90 straight up.
"""
import json
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage as ndi

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "delta/tools"))
from fx import band, canvas, checker, edge, gaps, grid, hx, put, trim  # noqa: E402

sys.path.insert(0, str(HERE))
from save import save  # noqa: E402

ROOT = HERE.parent
WHITE = hx("f8f8f8")
LIGHT = hx("f0e8d0"), hx("f8c830"), hx("c87808")  # pale, gold, outline: the halo's gold
WIND = hx("c0f8f8"), hx("90c0d8"), hx("406088")  # pale, blue, outline: the wings' blue
TALL = 440  # px from the floor to above the top of the screen: the shaft and the pillars


def layers(c, m, r, ramp, line, cuts=(0.4, 0.68)):
    """Fills the mask m by r (0 at its heart, 1 at its rim): white, pale, then the colour, with a 1 px outline."""
    put(c, m, ramp[1])
    put(c, m & (r <= cuts[1]), ramp[0])
    put(c, m & (r <= cuts[0]), WHITE)
    put(c, edge(m), line)


def twinkle(c, x, y, size, ramp=LIGHT, line=None):
    """A four-point star with a white heart."""
    _, _, dx, dy = grid(c, x, y)
    r = (np.abs(dx) ** 0.55 + np.abs(dy) ** 0.55) / size ** 0.55
    m = r <= 1
    layers(c, m, r, ramp, line or ramp[2], (0.62, 0.8))
    return m


# --- feathers -------------------------------------------------------------------------------------------------------------

def feather(c, x, y, length, turn, wide=0.2):
    """One loose feather, its quill at (x, y), pointing turn degrees: a white leaf with a blue lower half and a blue line."""
    _, _, dx, dy = grid(c, x, y)
    a = np.radians(turn)
    along, across = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
    t = np.clip(along / length, 0, 1)
    bow = across + 0.16 * length * np.sin(np.pi * t)  # it curves
    half = length * wide * np.sin(np.pi * np.clip((t - 0.2) / 0.8, 0, 1) ** 0.8)
    m = (along > 0.2 * length) & (along < length) & (np.abs(bow) <= half)
    quill = (along >= 0) & (along <= 0.3 * length) & (np.abs(bow) <= 0.6)
    put(c, m | quill, WIND[2])
    inner = m & ~(edge(m) & (bow > 0))  # outlined on its shadow side only: it is a few pixels wide
    put(c, inner, WHITE)
    put(c, inner & (bow > half * 0.3), WIND[1])


def feathers():
    """A loose feather turning over as it falls, four frames that loop. Anchor: its middle."""
    out = {}
    for f, (turn, wide) in enumerate(((-25, 0.2), (10, 0.13), (45, 0.2), (10, 0.26)), 1):
        c = canvas(48, 48)
        a = np.radians(turn)
        feather(c, 24 - 14 * np.cos(a), 24 - 14 * np.sin(a), 28, turn, wide)
        out[f"feather-{f}"] = trim(c, (24, 24))
    return out


def changes():
    """The change into the six-wing form: a flash of white light that covers her whole body for one frame, three frames
    (change-1 to -3), and the way back: a burst of feathers flying off her, three frames (back-1 to -3). Anchor: her middle,
    118 px above her feet."""
    out = {}
    for f, (w, h, inner) in enumerate(((52, 112, 0), (120, 150, 0), (150, 176, 0.72)), 1):
        c = canvas(2 * w + 8, 2 * h + 8)
        cx, cy = w + 4, h + 4
        _, _, dx, dy = grid(c, cx, cy)
        ang = np.arctan2(dy / h, dx / w)
        rel = np.hypot(dx / w, dy / h)
        ray = 0.62 + 0.38 * np.abs(np.cos(6 * ang)) ** (3 if f < 3 else 5)
        m = (rel <= ray) & (rel >= inner * ray)
        if f == 3:
            m &= np.abs(np.cos(6 * ang)) > 0.55  # only the rays' ends are left
        layers(c, m, rel / ray, LIGHT, LIGHT[2], (0.74, 0.88) if f < 3 else (0.8, 0.9))
        out[f"change-{f}"] = trim(c, (cx, cy))
    rng = np.random.default_rng(6)
    n = 16
    ways = [(360 / n * i + rng.uniform(-9, 9), rng.uniform(0.7, 1.1), rng.uniform(22, 32), rng.uniform(-60, 60))
            for i in range(n)]
    for f, (reach, size) in enumerate(((46, 1), (92, 1), (128, 0.8)), 1):
        c = canvas(360, 400)
        cx, cy = 180, 190
        if f == 1:
            _, _, dx, dy = grid(c, cx, cy)
            twinkle(c, cx, cy, 78)
        for i, (a, k, length, turn) in enumerate(ways):
            if f == 3 and i % 3 == 0:  # they thin out
                continue
            u = np.radians(a)
            x, y = cx + reach * k * np.cos(u), cy + reach * k * 1.15 * np.sin(u) + (0, 0, 10)[f - 1]
            feather(c, x, y, length * size, a + turn * (f - 1) / 2)
        out[f"back-{f}"] = trim(c, (cx, cy))
    return out


# --- the wind -------------------------------------------------------------------------------------------------------------

def streaks():
    """The wind across the stage: a piece 320 x 300 px that tiles from side to side (anchor: its top left corner), thin and
    sparse for the wind, longer, thicker and more of them for the gale. The game slides it downwind."""
    out = {}
    W, H = 320, 300
    for name, n, lo, hi, thick, seed in (("wind", 7, 34, 80, 1, 3), ("gale", 13, 70, 170, 3, 8)):
        c = canvas(W, H)
        rng = np.random.default_rng(seed)
        rows = (np.arange(n) + rng.uniform(0.2, 0.8, n)) * H / n  # one to each band of height, so none cross
        for y in rows.astype(int):
            x0, length = int(rng.integers(0, W)), int(rng.uniform(lo, hi))
            t = np.arange(length) / length  # 0 at the tail, 1 at the head
            for k in range(thick):
                on = t >= (0, 0.35, 0.6)[k]
                cols = (x0 + np.arange(length)[on]) % W
                row = min(H - 1, max(0, y + (0, 1, -1)[k]))
                c[row, cols] = (*(WHITE if k == 0 else WIND[1]), 255)
            tail = np.arange(int(length * 0.35))
            c[y, (x0 + tail[tail % 2 == 0]) % W] = 0  # the tail breaks up into dots
            c[y, (x0 + tail[tail % 2 == 1]) % W] = (*WIND[1], 255)
        out[name] = (c, (0, 0))
    return out


def clouds():
    """The small swirl of wind each cat rides, three frames that loop. Anchor: its middle, under the cat's feet."""
    out = {}
    for f in range(3):
        c = canvas(92, 34)
        _, _, dx, dy = grid(c, 46, 17)
        m = np.zeros(c.shape[:2], bool)
        core = m.copy()
        for k, (ox, oy, rx, ry) in enumerate(((0, 2, 36, 10), (-6, -3, 22, 6), (10, 6, 20, 5))):
            x, y = dx - ox, dy - oy
            rel, ang = np.hypot(x / rx, y / ry), (np.degrees(np.arctan2(y / ry, x / rx)) - 120 * f - 70 * k) % 360
            half = 0.3 * np.clip(1 - ang / 300, 0, 1) ** 0.6  # a curl: thick at its head, a thin tail
            m |= (ang < 300) & (np.abs(rel - 0.8) <= half)
            core |= (ang < 200) & (np.abs(rel - 0.8) <= half * 0.4)
        put(c, m, WIND[0])
        put(c, core, WHITE)
        put(c, edge(m) & (dy > 0), WIND[2])
        put(c, edge(m) & (dy <= 0), WIND[1])
        out[f"cloud-{f + 1}"] = trim(c, (46, 17))
    return out


def gusts():
    """SANCTUS's gust along the floor: a piece 64 px wide that tiles from the upwind edge of the screen to her, two frames
    (anchor: its left end, on the floor), and its curl where it reaches her arms, two frames (anchor: its left end, the
    same)."""
    out = {}
    H, W = 96, 64
    rows = ((8, 3), (20, 2), (31, 4), (46, 2), (58, 3), (71, 2), (83, 3))
    for f in range(2):
        c = canvas(W, H)
        xx = np.mgrid[0:H, 0:W][1]
        for i, (y, thick) in enumerate(rows):
            phase = (xx - 32 * f - 23 * i) % W
            wave = np.round(1.6 * np.sin(2 * np.pi * (xx / W + i / 3))).astype(int)
            on = phase < 50
            for k in range(-1, thick + 1):
                col = WIND[2] if k == thick else WIND[1] if k == -1 else WHITE if k == thick // 2 else WIND[0]
                fine = on & (phase > (0 if 0 <= k < thick else 6))
                cols = np.nonzero(fine[0])[0]
                c[np.clip(y + k + wave[0, cols], 0, H - 1), cols] = (*col, 255)
        out[f"gust-{f + 1}"] = (c, (0, H))
        c = canvas(140, 150)
        m, core = np.zeros(c.shape[:2], bool), np.zeros(c.shape[:2], bool)
        for i, (y0, r) in enumerate(((112, 22), (92, 30), (128, 16))):  # each stream runs in and curls up over itself
            cx, cy = 52 + 14 * i, 150 - 96 + y0 - 26 - r + 6
            d, ang, dx, dy = grid(c, cx, cy)
            turn = (90 - ang) % 360  # 0 at the bottom, growing the way the curl goes: right, up, back over
            curl = r - turn / 360 * r * 0.75
            half = 4 * np.clip(1 - turn / (330 - 40 * f), 0, 1) ** 0.7
            m |= (turn < 330 - 40 * f) & (np.abs(d - curl) <= half)
            core |= (turn < 250) & (np.abs(d - curl) <= half * 0.35)
            run = (dx <= 0) & (np.abs(dy - r) <= 4 * np.clip((dx + cx) / 40, 0, 1))  # it grows out of the piece before it
            m |= run
            core |= run & (np.abs(dy - r) <= 1) & (dx + cx > 14)
        put(c, m, WIND[0])
        put(c, core, WHITE)
        put(c, edge(np.pad(m, ((0, 0), (1, 0)), mode="edge"))[:, 1:], WIND[2])
        ys, xs = np.nonzero(c[..., 3])
        out[f"gust-curl-{f + 1}"] = (c[:, :xs.max() + 1], (0, 150))
    return out


def halos():
    """The gale: a thin gold halo over her everyday head, two frames that shimmer. Anchor: its middle."""
    out = {}
    for f in range(2):
        c = canvas(76, 30)
        _, _, dx, dy = grid(c, 38, 15)
        rel = np.hypot(dx / 30, dy / 8)
        ring = (rel <= 1) & (np.hypot(dx / 27, dy / 5.4) > 1)
        put(c, ring, LIGHT[1])
        put(c, ring & (dy > 0) & ((dx.astype(int) + 14 * f) % 28 < 12), LIGHT[0])
        put(c, ring & (dy < 0), LIGHT[2])  # its far side
        for x, y in (((-30, 0), (18, -7)) if f == 0 else ((30, 0), (-16, 7))):
            for k in range(-2, 3):
                c[15 + y, 38 + x + k] = c[15 + y + k, 38 + x] = (*WHITE, 255)
        out[f"halo-{f + 1}"] = trim(c, (38, 15))
    return out


# --- the sword ------------------------------------------------------------------------------------------------------------

def slash(c, cx, cy, r, a0, a1, thick, lead_first=False, cut=None):
    """A slash arc: white, a pale inner edge, a blue outline. cut: a mask of gaps (the arc breaking up)."""
    d, ang, _, _ = grid(c, cx, cy)
    m = band(d, ang, r, a0, a1, thick, lead_first)
    if cut is not None:
        m &= ~cut
    m = ndi.binary_opening(m)
    put(c, m, WHITE)
    put(c, m & (d < r - thick * 0.4), WIND[0])
    put(c, m & (d < r - thick * 0.7), WIND[1])
    put(c, edge(m), WIND[2])


def arcs():
    """Slash arcs from high to low in front of her, three frames each (the swing, thinning, breaking up): short for the cuts
    and long for OVERSHADOW's wide cut; and arc-rise, the short one from low to high. Anchor: the swing's centre, her
    shoulder."""
    out = {}
    for name, r, thick in (("arc-short", 118, 24), ("arc-long", 156, 32)):
        for f, (a0, k) in enumerate(((-72, 1.0), (-30, 0.66), (0, 0.42)), 1):
            c = canvas(2 * r + 8, 2 * r + 8)
            cx = cy = r + 4
            cut = gaps(*c.shape[:2], 60, 2, 5, 20 + f) if f == 3 else None
            slash(c, cx, cy, r, a0, 62, thick * k, cut=cut)
            out[f"{name}-{f}"] = trim(c, (cx, cy))
            if name == "arc-short":
                out[f"arc-rise-{f}"] = trim(c[::-1], (cx, cy))
    return out


def gone():
    """GONE's trail across the screen, along her path: a piece 32 px wide that tiles (anchor: its left end, on the line of
    the blade), its tail where she started (anchor: its right end) and three frames of the tiled piece fading: whole, thin,
    broken."""
    out = {}
    H, W = 64, 32
    yy, xx = np.mgrid[0:H, 0:W]
    dy = yy - H // 2
    for f, half in enumerate((24, 15, 9), 1):
        c = canvas(W, H)
        m = np.abs(dy) <= half
        lines = (np.abs(dy) > half * 0.45) & (dy % 4 == 0)
        put(c, m, WIND[1])
        put(c, m & (np.abs(dy) <= half * 0.7), WIND[0])
        put(c, m & (np.abs(dy) <= half * 0.4), WHITE)
        put(c, np.abs(np.abs(dy) - half) == 0, WIND[2])
        c[lines & m & (np.abs(dy) != half)] = 0
        if f == 3:
            c[(xx + 11 * (dy // 3)) % W < 12] = 0
        out[f"trail-{f}"] = (c, (0, H // 2))
    c = canvas(120, H)
    yy, xx = np.mgrid[0:H, 0:120]
    dy, half = yy - H // 2, 24 * ((xx + 1) / 120) ** 0.7
    m = np.abs(dy) <= half
    put(c, m, WIND[1])
    put(c, m & (np.abs(dy) <= half * 0.7), WIND[0])
    put(c, m & (np.abs(dy) <= half * 0.4), WHITE)
    border = edge(np.pad(m, ((0, 0), (0, 1)), mode="edge"))[:, :-1]
    put(c, border, WIND[2])
    c[(np.abs(dy) > 24 * 0.45) & (dy % 4 == 0) & ~border] = 0
    out["trail-tail"] = trim(c, (120, H // 2))
    return out


# --- light ----------------------------------------------------------------------------------------------------------------

def shaft(half, soft, seed, broken=False, foot=True):
    """A shaft of light from above the screen to the floor: a white core, pale and gold sides, a checkerboard round it and a
    flat pool of light where it lands."""
    pool = int((half + soft) * 1.35) + 6
    c = canvas(2 * pool + 4, TALL + 14)
    cx, floor = pool + 2, TALL
    _, _, dx, dy = grid(c, cx, floor)
    side = np.abs(dx)
    up = dy <= 0
    if foot:
        rel = np.hypot(dx / pool, dy / 12)
        put(c, (rel <= 1) & checker(c), LIGHT[1])
        inner = np.hypot(dx / (half + soft * 0.5), dy / 8)
        layers(c, inner <= 1, inner, LIGHT, LIGHT[2])
    put(c, up & (side <= half + soft) & checker(c) & (np.mgrid[0:c.shape[0], 0:c.shape[1]][0] % 2 == 0), LIGHT[0])
    m = up & (side <= half)
    if broken:
        rng = np.random.default_rng(seed)
        line = np.floor(dx).astype(int) + c.shape[1]
        start, length = rng.uniform(-TALL, 0, 3 * c.shape[1]), rng.uniform(60, 220, 3 * c.shape[1])
        m &= (dy > start[line // 3]) & (dy < (start + length)[line // 3])
    put(c, m, LIGHT[1])
    put(c, m & (side <= half * 0.8), LIGHT[0])
    put(c, m & (side <= half * 0.55), WHITE)
    if not broken:
        put(c, up & (side <= half) & (side > half - 1), LIGHT[2])
        rng = np.random.default_rng(seed)
        for _ in range(int(half / 3)):  # rays inside it
            x, y0, n = rng.uniform(-half * 0.9, half * 0.9), rng.uniform(-TALL, -80), rng.uniform(60, 200)
            put(c, (np.abs(dx - x) < 0.6) & (dy > y0) & (dy < y0 + n) & up, LIGHT[1] if abs(x) < half * 0.55 else WHITE)
    return trim(c, (cx, floor))


def shafts():
    """ADVENT's shaft of light, which falls 0.4 s ahead of her at the edge she returns from: thin, full (two frames that
    flicker) and broken up. SANCTUS's three pillars, one for each chord, each wider than the last: thin, full and broken up
    (pillar-<chord>-<frame>). Anchor: the floor in its middle."""
    out = {"shaft-1": shaft(5, 4, 1), "shaft-2": shaft(20, 14, 2), "shaft-3": shaft(18, 17, 3),
           "shaft-4": shaft(17, 0, 4, broken=True)}
    for n, half in enumerate((30, 40, 56), 1):
        out[f"pillar-{n}-1"] = shaft(half * 0.4, 10, 10 * n)
        out[f"pillar-{n}-2"] = shaft(half, 16, 10 * n + 1)
        out[f"pillar-{n}-3"] = shaft(half * 0.9, 0, 10 * n + 2, broken=True, foot=False)
    return out


def cyflash():
    """CYFLASH's ring of light: it bursts from her (three frames, to 70 px each way: her reach upwind), then the wind carries
    it, a tall ring seen half from the side, three frames that loop. Anchor: the middle, her chest's height."""
    out = {}
    for f, (r, w) in enumerate(((26, 26), (50, 18), (70, 14)), 1):
        c = canvas(2 * r + 30, 2 * r + 30)
        cx = cy = r + 15
        d, ang, _, _ = grid(c, cx, cy)
        jag = r + 5 * np.abs(np.cos(np.radians(ang) * 6)) ** 4
        m = (d <= jag) & (d >= r - w)
        put(c, m, LIGHT[1])
        put(c, m & (d <= jag - w * 0.25), LIGHT[0])
        put(c, m & (d <= jag - w * 0.45), WHITE)
        put(c, edge(m), LIGHT[2])
        out[f"ring-{f}"] = trim(c, (cx, cy))
    for f in range(3):
        c = canvas(150, 240)
        cx, cy = 90, 120
        _, _, dx, dy = grid(c, cx, cy)
        rx, ry = 44, 104
        rel, ang = np.hypot(dx / rx, dy / ry), np.degrees(np.arctan2(dy / ry, dx / rx))
        front = np.clip(np.cos(np.radians(ang)) * 0.5 + 0.5, 0, 1)  # its downwind side is the thick one
        inn = 1 - (0.12 + (0.24, 0.3, 0.2)[f] * front)
        m = (rel <= 1) & (rel >= inn)
        t = (1 - rel) / (1 - inn)
        put(c, m, LIGHT[1])
        put(c, m & (t > 0.28), LIGHT[0])
        put(c, m & (t > 0.5), WHITE)
        put(c, edge(m), LIGHT[2])
        rng = np.random.default_rng(50 + f)
        for _ in range(9):  # light torn off behind it
            y, x, n = rng.uniform(-90, 90), rng.uniform(-84, -46), rng.uniform(10, 26)
            put(c, (np.abs(dy - y) < 1.1) & (dx > x) & (dx < x + n) & ~m, LIGHT[1])
        out[f"ring-fly-{f + 1}"] = trim(c, (cx, cy))
    return out


def circles():
    """AKASHIC BUSTER's circle, cut in the air in front of her and seen half from the side: drawn a third, two thirds, whole
    (seal-1 to -3), then two frames that turn (seal-4, -5) until the bird has left it. Anchor: its middle."""
    out = {}
    rx, ry = 46, 78
    for f in range(5):
        c = canvas(2 * rx + 24, 2 * ry + 24)
        cx, cy = rx + 12, ry + 12
        _, _, dx, dy = grid(c, cx, cy)
        u, v = dx / rx, dy / ry
        rel, ang = np.hypot(u, v), (np.degrees(np.arctan2(v, u)) + 90) % 360  # from the top, the way the sword goes round
        drawn = ang <= (120, 240, 360, 360, 360)[f]
        rim = (rel <= 1) & (rel >= 0.86) & drawn
        whole = rim.copy()
        gold = np.zeros_like(rim)
        if f >= 2:
            turn = np.radians((0, 0, 0, 20, 40)[f])
            uu, vv = u * np.cos(turn) + v * np.sin(turn), -u * np.sin(turn) + v * np.cos(turn)
            for s in (0, np.pi):  # two triangles: a six-point star, for her six wings
                sides = np.max([uu * np.cos(s + a) + vv * np.sin(s + a) for a in np.radians((90, 210, 330))], axis=0)
                gold |= np.abs(sides - 0.37) < 0.035
            gold &= rel < 0.8
            gold |= (np.abs(rel - 0.72) < 0.035) | (np.abs(rel - 0.3) < 0.04)
        put(c, gold, LIGHT[1])
        put(c, rim, LIGHT[1])
        put(c, rim & (np.abs(rel - 0.93) < 0.035), WHITE)
        put(c, edge(whole) & (rel > 0.93), LIGHT[2])
        if f < 2:  # the sword's tip at the end of the line
            a = np.radians((120, 240)[f] - 90)
            twinkle(c, cx + rx * 0.93 * np.cos(a), cy + ry * 0.93 * np.sin(a), 14)
        out[f"seal-{f + 1}"] = trim(c, (cx, cy))
    return out


UP, DOWN = 150, 300  # px: how far FEAR NOT reaches on the floor, upwind and downwind


def floor_ring(c, cx, cy, k):
    """Each pixel's distance from her on the floor (1 = as far as FEAR NOT reaches that way, times k). She stands off the
    middle of the ring, toward its upwind side."""
    _, _, dx, dy = grid(c, cx + k * (DOWN - UP) / 2, cy)
    return dx / (k * (UP + DOWN) / 2), dy / (k * 26)


def glories():
    """FEAR NOT: a ring of light on the floor closes on her over 0.6 s, four frames from its full reach (150 px upwind, 300
    downwind: glory-1) to her feet (glory-4), then the burst, three frames: it stands up at her, runs out over the same
    floor (what it reaches), breaks up. Anchor: the floor under her."""
    out = {}
    for f, k in enumerate((1.0, 0.72, 0.44, 0.2), 1):
        c = canvas(UP + DOWN + 20, 80)
        cx, cy = UP + 10, 40
        x, y = floor_ring(c, cx, cy, k)
        rel, w = np.hypot(x, y), 0.17 + 0.06 * f
        m = (rel <= 1) & (np.hypot(x / (1 - w * 0.22), y / (1 - w * 1.25)) >= 1)
        t = np.clip((rel - (1 - w * 0.7)) / (w * 0.7), 0, 1)
        put(c, m, LIGHT[1])
        put(c, m & (t < 0.75), LIGHT[0])
        put(c, m & (t < 0.5), WHITE)
        put(c, edge(m), LIGHT[2])
        out[f"glory-{f}"] = trim(c, (cx, cy))
    for f, (k, tall) in enumerate(((0.34, 150), (1.0, 84), (1.0, 110)), 1):
        c = canvas(UP + DOWN + 20, 230)
        cx, cy = UP + 10, 190
        x, y = floor_ring(c, cx, cy, k)
        _, _, dx, dy = grid(c, cx, cy)
        mid, wide = k * (DOWN - UP) / 2, k * (UP + DOWN) / 2
        s = np.clip((dx - mid) / wide, -1, 1)
        rim = np.sqrt(1 - s ** 2)  # the ring's near and far edge at this column
        ray = np.abs(np.cos(np.arccos(s) * (4 if f == 1 else 12))) ** (4 if f == 1 else 2.5)
        high = tall * (0.22 + 0.78 * ray) * (0.1 + 0.9 * rim) * (np.abs(s) < 1)
        base = 26 * k * rim
        m = (dy <= base) & (dy >= -high)
        t = np.where(dy > 0, dy / np.maximum(base, 1), -dy / np.maximum(high, 1))
        if f == 3:  # only the rays' ends are left, let go of the floor, over a thin ring
            m &= (t > 0.45) & (dy < 0) & (ray > 0.3)
            t = np.abs(t - 0.72) / 0.28
            low = (np.hypot(x, y) <= 1) & (np.hypot(x / 0.985, y / 0.86) >= 1) & (np.floor(dx / 14) % 3 > 0)
            m |= low
            t[low] = 0.6
        put(c, m, LIGHT[1])
        put(c, m & (t < 0.78), LIGHT[0])
        put(c, m & (t < 0.5), WHITE)
        put(c, edge(m), LIGHT[2])
        out[f"glory-burst-{f}"] = trim(c, (cx, cy))
    return out


def novas():
    """COSMO NOVA: the lights that gather (light-1 to -3, a star that twinkles, four of them in the game), then the ball,
    growing over her hands (ball-1 80 px wide, ball-2 150) and rolling (ball-3 to -6, 220 px wide, a loop). It rolls to the
    right: its bands turn 45 degrees a frame. Anchor: its middle."""
    out = {}
    for f, size in enumerate((24, 34, 18), 1):
        c = canvas(80, 80)
        twinkle(c, 40, 40, size, line=LIGHT[2])
        d = grid(c, 40, 40)[0]
        core = d <= size * 0.3
        put(c, core, WHITE)
        out[f"light-{f}"] = trim(c, (40, 40))
    for n, (R, turn) in enumerate(((40, 0), (75, 30), (110, 0), (110, 45), (110, 90), (110, 135)), 1):
        c = canvas(2 * R + 12, 2 * R + 12)
        cx = cy = R + 6
        d, ang, _, _ = grid(c, cx, cy)
        a = np.radians(ang - turn)
        lick = ((a / (2 * np.pi) * 10 + 1.2 * d / R) % 1)  # ten flames of light lean back round its rim as it rolls
        rim = R * (0.87 + 0.13 * (1 - lick) ** 1.4)
        rel = d / rim
        m = rel <= 1
        put(c, m, LIGHT[1])
        put(c, m & (d <= R * (0.72 + 0.12 * (1 - lick))), LIGHT[0])
        put(c, d <= R * (0.58 + 0.1 * (1 - lick)), WHITE)
        for k in range(4):  # the four lights that gathered, wound into it
            along = (k * np.pi / 2 - a - 1.5 * d / R) % (2 * np.pi)  # 0 at a light's head, growing back along its tail
            arm = (along < 1.1) & (np.abs(d - R * (0.46 - 0.1 * along)) <= R * 0.055 * (1 - along / 1.1))
            put(c, arm, LIGHT[1] if k % 2 else WIND[1])
        put(c, edge(m), LIGHT[2])
        out[f"ball-{n}"] = trim(c, (cx, cy))
    return out


def main(out=ROOT / "fx"):
    every = {}
    for make in (feathers, changes, streaks, clouds, gusts, halos, arcs, gone, shafts, cyflash, circles, glories, novas):
        every.update(make())
    colours = json.loads((ROOT / "game/ui/palettes.json").read_text())["colors"]
    fixed = {k for k, schemes in colours.items() if len(set(schemes)) == 1}  # the rest change with her colour scheme
    used = {"%02x%02x%02x" % tuple(px) for c, _ in every.values() for px in np.unique(c[c[..., 3] > 0][:, :3], axis=0)}
    if used - fixed:
        sys.exit(f"colours that are not fixed ones of game/ui/palettes.json: {used - fixed}")
    save(every, Path(out))
    print(f"{len(every)} effect sprites, {len(used)} colours -> {out}")


if __name__ == "__main__":
    main(*sys.argv[1:2])
