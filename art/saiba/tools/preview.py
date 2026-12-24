"""Build SAIBA's preview page (one self-contained HTML file): every clip at game size between RYUKO's and SHUWA's same clip
(for an attack, their own move on the button), every skill with its effects on the stage, RYUKO standing in as the opponent,
and every drawing and effect on a contact sheet with its anchor.

usage: python3 -I tools/preview.py [PAGE]   (default out/preview.html)
Reads her sprites/, fx/ and tools/clips.py, and RYUKO's and SHUWA's clips and sprites from src/game/generated and public/assets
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
from clips import CARRIED, CLIPS, FOE, LEFTWARD, SCENES, SKILLS  # noqa: E402

sys.path.insert(0, str(HERE.parent.parent / "shuwa/tools"))
from build_page import uri_stage  # noqa: E402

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
STAND = 170  # px from the left of the screen to where she stands in a skill
GAP = 16  # px between two fighters' furthest reach, and at a card's edges

PAGE = """<!doctype html><meta charset="utf-8"><title>SAIBA animation preview</title>
<style>body{margin:24px;background:#1b2230;color:#e8e8f0;font:14px system-ui}h1,h2{font-weight:600}
.grid{display:flex;flex-wrap:wrap;gap:16px}
.card,.cell{background:#28589c;border-radius:6px;padding:8px}.card canvas,.cell img{image-rendering:pixelated;display:block}
.sheet{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end}.cell{position:relative}
.cell i{position:absolute;width:7px;height:7px;margin:-3px;border-radius:4px;background:#f33}</style>
<h1>SAIBA beside RYUKO and SHUWA, at game size</h1><div id="clips"></div><h2>Every drawing (red: its anchor)</h2>
<div class="sheet" id="sheet"></div><h2>Every effect</h2><div class="sheet" id="fxsheet"></div><script>
const D=/*DATA*/null,img={},t0=performance.now(),cards=[];
for(const k in D.images){img[k]=new Image();img[k].src=D.images[k]}
for(const [g,rows] of Object.entries(D.groups)){const h=document.createElement('h2');h.textContent=g;const d=document.createElement('div');
 d.className='grid';clips.append(h,d);for(const r of rows){const c=document.createElement('div');c.className='card';c.textContent=r.name;
 const v=document.createElement('canvas');v.width=r.w;v.height=r.solo?480:490;c.append(v);d.append(c);cards.push([v.getContext('2d'),r])}}
for(const [id,dir] of [['sheet','saiba/'],['fxsheet','fx/']])for(const s of D[id]){const c=document.createElement('div');c.className='cell';const m=new Image();m.src=D.images[dir+s.name];
 const a=document.createElement('i');a.style.left=8+s.anchor[0]+'px';a.style.top=8+s.anchor[1]+'px';c.append(m,a,s.name+' '+s.size.join(' x '));document.getElementById(id).append(c)}
function at(fr,t){t%=fr.reduce((a,f)=>a+f.ms,0);for(const f of fr){if(t<f.ms)return f;t-=f.ms}}
const put=(x,f,px,py)=>{const m=img[f.img];if(!m||!m.complete)return;x.save();x.translate(Math.round(px),Math.round(py));if(f.flip)x.scale(-1,1);
 x.drawImage(m,-f.ax,-f.ay);x.restore()};
function path(p,t){let i=p.findIndex(q=>q[0]>t);if(i<0)i=p.length;if(!i)return p[0].slice(1);if(i==p.length)return p[i-1].slice(1);
 const [a,b]=[p[i-1],p[i]],k=(t-a[0])/(b[0]-a[0]);return [a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k]}
function solo(x,r,t){t%=r.ms;const X=D.stand,Y=424,W=img['fx/'+r.wind],slide=Math.floor(t*(r.wind=='gale'?.9:.4)%320);
 if(!img.stage.complete||!W.complete)return;x.drawImage(img.stage,0,24);x.drawImage(img.stage,0,0,640,24,0,0,640,24);
 for(let k=-1;k<3;k++){x.save();if(r.left){x.translate(640,0);x.scale(-1,1)}x.drawImage(W,k*320+slide,60);x.restore()}
 const [fx,fy]=path(r.path,t/10),things=back=>{for(const o of r.fx){const a=t/10-o.at;if(o.back!=back||a<0||a>=o.life)continue;const k=a/o.life;
  put(x,o.frames[Math.floor(a/o.each)%o.frames.length],X+o.x+(o.to[0]-o.x)*k,Y+o.y+(o.to[1]-o.y)*k)}};
 const f=at(r.saiba,t),him=()=>put(x,at(D.foe,t),X+fx,Y+fy);
 things(true);if(!r.left)him();if(f.img)put(x,f,X+f.dx,Y+f.dy);if(r.left)him();things(false)}
(function draw(now){const t=(window.freeze??now-t0);for(const [x,r] of cards){if(r.solo){solo(x,r,Math.max(0,t));continue}x.clearRect(0,0,r.w,490);x.fillStyle='#183c70';x.fillRect(0,456,r.w,2);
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


def solo(name, frames, things, anchors, fxa):
    """One skill's card, or None if a drawing it plays is not made yet."""
    def pic(key):
        flip, key = key.startswith("~"), key.lstrip("~")
        folder, at = ("fx", fxa[key]) if key in fxa else ("saiba", anchors[key])
        x, y = at["anchor"]
        return dict(img=f"{folder}/{key}", ax=x, ay=y, flip=flip)
    wind = "gale" if "gale" in name else "wind"
    names = [wind] + [f[0] for f in frames if f[0]] + [n for t in things for n in t["names"]]
    missing = sorted({n.lstrip("~") for n in names} - set(anchors) - set(fxa))
    if missing:
        print(f"{name}: left out, no {', '.join(missing)}")
        return None
    return dict(name=name, solo=True, w=640, wind=wind, left=name in LEFTWARD,
                path=CARRIED.get(name, [(0, FOE, 0)]), ms=10 * sum(f[1] for f in frames),
                saiba=[dict(pic(k) if k else {}, ms=t * 10, dx=dx, dy=dy) for k, t, dx, dy in frames],
                fx=[dict({k: v for k, v in t.items() if k != "names"}, frames=[pic(n) for n in t["names"]]) for t in things])


def on_disk(folder):
    """The anchors of the drawings in this folder that have been pulled or built. The rest are named."""
    anchors = json.loads((ROOT / folder / "anchors.json").read_text())
    here = {k: v for k, v in anchors.items() if (ROOT / folder / f"{k}.png").exists()}
    if len(here) < len(anchors):
        print(f"not on disk (dvc pull art/saiba/{folder}/*.png.dvc):", ", ".join(sorted(set(anchors) - set(here))))
    return here


def main(page=ROOT / "out/preview.html"):
    anchors = on_disk("sprites")
    images = {f"saiba/{k}": uri(ROOT / "sprites" / f"{k}.png") for k in anchors}
    fxa = on_disk("fx")
    images |= {f"fx/{k}": uri(ROOT / "fx" / f"{k}.png") for k in fxa}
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
    images["stage"] = uri_stage(ASSETS / "stages/gi/0.png")
    foe = [f | dict(flip=not f["flip"]) for f in cast_clip("ryuko", exports["ryuko"], "idle", images)]
    for group, clips in (("Skills and supers, with their effects", SKILLS), ("The wind", SCENES)):
        groups[group] = [r for name, (frames, things) in clips.items() if (r := solo(name, frames, things, anchors, fxa))]
        order += [f[0].lstrip("~") for name, (frames, _) in clips.items() for f in frames if f[0]]
    order = [k for k in order if k in anchors]
    sheet = [dict(name=k, **anchors[k]) for k in dict.fromkeys(order + list(anchors))]
    page = Path(page)
    page.parent.mkdir(parents=True, exist_ok=True)
    page.write_text(PAGE.replace("/*DATA*/null", json.dumps(dict(
        groups=groups, sheet=sheet, fxsheet=[dict(name=k, **v) for k, v in fxa.items()], images=images, foe=foe, stand=STAND))))
    print(page, round(page.stat().st_size / 1024), "KB")


if __name__ == "__main__":
    main(*sys.argv[1:2])
