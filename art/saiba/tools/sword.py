"""Find SAIBA's sword on a full-size drawing and set its blade to one length.

The model draws the blade up to about a fifth too long or too short. The blade is straight with one cross-section along most
of its length, so a slice of that part is cut out or repeated and the tip moves along the blade's own line. The guard, the
tip's shape, the width and the drawn lines keep their size.
"""
import cv2
import numpy as np
from scipy import ndimage as ndi

BLADE = 84  # game px from the teal star in the guard to the tip, as on the key drawing
OUTLINE = (48, 24, 12)  # as the model draws it
CUT = 0.6  # where along the blade the slice is cut or repeated, from the star


def masks(rgb):
    r, g, b = rgb.astype(int).transpose(2, 0, 1)
    gold = (r > 170) & (g > 90) & (b < 90) & (r - b > 110)
    teal = (r < 70) & (g > 70) & (b > 70) & (abs(g - b) < 45)
    white = (rgb.min(-1) > 175) & (rgb.max(-1).astype(int) - rgb.min(-1) < 50)
    return gold, teal, white


def find(rgb, bg, wings=False):
    """(star x, y, tip x, y) in drawing px, or None: the teal star is a small teal blob closed in by gold, and the blade is
    the way out from it that runs furthest over teal and white. wings: her white wings can lie behind the blade, so it is the
    way out over the most teal, as far as the first dark line past the end of that teal: the outline of the tip."""
    gold, teal, white = masks(rgb)
    lab, n = ndi.label(teal)
    best, ways = None, []
    for i, box in enumerate(ndi.find_objects(lab), 1):
        size = (lab[box] == i).sum()
        if not 60 < size < 4000:
            continue
        y0, x0 = max(0, box[0].start - 14), max(0, box[1].start - 14)
        win = (slice(y0, box[0].stop + 14), slice(x0, box[1].stop + 14))
        blob = lab[win] == i
        ring = ndi.binary_dilation(blob, iterations=12) & ~ndi.binary_dilation(blob, iterations=5)
        share = (gold[win] & ring).sum() / ring.sum()
        if wings and share > 0.45 and size < 900:  # her robe's lining is teal edged with gold too, but in bigger patches
            cy, cx = ndi.center_of_mass(blob)
            ways.append(along_teal(rgb, bg, teal, cx + x0, cy + y0))
        if best is None or share > best[0]:
            best = share, ndi.center_of_mass(blob), (y0, x0)
    if wings:
        size, mark = max((w for w in ways if w), default=(0, None))
        return mark
    if best is None or best[0] < 0.45:
        return None
    cy, cx = best[1][0] + best[2][0], best[1][1] + best[2][1]
    h, w = rgb.shape[:2]
    figure = (np.abs(rgb.astype(int) - np.array(bg)).max(-1) > 40) | teal  # the dark teal is close to the background
    figure = ndi.binary_closing(figure, iterations=2)
    figure &= ndi.binary_dilation(gold | teal | white, iterations=10)  # so no way out runs on across her clothes
    runs = []
    for deg in np.arange(0, 360, 0.5):
        d = np.array([np.cos(np.radians(deg)), np.sin(np.radians(deg))])
        t = np.arange(0, 600)
        x, y = (cx + t * d[0]).astype(int), (cy + t * d[1]).astype(int)
        ok = (x >= 0) & (y >= 0) & (x < w) & (y < h)
        x, y = x[ok], y[ok]
        out = np.nonzero(~figure[y, x])[0]
        end = out[0] if len(out) else len(x)
        runs.append((teal[y[:end], x[:end]].sum(), end, deg))
    most = max(r[0] for r in runs)
    if most < 60:
        return None
    # the blade's own line is the longest run among the directions that hold most of its teal line
    _, end, deg = max((r for r in runs if r[0] > 0.8 * most), key=lambda r: r[1])
    return cx, cy, cx + end * np.cos(np.radians(deg)), cy + end * np.sin(np.radians(deg))


