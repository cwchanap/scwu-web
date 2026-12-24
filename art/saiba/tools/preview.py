"""Build SAIBA's preview page (one self-contained HTML file): every clip at game size between RYUKO's and SHUWA's same clip
(for an attack, their own move on the button), and every drawing on a contact sheet with its anchor.

usage: python3 -I tools/preview.py [PAGE]   (default out/preview.html)
Reads her sprites/ and tools/clips.py, and RYUKO's and SHUWA's clips and sprites from src/game/generated and public/assets
(GENERATED and ASSETS point elsewhere). The page holds their sprites, so it stays in out/ and is never committed. Clips
whose drawings are not all made yet are left out and named.
"""
import base64
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from clips import CLIPS  # noqa: E402

ROOT = HERE.parent
REPO = ROOT.parent.parent
GEN = Path(os.environ.get("GENERATED", REPO / "src/game/generated"))
ASSETS = Path(os.environ.get("ASSETS", REPO / "public/assets"))
CAST = {"ryuko": "assets", "shuwa": "shuwa"}  # who -> their export in GENERATED
# what the cast plays from a script, not a clip: clip name -> the script for the same button or move. Chain steps 2 and 3
# skip the on-hit repeats (179, 187). 181+18 is punch 3 from its second landing: all of 181 holds through both hops.
SCRIPTS = {"punch1": "178", "punch2": "180", "punch3": "181+18", "kick1": "186", "kick2": "188", "kick3": "189",
           "crouchPunch": "185", "crouchKick": "194", "airPunch": "182", "airKick": "191", "hitUp": "200", "chuck": "196",
           "dashForward": "13", "airDash": "16"}
CLIP_NAMES = {"timeOver": "draw"}  # clips the cast's exports know by another name
LONGEST = 1500  # ms: a held frame shows this long before the clip starts again
GAP = 16  # px between two fighters' furthest reach, and at a card's edges

PAGE = """<!doctype html><meta charset="utf-8"><title>SAIBA animation preview</title>
<style>body{margin:24px;background:#1b2230;color:#e8e8f0;font:14px system-ui}h1,h2{font-weight:600}
.grid{display:flex;flex-wrap:wrap;gap:16px}
.card,.cell{background:#28589c;border-radius:6px;padding:8px}.card canvas,.cell img{image-rendering:pixelated;display:block}
.sheet{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end}.cell{position:relative}
.cell i{position:absolute;width:7px;height:7px;margin:-3px;border-radius:4px;background:#f33}</style>
<h1>SAIBA beside RYUKO and SHUWA, at game size</h1><div id="clips"></div><h2>Every drawing (red: its anchor)</h2>
<div class="sheet" id="sheet"></div><script>
const D=/*DATA*/null,img={},t0=performance.now(),cards=[];
for(const k in D.images){img[k]=new Image();img[k].src=D.images[k]}
for(const [g,rows] of Object.entries(D.groups)){const h=document.createElement('h2');h.textContent=g;const d=document.createElement('div');
 d.className='grid';clips.append(h,d);for(const r of rows){const c=document.createElement('div');c.className='card';c.textContent=r.name;
 const v=document.createElement('canvas');v.width=r.w;v.height=490;c.append(v);d.append(c);cards.push([v.getContext('2d'),r])}}
for(const s of D.sheet){const c=document.createElement('div');c.className='cell';const m=new Image();m.src=D.images['saiba/'+s.name];
 const a=document.createElement('i');a.style.left=8+s.anchor[0]+'px';a.style.top=8+s.anchor[1]+'px';c.append(m,a,s.name+' '+s.size.join(' x '));sheet.append(c)}
function at(fr,t){t%=fr.reduce((a,f)=>a+f.ms,0);for(const f of fr){if(t<f.ms)return f;t-=f.ms}}
(function draw(now){const t=(window.freeze??now-t0);for(const [x,r] of cards){x.clearRect(0,0,r.w,490);x.fillStyle='#183c70';x.fillRect(0,456,r.w,2);
 Object.entries(r.x).forEach(([w,cx])=>{const f=at(r[w],Math.max(0,t)),m=img[f.img];if(!m.complete)return;
 x.save();x.translate(cx,456);if(f.flip)x.scale(-1,1);x.drawImage(m,-f.ax,-f.ay);x.restore()})}requestAnimationFrame(draw)})(t0)
</script>"""


