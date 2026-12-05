"""Pull what DELTA's pose guides need out of the game's export into out/data/ (never committed).

usage: python3 -I tools/donor_data.py GENERATED_DIR OUT_DIR
His pose and size guide is RYUKO (her 203 px idle is the cast's closest to his 200 to the top of his hair); her export is
assets.json. Writes ryuko.json: "frames" maps each of her images to its offset and size (dx, dy, w, h) where it first
appears (clips, then scripts: a body pose's guide stands where her body clip puts it), "idle" her idle frame.
"""
import json
import sys
from pathlib import Path

DONORS = {"ryuko": "assets"}  # donor -> its export file


def main(gen, out):
    gen, out = Path(gen), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    for who, src in DONORS.items():
        export = json.loads((gen / f"{src}.json").read_text())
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
