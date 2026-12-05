"""TOPPA's clips for the preview page, by batch: clip -> (loop, [(drawing, 10 ms ticks, dx, dy)]).

dx, dy move a frame from its anchor (screen px, +x toward the opponent, +y down), as CHUNG's shakes and hops do. Timing is
CHUNG's for the same clip or move (his scripts named beside each attack); the skills and supers have no CHUNG move, so
their timing is a first guess. The game's own timing is the code tickets' work. A drawing named "-" is a blank frame (she is
under the floor).
"""

BODY = {
    "idle": (True, [("idle", 15, 0, 0), ("idle-2", 10, 0, 0), ("idle-3", 15, 0, 0), ("idle-2", 8, 0, 0)]),
    "walk": (True, [("walk-1", 8, 0, 0), ("walk-2", 6, 0, 0), ("walk-3", 12, 0, 0), ("walk-4", 8, 0, 0),
                    ("walk-5", 6, 0, 0), ("walk-3", 12, 0, 0)]),
    "backwalk": (True, [("walk-1", 8, 0, 0), ("walk-2", 6, 0, 0), ("walk-3", 12, 0, 0), ("walk-4", 8, 0, 0),
                        ("walk-5", 6, 0, 0), ("walk-3", 12, 0, 0)]),
    "jump": (False, [("jump-1", 8, 0, 0), ("jump-2", 10, 0, -10), ("jump-3", 25, 0, -50), ("fall", 40, 0, -10)]),
    "fall": (True, [("fall", 100, 0, 0)]),
    "land": (False, [("crouch", 5, 0, 0), ("jump-1", 3, 0, 0)]),
    "crouch": (True, [("crouch", 35, 0, 0)]),
    "guard": (True, [("guard", 28, 0, 0)]),
    "crouchGuard": (True, [("crouch-guard", 28, 0, 0)]),
    "airGuard": (True, [("air-guard", 23, 0, -40)]),
    "hit": (False, [("hit", 5, 0, 0), ("hit", 20, 0, 0), ("hit", 5, 0, 0)]),
    "hitHeavy": (False, [("hit", 3, 0, 0), ("hit", 3, -10, 0), ("hit", 3, 0, 0), ("hit", 10, 0, 0), ("hit", 15, 0, 0)]),
    "airHit": (False, [("air-hit", 5, 0, 0), ("air-hit", 20, 0, 0)]),
    "launchAway": (False, [("air-hit", 2, 0, -20), ("air-hit", 2, -10, -20), ("air-hit", 2, 0, -20),
                           ("tumble", 25, 0, -35), ("fly", 60, 0, -35)]),
    "knockdown": (False, [("tumble", 10, 0, 0), ("down", 50, 0, 0)]),
    "getUp": (False, [("down", 10, 0, 0), ("getup", 10, 0, 0), ("jump-1", 10, 0, 0)]),
    "launchUp": (False, [("air-hit", 25, 0, -10), ("tumble", 30, 0, -40), ("fly", 10, 0, -55), ("tumble", 40, 0, -40)]),
    "ko": (False, [("air-hit", 5, 0, -20), ("air-hit", 5, 0, -20), ("air-hit", 2, -10, -20), ("air-hit", 2, 0, -20),
                   ("tumble", 25, 0, -35), ("fly", 30, 0, -35), ("tumble", 10, 0, 0), ("ko", 150, 0, 0)]),
    "timeOver": (False, [("crouch", 8, 0, 0), ("timeover", 150, 0, 0)]),
    "dashForward": (False, [("jump-1", 3, 0, 0), ("dash", 30, 0, -12), ("jump-1", 10, 0, 0)]),
    "dashBack": (False, [("jump-1", 3, 0, 0), ("dash-back", 20, 0, -12), ("jump-1", 10, 0, 0)]),
    "turn": (False, [("idle", 10, 0, 0)]),
    "win": (False, [("idle", 20, 0, 0), ("win", 150, 0, 0)]),
}

