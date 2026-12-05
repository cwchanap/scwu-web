"""DELTA's clips for the preview page, by batch: clip -> (loop, [(drawing, 10 ms ticks, dx, dy)]).

dx, dy move a frame from its anchor (screen px, +x toward the opponent, +y down), as RYUKO's shakes and hops do. Timing is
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
    "guard": (True, [("guard", 28, 0, 0)]),
    "crouchGuard": (True, [("crouch-guard", 28, 0, 0)]),
    "airGuard": (True, [("air-guard", 23, 0, -40)]),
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
    # the BLASTER phase change at 30% life: he clutches his helmet (HPA-1010 adds the tint, aura and lit vents)
    "blasterClutch": (False, [("idle", 10, 0, 0), ("clutch-1", 25, 0, 0), ("clutch-2", 60, 0, 0), ("clutch-1", 15, 0, 0),
                              ("idle", 10, 0, 0)]),
    "win": (False, [("idle", 20, 0, 0), ("win", 150, 0, 0)]),
}

# His basic attacks. A wind-up that matches a body drawing reuses it (the crouch for the butt-end jab). The kicks split the
# lance and every kick ends by joining it again (the idle drawing), as the game will until the chain's JOIN does it.
# Air attacks: his feet stay at the jump's top (AIR px up). The anchor is the middle of a drawing's lowest rows, and on
# airthrust-2 and the scissor those are blade tips below his feet, so their dy is that much lower (measured on the sprites:
# 68, 10 and 80 px). VAULT: the lance's planted blade stays on one spot, 100 px ahead of where he crouched (vault-1's anchor
# sits between his rear foot and that blade, vault-2's and vault-3's on the blade), and he lands past it.
AIR = 80
AIR_THRUST = -(AIR - 68)
SCISSOR = (-(AIR - 10), -(AIR - 80))
VAULT = (26, 100)  # dx of vault-1, and of vault-2 and vault-3
ATTACKS = {
    "punch1": (False, [("thrust-1", 10, 0, 0), ("thrust-2", 14, 0, 0), ("thrust-1", 8, 0, 0), ("idle", 6, 0, 0)]),
    "punch2": (False, [("tip-1", 10, 0, 0), ("tip-2", 14, 0, 0), ("tip-1", 8, 0, 0), ("idle", 6, 0, 0)]),
    "punch3": (False, [("slam-1", 16, 0, 0), ("slam-2", 20, 0, 0), ("slam-2", 8, 0, 0), ("idle", 10, 0, 0)]),
    "kick1": (False, [("lowcut-1", 4, 0, 0), ("lowcut-2", 8, 0, 0), ("lowcut-1", 6, 0, 0), ("idle", 5, 0, 0)]),
    "kick2": (False, [("highcut-1", 5, 0, 0), ("highcut-2", 8, 0, 0), ("highcut-1", 6, 0, 0), ("idle", 5, 0, 0)]),
    "kick3": (False, [("join-1", 6, 0, 0), ("join-2", 12, 0, 0), ("idle", 8, 0, 0)]),
    "crouchPunch": (False, [("crouch", 8, 0, 0), ("jab", 12, 0, 0), ("crouch", 8, 0, 0)]),
    "crouchKick": (False, [("sweep-1", 5, 0, 0), ("sweep-2", 10, 0, 0), ("sweep-1", 6, 0, 0), ("crouch", 6, 0, 0)]),
    "airPunch": (False, [("jump-3", 6, 0, -AIR), ("airthrust-1", 10, 0, -AIR), ("airthrust-2", 20, 0, AIR_THRUST),
                         ("fall", 20, 0, -60)]),
    "airKick": (False, [("jump-3", 6, 0, -AIR), ("scissor-1", 6, 0, SCISSOR[0]), ("scissor-2", 12, 0, SCISSOR[1]),
                        ("fall", 20, 0, -60)]),
    "hitUp": (False, [("crouch", 6, 0, 0), ("vault-1", 10, VAULT[0], 0), ("vault-2", 10, VAULT[1], 0),
                      ("vault-3", 20, VAULT[1], 0), ("fall", 15, 120, -60), ("crouch", 6, 120, 0)]),
    "chuck": (False, [("pry-1", 10, 0, 0), ("pry-2", 12, 0, 0), ("pry-3", 20, 0, 0), ("idle", 10, 0, 0)]),
}

CLIPS = {"body": BODY, "attacks": ATTACKS}
