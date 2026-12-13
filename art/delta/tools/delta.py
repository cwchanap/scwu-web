"""DELTA's clean-up into the cast's pixel style: his ramps for SHUWA's crisp step (art/shuwa/tools/crisp.py), the vent and
crystal rules, the step 1 build (the key drawing as a game-size sprite) and the BLASTER check.

usage: python3 -I tools/delta.py key [IN_DIR [OUT_DIR]]
  Default: the committed refs/ -> sprites/, so the accepted art rebuilds without drawing again. refs/key.png (the pick, in
  the armour) becomes sprites/armed-idle.png and refs/plain.png (his plain idle, no armour or lance, pixelled at the key
  drawing's scale) sprites/idle.png; key-*.png (candidates) keep their names. New drawings: tools/delta.py key out/raw
  out/key.
usage: python3 -I tools/delta.py blaster [SPRITES_DIR [OUT_DIR]]
  The BLASTER check (default sprites/ -> check/): his armoured stance as the game will show it at 30% life or less, made from
  the sprite alone: the vents swapped to green light, the game's colour tint and the aura, with both crystals lit and with
  both dark, on a light and a dark background. A check for the owner, not a sprite for the game.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "shuwa" / "tools"))
import crisp  # noqa: E402

BG = (40, 88, 156)
HEIGHT = 214  # his armoured idle, game px, helmet top to feet (the plain idle, at its scale, is 220 to his ponytail; RYUKO 203)


def hx(*c):
    return [tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) for h in c]


# name: (tones light to dark, line colour); every channel a multiple of 8. His look of 6 Dec (look A, the escaped subject).
# "black" is his hair, bodysuit, trousers and boots: the model draws hair and bodysuit in the same two colours, so they
# are one material, kept apart by their outlines (as TOPPA's jacket and hair are one family). "white" is the cosplay white
# (helmet, plates, gauntlets, shin guards, armoured boots, lance shaft) and his lab coat, whose deep folds take its third
# tone, the white streak in his hair, the tag, and the eye whites and glints. "steel" is his wrist cuffs and chains, the
# ponytail's ring and the lance's blades. "vent" is for the shoulder vents only (the game swaps it to green light in
# BLASTER), "crystal" for the brow and cord crystals only (the game swaps it to dark while he cannot catch a move and to
# white in FULL RECALL). "eye" is his amber irises.
RAMPS = {
    "skin": (hx("f8d8c0", "e89080"), hx("a85040")[0]),
    "red": (hx("c82030", "801828"), hx("381020")[0]),
    "black": (hx("484050", "302838"), hx("100810")[0]),
    "vent": (hx("606078", "383850"), hx("182030")[0]),
    "white": (hx("f0e8e8", "c0b8c0", "9890a0"), hx("585068")[0]),
    "steel": (hx("b0b8c8", "808898"), hx("404858")[0]),
    "crystal": (hx("38e068", "18a048"), hx("086830")[0]),
    "eye": (hx("d8a038", "986018"), hx("482808")[0]),
    "ink": (hx("181820"), hx("080810")[0]),
}
# Some of his colours (the old look's suit shadow was 44) sit near the background's blue on their closest channel, so his
# figure is whatever differs from the background by more than its own noise (12 at most), not SHUWA's 40.
BG_THR = 20
KEEP_SMALL = {"white", "ink", "eye", "crystal", "steel"}  # eye glints, irises, pupils, the crystals, chain links
DARK = ("black", "ink")  # where a stray vent pixel goes back to

# The game's looks, made from these drawings (the code tickets do them; here only for the BLASTER check).
VENT_LIT = hx("78f8a0", "38e068")  # BLASTER: the vents' two colours become green light
CRYSTAL_DARK = hx("404848", "283030")  # he cannot catch a move: the crystals' two colours go dark
TINT = (-5, 4, -5)  # BLASTER's colour tint: offsets on each 5-bit channel, as the game's op 0x23 colour (scene.ts tint())
AURA = hx("58f088", "18a048")  # the aura in the check: two flat bands round his silhouette


# two_tone(): the share of his black and skin in their light tone, the same in every drawing (the plain idle's balance;
# the skin's is the median sprite's), how far (raw px) a drawing's lightness is smoothed before it is split, so a cel shadow
# stays one shape, and the lightest a pixel must be (against the shadow tone's) not to be an ink line: the black's shadow
# is drawn nearly as dark as the lines.
SHARE = {"black": 0.5, "skin": 0.8}
FLOOR = {"black": 0.45}
SMOOTH = 4
# The colours the model draws his black and skin in (the key drawings of 6 Dec): the black in a plum-tinted 383040 and
# 201820 and a blue 383848 on his trousers, the skin a warm peach about halfway between the skin's two tones (on the old
# look's airthrust-1 the pixel step made nine tenths of it shadow), so two_tone() also matches each ramp's drawn colours.
DRAWN = {"black": [(56, 48, 64), (32, 24, 32), (56, 56, 72)], "skin": [(248, 200, 184)]}


def two_tone(rgb, ramps=("black", "skin"), rivals=(), near=16, floor=0.7):
    """His black (hair and clothes) and skin are big areas that the model draws in two cel tones about halfway between their ramp's two
    tones, and lighter or darker from drawing to drawing, so the pixel step mottles them and turns many of them dark. Each
    pixel nearest one of these ramps' tones or DRAWN colours (within `near`, Lab; not nearer a rival's: the irises', the
    steel's, and the vents' on an armoured drawing; and no darker than FLOOR (else `floor`) of its shadow tone's lightness:
    not the ink lines) takes the ramp's light or shadow tone: the lightest SHARE of them (by lightness smoothed over SMOOTH px)
    light, the rest shadow. So they keep one balance in every drawing, plain or armoured, and do not change shade when the
    armour comes on."""
    L = crisp.lab(rgb)
    lab = lambda c: crisp.lab(np.array([[c]], np.uint8))[0, 0]
    ref = [(i, lab(c)) for i, r in enumerate(ramps + rivals) for c in [*tones(r)[:2], *DRAWN.get(r, [])]]
    d = np.stack([np.linalg.norm(L - c, axis=-1) for _, c in ref])
    best, ok = np.array([i for i, _ in ref])[d.argmin(0)], d.min(0) < near
    lit = ndi.gaussian_filter(L[..., 0], SMOOTH)
    out = rgb.copy()
    for i, r in enumerate(ramps):
        m = ok & (best == i) & (L[..., 0] >= FLOOR.get(r, floor) * lab(tones(r)[1])[0])
        if m.sum() < 100:
            continue
        cut = np.quantile(lit[m], 1 - SHARE[r])
        light, shadow = tones(r)[:2]
        out[m & (lit >= cut)] = light
        out[m & (lit < cut)] = shadow
    return out


def pixel(rgb, height=HEIGHT, scale=None, armour=True, area=1.0):
    """His black and skin to two steady tones first (two_tone()). armour=False: a plain drawing (no helmet, plates or
    lance): no blob is a vent. On an armoured drawing the vents are found on the drawing as drawn: two_tone() can turn a
    vent drawn in the black's shadow into black and join it to the black round it. area: how many times his sprites' area
    a body part covers here (tools/ui.py's portraits, about four), which the vent rule's blob sizes grow by."""
    kw = dict(ramps=RAMPS, keep_small=KEEP_SMALL, iris="eye", bg_thr=BG_THR)
    # the irises and the steel are rivals everywhere, so two_tone() never takes them for hair or skin
    rivals = ("eye", "steel", "vent") if armour else ("eye", "steel")
    spr, s, corner = crisp.sprite(two_tone(rgb, rivals=rivals), BG, height=height, scale=scale, **kw)
    spr = fix(spr, armour, area)
    if armour:
        drawn = fix(crisp.sprite(rgb, BG, scale=s, **kw)[0], area=area)
        if drawn.shape == spr.shape:
            v = is_col(drawn, tones("vent")[:2])
            spr[v] = drawn[v]
    return spr, s, corner


def tones(name):
    t, ln = RAMPS[name]
    return [np.array(c) for c in t] + [np.array(ln)]


def is_col(spr, cols):
    m = np.zeros(spr.shape[:2], bool)
    for c in cols:
        m |= (spr[..., :3] == c).all(-1)
    return m & (spr[..., 3] > 0)


def fix(spr, armour=True, area=1.0):
    """Vent colours only on the shoulder vents (none on a plain drawing), both crystal tones on each crystal (see vents()
    and shade()); area scales the vents' blob sizes (pixel())."""
    spr = spr.copy()
    vents(spr, most=round(400 * area) if armour else 0, least=round(6 * area))
    shade(spr, tones("crystal")[:2])
    return spr


def vents(spr, plate=0.45, most=400, least=6):
    """A dark blob (vent tones, or the black's shadow and line) of `least` to `most` px, mostly closed in by the cosplay
    white, in the upper half of the figure and below his chin, is a shoulder vent: it takes the vent tones (the lighter tone
    of its drawing becomes the vent's light, the darker its shadow). The chin keeps the helmet's dark seams and the gaps
    round his neck out, `least` the specks between the coat's folds. The pixel step loses the slats, so they are drawn back
    (slats()). Vent tones anywhere else go back to the dark material round them (black or ink; black where there is none),
    tone for tone."""
    a = spr[..., 3] > 0
    ys = np.nonzero(a.any(1))[0]
    mid = ys[0] + (ys[-1] - ys[0]) // 2
    chin = chin_row(spr, mid)
    vent, suit = tones("vent")[:2], tones("black")[1:]
    to_vent = list(zip(vent + suit, [0, 1, 0, 1]))  # each dark colour -> the vent tone it becomes
    white = is_col(spr, tones("white"))
    lab_, n = ndi.label(is_col(spr, vent + suit), np.ones((3, 3)))
    for i in range(1, n + 1):
        reg = lab_ == i
        ring = ndi.binary_dilation(reg, np.ones((3, 3))) & ~reg
        y = ndi.center_of_mass(reg)[0]
        on = least <= reg.sum() <= most and (white & ring).sum() / ring.sum() >= plate and chin < y < mid
        if on:
            for c, j in to_vent:
                spr[reg & (spr[..., :3] == c).all(-1), :3] = vent[j]
            slats(spr, reg, vent)
            continue
        near = [m for m in DARK if (is_col(spr, tones(m)) & ring).any()]
        m = max(near, key=lambda m: (is_col(spr, tones(m)) & ring).sum()) if near else "black"
        t = tones(m)
        for j in range(2):
            spr[reg & (spr[..., :3] == vent[j]).all(-1), :3] = t[min(j, len(RAMPS[m][0]) - 1)]


def chin_row(spr, mid):
    """The lowest row of his face: the biggest piece of skin above `mid` (0 if none)."""
    lab_, n = ndi.label(is_col(spr, tones("skin")[:2]))
    if not n:
        return 0
    sizes = ndi.sum(lab_ > 0, lab_, range(1, n + 1))
    tops = ndi.minimum(np.arange(spr.shape[0])[:, None].repeat(spr.shape[1], 1), lab_, range(1, n + 1))
    up = [i for i in range(n) if tops[i] < mid]
    if not up:
        return 0
    face = lab_ == 1 + max(up, key=lambda i: sizes[i])
    return int(np.nonzero(face.any(1))[0][-1])


def slats(spr, reg, vent):
    """The vent's slats: inside its rim, every other row in the vent's shadow and the rows between in its light."""
    inner = ndi.binary_erosion(reg)
    ys = np.nonzero(inner.any(1))[0]
    if not len(ys):
        return
    for y in ys:
        spr[y, inner[y], :3] = vent[1] if (y - ys[0]) % 2 else vent[0]


def shade(spr, pair, flat=0.2, cut=0.6):
    """A crystal (its pieces either side of the glint, joined) with under `flat` of its pixels in the shadow tone gets the
    shadow tone on its rows below `cut` of its height; one with no light tone gets the light tone above that."""
    light, shadow = pair
    on = is_col(spr, pair)
    lab_, n = ndi.label(ndi.binary_dilation(on, np.ones((3, 3)), iterations=2))
    for i in range(1, n + 1):
        reg = (lab_ == i) & on
        ys = np.nonzero(reg.any(1))[0]
        if not len(ys):
            continue
        rows = np.zeros_like(reg)
        rows[ys[0] + int(np.ceil((ys[-1] - ys[0] + 1) * cut)):] = True
        if is_col(spr, [shadow])[reg].sum() < flat * reg.sum():
            spr[reg & rows & is_col(spr, [light]), :3] = shadow
        if not is_col(spr, [light])[reg].any():
            spr[reg & ~rows & is_col(spr, [shadow]), :3] = light


def check(spr, name, armour=True):
    """Both crystal tones on every drawing and the vents on every armoured one: the game swaps exactly those colours."""
    missing = ["crystal #%02x%02x%02x" % tuple(c) for c in tones("crystal")[:2] if not is_col(spr, [c]).any()]
    if armour and not is_col(spr, tones("vent")[:2]).any():
        missing.append("the shoulder vents")
    if missing:
        sys.exit(f"{name}: no pixels of {', '.join(missing)}; the crystals and vents must show on every drawing")


def load(path):
    return np.asarray(Image.open(path).convert("RGB"))


# the picked key drawings -> their sprite names: the low guard in the armour (his attacks, skills and BLASTER) and the plain
# boy (his idle: since 5 Dec the armour, helmet and lance show only while he attacks, defends or uses a skill)
PICK = {"key": "armed-idle", "plain": "idle"}


def key(src=HERE.parent / "refs", out=HERE.parent / "sprites"):
    src, out = Path(src), Path(out)
    todo = [p for p in sorted(src.glob("*.png")) if p.stem in PICK or p.stem.startswith("key-")]
    if not todo:
        sys.exit(f"no key drawings in {src}: expected key.png (the pick) or key-*.png")
    scale = pixel(load(src / "key.png"))[1] if (src / "key.png").exists() else None
    done = []
    for p in todo:
        plain = p.stem == "plain"
        if plain and scale is None:
            sys.exit(f"{p}: the plain idle is pixelled at the key drawing's scale, and {src} has no key.png")
        spr, s, _ = pixel(load(p), scale=scale if plain else None, armour=not plain)
        check(spr, p.name, armour=not plain)
        done.append((p, spr, s))
    out.mkdir(parents=True, exist_ok=True)
    for p, spr, s in done:
        name = PICK.get(p.stem, p.stem)
        Image.fromarray(spr).save(out / f"{name}.png")
        print(f"{p.name} -> {out / name}.png", spr.shape[1], "x", spr.shape[0], "scale %.4f" % s,
              "specks %.0f" % crisp.specks(spr))


def swap(spr, src, dst):
    """Each src colour becomes its dst colour, all matched on the sprite as given, so one swap never feeds another (the
    vents' lit shadow is the crystals' light colour). The game must swap the same way."""
    out = spr.copy()
    for a, b in [(is_col(spr, [np.array(a)]), b) for a, b in zip(src, dst)]:
        out[a, :3] = b
    return out


def tint(spr, by=TINT):
    """The game's colour tint (scene.ts tint()): each 5-bit channel moves by an offset, clamped."""
    c = spr[..., :3].astype(int) >> 3
    c = np.clip(c + np.array(by), 0, 31)
    out = spr.copy()
    out[..., :3] = (c << 3) | (c >> 2)
    return out


def aura(spr, pad=6):
    """A flat two-band aura round his silhouette, the stand-in for the BLASTER aura effect (step 5 draws the real one)."""
    a = np.pad(spr[..., 3] > 0, pad)
    out = np.zeros(a.shape + (4,), np.uint8)
    inner = ndi.binary_dilation(a, iterations=2) & ~a
    outer = ndi.binary_dilation(a, iterations=4) & ~a & ~inner
    out[inner] = AURA[0] + (255,)
    out[outer] = AURA[1] + (255,)
    body = np.pad(spr, ((pad, pad), (pad, pad), (0, 0)))
    out[a] = body[a]
    return out


def blaster(src=HERE.parent / "sprites", out=HERE.parent / "check", zoom=2):
    """One sheet per key sprite: normal, BLASTER with the crystals lit, BLASTER with them dark; on light and dark."""
    src, out = Path(src), Path(out)
    todo = [p for p in sorted(src.glob("*.png")) if p.stem == "armed-idle" or p.stem.startswith("key-")]
    if not todo:
        sys.exit(f"no key sprites in {src}")
    out.mkdir(parents=True, exist_ok=True)
    vent, crystal = RAMPS["vent"][0], RAMPS["crystal"][0]
    for p in todo:
        spr = np.asarray(Image.open(p).convert("RGBA"))
        lit = swap(spr, vent, VENT_LIT)
        dark = swap(spr, vent + crystal, VENT_LIT + CRYSTAL_DARK)  # both from the drawing: the lit vents stay lit
        looks = [np.pad(spr, ((6, 6), (6, 6), (0, 0))), aura(tint(lit)), aura(tint(dark))]
        h, w = max(x.shape[0] for x in looks), sum(x.shape[1] for x in looks) + 16 * 4
        sheet = Image.new("RGB", (w, 2 * h + 16 * 3))
        for row, bg in enumerate([(224, 216, 200), (24, 32, 40)]):
            sheet.paste(bg, (0, 16 + row * (h + 16), w, 16 + row * (h + 16) + h))
            x = 16
            for look in looks:
                im = Image.fromarray(look)
                sheet.paste(im, (x, 16 + row * (h + 16) + h - look.shape[0]), im)
                x += look.shape[1] + 16
        sheet = sheet.resize((sheet.width * zoom, sheet.height * zoom), Image.NEAREST)
        sheet.save(out / f"blaster-{p.stem}.png")
        print(f"{p.name} -> {out}/blaster-{p.stem}.png")


if __name__ == "__main__":
    {"key": key, "blaster": blaster}[sys.argv[1]](*sys.argv[2:])
