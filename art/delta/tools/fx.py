"""DELTA's effects (step 5), drawn in code as their own sprites, in the cast's effect style: flat colours, hard pixel edges,
1 px coloured outlines, no glow or gradient (a soft band is a checkerboard of one flat colour).

usage: python3 -I tools/fx.py [OUT_DIR]   (default fx/)
Writes OUT_DIR/<effect>-<frame>.png and OUT_DIR/anchors.json (the point the game places; README, step 5). Every colour is
a multiple of 8. The same code makes the same pixels every time (fixed seeds), so a build needs no input file.
Angles are in degrees on the screen: 0 toward the opponent (right), 90 straight down, -90 straight up.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent


def hx(s):
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


WHITE = hx("f8f8f8")
GREEN = hx("c8f8d8"), hx("58e888"), hx("28b860"), hx("087840")  # pale, light, mid, outline: his effects' green
BLADE = hx("f0e8e8"), hx("c0b8c0"), hx("686070")  # the lance's cosplay white (the ticket's colour table)
RED = hx("c82030")  # the lance's rings


def canvas(w, h):
    return np.zeros((h, w, 4), np.uint8)


def put(c, mask, col):
    c[mask] = (*col, 255)


def edge(mask):
    """The pixels of mask that touch a pixel outside it (4-neighbour): where its 1 px outline goes."""
    return mask & ~ndi.binary_erosion(mask, border_value=0)


def grid(c, cx, cy):
    """Each pixel's distance and screen angle (degrees) from (cx, cy), and its offsets."""
    h, w = c.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w] + 0.5
    dx, dy = xx - cx, yy - cy
    return np.hypot(dx, dy), np.degrees(np.arctan2(dy, dx)), dx, dy


def checker(c, k=0):
    h, w = c.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    return (xx + yy + k) % 2 == 0


def trim(c, anchor):
    """Crop to the drawn pixels; returns the sprite and its anchor moved with it."""
    ys, xs = np.nonzero(c[..., 3])
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return c[y0:y1, x0:x1], (anchor[0] - x0, anchor[1] - y0)


def band(d, ang, r, a0, a1, thick, lead_first=False):
    """A crescent on radius r between angles a0 and a1: thick px at its leading end (a1, or a0 if lead_first), tapering to
    a point at the other end and rounded off at the lead."""
    t = (ang - a0) / (a1 - a0)
    if lead_first:
        t = 1 - t
    inside = (t >= 0) & (t <= 1)
    th = thick * np.clip(np.where(t < 0.85, t / 0.85, 1 - (t - 0.85) / 0.15 * 0.6), 0, 1)
    return inside & (d <= r) & (d >= r - th)


def slash(c, cx, cy, r, a0, a1, thick, lead_first=False, cut=None):
    """A slash arc: white, a pale inner edge, a green outline. cut: a mask of gaps (the arc breaking up)."""
    d, ang, _, _ = grid(c, cx, cy)
    m = band(d, ang, r, a0, a1, thick, lead_first)
    if cut is not None:
        m &= ~cut
    m = ndi.binary_opening(m) | (m & ndi.binary_erosion(m))  # no stray single pixels
    put(c, m, WHITE)
    put(c, m & (d < r - thick * 0.45), GREEN[0])
    put(c, edge(m), GREEN[2])
    return m