def along_teal(rgb, bg, teal, cx, cy):
    """(how much teal the blade's line holds, the mark) from a star at (cx, cy), or None if no straight teal line leaves it."""
    h, w = rgb.shape[:2]
    t = np.arange(0, 620)

    def way(deg):
        a = np.radians(deg)
        x, y = (cx + t * np.cos(a)).astype(int), (cy + t * np.sin(a)).astype(int)
        ok = (x >= 0) & (y >= 0) & (x < w) & (y < h)
        return x[ok], y[ok]
    best = (0, 0, 0)
    for deg in np.arange(0, 360, 0.5):
        x, y = way(deg)
        on = np.nonzero(teal[y, x] & (t[:len(x)] > 40))[0]
        if on.size < 60:
            continue
        cuts = np.nonzero(np.diff(on) > 30)[0]  # one line, not the teal of her robe further on
        on = on[:cuts[0] + 1] if cuts.size else on
        if on[0] < 110:
            best = max(best, (on.size, deg, on[-1]))
    size, deg, end = best
    if size < 60:
        return None
    x, y = way(deg)
    pix = rgb[y, x].astype(int)
    stop = (pix.max(-1) < 110) | (np.abs(pix - np.array(bg)).max(-1) < 40)
    out = np.nonzero(stop & (t[:len(x)] > end + 8))[0]
    tip = (out[0] if out.size else len(x)) + 5  # the outline's own width
    a = np.radians(deg)
    return size, (cx, cy, cx + tip * np.cos(a), cy + tip * np.sin(a))


def set_length(rgb, mark, want, half, line):
    """The drawing with its blade `want` drawing px long. half: how far from the blade's line the blade can reach; line: the
    drawn outline's width. Only the blade moves: her hair or hand beside it stays, and where a shortened blade leaves a gap
    the drawing on either side of it closes in, with an outline where she meets the background."""
    sx, sy, tx, ty = mark
    have = float(np.hypot(tx - sx, ty - sy))
    ux, uy = (tx - sx) / have, (ty - sy) / have
    h, w = rgb.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    u, v = (x - sx) * ux + (y - sy) * uy, -(x - sx) * uy + (y - sy) * ux
    cut = CUT * min(have, want)
    _, teal, white = masks(rgb)
    steel = ndi.binary_closing((teal | white) & (np.abs(v) <= half) & (u > 0) & (u < have + line), iterations=4)
    lab, _ = ndi.label(steel)
    on = lab[(np.abs(v) < 2) & steel & (u > 0.3 * have)]  # the blade is what lies on its own line
    if not on.size:
        return rgb  # nothing on the line: left as drawn, and the build's measure names it
    blade = ndi.binary_dilation(lab == np.bincount(on).argmax(), iterations=line)
    blade |= (u > have - 4 * line) & (u < have + line) & (np.abs(v) < 2 * line)  # the outline's own sharp tip
    blade &= np.abs(v) <= half
    gap = blade & (u > cut)
    known = ~ndi.binary_dilation(gap, iterations=2)
    near = ndi.distance_transform_edt(~known, return_distances=False, return_indices=True)
    out = rgb.copy()
    out[gap] = rgb[near[0][gap], near[1][gap]]
    back = np.abs(out.astype(int) - rgb[2, 2]).max(-1) < 40
    out[gap & ~back & ndi.binary_dilation(back, iterations=line)] = OUTLINE
    src = np.maximum(u + have - want, cut)
    mx, my = (sx + src * ux - v * uy).astype(np.float32), (sy + src * uy + v * ux).astype(np.float32)
    moved = cv2.remap(rgb, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    paste = (cv2.remap(blade.astype(np.uint8), mx, my, cv2.INTER_NEAREST) > 0) & (u > cut)
    out[paste] = moved[paste]
    return out
