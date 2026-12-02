"""Batch 5 (his own basic attacks, HPA-1358): the pose table and the preview clips.

Seven attacks of three drawings each. They are drawn from a description of his own move, never from RYUKO's frames,
so no pose has a guide. The second drawing of each attack is its strike.

POSES: name -> (RYUKO image, form, canvas, anchor).
- RYUKO image: the beat of today's move this drawing replaces. Only its offset from feet to position point sets the anchor's
  height (a number; nothing is copied from it), so a drawing sits on the position point like the one it replaces will.
- anchor "stand": the anchor's x is the canvas column he stands on in his key drawing (posref.POINT), the way b2's free
  portrait poses are placed. "mid": his hips are drawn on the middle column of a landscape canvas, so that is the anchor's x
  (flight, roll and landing poses have no feet to stand on).
"""
import numpy as np
from scipy import ndimage as ndi

from posref import POINT

P, L = "1024x1536", "1536x1024"
POSES = {
    # LANTERN JAB (worker): wind-up, thrust, recover. Replaces punch 1 (RYUKO 32 to 34).
    "jab-1": (32, "base", P, "stand"),
    "jab-2": (33, "base", P, "stand"),
    "jab-3": (34, "base", P, "stand"),
    # ULTRA CHOP (hero): hand raised, chop, follow-through. Replaces punch 2 (35, 36, 39).
    "chop-1": (35, "hero", P, "stand"),
    "chop-2": (36, "hero", P, "stand"),
    "chop-3": (39, "hero", P, "stand"),
    # FLYING RAM (hero): crouch to launch, flight, roll out. Replaces punch 3 (38, 41, 42).
    "ram-1": (38, "hero", P, "stand"),
    "ram-2": (41, "hero", L, "mid"),
    "ram-3": (42, "hero", L, "mid"),
    # HELMET BUTT (worker): coiled, lunge, recover. Replaces the crouch punch (90, 92, 93).
    "butt-1": (90, "base", P, "stand"),
    "butt-2": (92, "base", P, "stand"),
    "butt-3": (93, "base", P, "stand"),
    # DIVING CHOP (hero, in the air): arm raised, chop, tuck. Replaces the air punch (54, 55, 56).
    "dive-1": (54, "hero", P, "stand"),
    "dive-2": (55, "hero", P, "stand"),
    "dive-3": (56, "hero", P, "stand"),
    # KNEE LIFT (hero): step in, knee, set down. Replaces kick 2 (75, 76, 78).
    "knee-1": (75, "hero", P, "stand"),
    "knee-2": (76, "hero", P, "stand"),
    "knee-3": (78, "hero", P, "stand"),
    # DROP KICK (hero): leap, kick, land on his back. Replaces kick 3 (79, 82, 83).
    "drop-1": (79, "hero", P, "stand"),
    "drop-2": (82, "hero", L, "mid"),
    "drop-3": (83, "hero", L, "mid"),
}

# Preview clips: key -> [(drawing, hold in ms)]. The holds add up to each attack's length in HPA-1359's table.
CLIPS = {
    "lanternJab": [("jab-1", 80), ("jab-2", 100), ("jab-3", 90)],
    "ultraChop": [("chop-1", 150), ("chop-2", 170), ("chop-3", 130)],
    "flyingRam": [("ram-1", 180), ("ram-2", 340), ("ram-3", 180)],
    "helmetButt": [("butt-1", 150), ("butt-2", 190), ("butt-3", 150)],
    "divingChop": [("dive-1", 130), ("dive-2", 200), ("dive-3", 140)],
    "kneeLift": [("knee-1", 140), ("knee-2", 190), ("knee-3", 130)],
    "dropKick": [("drop-1", 180), ("drop-2", 340), ("drop-3", 180)],
}


def canvas_x(name):
    """The canvas column the drawing's anchor sits on (the model keeps him over it)."""
    _, form, size, anchor = POSES[name]
    return int(size.split("x")[0]) // 2 if anchor == "mid" else POINT[(form, size)][0]


def eye_factor(a, ref):
    """His head size in drawing `a` over the hero key drawing `ref` (both RGB arrays), from the area of the larger yellow eye.

    The head template (v4.Ref.find) fails on a head turned or tucked into a flight, roll or landing, and then takes the
    median of its batch, which left those drawings about 20% small: the model draws the whole figure smaller when it
    is lying down (head 0.78 to 0.84 of the key drawing's, the eye areas agreeing with the template in the upright poses).
    None when there is no eye to measure.
    """
    def eye(rgb):
        a = rgb.astype(int)
        m = (a[..., 0] > 225) & (a[..., 1] > 215) & (a[..., 2] < 205) & (a[..., 2] > 110)
        lab, n = ndi.label(m)
        return float(max(ndi.sum(m, lab, range(1, n + 1)), default=0))
    e, e0 = eye(a), eye(ref)
    return (e / e0) ** 0.5 if e and e0 else None


def lost_head(a, ref, f, score):
    """(f, score) for a hero drawing whose head the template missed (score under 0.6): his eye sizes it when there is one.

    With no eye to measure, or an eye size that makes no sense, the score stays under 0.6 so the batch median applies."""
    eye = eye_factor(a, ref)
    if eye is None:
        return f, score
    return eye, (0.6 if 0.6 < eye < 1.3 else score)