def gaps(h, w, n, rmin, rmax, seed):
    """Round gaps for an effect breaking up: n random circles."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w] + 0.5
    m = np.zeros((h, w), bool)
    for _ in range(n):
        x, y = rng.uniform(0, w), rng.uniform(0, h)
        m |= np.hypot(xx - x, yy - y) <= rng.uniform(rmin, rmax)
    return m


# --- slash arcs -----------------------------------------------------------------------------------------------------------

def arcs():
    """A long arc for the whole lance (radius 150, the tip's reach), a short one for a half (80), and SPLIT's crossed
    pair: three frames each (the swing, thinning, breaking up). The arc sweeps the front from high to low; its anchor is
    the swing's centre (his hands or shoulder)."""
    out = {}
    for name, r, thick in (("arc-long", 150, 26), ("arc-short", 80, 16)):
        for f, (a0, k) in enumerate(((-75, 1.0), (-35, 0.7), (5, 0.5)), 1):
            c = canvas(2 * r + 8, 2 * r + 8)
            cx = cy = r + 4
            cut = gaps(*c.shape[:2], 50, 2, 5, 70 + f) if f == 3 else None
            slash(c, cx, cy, r, a0, 75, thick * k, cut=cut)
            out[f"{name}-{f}"] = trim(c, (cx, cy))
    # SPLIT's cross cut: two short arcs that cross in front of him, one down and one up, both bowed toward the opponent
    for f, (span, k) in enumerate(((50, 1.0), (40, 0.7), (30, 0.5)), 1):
        c = canvas(200, 200)
        cx = cy = 100
        cut = gaps(200, 200, 40, 2, 4, 80 + f) if f == 3 else None
        o = 80 / 2 ** 0.5  # each arc's centre sits 80 px back from the crossing, so the arc passes through it
        slash(c, cx - o, cy + o, 80, -45 - span, -45 + span, 16 * k, cut=cut)  # upper left to lower right
        slash(c, cx - o, cy - o, 80, 45 - span, 45 + span, 16 * k, lead_first=True, cut=cut)  # lower left to upper right
        out[f"arc-cross-{f}"] = trim(c, (cx, cy))
    return out


# --- sparks ---------------------------------------------------------------------------------------------------------------

def star(c, x, y, size, points, turn, sharp=3):
    """A star of points: white middle, pale and light green points, green outline."""
    d, ang, _, _ = grid(c, x, y)
    a = np.radians(ang) + np.radians(turn)
    m = d <= size * (0.3 + 0.7 * np.abs(np.cos(points / 2 * a)) ** sharp)
    put(c, m, GREEN[1])
    put(c, m & (d <= size * 0.5), GREEN[0])
    put(c, m & (d <= max(1.5, size * 0.28)), WHITE)
    put(c, edge(m), GREEN[3])
    return m


def sparks():
    """JOIN's spark where the halves shut (eight points, three frames, shrinking and flying apart) and the catch's hard
    spark where a caught move stops on the lance (a long four-point cross, three frames). Anchor: the middle."""
    out = {}
    for f, (size, fly) in enumerate(((22, 0), (15, 6), (8, 14)), 1):
        c = canvas(80, 80)
        star(c, 40, 40, size, 8, 0 if f % 2 else 22.5)
        if fly:  # bits flying out
            for k in range(4):
                a = np.radians(45 + 90 * k)
                star(c, 40 + (size + fly) * np.cos(a), 40 + (size + fly) * np.sin(a), 4, 4, 45)
        out[f"spark-join-{f}"] = trim(c, (40, 40))
    for f, (size, turn) in enumerate(((40, 0), (30, 0), (16, 45)), 1):
        c = canvas(100, 100)
        m = star(c, 50, 50, size, 4, turn, sharp=12)
        m |= star(c, 50, 50, size * 0.45, 4, turn + 45, sharp=6)
        put(c, edge(m), GREEN[3])
        out[f"spark-catch-{f}"] = trim(c, (50, 50))
    return out


def cutmarks():
    """The thin green slash drawn over a shot as it is cut: two frames, then gone. Anchor: its middle."""
    out = {}
    for f, (half, w) in enumerate(((40, 2.2), (30, 1.2)), 1):
        c = canvas(100, 70)
        _, _, dx, dy = grid(c, 50, 35)
        u = np.array([np.cos(np.radians(-30)), np.sin(np.radians(-30))])
        along = dx * u[0] + dy * u[1]
        across = -dx * u[1] + dy * u[0]
        taper = 1 - np.abs(along) / half
        m = (np.abs(along) <= half) & (np.abs(across) <= w * taper + 0.5)
        put(c, m, GREEN[1])
        put(c, m & (np.abs(across) <= 0.6) & (taper > 0.2), WHITE)
        put(c, edge(m) & ~(np.abs(across) <= 0.6), GREEN[3])
        out[f"cutmark-{f}"] = trim(c, (50, 35))
    return out


# --- LANCE WALL -----------------------------------------------------------------------------------------------------------

def discs():
    """The lance spinning in front of him as a disc, four frames that loop: the blades' trails round the rim, the red
    rings' trails inside them and a sparse screen across the disc, turned 45 degrees a frame. The lance itself is in his
    drawings. Anchor: the middle of the disc, his hand at the lance's middle."""
    out = {}
    R = 110
    for f in range(4):
        c = canvas(2 * R + 4, 2 * R + 4)
        cx = cy = R + 2
        d, ang, _, _ = grid(c, cx, cy)
        yy, xx = np.mgrid[0:c.shape[0], 0:c.shape[1]]
        put(c, (d >= R - 44) & (d <= R - 18) & checker(c) & (yy % 2 == 0), BLADE[1])  # a sparse screen: the disc's face
        for k in range(2):  # one trail behind each blade, opposite each other; it spins clockwise on the screen
            rel = (ang - (45 * f + 180 * k) + 360) % 360 - 360  # -360..0, 0 at the blade
            s = 1 + rel / 100  # 1 at the blade, 0 at the trail's end
            tip = (s >= 0) & (d <= R) & (d >= R - 3 - 13 * s)
            put(c, tip, BLADE[0])
            put(c, edge(tip), BLADE[2])
            put(c, (rel >= -60) & (d >= R - 34) & (d <= R - 34 + 6 * (1 + rel / 60)), RED)
        out[f"disc-{f + 1}"] = trim(c, (cx, cy))
    return out


# --- CRASH INTRUDE's lane -------------------------------------------------------------------------------------------------

def lanes():
    """The green dashed line with a soft band that marks his lane 0.5 s before each pass: a level piece 32 px long that
    tiles across the screen (anchor: its left end, on the line) and a slanted one for the dive, 70 degrees down toward the
    opponent, 380 px long (anchor: its lower end, where he lands)."""
    out = {}
    c = canvas(32, 25)
    yy = np.mgrid[0:25, 0:32][0]
    xx = np.mgrid[0:25, 0:32][1]
    soft = (np.abs(yy - 12) <= 10) & checker(c)
    put(c, soft, GREEN[2])
    dash = (np.abs(yy - 12) <= 2) & (xx < 18)
    put(c, dash, GREEN[1])
    put(c, dash & (yy == 12), WHITE)
    put(c, edge(dash) & (np.abs(yy - 12) == 2), GREEN[3])
    out["lane-level"] = (c, (0, 12))
    L, a = 380, np.radians(-110)  # from the lower end up and back, away from the opponent
    c = canvas(200, 400)
    x0, y0 = 160, 392
    _, _, dx, dy = grid(c, x0, y0)
    along = dx * np.cos(a) + dy * np.sin(a)
    across = -dx * np.sin(a) + dy * np.cos(a)
    inl = (along >= 0) & (along <= L)
    put(c, inl & (np.abs(across) <= 10) & checker(c), GREEN[2])
    dash = inl & (np.abs(across) <= 2.2) & ((along % 32) < 18)
    put(c, dash, GREEN[1])
    put(c, dash & (np.abs(across) <= 0.6), WHITE)
    out["lane-dive"] = trim(c, (x0, y0))
    return out


# --- beams and rays -------------------------------------------------------------------------------------------------------

def beam_rows(c, x, cy, half, f):
    """Paints a beam's layers across the columns of the mask x (the beam's own x of each pixel, for the waves): white core,
    pale, light and mid green, green outline. The edges ripple with a 32 px period, so the middle piece tiles."""
    h, w = c.shape[:2]
    yy = np.mgrid[0:h, 0:w][0] + 0.5
    wave = 2 * np.sin(2 * np.pi * (x / 32 + f / 2))
    dy = np.abs(yy - cy)
    m = dy <= half + wave
    for k, col in ((1.0, GREEN[2]), (0.8, GREEN[1]), (0.55, GREEN[0]), (0.3 + 0.08 * f, WHITE)):
        put(c, m & (dy <= (half + wave) * k), col)
    return m


def beams():
    """VOLTEKKA's beam as long as the screen, in three pieces that join: the start (a flare where it leaves his shoulder
    plates; anchor: the flare's middle), the middle 32 px that tiles (anchor: its left end, on the beam's centre line)
    and the end (anchor: its left end, the same). Two frames each that flicker. The start is 64 px wide and the flare's
    middle 30 px from its left, so the first middle piece goes 34 px after the start's anchor."""
    out = {}
    H, cy, half = 72, 36, 22
    for f in range(2):
        c = canvas(64, H)
        x = np.mgrid[0:H, 0:64][1] + 0.5
        d, _, _, _ = grid(c, 30, cy)
        m = beam_rows(c, x, cy, half, f) & (x >= 30)
        flare = d <= 30 + 3 * f
        for r, col in ((1.0, GREEN[1]), (0.62, GREEN[0]), (0.4, WHITE)):
            put(c, flare & (d <= (30 + 3 * f) * r), col)
        c[~(m | flare)] = 0
        put(c, edge(m | flare) & ~(edge(m) & (x >= 63)), GREEN[3])
        out[f"beam-start-{f + 1}"] = (c, (30, cy))
        c = canvas(32, H)
        x = np.mgrid[0:H, 0:32][1] + 0.5
        m = beam_rows(c, x, cy, half, f)
        rows = edge(np.pad(m, ((0, 0), (1, 1)), mode="wrap"))[:, 1:-1]  # its outline as if it went on both sides
        put(c, rows, GREEN[3])
        out[f"beam-mid-{f + 1}"] = (c, (0, cy))
        c = canvas(56, H)
        yy, xx = np.mgrid[0:H, 0:56] + 0.5
        wave = 2 * np.sin(2 * np.pi * (xx / 32 + f / 2))
        hh = (half + wave) * np.sqrt(np.clip(1 - xx / 44, 0, 1))  # the beam narrows to a point 44 px on
        dy = np.abs(yy - cy)
        m = dy <= hh
        for k, col in ((1.0, GREEN[2]), (0.8, GREEN[1]), (0.55, GREEN[0]), (0.3 + 0.08 * f, WHITE)):
            put(c, m & (dy <= hh * k), col)
        rng = np.random.default_rng(40 + f)
        bits = np.zeros_like(m)
        for _ in range(4):  # a few blobs flying off the end
            bits |= grid(c, rng.uniform(40, 53), cy + rng.uniform(-10, 10))[0] <= rng.uniform(1.5, 3)
        put(c, bits & ~m, GREEN[1])
        whole = m | bits
        put(c, edge(np.pad(whole, ((0, 0), (1, 0)), mode="edge"))[:, 1:], GREEN[3])
        out[f"beam-end-{f + 1}"] = (c, (0, cy))
    return out


def rays():
    """BLASTER VOLTEKKA's beams in every direction from his body: one every 30 degrees but straight down, so the floor right
    under him is safe. Two frames that flicker. Anchor: his middle (the rays start 44 px out, round his body)."""
    out = {}
    R = 380
    for f in range(2):
        c = canvas(2 * R + 8, 2 * R + 8)
        cx = cy = R + 4
        d, ang, dx, dy = grid(c, cx, cy)
        whole = np.zeros(c.shape[:2], bool)
        for k in range(12):
            a = 30 * k
            if a == 90:
                continue
            u = np.radians(a)
            along = dx * np.cos(u) + dy * np.sin(u)
            across = np.abs(-dx * np.sin(u) + dy * np.cos(u))
            wid = 11 + 2 * f + 1.5 * np.sin(along / 9 + f * 3)
            m = (along >= 44) & (along <= R) & (across <= wid)
            for k2, col in ((1.0, GREEN[2]), (0.75, GREEN[1]), (0.5, GREEN[0]), (0.25, WHITE)):
                put(c, m & (across <= wid * k2), col)
            whole |= m
        put(c, edge(whole), GREEN[3])
        out[f"rays-{f + 1}"] = trim(c, (cx, cy))
    return out


# --- the crack ------------------------------------------------------------------------------------------------------------

def crack():
    """The ring that closes on him over 0.8 s (four frames, 150 to 50 px), then the burst that reaches about 220 px each
    way (three frames: the flash, the ring at full reach, breaking up). Anchor: the middle, his body."""
    out = {}
    for f, r in enumerate((150, 115, 80, 50), 1):
        c = canvas(2 * r + 8, 2 * r + 8)
        cx = cy = r + 4
        d = grid(c, cx, cy)[0]
        m = (d <= r) & (d >= r - 14)
        put(c, m, GREEN[1])
        put(c, m & (d >= r - 11) & (d <= r - 3), GREEN[0])
        put(c, m & (d >= r - 9) & (d <= r - 5), WHITE)
        put(c, edge(m), GREEN[3])
        out[f"ring-{f}"] = trim(c, (cx, cy))
    R = 224
    for f in range(3):
        c = canvas(2 * R + 8, 2 * R + 8)
        cx = cy = R + 4
        d, ang, _, _ = grid(c, cx, cy)
        jag = 0.9 + 0.1 * np.cos(np.radians(ang) * 14 + f)
        if f == 0:
            r = 110
            m = d <= r * jag
            for k, col in ((1.0, GREEN[2]), (0.75, GREEN[1]), (0.5, GREEN[0]), (0.25, WHITE)):
                put(c, m & (d <= r * k * jag), col)
        else:
            r = 220 * jag
            w = 34 if f == 1 else 20
            m = (d <= r) & (d >= r - w)
            if f == 2:
                m &= ~gaps(*c.shape[:2], 260, 6, 14, 60)
            put(c, m, GREEN[1])
            put(c, m & (d >= r - w * 0.55), GREEN[0])
            put(c, m & (d >= r - w * 0.3), WHITE)
        put(c, edge(m), GREEN[3])
        out[f"burst-{f + 1}"] = trim(c, (cx, cy))
    return out


# --- BLASTER aura, daze stars, PAYBACK trail ------------------------------------------------------------------------------

def auras():
    """BLASTER's green aura, drawn behind him: a band of green flame round a fighter his size (214 px to the top of the
    helmet), open in the middle, its tongues licking upward. Four frames that loop. Anchor: bottom middle, his feet."""
    out = {}
    W, H, tall = 260, 320, 214
    cx, foot = W / 2, H - 4
    for k in range(4):
        c = canvas(W, H)
        yy, xx = np.mgrid[0:H, 0:W] + 0.5
        u = (foot - yy) / tall
        m = ((xx - cx) / 94) ** 2 + ((u - 0.52) / 0.62) ** 2 <= 1
        rng = np.random.default_rng(91)
        for i in range(18):
            a = np.pi * (0.06 + 0.88 * i / 17) + rng.uniform(-0.05, 0.05)
            age = (k / 4 + rng.uniform(0, 1)) % 1
            tl = rng.uniform(24, 48) * (0.55 + 0.45 * np.sin(np.pi * age))
            bx, by = cx + 92 * np.cos(a), foot - tall * (0.52 + 0.6 * np.sin(a)) + 12
            tx, ty = bx + 0.35 * tl * np.cos(a), by - tl * (0.6 + 0.4 * np.sin(a)) - 10 * age
            wid = rng.uniform(7, 11) * (1 - 0.4 * age)
            t = np.clip(((xx - bx) * (tx - bx) + (yy - by) * (ty - by)) / ((tx - bx) ** 2 + (ty - by) ** 2), 0, 1)
            m |= np.hypot(xx - bx - t * (tx - bx), yy - by - t * (ty - by)) <= wid * (1 - t)
        m &= u > 0.03
        hole = ndi.binary_erosion(m | ((u <= 0.03) & (np.abs(xx - cx) <= 88)), iterations=11,
                                   border_value=1)  # open at his feet
        ring = m & ~hole
        put(c, ring, GREEN[2])
        put(c, ring & ndi.binary_dilation(hole, iterations=3), GREEN[1])
        put(c, edge(ring), GREEN[3])
        out[f"aura-{k + 1}"] = trim(c, (int(cx), int(foot)))
    return out


def dazes():
    """Green stars circling over a dazed fighter's head: three on a flat ring, four frames that loop, the near ones
    bigger. Anchor: the middle of the ring."""
    out = {}
    for k in range(4):
        c = canvas(128, 64)
        for i in range(3):
            a = 2 * np.pi * (k / 12 + i / 3)
            x, y = 64 + 44 * np.cos(a), 32 + 12 * np.sin(a)
            star(c, x, y, 11 + 3 * np.sin(a), 5, np.degrees(a) * 0.5 + 90, sharp=2)
        out[f"daze-{k + 1}"] = trim(c, (64, 32))
    return out


def trails():
    """PAYBACK's white and green streak behind him as he crosses the screen: a wedge of speed lines 240 px long, three
    frames. Anchor: its right end, on its centre line (his back)."""
    out = {}
    for f, (L, h) in enumerate(((240, 34), (220, 30), (250, 36)), 1):
        c = canvas(L + 4, 2 * h + 6)
        x0, cy = L, h + 3
        _, _, dx, dy = grid(c, x0, cy)
        back = -dx  # px behind his back
        half = h * np.clip(1 - back / L, 0, 1) ** 0.8
        m = (back >= 0) & (back <= L) & (np.abs(dy) <= half)
        yy = np.mgrid[0:c.shape[0], 0:c.shape[1]][0]
        rng = np.random.default_rng(60 + f)
        slit = np.zeros(c.shape[:2], bool)
        for row in range(c.shape[0]):  # speed lines: each row stops at its own distance
            if (row + f) % 4 == 0:
                slit[row] = back[row] > rng.uniform(30, 120)
        m &= ~slit
        put(c, m, GREEN[2])
        put(c, m & (np.abs(dy) <= half * 0.65), GREEN[0])
        put(c, m & (np.abs(dy) <= half * 0.3) & (yy % 2 == 0), WHITE)
        put(c, edge(m) & ~ndi.binary_dilation(slit), GREEN[3])  # outlined round the wedge, not along its speed lines
        out[f"trail-{f}"] = trim(c, (x0, cy))
    return out


# --- lance streaks and the dive -----------------------------------------------------------------------------------------

def streaks():
    """The rush of air a thrust leaves round the lance: a long leaf, widest near the blade, with a bowed shock at its tip;
    three frames (full, thinning, broken into speed lines). It lies level, tip to the right, and plays behind him, so the
    lance shows on it. Anchor: the lance's tip."""
    out = {}
    L = 230
    for f, (h, reach, shock) in enumerate(((20, 1.0, 34), (13, 0.85, 44), (8, 0.7, 0)), 1):
        c = canvas(L + 60, 120)
        x0, cy = L, 60
        d, ang, dx, dy = grid(c, x0, cy)
        t = -dx / (L * reach)  # 0 at the tip, 1 at the tail
        half = h * np.clip(np.where(t < 0.2, t / 0.2, 1 - (t - 0.2) / 0.8), 0, 1) ** 0.8
        m = (t >= 0) & (t <= 1) & (np.abs(dy) <= half)
        rows = np.mgrid[0:c.shape[0], 0:c.shape[1]][0]
        slit = (rows + f) % (5 if f < 3 else 3) == 0
        m &= ~(slit & (t > (0.35 if f < 3 else 0.05)))
        put(c, m, GREEN[1])
        put(c, m & (np.abs(dy) <= half * 0.7), GREEN[0])
        put(c, m & (np.abs(dy) <= half * 0.35), WHITE)
        put(c, edge(m) & (np.abs(dy) >= half - 1.5), GREEN[2])
        if shock:  # a crescent bowed ahead of the tip, thick in its middle
            back = shock * 0.55  # its circle's centre sits behind the tip
            d, ang, _, _ = grid(c, x0 - back, cy)
            r = back + 14 * f
            thick = (10 - 3 * f) * np.clip(1 - np.abs(ang) / 58, 0, 1) ** 0.5
            w = (np.abs(ang) <= 58) & (d <= r) & (d >= r - thick)
            put(c, w, WHITE)
            put(c, edge(w), GREEN[2])
        out[f"streak-{f}"] = trim(c, (x0, cy))
    return out


def dives():
    """CRASH INTRUDE's dive: the wedge of speed lines above him on his lane, 70 degrees down (two frames, anchor: its lower
    end, his middle), and the shock where he lands, a fan of points on the floor (three frames, anchor: the floor under
    him)."""
    out = {}
    a = np.radians(-110)  # up and back along the lane
    for f, (L, h) in enumerate(((250, 34), (210, 26)), 1):
        c = canvas(220, 320)
        x0, y0 = 150, 280
        _, _, dx, dy = grid(c, x0, y0)
        along, off = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
        half = h * np.clip(1 - along / L, 0, 1) ** 0.8
        m = (along >= 0) & (along <= L) & (np.abs(off) <= half)
        rng = np.random.default_rng(110 + f)
        line = np.floor(off).astype(int)
        start = rng.uniform(30, 110, 200)
        slit = ((line + f) % 5 == 0) & (along > start[line % 200])
        m &= ~slit
        put(c, m, GREEN[2])
        put(c, m & (np.abs(off) <= half * 0.65), GREEN[0])
        put(c, m & (np.abs(off) <= half * 0.25), WHITE)
        put(c, edge(m) & ~ndi.binary_dilation(slit), GREEN[3])
        out[f"plunge-{f}"] = trim(c, (x0, y0))
    for f, (w, h) in enumerate(((95, 70), (135, 80), (165, 60)), 1):
        c = canvas(2 * w + 20, h + 24)
        cx, cy = w + 10, h + 12
        _, _, dx, dy = grid(c, cx, cy)
        rel, ang = np.hypot(dx / w, dy / h), np.arctan2(-dy / h, dx / w)
        m = (rel <= 0.36 + (0.64 - 0.2 * (np.round(ang / (np.pi / 10)) % 2)) * np.abs(np.cos(10 * ang)) ** 1.5) & (dy <= 0)
        inner = rel <= (0, 0.4, 0.58)[f - 1]  # it opens as it spreads
        m &= ~inner
        put(c, m, GREEN[2])
        put(c, m & (rel <= (0.75, 0.8, 0.86)[f - 1]), GREEN[1])
        put(c, m & (rel <= (0.55, 0.62, 0)[f - 1]), GREEN[0])
        put(c, m & (rel <= (0.36, 0, 0)[f - 1]), WHITE)
        put(c, edge(m), GREEN[3])
        out[f"impact-{f}"] = trim(c, (cx, cy))
    return out


# --- the armour's set flash ------------------------------------------------------------------------------------------------

def sets():
    """The armour, helmet and lance appear (and go) in a green crystal flash: a tall crystal outline round his whole body,
    from just above his helmet to just below his feet, closes on his chest crystal in three frames (set-1, 2, 3), with
    glints at its points and a last glint on the crystal; played backwards it opens and the armour goes. Anchor: his chest
    crystal, 114 px above his feet in the idles (CHEST in tools/clips.py)."""
    out = {}
    for f, (hw, up, down, g) in enumerate(((78, 123, 123, 10), (56, 87, 87, 8), (32, 49, 49, 6)), 1):
        c = canvas(2 * hw + 30, up + down + 30)
        cx, cy = hw + 15, up + 15
        _, _, dx, dy = grid(c, cx, cy)
        reach = np.where(dy < 0, up, down)
        m = (np.abs(dx) / hw + np.abs(dy) / reach <= 1) & (np.abs(dx) / (hw - 6) + np.abs(dy) / (reach - 9) > 1)
        put(c, m, GREEN[1])
        put(c, m & (np.abs(dx) / (hw - 3) + np.abs(dy) / (reach - 4.5) > 1), GREEN[0])
        put(c, edge(m), GREEN[3])
        for x, y in ((0, -up), (hw, 0), (0, down), (-hw, 0)):
            star(c, cx + x, cy + y, g, 4, 0, sharp=8)
        if f == 3:
            star(c, cx, cy, 12, 4, 45, sharp=8)
        out[f"set-{f}"] = trim(c, (cx, cy))
    return out


def main(out=ROOT / "fx"):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    every = {}
    for make in (arcs, sparks, cutmarks, discs, lanes, beams, rays, crack, auras, dazes, trails, streaks, dives, sets):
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
