"""SAIBA's clips for the preview page: clip -> [(drawing, 10 ms ticks, dx, dy)], and her skills with their effects (SKILLS).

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

# --- skills and supers ----------------------------------------------------------------------------------------------------
# skill -> (her frames as above, a ~drawing mirrored and None for off the screen; the things that play with her). The wind
# blows to the right and the opponent stands FOE px that way, but for SANCTUS (LEFTWARD): there he stands upwind of her, so the
# wind blows to the left. Times are the design's where it names one, else a first guess: SCWU-31 sets them.
FOE = 300
HEART = -118  # the middle of her body
ARM = -152  # her shoulder, as she hovers
BLADE = -157  # her level blade on `gone-2`


def fx(names, at, each, x, y, to=None, life=None, back=False):
    """Drawings (effects, cats, birds) that play as one object from tick `at`: `each` ticks a frame, looping for `life` ticks
    (default: once), moving from (x, y) to `to`, behind her with back."""
    names = names.split() if isinstance(names, str) else names
    return dict(names=names, at=at, each=each, life=life or each * len(names), x=x, y=y, to=to or (x, y), back=back)


def run(name, first, last=None):
    return [f"{name}-{k}" for k in range(first, last + 1)] if last else [f"{name}-{k}" for k in range(1, first + 1)]


def skill(frames, *things):
    """The skill between two moments of her everyday idle: the flash as it starts, the feathers as it ends."""
    end = 12 + sum(f[1] for f in frames)
    x = frames[-1][2]
    things = [t | dict(at=t["at"] + 12) for t in things]
    return [("idle", 12, 0, 0), *frames, ("idle", 40, x, 0)], [
        fx(run("change", 3), 8, 4, 0, HEART), *things, fx(run("back", 3), end - 2, 6, x, HEART),
        *(fx(run("feather", 4), end + 6 + 5 * k, 7, x + a, HEART + b, (x + a + 50, HEART + b + 90), 34)
          for k, (a, b) in enumerate(((-60, -50), (10, -90), (50, -20))))]


def trail(x0, x1, at, each):
    """GONE's trail from where she started: a piece each 32 px, each one laid as she passes and then fading."""
    n = (x1 - x0) // 32
    return [fx("trail-tail", at, 18, x0, BLADE, back=True)] + [
        fx(run("trail", 3), at + each * k // n, 7, x0 + 32 * k, BLADE, back=True) for k in range(n)]


def gust(at, life):
    """SANCTUS: the floor from the screen's edge to her arms."""
    return [fx(run("~gust", 2), at, 4, x, 0, life=life, back=True) for x in range(500, 116, -64)] + [
        fx(run("~gust-curl", 2), at, 4, 116, 0, life=life)]


LEFTWARD = {"SANCTUS"}
# where the opponent is carried: (tick, x, y) from her, from one to the next in a straight line
CARRIED = {"SANCTUS": [(0, FOE, 0), (26, FOE, 0), (56, 84, -14), (76, 84, -40), (184, 84, -40), (192, 60, -60),
                       (206, -60, -250), (232, -200, 0)]}
SKILLS = {
    "BE STILL": skill([("still-1", 20, 0, 0), ("still-2", 50, 0, 0)]),
    "CUT · CUT · GONE": skill(
        [("cut1-1", 9, 0, 0), ("cut1-2", 16, 0, 0), ("cut2-1", 9, 0, 0), ("cut2-2", 16, 0, 0), ("gone-1", 14, 0, 0)]
        + [("gone-2", 4, x, 0) for x in (60, 150, 240, 330, 400)] + [("gone-3", 50, 420, 0)],
        fx(run("arc-short", 3), 9, 4, 10, ARM), fx(run("arc-rise", 3), 34, 4, 10, ARM + 20), *trail(40, 392, 64, 20)),
    "KURO · SHIRO · BOTH": skill(
        [("kuro-1", 12, 0, 0), ("kuro-2", 40, 0, 0), ("shiro-1", 12, 0, 0), ("shiro-2", 100, 0, 0)],
        fx(run("cloud", 3), 14, 5, 60, -2, (260, -2), 34), fx(run("kuro-run", 2), 14, 6, 60, -4, (260, -4), 34),
        fx(run("cloud", 3), 66, 5, 70, -120, (180, -210), 16), fx(run("shiro-leap", 2), 66, 8, 70, -122, (180, -212), 16),
        fx(run("cloud", 3), 82, 5, 180, -210, (270, -170), 12), fx(["shiro-leap-2"], 82, 12, 180, -212, (270, -172), 12),
        fx(run("kuro-cling", 2), 94, 6, FOE - 24, -70, life=70), fx(run("shiro-cling", 2), 94, 6, FOE + 14, -160, life=70)),
    "ADVENT": skill(
        [("advent-1", 14, 0, -10)] + [("advent-2", 4, x, y) for x, y in ((60, -40), (170, -90), (300, -150), (430, -220))]
        + [(None, 24, 0, 0)] + [("advent-3", 5, -70, y) for y in (-330, -240, -150)]
        + [("advent-4", 7, -70, -60), ("advent-5", 50, -70, 0), ("advent-6", 12, -70, 0)],
        fx(["shaft-1"], 14, 8, -70, 0, back=True), fx(run("shaft", 2, 3), 22, 4, -70, 0, life=56, back=True),
        fx(["shaft-4"], 78, 10, -70, 0, back=True)),
    "OVERSHADOW": skill(
        [("shadow-1", 40, 0, 0), ("shadow-2", 8, 40, -60), ("shadow-3", 8, 170, -190), ("shadow-3", 8, 300, -190),
         ("~shadow-4", 10, 420, 0), ("~shadow-5", 30, 410, 0)],
        fx(run("feather", 4), 42, 6, 40, -160, (120, -40), 40), fx(run("feather", 4), 50, 6, 170, -260, (250, -120), 40),
        fx(run("~arc-long", 3), 74, 4, 400, -120)),
    "CYFLASH": skill(
        [("cyflash-1", 50, 0, 0), ("cyflash-2", 24, 0, -14), ("cyflash-3", 40, 0, 0)],
        fx(run("ring", 3), 50, 5, 0, HEART), fx(run("ring-fly", 3), 65, 4, 60, HEART, (640, HEART), 58)),
    "AKASHIC BUSTER": skill(
        [("circle-1", 10, 0, 0), ("circle-2", 10, 0, 0), ("circle-3", 12, 0, 0), ("bird-1", 14, 0, 0), ("bird-2", 50, 0, 0),
         ("dive-1", 10, 0, 0), ("dive-2", 8, 30, -20), ("dive-3", 5, 80, -10), (None, 9, 0, 0),
         ("dive-4", 16, 330, -40), ("dive-5", 24, 400, -20)],
        fx(run("seal", 3), 0, 10, 118, ARM + 20), fx(run("seal", 4, 5), 30, 6, 118, ARM + 20, life=50),
        fx(run("fire", 3), 52, 7, 130, ARM + 20, (320, ARM + 20), 78), fx(run("silver", 2), 119, 5, 130, -165, (300, -150), 9),
        fx(run("change", 2, 3), 128, 6, 330, ARM + 20)),
    "FEAR NOT": skill(
        [("fear-1", 24, 0, 0), ("fear-2", 36, 0, -12), ("fear-3", 30, 0, -20), ("fear-4", 30, 0, 0)],
        *(fx([f"glory-{k + 1}"], 15 * k, 15, 0, -2, back=True) for k in range(4)),
        fx(run("glory-burst", 3), 60, 9, 0, -2)),
    "COSMO NOVA": skill(
        [("nova-1", 14, 0, -20), ("nova-1", 14, 0, -60), ("nova-2", 72, 0, -90), ("nova-3", 16, 0, -96), ("nova-4", 12, 0, -90),
         ("nova-5", 60, 0, -84), ("nova-1", 10, 0, -40), ("nova-6", 80, 0, 0)],
        *(fx(run("light", 3), 14, 6, x, y, (0, -372), 60) for x, y in ((-150, -300), (-90, -400), (90, -400), (150, -300))),
        fx(["ball-1"], 74, 14, 0, -372), fx(["ball-2"], 88, 14, 0, -372), fx(run("ball", 3, 6), 102, 5, 0, -372, (0, -372), 12),
        fx(run("ball", 3, 6), 114, 5, 0, -372, (120, -112), 14), fx(run("ball", 3, 6), 128, 5, 120, -112, (620, -112), 70)),
    "SANCTUS": skill(
        [("sanctus-1", 12, 0, 0), ("sanctus-2", 34, 0, 0), ("sanctus-3", 16, 0, 0), ("sanctus-4", 14, 0, 0),
         ("sanctus-5", 44, 0, 0), ("sanctus-6", 44, 0, -8), ("sanctus-7", 14, 0, 0), ("sanctus-8", 30, 0, 0),
         ("sanctus-9", 24, 0, 0)],
        *gust(12, 34), *(fx(run(f"pillar-{k + 1}", 3), t, 7, 84, 0) for k, t in enumerate((78, 106, 136)))),
}
SCENES = {  # the wind over the whole stage, and what stays on her in her everyday look
    "The wind": ([("idle", 200, 0, 0)], [fx(run("feather", 4), 12 * k, 8, -140 + 90 * k, -300 + 40 * (k % 3), (60 + 90 * k, -60),
                                            100) for k in range(5)]),
    "The gale": ([("idle", 200, 0, 0)], [fx(run("halo", 2), 0, 12, 4, -252, life=200)]
                 + [fx(run("feather", 4), 12 * k, 6, -140 + 90 * k, -300 + 40 * (k % 3), (240 + 90 * k, -90), 70)
                    for k in range(8)]),
}
