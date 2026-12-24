"""Write sprites and their anchors, as the game's builders and the preview read them."""
import json

from PIL import Image


def save(every, out):
    """every: name -> (RGBA array, (anchor x, y)). Writes out/<name>.png, and the anchors into out/anchors.json beside the ones
    already there."""
    out.mkdir(parents=True, exist_ok=True)
    path = out / "anchors.json"
    anchors = json.loads(path.read_text()) if path.exists() else {}
    for name, (c, a) in every.items():
        Image.fromarray(c).save(out / f"{name}.png", optimize=True)
        anchors[name] = dict(anchor=[int(a[0]), int(a[1])], size=[c.shape[1], c.shape[0]])
    lines = [f'  "{k}": {{ "anchor": {v["anchor"]}, "size": {v["size"]} }}' for k, v in sorted(anchors.items())]
    path.write_text("{\n" + ",\n".join(lines) + "\n}\n")  # one drawing a line, as Prettier keeps it
