"""Authored stages: the stage backgrounds drawn for the web port, which no original .STAGE file holds (HPA-1236).

art/stages/game/stages.json lists them in stage order: each key is a stage whose picture is art/stages/game/<key>.png
(one flat 256-colour PNG, 960 source pixels tall, as wide as the stage), with its display `name` and `cueSource`, the
original stage whose cue timing it uses. They come after the 18 originals, so a story's 1-based stage numbers stay valid.

Each one is a stage record like export_stage's: one object showing the picture, scrolled with the floor (100%), and
the cue source's sound-only objects and scripts. They start, stop and loop the stage's own <key>.mp3. Standard library only.
"""
import json
import struct
import sys

from export_io import PUBLIC, ROOT, write_if_changed

FOLDER = ROOT / "art/stages/game"
HEIGHT = 960
# The blank display (image 1000) the originals' sound-only objects show.
BLANK = 1000


def png_size(data, name):
    if data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
        sys.exit(f"art/stages/game/{name}.png is not a PNG; refusing to export.")
    return struct.unpack(">II", data[16:24])


def named(action, offset):
    """A script's key: its action, and the offset it enters at past its start."""
    return f"{action}+{offset}" if offset else str(action)


def reached(record, starts):
    """The script keys `starts` reach through the jumps, rolls, spawns and calls of their events, and through each
    script's own end jump (`next`, at its `offset`)."""
    seen, todo = set(), list(starts)
    while todo:
        key = todo.pop()
        if key in seen or key not in record["scripts"]:
            continue
        seen.add(key)
        script = record["scripts"][key]
        todo += [named(e["action"], e.get("offset")) for e in script["events"] if e.get("action")]
        if script["end"] == "jump":
            todo.append(named(script["next"], script.get("offset")))
    return seen


def music_objects(record):
    """The stage's objects that cue a sound and show and spawn nothing, with the scripts they reach."""
    objects, scripts = [], set()
    for obj in record["objects"]:
        keys = reached(record, [str(obj["action"])])
        frames = [f for k in keys for f in record["scripts"][k]["frames"]]
        events = [e for k in keys for e in record["scripts"][k]["events"]]
        if (any(e["op"] == "sound" for e in events) and not any(e["op"] == "spawn" for e in events)
                and all(f["image"] == BLANK or not f["width"] for f in frames)):
            objects.append(obj)
            scripts |= keys
    return objects, scripts


def background(width):
    """The script of the one object that shows the picture: image 0 at the stage's top left, held."""
    frame = dict(pc=0, image=0, duration=0, dx=0, dy=0, flip_x=False, flip_y=False, ignore_facing=False,
                 packed_image=0, extra_bytes="00000000000000", width=width, height=HEIGHT, t=0, body=[])
    return dict(loop=-1, end="hold", next=None, frames=[frame], events=[])


def export(originals):
    """Export each stage's picture and theme and return its record and width in stages.json order."""
    stages = json.loads((FOLDER / "stages.json").read_text(encoding="utf8"))
    sounds = PUBLIC / "sounds"
    sounds.mkdir(parents=True, exist_ok=True)
    out = {}
    for key, spec in stages.items():
        if key in originals:
            sys.exit(f"Authored stage {key} has an original stage's key; refusing to export.")
        if set(spec) != {"name", "cueSource"} or spec["cueSource"] not in originals:
            sys.exit(f"Authored stage {key} needs a name and an original stage for its cues; refusing to export.")
        path = FOLDER / f"{key}.png"
        if not path.is_file():
            sys.exit(f"Missing game art: art/stages/game/{key}.png (bun run assets:pull); refusing to export.")
        data = path.read_bytes()
        width, height = png_size(data, key)
        if height != HEIGHT or width < 1280:
            sys.exit(f"art/stages/game/{key}.png is {width} x {height}; a stage is {HEIGHT} tall and at least 1280 "
                     "wide. Refusing to export.")
        folder = PUBLIC / "stages" / key
        folder.mkdir(parents=True, exist_ok=True)
        write_if_changed(folder / "0.png", data)
        for stale in folder.glob("*.png"):
            if stale.name != "0.png":
                stale.unlink()
        donor = originals[spec["cueSource"]]
        objects, keys = music_objects(donor)
        if not objects:
            sys.exit(f"{donor['name']} has no sound-only object for {key}; refusing to export.")
        action = 1 + max(int(k.split("+")[0]) for k in keys)
        cued = {e["index"] for k in keys for e in donor["scripts"][k]["events"] if e["op"] == "sound"}
        # A missing sound means stop-all in the game. Never drop a cued jingle.
        tracks = [s for s in donor["sounds"] if s["index"] in cued]
        if len(tracks) != 1 or not tracks[0]["loop"]:
            sys.exit(f"{key}: {spec['cueSource']} must cue exactly one playable sound and it must loop; refusing to export.")
        theme = FOLDER / f"{key}.mp3"
        if not theme.is_file() or not theme.stat().st_size:
            sys.exit(f"Missing or empty stage theme: {theme}")
        filename = f"sounds/{theme.name}"
        write_if_changed(PUBLIC / filename, theme.read_bytes())
        record = dict(
            name=spec["name"],
            objects=[dict(action=action, z=0xc), *objects],
            scroll={action: [100, 100], **{o["action"]: donor["scroll"][o["action"]] for o in objects}},
            scripts={str(action): background(width), **{k: donor["scripts"][k] for k in sorted(keys)}},
            images=[dict(index=0, width=width, height=height, filename=f"stages/{key}/0.png", own=True)],
            sounds=[dict(tracks[0], filename=filename)],
        )
        out[key] = (record, width)
    # Authored stage themes are the only MP3s in the generated sounds folder.
    for stale in sounds.glob("*.mp3"):
        if stale.stem not in out:
            stale.unlink()
    return out
