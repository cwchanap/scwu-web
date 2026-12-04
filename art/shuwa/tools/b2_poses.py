"""Batch 2 (normals) pose table: key -> (RYUKO image, form, guide or free, canvas, pose text)."""
L, P = "1536x1024", "1024x1536"
# The crouching sweep lifts its boots off the ground at different moments, so the ground-contact anchor would make the
# body hop from frame to frame. These poses are anchored on the head instead: the anchor sits HEAD_TO_ANCHOR sprite px
# left of the head's centre, the same for each, so only the leg moves. A head the template cannot match (score under 0.6)
# gives no centre to anchor on, so that drawing keeps the feet anchor.
HEAD_ANCHORED = ("ck-95", "ck-96", "ck-97", "ck-98", "ck-99")
HEAD_TO_ANCHOR = 21
# The batch's median head scale by form, over the 35 drawings it had on 22 Nov. A drawing whose head the template can't
# match is cut at it. HPA-1359 retired 23 of them (his own attacks replaced them), which would move the median, so it is
# fixed here and the drawings left keep the size they were cut at.
MEDIAN = {"base": 0.99, "hero": 0.97}
POSES = {
    "p1-33": (33, "base", "guide", P, "quick karate chop: leaning into it, his free arm thrust straight forward at head height with a flat knife-hand, the lantern hand pulled back by his hip, front knee bent"),
    "p3-10": (10, "base", "guide", P, "big wind-up: stepping in low, body coiled, free hand drawn far back, about to strike hard"),
    "k1-71": (71, "base", "guide", P, "kick wind-up: standing on one leg, front knee raised high, arms up in a loose guard, the lantern still in his hand"),
    "k1-72": (72, "base", "guide", P, "front kick: standing on one leg, the front leg kicked straight forward at waist height with the sole of the boot forward, body leaning back slightly, arms back for balance"),
    "ak-85": (85, "hero", "free", P, "jump kick, leaving the ground: just off the floor in the air with both knees bent under him and the toes pointing down, arms flung out to the sides"),
    "ak-86": (86, "hero", "free", P, "jump kick wind-up: in the air with both knees tucked up to his chest, arms in a guard, feet off the ground"),
    "ak-87": (87, "hero", "free", P, "flying kick: in the air diving forward and down at a 45 degree angle, the front leg kicked straight down and forward, the back leg tucked, arms swept back, feet off the ground"),
    "ak-88": (88, "hero", "free", P, "flying kick, a beat after full stretch: still in the air diving forward and down, the front leg a little less straight than at full stretch with the knee slightly bent, the back leg tucked, arms swept back, feet off the ground"),
    "ck-95": (95, "hero", "free", L, "low sweep wind-up: crouched very low on one knee, one hand on the ground, the other leg pulled in"),
    "ck-96": (96, "hero", "free", L, "low sweep starting: crouched very low with one hand on the ground, the kicking leg just beginning to slide out forward, knee still well bent, boot a little off the ground"),
    "ck-97": (97, "hero", "free", L, "low sweep halfway: crouched very low with one hand on the ground, the kicking leg half extended forward along the ground, knee slightly bent"),
    "ck-98": (98, "hero", "free", L, "low sweep kick: crouched very low with one hand on the ground, the other leg kicked out straight forward along the ground"),
    "ck-99": (99, "hero", "free", L, "low sweep at its furthest point: the same low, compact crouch as a low sweep kick, body low with the head level, one hand on the ground, the other arm tucked in close, the kicking leg straight along the ground and stretched out only a little further than a normal sweep, the boot just off the ground with the toes up. Keep the whole figure small, with the head exactly the size of the head in image 1 and a wide margin of empty blue around it"),
    "ch-103": (103, "hero", "free", P, "grab: leaning forward with bent knees, both arms reaching straight forward at chest height with open hands to grab someone"),
    "ch-105": (105, "hero", "free", P, "holding: both hands clamped shut in front of his chest as if gripping someone's collar, pulling them close, knees bent. Draw only SHUWA"),
    "ch-104": (104, "hero", "free", P, "grab closing: leaning forward with bent knees, both arms forward at chest height, elbows bending as the half-closed hands pull in toward his chest. Draw only SHUWA"),
    "ct-107": (107, "hero", "free", P, "lifting throw, side view: both arms raised straight above his head as if holding someone up overhead, knees bent, leaning back. Draw only SHUWA, not the person he holds"),
    "ct-108": (108, "hero", "free", P, "spinning with arms raised, seen from behind: his back to the viewer, both arms raised straight above his head as if holding someone up overhead. Draw only SHUWA"),
    "ct-110": (110, "hero", "free", P, "spinning with arms raised, seen from the front: facing the viewer, both arms raised straight above his head as if holding someone up overhead. Draw only SHUWA"),
    "ct-111": (111, "hero", "free", P, "throw follow-through: one arm flung forward and up after hurling someone away, body leaning forward, the other arm back. Draw only SHUWA"),
    "hu-113": (113, "base", "guide", P, "rising wind-up: springing up out of a crouch, his free arm swinging upward"),
    "hu-115": (115, "hero", "free", P, "rising chop: leaping up, his front arm swinging upward with a flat knife-hand, body rising, toes leaving the ground"),
    "hu-114": (114, "hero", "free", P, "rising: standing tall on his toes, knees slightly bent, about to leap, his front arm swinging forward and up to shoulder height with a flat knife-hand, the other arm back"),
    "hu-116": (116, "hero", "free", P, "rising chop at the top: stretched upward, his front arm straight up above his head with a flat knife-hand, toes pushing off the ground"),
    "hu-117": (117, "hero", "free", P, "rising chop nearly at the top: his chopping arm raised high above his head, tilted a little forward of straight up, flat knife-hand, body stretched and leaning slightly forward, one knee lifting, toes of the other foot on the ground"),
}

BASE_ID = ("Image 1 is SHUWA, a fighter in the 2D fighting game SCWU. Keep his exact design: the same face, hair, silver hard hat "
           "with the tall fin, orange coveralls with white reflective stripes, dark harness straps holding the round blue chest lamp in "
           "the centre of his chest, grey gloves and boots, and the lantern in one hand; the same proportions (chibi, about 2.6 heads "
           "tall), colours, clean dark coloured outlines and flat two-tone cel shading.")
HERO_ID = ("Image 1 is SHUWA in his powered hero form, a fighter in the 2D fighting game SCWU: a chibi silver hero with red stripes, "
           "big yellow eyes, a fin on his head and a blue chest lamp in the centre of his chest. Keep his exact design, proportions, "
           "colours, clean dark coloured outlines and flat two-tone cel shading. He fights bare-handed.")
GUIDE = ("Image 2 is ONLY a pose and size guide: a pixel sprite of a different fighter. Do not copy that fighter's face, hair, cape, "
         "clothes, colours or pixel style, and ignore any drill, hammer, gun or machine part it has. Draw SHUWA in the same pose as "
         "image 2, at the same size and in the same place on the canvas, facing RIGHT, full body, on a plain flat blue background "
         "(#28589C) like image 1.")
FREE = ("Draw SHUWA in the pose below at the same size as in image 1 (same head size), in the same place on the canvas, facing RIGHT, "
        "full body, on a plain flat blue background (#28589C) like image 1.")
TAIL = "A flat cel illustration, not pixel art. No text, labels, ground shadow, motion lines or effects."


def prompt(key):
    n, form, how, size, pose = POSES[key]
    return "\n".join([BASE_ID if form == "base" else HERO_ID, GUIDE if how == "guide" else FREE, TAIL, f"POSE: {pose}."])
