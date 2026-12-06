"""Build DELTA's preview page (one self-contained HTML file): every clip played at game size beside RYUKO's and SHUWA's
same clip (for an attack, their own move on the same button), and every drawing on a contact sheet.

usage: python3 -I tools/preview.py [PAGE]   (default out/preview.html)
Reads only committed files of his (sprites/ and fx/, each with anchors.json, and the clips in tools/clips.py), and RYUKO's and SHUWA's
clips, scripts and sprites from your checkout's src/game/generated and public/assets (GENERATED and ASSETS point
elsewhere). The page holds their sprites, so it stays in out/ and is never committed.
"""
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "shuwa" / "tools"))
from build_page import uri_png, uri_stage  # noqa: E402

sys.path.insert(0, str(HERE))
from clips import CLIPS  # noqa: E402

ROOT = HERE.parent
REPO = ROOT.parent.parent
GEN = Path(os.environ.get("GENERATED", REPO / "src/game/generated"))
ASSETS = Path(os.environ.get("ASSETS", REPO / "public/assets"))
CAST = {"ryuko": "assets", "shuwa": "shuwa"}  # who -> their export in GENERATED (RYUKO's is assets.json)
# A move the cast plays from a script, not a clip: clip name -> RYUKO's script for the same button (SHUWA plays hers)
SCRIPTS = {"punch1": "178", "punch2": "179", "punch3": "180", "kick1": "186", "kick2": "187", "kick3": "188",
           "crouchPunch": "185", "crouchKick": "194", "airPunch": "182", "airKick": "191", "hitUp": "200", "chuck": "196"}
GROUPS = {"body": "Body set (step 2; plain since step 6: the armour flashes on only to guard)",
          "attacks": "Basic attacks (step 3): RYUKO and SHUWA play their own move on the button; his armour flashes on for "
                     "each and off after it",
          "skills": "Skills and supers (step 4) with their effects (step 5), on the stage with RYUKO standing in as his "
                    "opponent; the armour flashes on for each, and stays on from the crack (BLASTER)",
          "armed": "BLASTER body set (step 6): the armour stays on after the crack, so these are the step 2 drawings"}
SOLO = {"skills"}  # his own moves with no cast twin: played on the whole game screen, RYUKO standing in as the opponent
# a card: canvas size, the floor line, who stands where (x), where the stage's floor goes (its floor is 400 px down). His
# skills get the whole game screen (640 x 480 game px): CRASH INTRUDE, FLASHBACK and PAYBACK cross it.
VIEWS = {"cast": dict(w=510, h=420, floor=400, stage_y=0, who=["ryuko", "delta", "shuwa"], xs=[88, 255, 422]),
         "solo": dict(w=640, h=480, floor=424, stage_y=24, who=["delta", "foe"], xs=[120, 420])}
LONGEST = 1500  # ms: a held frame (a jump's fall, a lying pose) shows this long before the clip starts again
LABELS = {
    "idle": "Idle", "walk": "Walk", "backwalk": "Walk back", "jump": "Jump", "fall": "Fall", "land": "Land",
    "crouch": "Crouch", "guard": "Guard", "crouchGuard": "Crouch guard", "airGuard": "Air guard", "hit": "Hit",
    "hitHeavy": "Hit, heavy", "airHit": "Air hit", "launchAway": "Knocked away", "knockdown": "Knockdown",
    "getUp": "Get up", "launchUp": "Launched up", "ko": "KO", "timeOver": "Time over", "dashForward": "Dash",
    "airDash": "Air dash", "turn": "Turn", "blasterClutch": "BLASTER: the clutch at 30% life, the armour comes on for good", "win": "Win",
    "punch1": "Punch 1: Thrust", "punch2": "Punch 2: Other tip", "punch3": "Punch 3: Overhead slam",
    "kick1": "Kick 1: Low cut", "kick2": "Kick 2: High cut", "kick3": "Kick 3: Small JOIN",
    "crouchPunch": "Crouch punch: Butt-end jab", "crouchKick": "Crouch kick: Low sweep",
    "airPunch": "Air punch: Downward thrust", "airKick": "Air kick: Scissor", "hitUp": "Hit Up: VAULT",
    "chuck": "Chuck: PRY (the game draws the opponent)",
    "lungeSplitJoin": "LUNGE · SPLIT · JOIN", "joinBlocked": "JOIN blocked: stuck, open 0.6 s",
    "passBackRound": "PASS · BACK · ROUND", "crashIntrude": "CRASH INTRUDE: head height, floor, dive",
    "lanceWall": "LANCE WALL: raise, spin, drop", "lanceWallWalk": "LANCE WALL: walking behind it",
    "riposte": "RIPOSTE: the catch's answer", "cut": "Shot cut (FULL RECALL)", "crack": "The crack at 30% life, into BLASTER; RYUKO dazed",
    "voltekka": "VOLTEKKA", "flashback": "FLASHBACK: three lit shards", "fullRecall": "FULL RECALL",
    "payback": "PAYBACK: hit", "paybackMiss": "PAYBACK: miss, open 0.8 s", "blasterVoltekka": "BLASTER VOLTEKKA",
    "blasterAura": "BLASTER aura (the game adds the tint and lit vents)",
}