# Her basic attacks. A wind-up that matches a body drawing reuses it (crouch, jump-3). CHUNG's script for each in brackets.
ATTACKS = {
    "punch1": (False, [("tap-1", 8, 0, 0), ("tap-2", 13, 0, 0), ("tap-1", 8, 0, 0), ("idle", 5, 0, 0)]),  # 181
    "punch2": (False, [("backhand-1", 11, 0, 0), ("backhand-2", 17, 0, 0), ("backhand-1", 10, 0, 0), ("idle", 10, 0, 0)]),  # 183
    "punch3": (False, [("drill-1", 13, 0, 0), ("drill-2", 7, 0, 0), ("drill-2", 7, 2, 0), ("drill-2", 7, 0, 0),
                       ("drill-2", 7, 2, 0), ("drill-1", 15, 0, 0), ("idle", 10, 0, 0)]),  # 184: three hits while it spins
    "kick1": (False, [("shin-1", 10, 0, 0), ("shin-2", 10, 0, 0), ("shin-1", 8, 0, 0), ("idle", 5, 0, 0)]),  # 192
    "kick2": (False, [("stomp-1", 15, 0, 0), ("stomp-2", 12, 0, 0), ("stomp-1", 5, 0, 0), ("idle", 15, 0, 0)]),  # 194
    "kick3": (False, [("spin-1", 10, 0, 0), ("spin-2", 10, 0, 0), ("spin-3", 12, 0, 0), ("spin-2", 8, 0, 0),
                      ("spin-1", 10, 0, 0), ("idle", 10, 0, 0)]),  # 195: two kicks round the planted drill
    "crouchPunch": (False, [("crouch", 10, 0, 0), ("ankle", 5, 0, 0), ("ankle", 10, 2, 0), ("ankle", 10, 0, 0),
                            ("crouch", 10, 0, 0)]),  # 204
    "crouchKick": (False, [("crouch", 12, 0, 0), ("slide", 10, 0, 0), ("slide", 10, 12, 0), ("slide", 10, 24, 0),
                           ("crouch", 12, 24, 0)]),  # 206
    "airPunch": (False, [("overhead-1", 16, 0, -50), ("overhead-2", 25, 0, -50), ("fall", 30, 0, -40)]),  # 208
    "airKick": (False, [("jump-3", 12, 0, -50), ("bounce", 20, 0, -50), ("jump-3", 10, 0, -60), ("fall", 20, 0, -40)]),  # 211
    "hitUp": (False, [("crouch", 15, 0, 0), ("hardhat", 25, 0, -10), ("jump-1", 12, 0, 0), ("idle", 10, 0, 0)]),  # 215
    "chuck": (False, [("screw-1", 12, 0, 0), ("screw-2", 12, 0, 0), ("screw-3", 30, 0, 0), ("crouch", 10, 0, 0)]),  # 221
}

# Her skills and supers, played on a stage with step 5's effects in place. A frame may carry a fifth item: the effects it
# shows, each (effect, x, y, layer): x, y from where she starts the move, on the floor (+x toward the opponent, -y up), and
# layer back (behind the fighters) or front. Where she goes under the floor the preview cuts her just below the floor line,
# under the hole's near lip.
FOE = 150  # where the opponent stands, from her start
BIT = (118, -77)  # where DRILL's bit goes in: the tip of the drill in jab-2


def hole(x, f=4):
    return [(f"hole-back-{f}", x, 0, "back"), (f"hole-front-{f}", x, 0, "front")]


def fx(name, x, y=0, layer="front"):
    return [(name, x, y, layer)]


def pop(x, holes):
    """A dust puff where she will come up, then her drill first, dirt flying (MOLE RUN's first two pops)."""
    return [("-", 12, 0, 0, holes + fx("puff-1", x)), ("-", 10, 0, 0, holes + fx("puff-2", x)),
            ("-", 6, 0, 0, holes + fx("puff-3", x)), ("mole-up", 6, x, 120, holes + fx("dirt-1", x)),
            ("mole-up", 10, x, -10, holes + fx("dirt-2", x)), ("mole-up", 6, x, 120, holes + fx("dirt-3", x))]


def dive(holes, x=0):
    return [("mole-dive", 10, x, -30, holes), ("mole-dive", 8, x, 70, holes + fx("dirt-1", x)),
            ("-", 15, 0, 0, holes + fx("dirt-2", x))]