def uri(path):
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode()


def cast_clip(who, export, name, images):
    clip = export["scripts"].get(SCRIPTS[name]) if name in SCRIPTS else export["clips"].get(CLIP_NAMES.get(name, name))
    frames = []
    for f in (clip if isinstance(clip, list) else (clip or {}).get("frames", [])):
        png = ASSETS / who / f"{f['image']}.png"
        if not png.exists():  # a blank frame
            continue
        key = f"{who}/{f['image']}"
        images.setdefault(key, uri(png))
        frames.append(dict(img=key, ax=f["width"] // 2 - f["dx"], ay=f["height"] - f["dy"],
                           ms=min(f["duration"] * 10 or LONGEST, LONGEST), flip=bool(f.get("flip_x"))))
    return frames or None


def lay(row, widths):
    """Each fighter's origin x and the card's width, from how far the clip's frames reach to each side, so that none is
    cut off or drawn over another."""
    x, at = GAP, {}
    for who in ("ryuko", "saiba", "shuwa"):
        if not row.get(who):
            continue
        sides = [(f["ax"], widths[f["img"]] - f["ax"]) for f in row[who]]
        sides = [s[::-1] if f.get("flip") else s for f, s in zip(row[who], sides)]
        left = max(s[0] for s in sides)
        at[who] = x + left
        x += left + max(s[1] for s in sides) + GAP
    return at, x


def main(page=ROOT / "out/preview.html"):
    anchors = json.loads((ROOT / "sprites/anchors.json").read_text())
    here = {k: v for k, v in anchors.items() if (ROOT / "sprites" / f"{k}.png").exists()}
    if len(here) < len(anchors):
        print("not on disk (dvc pull art/saiba/sprites/*.png.dvc):", ", ".join(sorted(set(anchors) - set(here))))
    anchors = here
    images = {f"saiba/{k}": uri(ROOT / "sprites" / f"{k}.png") for k in anchors}
    exports = {who: json.loads((GEN / f"{name}.json").read_text()) for who, name in CAST.items()}
    groups, order = {}, []
    for group, clips in CLIPS.items():
        rows = groups[group] = []
        for name, frames in clips.items():
            missing = sorted({f[0] for f in frames} - set(anchors))
            if missing:
                print(f"{name}: left out, no {', '.join(missing)}")
                continue
            rows.append(dict(name=name, saiba=[
                dict(img=f"saiba/{k}", ax=anchors[k]["anchor"][0] - dx, ay=anchors[k]["anchor"][1] - dy, ms=min(t * 10, LONGEST))
                for k, t, dx, dy in frames], **{who: cast_clip(who, exports[who], name, images) for who in CAST}))
            order += [f[0] for f in frames]
    widths = {k: int.from_bytes(base64.b64decode(v.split(",")[1])[16:20], "big") for k, v in images.items()}  # PNG's IHDR
    for rows in groups.values():
        for row in rows:
            row["x"], row["w"] = lay(row, widths)
    sheet = [dict(name=k, **anchors[k]) for k in dict.fromkeys(order + list(anchors))]
    page = Path(page)
    page.parent.mkdir(parents=True, exist_ok=True)
    page.write_text(PAGE.replace("/*DATA*/null", json.dumps(dict(groups=groups, sheet=sheet, images=images))))
    print(page, round(page.stat().st_size / 1024), "KB")


if __name__ == "__main__":
    main(*sys.argv[1:2])
