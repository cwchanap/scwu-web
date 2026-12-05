"""Build TOPPA's preview page (one self-contained HTML file): every body clip and attack played at game size beside CHUNG's
and SHUWA's same clip or move, every skill and super on a stage with CHUNG standing in as her opponent, and every drawing on a
contact sheet, with every effect (step 5) on a sheet of its own.

usage: python3 -I tools/preview.py [PAGE]   (default out/preview.html)
Reads her sprites/ and anchors.json, out/<batch>-clips.json of every batch built so far (tools/build.py), and CHUNG's and
SHUWA's clips, scripts and sprites from your checkout's src/game/generated and public/assets (GENERATED and ASSETS point
elsewhere). The page holds their sprites, so it stays in out/ and is never committed.
"""
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "shuwa" / "tools"))
from build_page import uri_png, uri_stage  # noqa: E402

ROOT = HERE.parent
REPO = ROOT.parent.parent
GEN = Path(os.environ.get("GENERATED", REPO / "src/game/generated"))
ASSETS = Path(os.environ.get("ASSETS", REPO / "public/assets"))
CAST = ["chung", "shuwa"]
# A move the cast plays from a script, not a clip: clip name -> the fighter's script (CHUNG's P, K, Chuck, Hit Up and dash
# commands and their chain steps; SHUWA's are RYUKO's, whose actions he plays).
SCRIPTS = {
    "chung": {"punch1": "181", "punch2": "183", "punch3": "184", "kick1": "192", "kick2": "194", "kick3": "195",
              "crouchPunch": "204", "crouchKick": "206", "airPunch": "208", "airKick": "211", "hitUp": "215",
              "chuck": "221", "dashForward": "13", "dashBack": "14"},
    "shuwa": {"punch1": "178", "punch2": "179", "punch3": "180", "kick1": "186", "kick2": "187", "kick3": "188",
              "crouchPunch": "185", "crouchKick": "194", "airPunch": "182", "airKick": "191", "hitUp": "200",
              "chuck": "196"},
}
GROUPS = {"body": "Body set (step 2)", "attacks": "Basic attacks (step 3)", "skills": "Skills and supers, with their effects (steps 4 and 5)"}
SOLO = {"skills"}  # her own moves with no cast twin: played on the stage, CHUNG standing in as the opponent
# what a card shows: canvas size, the floor line, who stands where (x), where the stage's floor goes. Her skills get the whole
# game screen (640 x 480 game px), so GIGA DRILL BREAK's screen-high drill fits.
VIEWS = {"cast": dict(w=510, h=270, floor=250, stage_y=-150, who=["chung", "toppa", "shuwa"], xs=[88, 255, 422], cut=None),
         "solo": dict(w=640, h=480, floor=424, stage_y=0, who=["toppa", "foe"], xs=[200, 350], cut=8)}
LONGEST = 1500  # ms: a held frame (a jump's fall, a lying pose) shows this long before the clip starts again
LABELS = {
    "idle": "Idle", "walk": "Walk", "backwalk": "Walk back", "jump": "Jump", "fall": "Fall", "land": "Land",
    "crouch": "Crouch", "guard": "Guard", "crouchGuard": "Crouch guard", "airGuard": "Air guard", "hit": "Hit",
    "hitHeavy": "Hit, heavy", "airHit": "Air hit", "launchAway": "Knocked away", "knockdown": "Knockdown",
    "getUp": "Get up", "launchUp": "Launched up", "ko": "KO", "timeOver": "Time over", "dashForward": "Dash forward",
    "dashBack": "Dash back", "turn": "Turn", "win": "Win",
    "punch1": "Punch 1: wrench tap", "punch2": "Punch 2: wrench backhand", "punch3": "Punch 3: hand drill jab",
    "kick1": "Kick 1: shin kick", "kick2": "Kick 2: toe stomp", "kick3": "Kick 3: TOP SPIN",
    "crouchPunch": "Crouch punch: ankle drill", "crouchKick": "Crouch kick: slide tackle",
    "airPunch": "Air punch: wrench overhead", "airKick": "Air kick: BOOT BOUNCE", "hitUp": "Hit Up: HARD HAT",
    "chuck": "Chuck: SCREW-IN",
    "bore": "BORE", "moleRun": "MOLE RUN", "moleBlocked": "MOLE RUN, blocked", "moleNoHole": "MOLE RUN, no hole",
    "drillPackBlast": "DRILL \u00b7 PACK \u00b7 BLAST", "digDigToppa": "DIG \u00b7 DIG \u00b7 TOPPA!",
    "digBlocked": "DIG \u00b7 DIG \u00b7 TOPPA!, blocked", "gigaDrill1": "GIGA DRILL, 1 stock",
    "gigaDrill2": "GIGA DRILL, 2 stocks", "gigaDrill3": "GIGA DRILL BREAK, 3 stocks", "fireInTheHole": "FIRE IN THE HOLE",
    "fireLob": "FIRE IN THE HOLE, no hole", "spiralOn": "SPIRAL ON",
    "spiralForm": "SPIRAL form: the aura round her",
}


def cast_clip(who, export, name, images):
    key = SCRIPTS[who].get(name)
    clip = export["scripts"].get(key) if key else export["clips"].get(name)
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
    images = {f"toppa/{k}": uri_png(ROOT / "sprites" / f"{k}.png") for k in anchors}
    fxa = json.loads((ROOT / "fx" / "anchors.json").read_text()) if (ROOT / "fx" / "anchors.json").exists() else {}
    images.update({f"fx/{k}": uri_png(ROOT / "fx" / f"{k}.png") for k in fxa})
    exports = {who: json.loads((GEN / f"{who}.json").read_text()) for who in CAST}
    groups, order = [], []
    for batch, title in GROUPS.items():
        path = ROOT / "out" / f"{batch}-clips.json"
        if not path.exists():
            continue
        rows = []
        foe = [dict(f, flip=not f["flip"]) for f in cast_clip("chung", exports["chung"], "idle", images)]
        for name, clip in json.loads(path.read_text()).items():
            toppa = [dict(img=None, ax=0, ay=0, ms=f["ms"]) if f["image"] == "-" else  # a blank frame: under the floor
                     dict(img=f"toppa/{f['image']}", ax=anchors[f["image"]]["anchor"][0] - f["dx"],
                          ay=anchors[f["image"]]["anchor"][1] - f["dy"], ms=min(f["ms"], LONGEST)) for f in clip["frames"]]
            for t, f in zip(toppa, clip["frames"]):
                t["fx"] = [dict(img=f"fx/{e['image']}", ax=fxa[e["image"]]["anchor"][0] - e["x"],
                                ay=fxa[e["image"]]["anchor"][1] - e["y"], front=e["layer"] == "front")
                           for e in f.get("fx", []) if e["image"] in fxa]
            row = dict(name=name, label=LABELS.get(name, name), loop=clip["loop"], toppa=toppa, solo=batch in SOLO)
            if batch in SOLO:
                row["foe"] = foe
            else:
                for who in CAST:
                    row[who] = cast_clip(who, exports[who], name, images)
            rows.append(row)
            order += [f["image"] for f in clip["frames"] if f["image"] != "-"]
        groups.append(dict(title=title, rows=rows, view=VIEWS["solo" if batch in SOLO else "cast"]))
    order = list(dict.fromkeys(order + list(anchors)))  # the contact sheet in the order her clips first show them
    sheet = [dict(name=k, img=f"toppa/{k}", w=anchors[k]["size"][0], h=anchors[k]["size"][1], ax=anchors[k]["anchor"][0],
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
