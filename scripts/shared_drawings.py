"""DVC inputs already pinned beside the game folder, shared with the pose previews."""
import json
from pathlib import Path


def shared_drawings(art=Path("art")):
    for path in sorted(art.glob("*/game/anchors.json")):
        if path.parent.parent.name.startswith("."):
            continue
        for name, drawing in json.loads(path.read_text(encoding="utf8")).items():
            if source := drawing.get("source"):
                if source not in ("sprites", "fx") or Path(name).name != name:
                    raise ValueError(f"Invalid shared drawing in {path}: {source}/{name}")
                yield path.parent.parent / source / f"{name}.png"


if __name__ == "__main__":
    for drawing in shared_drawings():
        print(drawing)
