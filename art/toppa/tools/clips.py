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

# Her skills and supers, played on a stage. Where she goes under the floor the preview cuts her at the floor line; the holes,
# the stuck bit, the giant drill and the dynamite are step 5's effects.
SKILLS = {
    "bore": (False, [("bore-1", 12, 0, 0), ("bore-2", 6, 0, 0), ("bore-2", 6, 1, 0), ("bore-2", 6, 0, 0), ("bore-2", 6, 1, 0),
                     ("bore-2", 6, 0, 0), ("bore-3", 20, -16, 0), ("idle", 10, -16, 0)]),
    "moleRun": (False, [("mole-dive", 10, 0, -30), ("mole-dive", 8, 0, 70), ("-", 30, 0, 0),
                        ("mole-up", 6, 40, 120), ("mole-up", 10, 40, -10), ("mole-up", 6, 40, 120), ("-", 25, 0, 0),
                        ("mole-up", 6, 80, 120), ("mole-up", 10, 80, -10), ("mole-up", 6, 80, 120), ("-", 25, 0, 0),
                        ("mole-pop", 8, 120, 60), ("mole-pop", 25, 120, -60), ("fall", 20, 120, -20), ("crouch", 8, 120, 0),
                        ("idle", 10, 120, 0)]),
    "moleBlocked": (False, [("mole-dive", 10, 0, -30), ("mole-dive", 8, 0, 70), ("-", 30, 0, 0),
                            ("mole-up", 6, 120, 120), ("mole-wedged", 50, 120, 40), ("mole-wedged", 6, 122, 40),
                            ("mole-wedged", 6, 118, 40), ("mole-wedged", 20, 120, 40), ("mole-up", 6, 120, 120),
                            ("-", 20, 0, 0)]),
    "moleNoHole": (False, [("mole-tap", 20, 0, 0), ("mole-tap", 8, 0, -2), ("mole-tap", 20, 0, 0), ("mole-tap", 8, 0, -2),
                           ("mole-tap", 15, 0, 0), ("idle", 15, 0, 0)]),
    "drillPackBlast": (False, [("jab-1", 10, 0, 0), ("jab-2", 18, 16, 0), ("idle", 10, 16, 0),
                               ("pack-1", 10, 16, 0), ("pack-2", 14, 16, 0), ("idle", 10, 16, 0),
                               ("blast-1", 12, 16, 0), ("blast-2", 40, 16, 0), ("idle", 10, 16, 0)]),
    "digDigToppa": (False, [("dig-1", 8, 8, 0), ("dig-2", 14, 16, 0), ("butt-1", 8, 24, 0), ("butt-2", 14, 40, 0),
                            ("toppa-1", 12, 40, -40), ("toppa-2", 6, 48, 0), ("toppa-2", 6, 49, 0), ("toppa-2", 6, 48, 0),
                            ("toppa-2", 6, 49, 0), ("toppa-3", 40, 40, 0), ("idle", 10, 40, 0)]),
    "digBlocked": (False, [("toppa-1", 12, 0, -40), ("toppa-2", 10, 8, 0), ("tug", 10, 0, 0), ("tug", 6, -2, 0),
                           ("tug", 10, 0, 0), ("tug", 6, -2, 0), ("tug", 20, 0, 0), ("idle", 10, -8, 0)]),
    "gigaDrill": (False, [("giga-1", 25, 0, 0), ("giga-2", 15, 0, 0), ("giga-2", 15, 1, 0), ("giga-2", 15, 0, 0),
                          ("giga-3", 6, 20, 0), ("giga-4", 6, 40, 0), ("giga-3", 6, 60, 0), ("giga-4", 6, 80, 0),
                          ("giga-3", 6, 100, 0), ("giga-4", 6, 120, 0), ("idle", 20, 120, 0)]),
    "fireInTheHole": (False, [("fire-1", 40, 0, 0), ("fire-2", 25, 0, 0), ("fire-3", 10, 0, 0), ("fire-4", 80, 0, 0),
                              ("idle", 10, 0, 0)]),
    "fireLob": (False, [("fire-1", 30, 0, 0), ("lob", 25, 0, 0), ("idle", 15, 0, 0)]),
    "spiralOn": (False, [("spiral-on-1", 35, 0, 0), ("spiral-on-2", 25, 0, 0), ("spiral-on-3", 80, 0, 0)]),
}

CLIPS = {"body": BODY, "attacks": ATTACKS, "skills": SKILLS}
