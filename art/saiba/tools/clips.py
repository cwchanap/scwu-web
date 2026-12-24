"""SAIBA's clips for the preview page: clip -> [(drawing, 10 ms ticks, dx, dy)].

dx, dy move a frame from its anchor (screen px, +x toward the opponent, +y down). The body clips use RYUKO's timing for the
same clip. The attacks' timing is a first guess: the game's own is the code ticket's work.
"""

AIR = -70
CLIPS = {
    "Body": {
        "idle": [("idle", 15, 0, 0), ("idle-2", 10, 0, 0), ("idle-3", 15, 0, 0), ("idle-2", 8, 0, 0)],
        "walk": [("walk-1", 13, 0, 0), ("walk-2", 13, 0, 0), ("walk-3", 13, 0, 0), ("walk-2", 13, 0, 0)],
        "backwalk": [("walk-2", 13, 0, 0), ("walk-3", 13, 0, 0), ("walk-2", 13, 0, 0), ("walk-1", 13, 0, 0)],
        "jump": [("jump-1", 8, 0, 0), ("jump-2", 13, 0, -20), ("jump-3", 20, 0, -60), ("fall", 40, 0, -30)],
        "land": [("crouch", 5, 0, 0), ("jump-1", 3, 0, 0)],
        "crouch": [("crouch", 35, 0, 0)],
        "guard": [("guard", 60, 0, 0), ("idle", 30, 0, 0)],
        "crouchGuard": [("crouch-guard", 60, 0, 0), ("crouch", 30, 0, 0)],
        "airGuard": [("air-guard", 50, 0, -40), ("fall", 30, 0, -40)],
        "hit": [("hit", 30, 0, 0), ("idle", 15, 0, 0)],
        "launchAway": [("air-hit", 6, 0, -20), ("tumble", 25, 0, -35), ("fly", 60, 0, -45)],
        "knockdown": [("tumble", 10, 0, 0), ("down", 50, 0, 0)],
        "getUp": [("down", 10, 0, 0), ("getup", 20, 0, 0), ("crouch", 10, 0, 0)],
        "ko": [("air-hit", 14, 0, -20), ("tumble", 25, 0, -35), ("fly", 30, 0, -45), ("tumble", 10, 0, 0),
               ("ko", 150, 0, 0)],
        "timeOver": [("crouch", 8, 0, 0), ("timeover", 150, 0, 0)],
        "dashForward": [("crouch", 3, 0, 0), ("dash", 30, 0, 0), ("crouch", 10, 0, 0)],
        "airDash": [("jump-3", 5, 0, -60), ("air-dash", 30, 0, -60), ("fall", 25, 0, -40)],
        "win": [("idle", 20, 0, 0), ("win", 150, 0, 0)],
    },
    "Basic attacks": {
        "punch1": [("sword1-1", 6, 0, 0), ("sword1-2", 12, 0, 0), ("sword1-1", 6, 0, 0), ("idle", 8, 0, 0)],
        "punch2": [("sword2-1", 8, 0, 0), ("sword2-2", 14, 0, 0), ("sword2-1", 7, 0, 0), ("idle", 8, 0, 0)],
        "punch3": [("sword3-1", 12, 0, 0), ("sword3-2", 20, 0, 0), ("sword3-1", 8, 0, 0), ("idle", 8, 0, 0)],
        "kick1": [("kick1-1", 5, 0, 0), ("kick1-2", 11, 0, 0), ("kick1-1", 6, 0, 0), ("idle", 8, 0, 0)],
        "kick2": [("kick2-1", 7, 0, 0), ("kick2-2", 14, 0, 0), ("kick2-1", 7, 0, 0), ("idle", 8, 0, 0)],
        "kick3": [("kick3-1", 9, 0, 0), ("kick3-2", 7, 0, 0), ("kick3-3", 18, 0, 0), ("idle", 12, 0, 0)],
        "crouchPunch": [("lowcut-1", 6, 0, 0), ("lowcut-2", 12, 0, 0), ("lowcut-1", 6, 0, 0),
                        ("crouch", 8, 0, 0)],
        "crouchKick": [("sweep-1", 7, 0, 0), ("sweep-2", 14, 0, 0), ("sweep-1", 7, 0, 0), ("crouch", 8, 0, 0)],
        "airPunch": [("jump-3", 6, 0, AIR), ("aircut-1", 8, 0, AIR), ("aircut-2", 18, 0, AIR),
                     ("fall", 20, 0, -50)],
        "airKick": [("jump-3", 6, 0, AIR), ("airheel-1", 8, 0, AIR), ("airheel-2", 18, 0, AIR),
                    ("fall", 20, 0, -50)],
        "hitUp": [("updraft-1", 9, 0, 0), ("updraft-2", 12, 0, -20), ("updraft-3", 24, 0, -80),
                  ("fall", 20, 0, -50)],
        "chuck": [("peace-1", 12, 0, 0), ("peace-2", 30, 0, 0), ("peace-3", 24, 0, 0), ("idle", 10, 0, 0)],
    },
}
