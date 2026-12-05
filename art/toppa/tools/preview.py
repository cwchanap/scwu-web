"""Build TOPPA's preview page (one self-contained HTML file): every clip played at game size beside CHUNG's and SHUWA's
same clip, and every drawing on a contact sheet.

usage: python3 -I tools/preview.py [PAGE]   (default out/preview.html)
Reads her sprites/ and anchors.json, out/body-clips.json (tools/body.py), and CHUNG's and SHUWA's clips and sprites from
your checkout's src/game/generated and public/assets (GENERATED and ASSETS point elsewhere). The page holds their sprites,
so it stays in out/ and is never committed.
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
LONGEST = 1500  # ms: a held frame (a jump's fall, a lying pose) shows this long before the clip starts again
LABELS = {
    "idle": "Idle", "walk": "Walk", "backwalk": "Walk back", "jump": "Jump", "fall": "Fall", "land": "Land",
    "crouch": "Crouch", "guard": "Guard", "crouchGuard": "Crouch guard", "airGuard": "Air guard", "hit": "Hit",
    "hitHeavy": "Hit, heavy", "airHit": "Air hit", "launchAway": "Knocked away", "knockdown": "Knockdown",
    "getUp": "Get up", "launchUp": "Launched up", "ko": "KO", "timeOver": "Time over", "dashForward": "Dash forward",
    "dashBack": "Dash back", "turn": "Turn", "win": "Win",
}


def cast_clip(who, export, name, images):
    clip = export["clips"].get(name)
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
    clips = json.loads((ROOT / "out" / "body-clips.json").read_text())
    images = {f"toppa/{k}": uri_png(ROOT / "sprites" / f"{k}.png") for k in anchors}
    exports = {who: json.loads((GEN / f"{who}.json").read_text()) for who in CAST}
    rows = []
    for name, clip in clips.items():
        toppa = [dict(img=f"toppa/{f['image']}", ax=anchors[f["image"]]["anchor"][0] - f["dx"],
                      ay=anchors[f["image"]]["anchor"][1] - f["dy"], ms=min(f["ms"], LONGEST)) for f in clip["frames"]]
        row = dict(name=name, label=LABELS.get(name, name), loop=clip["loop"], toppa=toppa)
        for who in CAST:
            row[who] = cast_clip(who, exports[who], name, images)
        rows.append(row)
    order = list(dict.fromkeys([f["image"] for c in clips.values() for f in c["frames"]] + list(anchors)))
    sheet = [dict(name=k, img=f"toppa/{k}", w=anchors[k]["size"][0], h=anchors[k]["size"][1], ax=anchors[k]["anchor"][0],
                  ay=anchors[k]["anchor"][1]) for k in order]  # in the order her clips first show them
    data = dict(rows=rows, sheet=sheet, images=images, stage=uri_stage(ASSETS / "stages/gi/0.png"))
    tpl = (HERE / "preview.html").read_text()
    page = Path(page)
    page.parent.mkdir(parents=True, exist_ok=True)
    page.write_text(tpl.replace("/*DATA*/ null", json.dumps(data)))
    print(page, round(page.stat().st_size / 1024), "KB")


if __name__ == "__main__":
    main(*sys.argv[1:2])
