"""DELTA's clips for the preview page, by batch: clip -> (loop, [(drawing, 10 ms ticks, dx, dy)]).

dx, dy move a frame from its anchor (screen px, +x toward the opponent, +y down), as RYUKO's shakes and hops do. A drawing
named ~name plays mirrored about its anchor (the game's flip_x), facing away from the opponent. Timing is
RYUKO's for the same clip; the clips she has no twin for (dash, air dash, time over, the BLASTER clutch) are a first guess.
His attacks are his own, so their timing is a first guess too: the whole lance (punches) slower than RYUKO's, the halves
(kicks) faster. The game's own timing is the code tickets' work.
"""

BODY = {
    "idle": (True, [("idle", 15, 0, 0), ("idle-2", 10, 0, 0), ("idle-3", 15, 0, 0), ("idle-2", 8, 0, 0)]),
    "walk": (True, [("walk-1", 13, 0, 0), ("walk-2", 13, 0, 0), ("walk-3", 13, 0, 0), ("walk-2", 13, 0, 0)]),
    "backwalk": (True, [("walk-2", 13, 0, 0), ("walk-3", 13, 0, 0), ("walk-2", 13, 0, 0), ("walk-1", 13, 0, 0)]),
    "jump": (False, [("jump-1", 8, 0, 0), ("jump-2", 13, 0, -10), ("jump-3", 20, 0, -50), ("fall", 40, 0, -30)]),
    "fall": (True, [("fall", 100, 0, 0)]),
    "land": (False, [("crouch", 5, 0, 0), ("jump-1", 3, 0, 0)]),
    "crouch": (True, [("crouch", 35, 0, 0)]),
    # guarding is defending: the armour flashes on for it and off after it (set_flash(), below)
    "guard": (True, [("guard", 60, 0, 0), ("idle", 30, 0, 0)]),
    "crouchGuard": (True, [("crouch-guard", 60, 0, 0), ("crouch", 30, 0, 0)]),
    "airGuard": (True, [("air-guard", 50, 0, -40), ("fall", 30, 0, -40)]),
    "hit": (False, [("hit", 5, 0, 0), ("hit", 20, 0, 0), ("hit", 5, 0, 0)]),
    "hitHeavy": (False, [("hit", 3, 0, 0), ("hit", 3, -10, 0), ("hit", 3, 0, 0), ("hit", 10, 0, 0), ("hit", 15, 0, 0)]),
    "airHit": (False, [("air-hit", 5, 0, 0), ("air-hit", 20, 0, 0)]),
    "launchAway": (False, [("air-hit", 2, 0, -20), ("air-hit", 2, -10, -20), ("air-hit", 2, 0, -20),
                           ("tumble", 25, 0, -35), ("fly", 60, 0, -45)]),
    "knockdown": (False, [("tumble", 10, 0, 0), ("down", 50, 0, 0)]),
    "getUp": (False, [("down", 10, 0, 0), ("getup", 20, 0, 0), ("crouch", 10, 0, 0)]),
    "launchUp": (False, [("air-hit", 25, 0, -10), ("tumble", 30, 0, -40), ("fly", 10, 0, -55), ("tumble", 40, 0, -40)]),
    "ko": (False, [("air-hit", 5, 0, -20), ("air-hit", 5, 0, -20), ("air-hit", 2, -10, -20), ("air-hit", 2, 0, -20),
                   ("tumble", 25, 0, -35), ("fly", 30, 0, -45), ("tumble", 10, 0, 0), ("ko", 150, 0, 0)]),
    "timeOver": (False, [("crouch", 8, 0, 0), ("timeover", 150, 0, 0)]),
    "dashForward": (False, [("crouch", 3, 0, 0), ("dash", 30, 0, 0), ("crouch", 10, 0, 0)]),
    "airDash": (False, [("jump-3", 5, 0, -60), ("air-dash", 30, 0, -60), ("fall", 25, 0, -40)]),
    "turn": (False, [("idle", 10, 0, 0)]),
    # the BLASTER phase change at 30% life: he clutches his head, and the armour comes on for good (HPA-1010 adds the
    # tint, aura and lit vents)
    "blasterClutch": (False, [("idle", 10, 0, 0), ("clutch-1", 25, 0, 0), ("clutch-2", 60, 0, 0), ("clutch-1", 15, 0, 0),
                              ("armed-idle", 30, 0, 0)]),
    "win": (False, [("idle", 20, 0, 0), ("win", 150, 0, 0)]),
}

