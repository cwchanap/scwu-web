"""Pull what TOPPA's pose guides need out of the game's export into out/data/ (never committed).

usage: python3 -I tools/donor_data.py GENERATED_DIR OUT_DIR
Her pose and size guide is CHUNG (his 182 px idle is the cast's closest to her 178). Writes chung.json: "frames" maps each
of his images to its offset and size (dx, dy, w, h) where it first appears (clips, then scripts: a body pose's guide stands
where his body clip puts it), "idle" his idle frame.
"""
import json
import sys
from pathlib import Path

DONORS = ["chung"]


def main(gen, out):
    gen, out = Path(gen), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    for who in DONORS:
        export = json.loads((gen / f"{who}.json").read_text())
        order = [c if isinstance(c, dict) else {"frames": c} for c in export["clips"].values()] + list(export["scripts"].values())
        frames = {}
        for s in order:
            for f in s["frames"]:
                frames.setdefault(str(f["image"]), [f["dx"], f["dy"], f["width"], f["height"]])
        f = export["clips"]["idle"][0]
        idle = [f["image"], f["width"], f["height"], f["dx"], f["dy"]]
        (out / f"{who}.json").write_text(json.dumps({"frames": frames, "idle": idle}))


if __name__ == "__main__":
    main(*sys.argv[1:3])