def cast_clip(who, export, name, images):
    clip = export["scripts"].get(SCRIPTS[name]) if name in SCRIPTS else export["clips"].get(name)
    if clip is None:
        return None
    frames = []
    for f in clip if isinstance(clip, list) else clip["frames"]:
        png = ASSETS / who / f"{f['image']}.png"
        if not png.exists():  # a blank frame (no image)
            continue
        key = f"{who}/{f['image']}"
        images.setdefault(key, uri_png(png))
        ms = f["duration"] * 10 or LONGEST
        frames.append(dict(img=key, ax=f["width"] // 2 - f["dx"], ay=f["height"] - f["dy"], ms=min(ms, LONGEST),
                           flip=bool(f.get("flip_x"))))
    return frames or None


def main(page=ROOT / "out" / "preview.html"):
    anchors = json.loads((ROOT / "sprites" / "anchors.json").read_text())
    images = {f"delta/{k}": uri_png(ROOT / "sprites" / f"{k}.png") for k in anchors}
    fxa = json.loads((ROOT / "fx" / "anchors.json").read_text())
    images.update({f"fx/{k}": uri_png(ROOT / "fx" / f"{k}.png") for k in fxa})
    exports = {who: json.loads((GEN / f"{name}.json").read_text()) for who, name in CAST.items()}
    groups, order = [], []
    foe = [dict(f, flip=not f["flip"]) for f in cast_clip("ryuko", exports["ryuko"], "idle", images)]
    for batch, title in GROUPS.items():
        if batch not in CLIPS:  # a step not drawn yet
            continue
        rows = []
        for name, (loop, frames) in CLIPS[batch].items():
            # each frame (drawing, 10 ms ticks, dx, dy[, effects]), ~drawing mirrored about its anchor; a drawing or effect
            # missing from sprites/ or fx/ stops here
            delta = [dict(img=f"delta/{img.lstrip('~')}", flip=img[0] == "~",
                          ax=anchors[img.lstrip("~")]["anchor"][0] + (dx if img[0] == "~" else -dx),
                          ay=anchors[img.lstrip("~")]["anchor"][1] - dy, ms=min(t * 10, LONGEST),
                          fx=[dict(img=f"fx/{e}", ax=fxa[e]["anchor"][0] - x, ay=fxa[e]["anchor"][1] - y, front=layer == "front")
                              for e, x, y, layer in (rest[0] if rest else [])])
                     for img, t, dx, dy, *rest in frames]
            row = dict(name=name, label=LABELS.get(name, name), loop=loop, delta=delta, solo=batch in SOLO)
            if batch in SOLO:
                row["foe"] = foe
            else:
                for who in CAST:
                    row[who] = cast_clip(who, exports[who], name, images)
            rows.append(row)
            order += [f[0].lstrip("~") for f in frames]
        groups.append(dict(title=title, rows=rows, view=VIEWS["solo" if batch in SOLO else "cast"]))
    order = list(dict.fromkeys(order + list(anchors)))  # the contact sheet in the order his clips first show them
    sheet = [dict(name=k, img=f"delta/{k}", w=anchors[k]["size"][0], h=anchors[k]["size"][1], ax=anchors[k]["anchor"][0],
                  ay=anchors[k]["anchor"][1]) for k in order]
    fxsheet = [dict(name=k, img=f"fx/{k}", w=v["size"][0], h=v["size"][1], ax=v["anchor"][0], ay=v["anchor"][1])
               for k, v in fxa.items()]
    data = dict(groups=groups, sheet=sheet, fxsheet=fxsheet, images=images, stage=uri_stage(ASSETS / "stages/gi/0.png"))
    tpl = (HERE / "preview.html").read_text()
    page = Path(page)
    page.parent.mkdir(parents=True, exist_ok=True)
    page.write_text(tpl.replace("/*DATA*/ null", json.dumps(data)))
    print(page, round(page.stat().st_size / 1024), "KB")


if __name__ == "__main__":
    main(*sys.argv[1:2])