# His basic attacks. A wind-up that matches a body drawing reuses it (the crouch for the butt-end jab). The kicks split the
# lance and every kick ends by joining it again (the idle drawing), as the game will until the chain's JOIN does it.
# Air attacks: his feet stay at the jump's top (AIR px up). The anchor is the middle of a drawing's lowest rows, and on
# airthrust-2 and the scissor those are blade tips below his feet, so their dy is that much lower (measured on the sprites:
# 89, 32 and 63 px). VAULT: the lance's planted blade stays on one spot, 100 px ahead of where he crouched (vault-1's anchor
# sits between his rear foot and that blade, vault-2's and vault-3's on the blade), and he lands past it.
# Effects (step 5, fx/): a frame's optional fifth element lists the effects it shows, each (effect, x, y, layer): x, y from
# where he starts the move, on the floor (+x toward the opponent, -y up), and layer back (behind the fighters) or front.
# Where an effect plays over a held drawing, the frame is split (`over`). The placements are a guide for the code tickets.
SCREEN = (-120, 520)  # the game screen's edges from his start in the skills preview (he starts 120 px from its left)


def fx(name, x, y, layer="front"):
    return [(name, x, y, layer)]


def over(img, ticks, dx, dy, every, effects):
    """The drawing held for ticks, split into frames of about `every` ticks, the i-th showing effects(i)."""
    n = max(1, round(ticks / every))
    return [(img, ticks // n + (i < ticks % n), dx, dy, effects(i)) for i in range(n)]


def lane(y):
    """CRASH INTRUDE's level lane line across the whole screen at height y."""
    return [("lane-level", x, y, "back") for x in range(SCREEN[0], SCREEN[1], 32)]


def beam(x0, y, f):
    """VOLTEKKA's beam from x0 (the flare's middle) to past the screen's right edge, frame f (1 or 2)."""
    n = -(-(SCREEN[1] - x0 - 34) // 32)
    return ([(f"beam-start-{f}", x0, y, "front")] + [(f"beam-mid-{f}", x0 + 34 + 32 * k, y, "front") for k in range(n)]
            + [(f"beam-end-{f}", x0 + 34 + 32 * n, y, "front")])


def arc(kind, x, y):
    """A slash arc's three frames over the strike drawing's first ticks (the rest of it shows none)."""
    return lambda i: fx(f"arc-{kind}-{i + 1}", x, y) if i < 3 else []


AIR = 80
AIR_THRUST = -(AIR - 89)
SCISSOR = (-(AIR - 32), -(AIR - 63))
VAULT = (20, 100)  # dx of vault-1 (its blade 80 px ahead of its anchor), and of vault-2 and vault-3
ATTACKS = {
    "punch1": (False, [("thrust-1", 10, 0, 0), ("thrust-2", 14, 0, 0), ("thrust-1", 8, 0, 0), ("idle", 6, 0, 0)]),
    "punch2": (False, [("tip-1", 10, 0, 0), ("tip-2", 14, 0, 0), ("tip-1", 8, 0, 0), ("idle", 6, 0, 0)]),
    "punch3": (False, [("slam-1", 16, 0, 0)] + over("slam-2", 28, 0, 0, 6, arc("long", 40, -150)) + [("idle", 10, 0, 0)]),
    "kick1": (False, [("lowcut-1", 4, 0, 0)] + over("lowcut-2", 8, 0, 0, 3, arc("short", 70, -85))
              + [("lowcut-1", 6, 0, 0), ("idle", 5, 0, 0)]),
    "kick2": (False, [("highcut-1", 5, 0, 0)] + over("highcut-2", 8, 0, 0, 3, arc("short", 45, -140))
              + [("highcut-1", 6, 0, 0), ("idle", 5, 0, 0)]),
    "kick3": (False, [("join-1", 6, 0, 0)] + over("join-2", 12, 0, 0, 4, lambda i: fx(f"spark-join-{i + 1}", 5, -88))
              + [("idle", 8, 0, 0)]),
    "crouchPunch": (False, [("crouch", 8, 0, 0), ("jab", 12, 0, 0), ("crouch", 8, 0, 0)]),
    "crouchKick": (False, [("sweep-1", 5, 0, 0), ("sweep-2", 10, 0, 0), ("sweep-1", 6, 0, 0), ("crouch", 6, 0, 0)]),
    "airPunch": (False, [("jump-3", 6, 0, -AIR), ("airthrust-1", 10, 0, -AIR), ("airthrust-2", 20, 0, AIR_THRUST),
                         ("fall", 20, 0, -60)]),
    "airKick": (False, [("jump-3", 6, 0, -AIR), ("scissor-1", 6, 0, SCISSOR[0]),
                        *over("scissor-2", 12, 0, SCISSOR[1], 4, arc("cross", 0, -45)),
                        ("fall", 20, 0, -60)]),
    "hitUp": (False, [("crouch", 6, 0, 0), ("vault-1", 10, VAULT[0], 0), ("vault-2", 10, VAULT[1], 0),
                      ("vault-3", 20, VAULT[1], 0), ("fall", 15, 120, -60), ("crouch", 6, 120, 0)]),
    "chuck": (False, [("pry-1", 10, 0, 0), ("pry-2", 12, 0, 0), ("pry-3", 20, 0, 0), ("idle", 10, 0, 0)]),
}

# His skills and supers (step 4), on the whole game screen with RYUKO standing in as the opponent 300 px ahead. The timing
# is the design's where it names one (JOIN blocked: open 0.6 s; LANCE WALL: 0.2 s to raise, 0.15 s to drop; the catch's
# 0.3 s freeze; VOLTEKKA's plates open 1.0 s; FLASHBACK's 0.4 s; PAYBACK's 0.4 s flash and 0.8 s open on a miss; BLASTER
# VOLTEKKA rises 1.2 s and lands open 0.8 s), else a first guess. A move that crosses the screen is a few frames at growing
# dx. OFF is a dx past the screen's edge: he is gone (CRASH INTRUDE's lanes, step 5, show where he comes back).
OFF = 900
SKILLS = {
    "lungeSplitJoin": (False, [("lunge-1", 10, 0, 0), ("lunge-2", 16, 40, 0), ("split-1", 8, 40, 0)]
                       + over("split-2", 14, 50, 0, 5, arc("cross", 90, -110))
                       + [("shears-1", 8, 50, 0), ("shears-2", 8, 60, 0)]
                       + over("shears-3", 16, 80, 0, 5, lambda i: fx(f"spark-join-{i + 1}", 205, -90) if i < 3 else [])
                       + [("idle", 12, 80, 0)]),
    "joinBlocked": (False, [("shears-1", 8, 0, 0), ("shears-2", 8, 10, 0), ("stuck", 60, 20, 0), ("idle", 10, 20, 0)]),
    # BACK steps past the opponent and stabs behind him without turning round; ROUND spins and strikes on both sides: the
    # middle drawing mirrored for a beat, so he faces away mid-spin
    "passBackRound": (False, [("pass-1", 8, 0, 0), ("pass-2", 14, 40, 0), ("back-1", 5, 200, 0), ("back-1", 5, 300, 0),
                              ("back-2", 16, 360, 0), ("back-3", 8, 360, 0), ("round-1", 6, 360, 0),
                              ("~round-2", 6, 360, 0), ("round-2", 4, 360, 0)]
                      + over("round-3", 16, 360, 0, 5, arc("long", 360, -140))
                      + [("idle", 12, 360, 0)]),
    # he leaps off the top; a lane line 0.5 s before each pass: at head height, along the floor, then the dive at where the
    # opponent stood
    "crashIntrude": (False, [("crash-1", 12, 0, 0), ("crash-2", 6, 0, -40), ("crash-2", 6, 0, -200),
                             ("crash-2", 50, OFF, 0, lane(-125))]
                     + [("crash-3", 3, x, -70) for x in (-250, -50, 150, 350, 550)] + [("crash-3", 50, OFF, 0, lane(-50))]
                     + [("crash-3", 3, x, 0) for x in (-250, -50, 150, 350, 550)]
                     + [("crash-3", 50, OFF, 0, fx("lane-dive", 310, 0, "back"))]
                     + [("crash-4", 6, 220, -260), ("crash-5", 8, 270, -120), ("crash-6", 8, 310, 0),
                        ("crash-6", 8, 330, 0), ("crash-7", 50, 340, 0), ("idle", 12, 340, 0)]),
    # LANCE WALL: the lance spins level, slanted, upright (wall-2/3/4) inside the disc; walking behind it adds wall-5
    "lanceWall": (True, [("wall-1", 20, 0, 0)]
                  + [(("wall-2", "wall-3", "wall-4")[i % 3], 4, 0, 0, fx(f"disc-{i % 4 + 1}", 30, -108)) for i in range(16)]
                  + [("wall-1", 15, 0, 0), ("idle", 20, 0, 0)]),
    "lanceWallWalk": (True, [(w, 4, 0, 0, fx(f"disc-{i + 1}", 30, -108))
                             for i, w in enumerate(("wall-2", "wall-3", "wall-4", "wall-5"))]),
    # the catch: the hard spark where the move stops on his shaft, then RIPOSTE
    "riposte": (False, over("riposte-1", 30, 0, 0, 6, lambda i: fx(f"spark-catch-{i + 1}", 60, -108) if i < 3 else [])
                + [("riposte-2", 8, 0, 0), ("riposte-3", 16, 30, 0), ("idle", 12, 30, 0)]),
    # FULL RECALL cuts every shot: the half in his left hand, and the cut mark over the shot (the game splits the shot)
    "cut": (False, [("cut-1", 6, 0, 0)]
            + over("cut-2", 12, 0, 0, 4, lambda i: fx(f"arc-short-{i + 1}", 40, -110) + fx(f"cutmark-{min(i + 1, 2)}", 130, -105))
            + [("idle", 8, 0, 0)]),
    # the crack at 30% life: the clutch (body set) while the ring closes on him for 0.8 s, the burst, and from then on the
    # BLASTER aura behind him; RYUKO, in reach and not guarding, is dazed (stars over her head)
    "crack": (False, [("idle", 10, 0, 0), ("clutch-1", 20, 0, 0)]
              + over("clutch-2", 80, 0, 0, 20, lambda i: fx(f"ring-{i + 1}", 10, -110))
              + over("burst", 40, 0, 0, 10, lambda i: fx(f"burst-{min(i + 1, 3)}", 0, -110) if i < 3 else [])
              + over("armed-idle", 120, 0, 0, 10, lambda i: fx(f"aura-{i % 4 + 1}", 0, 0, "back")
                     + fx(f"daze-{i % 4 + 1}", 300, -232))),
    "voltekka": (False, [("volt-1", 15, 0, 0), ("volt-2", 100, 0, 0)]
                 + over("volt-3", 60, 0, 0, 5, lambda i: beam(30, -125, i % 2 + 1))
                 + [("volt-4", 30, 0, 0), ("idle", 10, 0, 0)]),
    # one dashing cut per lit shard, here all three: he cuts his way through the opponent and stops behind them
    "flashback": (False, [("flash-1", 40, 0, 0)]
                  + [f for x in (110, 200, 290)
                     for f in [("flash-2", 5, x, 0)] + over("flash-3", 12, x + 40, 0, 4, arc("long", x + 40, -140))]
                  + [("flash-4", 30, 380, 0), ("idle", 12, 380, 0)]),
    "fullRecall": (False, [("recall-1", 20, 0, 0), ("recall-2", 60, 0, 0), ("idle", 12, 0, 0)]),
    # PAYBACK crosses the whole screen lance first, the streak behind him; a hit ends in the follow-through, a miss in the
    # skid, open 0.8 s
    "payback": (False, [("payback-1", 40, 0, 0)]
                + [("payback-2", 4, x, 0, fx(f"trail-{k + 1}", x - 30, -85, "back")) for k, x in enumerate((60, 200, 340))]
                + [("payback-3", 25, 400, 0), ("idle", 12, 400, 0)]),
    "paybackMiss": (False, [("payback-1", 40, 0, 0)]
                    + [("payback-2", 4, x, 0, fx(f"trail-{k % 3 + 1}", x - 30, -85, "back"))
                       for k, x in enumerate((60, 200, 340, 420))]
                    + [("payback-4", 80, 440, 0), ("idle", 12, 440, 0)]),
    # BLASTER only, so the aura is behind him throughout: he rises 1.2 s, bursts open and fires the rays, lands open 0.8 s
    "blasterVoltekka": (False, over("bv-1", 40, 0, -30, 10, lambda i: fx(f"aura-{i % 4 + 1}", 0, -30, "back"))
                        + over("bv-2", 80, 0, -80, 10, lambda i: fx(f"aura-{i % 4 + 1}", 0, -80, "back"))
                        + over("bv-3", 30, 0, -80, 10, lambda i: fx(f"rays-{i % 2 + 1}", 0, -195, "back"))
                        + over("bv-4", 100, 0, -80, 10, lambda i: fx(f"rays-{i % 2 + 1}", 0, -195, "back"))
                        + [("bv-1", 10, 0, -40)]
                        + over("bv-5", 80, 0, 0, 10, lambda i: fx(f"aura-{i % 4 + 1}", 0, 0, "back"))
                        + [("armed-idle", 12, 0, 0)]),
    "blasterAura": (True, [("armed-idle", 8, 0, 0, fx(f"aura-{k}", 0, 0, "back")) for k in (1, 2, 3, 4)]),
}

# --- the armour (step 6) --------------------------------------------------------------------------------------------------
# 5 Dec, the owner: his armour, helmet and lance show only while he attacks, defends or uses a skill. His body set is the
# plain boy; the step 2 drawings in the armour are kept as their armed- twins. Every attack and skill is drawn in the
# armour, so a body drawing in one is its armed- twin, the move opens with the set flash on his chest crystal (fx set-1, 2,
# 3, SET ticks each) and ends on the plain drawing with the flash played backwards as the armour goes. The guards flash
# the same way. From the crack at 30% life on (BLASTER) the armour stays on: the BLASTER moves keep armed-idle with no
# flash, and ARMED is his body set then (no guards: BLASTER cannot guard).
TWIN = {"idle", "idle-2", "idle-3", "walk-1", "walk-2", "walk-3", "jump-1", "jump-2", "jump-3", "fall", "crouch", "hit",
        "air-hit", "tumble", "fly", "down", "getup", "ko", "timeover", "dash", "air-dash", "win"}  # have an armed- twin
SET = 3
CHEST = (2, -114)  # his chest crystal from his anchor, standing (armed-idle -112, idle -116)
CROUCHED = -90  # crouched (armed-crouch; the crouch -83, sweep-1 -102)


def set_flash(back=False, y=CHEST[1]):
    """The set flash's frames (effect, ticks, x, y from his position): closing (the armour comes) or back (it goes)."""
    return [(f"set-{k}", SET, CHEST[0], y) for k in ((3, 2, 1) if back else (1, 2, 3))]


def overlay(frames, t0, seq):
    """frames with seq's effects shown one after another from tick t0, each at the position of the frame it falls on;
    a frame an effect starts or ends inside is split there."""
    marks, t = [], t0
    for name, n, x, y in seq:
        marks.append((t, t + n, name, x, y))
        t += n
    out, now = [], 0
    for img, ticks, dx, dy, *rest in frames:
        own = rest[0] if rest else []
        cuts = sorted({now, now + ticks} | {m for a, b, *_ in marks for m in (a, b) if now < m < now + ticks})
        for a, b in zip(cuts, cuts[1:]):
            extra = [(name, dx + x, dy + y, "front") for s, e, name, x, y in marks if s <= a < e]
            out.append((img, b - a, dx, dy, own + extra) if own or extra else (img, b - a, dx, dy))
        now += ticks
    return out


def armed(frames, flash=True, y=CHEST[1]):
    """A move in the armour: body drawings swapped for their armed- twins and, with flash, the set flash over its first
    frames and, after its last, the plain drawing (the last one's, else the idle) with the flash backwards, at height y
    (his chest crystal on those drawings). A move's own
    return to the idle stays plain: the armour goes as he comes back to the idle, never on armed-idle, whose guard
    stood 15 px lower than the old plain idle (review of 6 Dec)."""
    last, tail = frames[-1], 0
    if flash:
        while len(frames) > 1 and frames[-1][0] == "idle":
            last, tail, frames = frames[-1], tail + frames[-1][1], frames[:-1]
    out = [("armed-" + f[0] if f[0] in TWIN else f[0], *f[1:]) for f in frames]
    if not flash:
        return out
    end = sum(f[1] for f in frames)
    out = overlay(out + [(last[0] if last[0] in TWIN else "idle", 12 + tail, last[2], last[3])], 0, set_flash(y=y))
    return overlay(out, end, set_flash(back=True, y=y))


for clip, y in (("guard", -125), ("crouchGuard", -79), ("airGuard", -89)):  # the crystal on each guard drawing
    loop, frames = BODY[clip]
    BODY[clip] = (loop, overlay(overlay(frames, 0, set_flash(y=y)), frames[0][1], set_flash(back=True, y=y)))
loop, frames = BODY["blasterClutch"]
BODY["blasterClutch"] = (loop, overlay(frames, sum(f[1] for f in frames[:-1]), set_flash()))
for clip, (loop, frames) in ATTACKS.items():
    ATTACKS[clip] = (loop, armed(frames, y=CROUCHED if clip in ("crouchPunch", "crouchKick") else CHEST[1]))
for clip, (loop, frames) in SKILLS.items():
    if clip == "crack":  # plain until the burst, where the armour comes on for good
        i = next(k for k, f in enumerate(frames) if f[0] == "burst")
        SKILLS[clip] = (loop, overlay(frames, sum(f[1] for f in frames[:i]), set_flash()))
    else:  # the BLASTER moves and LANCE WALL's walk (held from LANCE WALL) keep the armour on: no flash
        SKILLS[clip] = (loop, armed(frames, flash=clip not in ("blasterVoltekka", "blasterAura", "lanceWallWalk")))
NO_GUARD = ("guard", "crouchGuard", "airGuard", "blasterClutch")
ARMED = {clip: (loop, armed(frames, flash=False)) for clip, (loop, frames) in BODY.items() if clip not in NO_GUARD}

CLIPS = {"body": BODY, "attacks": ATTACKS, "skills": SKILLS, "armed": ARMED}