def giga(n):
    """GIGA DRILL with n stocks: the drill raised (always her own size: the bigger ones would leave the screen), then she
    charges behind the drill of that size, spinning. The two big drills sit on the floor, not at her fists."""
    raise_ = [("giga-1", 8, 0, 0, fx(f"drill-1-up-{f}", 1, -190, "back")) for f in "abc"]
    raise_ += [("giga-2", 8, 0, 0, fx(f"drill-1-up-{f}", 0, -182, "back")) for f in "abcabc"]
    charge = []  # the drill in front: it goes through the opponent
    for i, dx in enumerate(range(0, 36, 6)):
        y = {1: -88, 2: -180, 3: -184}[n]
        charge.append(("giga-3" if i % 2 == 0 else "giga-4", 6, dx, 0, fx(f"drill-{n}-{'abc'[i % 3]}", dx + 117, y)))
    return False, raise_ + charge + [("idle", 20, 30, 0)]


def dynamite(f, x, y, extra=()):
    return list(extra) + fx(f"dynamite-{f}", x, y, "back")


A, B = 0, 120  # MOLE RUN's holes: the one she dives into, the one she comes up from
HOLES = hole(A) + hole(B)
FIRE = hole(48) + hole(FOE)  # FIRE IN THE HOLE: the hole in front of her and the planted opponent's
SKILLS = {
    "bore": (False, [("bore-1", 12, 0, 0), ("bore-2", 6, 0, 0, hole(8, 1) + fx("puff-1", 8)),
                     ("bore-2", 6, 1, 0, hole(8, 2) + fx("dirt-1", 8)), ("bore-2", 6, 0, 0, hole(8, 3) + fx("dirt-2", 8)),
                     ("bore-2", 6, 1, 0, hole(8, 4) + fx("dirt-3", 8)), ("bore-3", 20, -50, 0, hole(8)),
                     ("idle", 30, -50, 0, hole(8))]),
    "moleRun": (False, dive(HOLES) + pop(B, HOLES) + pop(B, HOLES) + [
        ("-", 12, 0, 0, HOLES + fx("puff-1", B)), ("-", 10, 0, 0, HOLES + fx("puff-2", B)),
        ("mole-pop", 8, B, 60, HOLES + fx("dirt-1", B)), ("mole-pop", 25, B, -60, HOLES + fx("dirt-2", B)),
        ("fall", 20, B - 40, -20, HOLES + fx("dirt-3", B)), ("crouch", 8, B - 70, 0, HOLES), ("idle", 20, B - 70, 0, HOLES)]),
    "moleBlocked": (False, dive(HOLES) + [
        ("-", 12, 0, 0, HOLES + fx("puff-1", B)), ("-", 10, 0, 0, HOLES + fx("puff-2", B)),
        ("mole-up", 6, B, 120, HOLES + fx("dirt-1", B)), ("mole-wedged", 50, B, 40, HOLES),
        ("mole-wedged", 6, B + 2, 40, HOLES), ("mole-wedged", 6, B - 2, 40, HOLES), ("mole-wedged", 20, B, 40, HOLES),
        ("mole-up", 6, B, 120, HOLES), ("-", 20, 0, 0, HOLES)]),
    "moleNoHole": (False, [("mole-tap", 20, 0, 0), ("mole-tap", 8, 0, -2, fx("puff-1", 34)), ("mole-tap", 20, 0, 0),
                           ("mole-tap", 8, 0, -2, fx("puff-1", 34)), ("mole-tap", 15, 0, 0), ("idle", 15, 0, 0)]),
    "drillPackBlast": (False, [("jab-1", 10, 0, 0)]
                       + [("jab-2", 6, 16, 0, fx(f"bit-{f}", *BIT)) for f in "123"]
                       + [("idle", 5, 16, 0, fx(f"bit-{f}", *BIT)) for f in "12"]
                       + [("pack-1", 5, 16, 0, fx(f"bit-{f}", *BIT)) for f in "31"]
                       + [("pack-2", 7, 16, 0, fx(f"bit-deep-{f}", *BIT)) for f in "12"]
                       + [("idle", 5, 16, 0, fx(f"bit-deep-{f}", *BIT)) for f in "31"]
                       + [("blast-1", 6, 16, 0, fx(f"bit-deep-{f}", *BIT)) for f in "23"]
                       + [("blast-2", t, 16, 0, fx(f"boom-{f}", BIT[0] - 6, BIT[1])) for f, t in zip("1234", (5, 6, 8, 10))]
                       + [("blast-2", 15, 16, 0), ("idle", 10, 16, 0)]),
    "digDigToppa": (False, [("dig-1", 8, 8, 0), ("dig-2", 14, 16, 0), ("butt-1", 8, 24, 0), ("butt-2", 14, 40, 0),
                            ("toppa-1", 12, 40, -40)]
                    + [("toppa-2", 6, 48 + i % 2, 0, hole(FOE, f) + fx(d, FOE)) for i, (f, d) in
                       enumerate(zip("1234", ("puff-2", "dirt-1", "dirt-2", "dirt-3")))]
                    + [("toppa-3", 40, 40, 0, hole(FOE)), ("idle", 10, 40, 0, hole(FOE))]),
    "digBlocked": (False, [("toppa-1", 12, 0, -40), ("toppa-2", 10, 8, 0, fx("puff-1", 66)), ("tug", 10, 0, 0),
                           ("tug", 6, -2, 0, fx("puff-1", 57)), ("tug", 10, 0, 0), ("tug", 6, -2, 0, fx("puff-2", 57)),
                           ("tug", 20, 0, 0), ("idle", 10, -8, 0)]),
    "gigaDrill1": giga(1),
    "gigaDrill2": giga(2),
    "gigaDrill3": giga(3),
    "fireInTheHole": (False, [("fire-1", 10, 0, 0, dynamite(f, 35, -112, FIRE)) for f in "1231"]
                      + [("fire-2", 8, 0, 0, dynamite(f, 69, -70, FIRE)) for f in "231"]
                      + [("fire-3", 5, 0, 0, dynamite("2", 58, -48, FIRE)), ("fire-3", 5, 0, 0, dynamite("3", 50, -12, FIRE)),
                         ("fire-4", 40, 0, 0, FIRE)]
                      + [("fire-4", t, 0, 0, FIRE + fx(f"column-{f}", 48) + fx(f"column-{f}", FOE))
                         for f, t in zip("123234", (6, 8, 8, 8, 8, 8))]
                      + [("fire-4", 5, 0, 0, hole(48, f) + hole(FOE, f)) for f in "321"] + [("idle", 20, 0, 0)]),
    "fireLob": (False, [("fire-1", 10, 0, 0, dynamite(f, 35, -112)) for f in "123"]
                + [(d, 6, 0, 0, dynamite(f, x, y)) for d, f, x, y in (("lob", "1", 60, -111), ("lob", "2", 80, -135),
                                                                     ("lob", "3", 100, -140), ("idle", "1", 120, -125),
                                                                     ("idle", "2", 135, -95), ("idle", "3", 146, -50))]
                + [("idle", t, 0, 0, fx(f"boom-{f}", 150, -24)) for f, t in zip("1234", (5, 6, 8, 10))]
                + [("idle", 15, 0, 0)]),
    "spiralOn": (False, [("spiral-on-1", 35, 0, 0)]
                 + [("spiral-on-2", 6, 0, 0, fx(f"aura-{f}", 0, 0, "back")) for f in "1234"]
                 + [("spiral-on-3", 8, 0, 0, fx(f"aura-{f}", 0, 0, "back")) for f in "1234123412"]),
    "spiralForm": (True, [(d, t, 0, 0, fx(f"aura-{f}", 0, 0, "back")) for d, t, f in
                          (("idle", 8, "1"), ("idle", 7, "2"), ("idle-2", 5, "3"), ("idle-2", 5, "4"), ("idle-3", 8, "1"),
                           ("idle-3", 7, "2"), ("idle-2", 4, "3"), ("idle-2", 4, "4"))]),
}

CLIPS = {"body": BODY, "attacks": ATTACKS, "skills": SKILLS}
