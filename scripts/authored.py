"""Authored fighters: the fighters drawn for the web port, which no original file holds (art/README.md).

Each folder art/<key>/game/ that holds a spec.json is one. The exporter builds it from its donor's export (spec.json
`donor`, one of the `donors` export_assets.py's main() registers) with the folder's own drawings, effects, stats, moves,
select and HUD art, colour schemes and sounds (and, for a spec with an `armour` block, the table the match's armour rule
reads: armour_data); export_packs() packs it as fighter-<key>, and the CHAR SELECT grids get its face tile at its seat.
The settings the game's code reads of it (spec.json `game`: command keys, back dash, button labels, the modes its seat
opens in, its low-life supers, its home stage) go, with what the export derives, to generated/authored.json (game_settings). No script
names an authored fighter: adding a folder with a spec adds the fighter. Standard library only.
"""
import json
import re
import struct
import sys
import zlib

from authored_accents import kept_drawings
from export_io import GENERATED, PUBLIC, ROOT, s16, u16, write_if_changed, write_json


def fighters():
    """Every authored fighter: (key, folder) for each art/<key>/game/ that holds a spec.json, in key order. A dot-folder
    is no fighter, as it is no part of the fingerprint (scripts/fingerprint.sh)."""
    return [(spec.parent.parent.name, spec.parent) for spec in sorted((ROOT / "art").glob("*/game/spec.json"))
            if not spec.parent.parent.name.startswith(".")]


# CHAR SELECT's grids (select images 13 and 30, 206 x 417; measured): the left edge of each of the 8 columns' cells
# and the top of each of the 6 rows' cells in an even column. The cells are sheared, so the second cell of each pair
# starts 7 px lower, as the pair's slope runs on.
GRID_COLUMNS = (0, 25, 52, 77, 104, 129, 157, 182)
GRID_ROWS = (0, 68, 137, 206, 275, 344)
# The cells an authored fighter may take (spec.json `seat`; src/game/grid.ts): a free one, GATE LOCK on the grids (the
# KGT's blank templates B3 to B5, and SHIN-Z's own, left empty when he became Z-MEGA's second form, HPA-1082), or an
# original's that takes a second form (3-TIMES's). Every other cell is the cast's.
FREE_CELLS = (33, 42, 43, 44)
FORM_CELLS = (29,)


def game_settings(who, spec, name_image):
    """What the game's code reads of an authored fighter, as one entry of generated/authored.json: the spec's `game`
    block (the spec's contract, "The game's spec"), every setting of it required, with the spec's `name`,
    `donor`, `seat` and `player` and the lettering image the export derives from the donor's select programs. A spec without the
    block, or lacking or misspelling a setting in it, is refused naming the setting. This is the one check of the
    settings: src/game/authored.ts reads the file as it is."""
    # Its player number: what story and B.R. data hold (select.ts ROSTER), after the KGT's 50 names, whose numbers are
    # the originals'. It outlives a change of cell.
    player = spec.get("player")
    if type(player) is not int or player < 50:
        sys.exit(f"{who}'s spec needs a `player` number of 50 or more, not {player!r}; refusing to export.")
    game = spec.get("game")
    if not isinstance(game, dict):
        sys.exit(f"{who}'s spec has no game block; refusing to export.")
    checks = dict(
        keys=lambda v: isinstance(v, list) and all(
            isinstance(k, list) and len(k) == 2 and isinstance(k[0], str) and type(k[1]) is int for k in v),
        backDash=lambda v: type(v) is int,  # not a bool, which is an int in Python
        labels=lambda v: isinstance(v, dict) and all(isinstance(k, str) and isinstance(t, str) for k, t in v.items()),
        modes=lambda v: isinstance(v, list),
        lowLifeSupers=lambda v: isinstance(v, list) and all(isinstance(k, str) for k in v),
    )
    for setting, valid in checks.items():
        if setting not in game:
            sys.exit(f"{who}'s spec lacks game.{setting}; refusing to export.")
        if not valid(game[setting]):
            sys.exit(f"{who}'s game.{setting} is {game[setting]!r}, which is not a valid setting; refusing to export.")
    # Optional: its home stage (HPA-1011), the stage a select-screen pick of it opens on. export_assets.py main() checks
    # it names a stage of the catalog once the stages are exported.
    if "stage" in game and not isinstance(game["stage"], str):
        sys.exit(f"{who}'s game.stage is {game['stage']!r}, not a stage's key; refusing to export.")
    # Optional: whether the fighter brings the wind (HPA-1051, src/game/rules/wind.ts roundWind).
    if "wind" in game and type(game["wind"]) is not bool:
        sys.exit(f"{who}'s game.wind is {game['wind']!r}, not true or false; refusing to export.")
    optional = [s for s in ("stage", "wind") if s in game]
    if unknown := sorted(set(game) - set(checks) - set(optional)):
        sys.exit(f"{who}'s game block has {unknown}, which the exporter does not know; refusing to export.")
    # The screens its seat opens in (select.ts selectable): VS single, and story mode when the spec says what story it
    # runs (`story`: a block naming a route, story_scenario, or "boss", a story the game's code builds, story.ts). TEAM
    # VS needs a card of the fighter's and a tile on its grid (export_authored cuts the donor's card, paint_tiles paints
    # no TEAM VS cell), so no seat opens there yet.
    modes = ["single", "story"] if "story" in spec else ["single"]
    if game["modes"] != modes:
        sys.exit(f"{who}'s game.modes is {game['modes']!r}, but it must be {modes!r}: VS single, and story mode when "
                 "the spec has a story block naming the route it runs, or \"boss\"; TEAM VS needs a card and a tile "
                 "of the fighter's, which the export does not make; refusing to export.")
    return dict(name=spec["name"], seat=spec["seat"], player=player, donor=spec["donor"], nameImage=name_image,
                **{setting: game[setting] for setting in [*checks, *optional]})


def face_tiles():
    """Each authored fighter's face tile (spec.json `ui.tile`, 24 x 60) as pixels, by the cell its spec's `seat`
    names."""
    tiles, taken = {}, {}
    for _, folder in fighters():
        spec = json.loads((folder / "spec.json").read_text(encoding="utf8"))
        seat = spec["seat"]
        if seat not in FREE_CELLS + FORM_CELLS or seat in taken:
            sys.exit(f"{spec['name']}'s seat {seat} is neither a free cell {FREE_CELLS} nor a two-form one "
                     f"{FORM_CELLS}, or is taken ({taken}); refusing to export.")
        taken[seat] = spec["name"]
        tile = (folder / spec["ui"]["tile"]).read_bytes()
        if png_size(tile) != (24, 60):
            sys.exit(f"{spec['name']}'s ui.tile is {' x '.join(map(str, png_size(tile)))}, not 24 x 60; "
                     "refusing to export.")
        tiles[seat] = png_rgba(tile)
    return tiles


def paint_tiles(sheet, width, cells):
    """Authored (HPA-1308): the face tile of each authored fighter whose cell is one of `cells`, over that cell of a
    206 x 417 grid sheet, upright in the cell's body with the tile on the cell's bounding box, so the sheared cell
    windows it as the cast's cells window theirs: FREE_CELLS on CHAR SELECT's grids (VS single's and story's),
    FORM_CELLS on the forms sheet (HPA-1082). TEAM VS's grid keeps the GATE LOCK: it needs a tile of its own for each
    fighter, and game_settings refuses a spec that opens its cell there."""
    for seat, tile in face_tiles().items():
        if seat in cells:
            paint_cell(sheet, width, seat, tile)


def cell_origin(cell):
    """The top left of a cell's 24 x 60 box on a grid sheet."""
    col, row = cell % 8, cell // 8
    return GRID_COLUMNS[col], GRID_ROWS[row] + 7 * (col % 2)


def cell_body(grid, width, cell):
    """A cell's body on a grid sheet, as (x, y) from its box's top left: each column's opaque run through its middle.
    The bars above and below a cell are not it."""
    x0, y0 = cell_origin(cell)
    for x in range(24):
        top = bottom = y0 + 30
        while grid[((top - 1) * width + x0 + x) * 4 + 3]:
            top -= 1
        while grid[((bottom + 1) * width + x0 + x) * 4 + 3]:
            bottom += 1
        for y in range(max(top, y0), min(bottom, y0 + 59) + 1):
            yield x, y - y0


def paint_cell(grid, width, cell, tile):
    x0, y0 = cell_origin(cell)
    for x, y in cell_body(grid, width, cell):
        at = ((y0 + y) * width + x0 + x) * 4
        r, g, b, _ = grid[at:at + 4]
        if r + g + b >= 120:
            grid[at:at + 4] = tile[(y * 24 + x) * 4:(y * 24 + x) * 4 + 4]


def png_rgba(content):
    """An 8-bit RGBA, non-interlaced PNG's pixels (the committed art's, as ui.py saves them)."""
    width, height = png_size(content)
    if content[24:29] != bytes((8, 6, 0, 0, 0)):
        sys.exit("A committed PNG is not 8-bit RGBA; refusing to export.")
    data, at = b"", 8
    while at < len(content):
        size = struct.unpack(">I", content[at:at + 4])[0]
        if content[at + 4:at + 8] == b"IDAT":
            data += content[at + 8:at + 8 + size]
        at += size + 12
    raw, stride, out, prev = zlib.decompress(data), width * 4, bytearray(), bytearray(width * 4)
    for y in range(height):
        kind, row = raw[y * (stride + 1)], bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        for i in range(stride):
            a, b, c = row[i - 4] if i >= 4 else 0, prev[i], prev[i - 4] if i >= 4 else 0
            if kind == 1:
                row[i] = (row[i] + a) & 255
            elif kind == 2:
                row[i] = (row[i] + b) & 255
            elif kind == 3:
                row[i] = (row[i] + (a + b) // 2) & 255
            elif kind == 4:
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                row[i] = (row[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        out += row
        prev = row
    return out


# A fighter's own sound numbers (spec.json's cues, memory clips and the lamp's beep), clear of the donor's and the
# grafts' (their donor's number plus 11000 to 14999).
OWN_SOUNDS = 20000
# The inert command entry: no actions, steps [0x2000]. Every entry a fighter neither keeps nor gives a move of its own
# becomes this.
INERT_COMMAND = dict(name="--------", window=10, air=0, near=0, far=0, crouch=0, steps=[0x2000])


def script_key(action, offset=0):
    return f"{action}+{offset}" if offset else str(action)


def script_edges(script):
    """The actions a flattened script enters, as flatten_queue follows them: (key, spawned). A spawn makes an object;
    a jump, branch, call, handler or busy action stays with the script's owner."""
    out = [(script_key(script["next"], script.get("offset", 0)), False)] if script["end"] == "jump" else []
    for e in script["events"]:
        if e["op"] == "spawn":
            out += [(script_key(e["action"], e["offset"]), True)] * bool(e["action"])
            out += [(script_key(e["busy"], e["busyOffset"]), False)] * bool(e["busy"])
        elif e["op"] in ("mark", "stick", "alter", "fuse", "spend"):  # makes the object that draws a floor mark, sticks a charge, works it, lights a fuse, or takes a wake's afterimages' places
            out += [(script_key(e["action"], e["offset"]), True)] * bool(e["action"])
        elif e["op"] == "daze" and e["stars"]:  # the object the scene draws over the head of the one it dazes
            out.append((str(e["stars"]), True))
        elif e["op"] in ("handler", "random", "input", "test", "command", "pick") and e["action"]:
            out.append((script_key(e["action"], e["offset"]), False))
        elif e["op"] == "call":
            out.append((str(e["action"]), False))
        elif e["op"] in ("stock", "life") and e["target"]:
            out.append((script_key(e["target"], e["offset"]), False))
    return out


def fighter_scripts(scripts, roots):
    """The exported scripts the fighter's own timeline plays from the roots: every edge but a spawn."""
    seen, todo = set(), [str(root) for root in roots]
    while todo:
        key = todo.pop()
        if key in scripts and key not in seen:
            seen.add(key)
            todo += [target for target, spawned in script_edges(scripts[key]) if not spawned]
    return seen


def drop_frames(script, images, who):
    """The script without the frames that show these images, and the events in their ticks; later ticks move up."""
    cut, spans, frames = 0, [], []
    for f in script["frames"]:
        if f["image"] in images:
            spans.append((f["t"], f["t"] + f["duration"]))
            cut += f["duration"]
        else:
            frames.append(dict(f, t=f["t"] - cut))
    if not spans:
        return script

    def moved(t):
        return t - sum(end - start for start, end in spans if end <= t)

    events = [dict(e, t=moved(e["t"])) for e in script["events"] if not any(start <= e["t"] < end for start, end in spans)]
    if not frames or script["loop"] >= 0:
        sys.exit(f"{who}'s drop leaves a script without frames or cuts a loop; refusing to export.")
    return dict(script, frames=frames, events=events)


def png_size(content):
    return struct.unpack(">II", content[16:24])


def placed(f, anchor, size, donor_size, ref):
    """Frame f showing a drawing (`anchor`, `size` from anchors.json) in place of a donor image of `donor_size` whose
    reference placement is `ref` (the spec's contract, "Placing a drawing"). An unflipped frame puts the anchor where
    the donor's reference point (w_d // 2 - rx, h_d - ry from the image's corner) stands. A frame the game draws flipped
    mirrors the image about its own centre, and the point on it, so each flipped axis re-solves the same landing for the
    mirrored anchor and mirrored reference."""
    (ax, ay), (w, h), (wd, hd), (rx, ry) = anchor, size, donor_size, ref
    dx = f["dx"] + rx + ax + wd % 2 - (w - w // 2) if f.get("flip_x") else w // 2 - ax + f["dx"] - rx
    dy = f["dy"] + ry + ay - hd if f.get("flip_y") else h - ay + f["dy"] - ry
    f.update(dx=dx, dy=dy, width=w, height=h)


def scale_life(script, life, donor_life):
    """Op 0x11's thresholds (native HP of the fighter's own bar) moved from the donor's life to the fighter's: 153 of
    510 (30%) is 144 of 480. The sentinels 0 and 1 stay."""
    for e in script["events"]:
        if e["op"] == "life" and e["value"] > 1:
            e["value"] = e["value"] * life // donor_life


def donor_export(key, donors):
    """A fighter's export as its file reads: from `donors` when it is registered there (its file may be named otherwise;
    the registry holds the export before JSON writes it, with int keys where its file has strings, `levels`), else
    from generated/<key>.json. None when it has no file."""
    if key in donors:
        return json.loads(json.dumps(donors[key][0]))
    file = GENERATED / f"{key}.json"
    return json.loads(file.read_text(encoding="utf8")) if file.exists() else None


def story_scenario(key, spec, donors, originals):
    """The scenario of an authored fighter's story (spec.json `story`, the spec's contract, "The game's spec"). "boss"
    is a boss's, which the game's own code builds (story.ts), as it does DoraEmon's: none is exported. A block is the
    exported scenario of the fighter whose route it runs (`route`, one of `originals`, the keys of the recovered
    fighters, checked before any file is read), with that fighter's own partner (the player number of its
    finale's ally, step 65) replaced by `partner`, another authored fighter, in every slot of every battle (the brawls'
    allies, B.R. ZERO's and ANOTHER's, the partner duel), the demos in `skipDemos` (the route fighter's own endings)
    turned to demo 0, which the runner skips, so every jump offset stays true, and the life jumps (condition 2, steps 1
    to 3 in every route: the Chii sign picks, which read the life left after the sign's take) moved by the fighter's
    life less the route fighter's, since the takes are the same whoever picks them."""
    who, story = spec["name"], spec["story"]
    if story == "boss":
        return []
    if not isinstance(story, dict):
        sys.exit(f"{who}'s story is {story!r}, not a block of settings or \"boss\"; refusing to export.")
    kinds = dict(route=str, partner=str, skipDemos=list)
    for setting, kind in kinds.items():
        if setting not in story:
            sys.exit(f"{who}'s spec lacks story.{setting}; refusing to export.")
        if type(story[setting]) is not kind:  # not a bool, which is an int in Python
            sys.exit(f"{who}'s story.{setting} is {story[setting]!r}, which is not a valid setting; refusing to export.")
    if unknown := sorted(set(story) - set(kinds)):
        sys.exit(f"{who}'s story block has {unknown}, which the exporter does not know; refusing to export.")
    if not all(type(demo) is int for demo in story["skipDemos"]):  # not a bool, which would match demo 1
        sys.exit(f"{who}'s story.skipDemos is {story['skipDemos']!r}, which is not a list of demos; refusing to export.")
    if story["route"] not in originals:  # a key, not a path: never an authored fighter's file or another export's
        sys.exit(f"{who}'s story route {story['route']!r} is no recovered fighter's key; refusing to export.")
    if story["route"] in ("masa", "times", "zmega", "rario", "yinan", "aya"):  # br-another.ts FOLDED and TWINS
        sys.exit(f"{who}'s story route {story['route']} is a folded or twin fighter, whose B.R. steps the game finds by "
                 "the fighter's own key, not its route's; refusing to export.")
    authored = dict(fighters())
    route = donor_export(story["route"], donors)
    if not route or not route["scenario"]:
        sys.exit(f"{who}'s story route {story['route']} is no fighter the export has a story of; refusing to export.")
    players = {k: json.loads((folder / "spec.json").read_text(encoding="utf8")).get("player")
               for k, folder in authored.items()}
    if story["partner"] == key or players.get(story["partner"]) is None:
        sys.exit(f"{who}'s story partner {story['partner']} is no other authored fighter with a player number; refusing "
                 "to export.")
    steps, life = route["scenario"], spec["stats"]["life"]
    # The route fighter's own partner: its finale's ally (step 65, slot 6), which B.R. reads too. A boss's or a
    # sign fighter's story has no such step, so it is no regular fighter's story.
    finale = steps[65] if len(steps) > 65 else {}
    slots = finale.get("slots") or [] if finale.get("type") == 1 else []
    if len(slots) < 7 or not slots[6]:
        sys.exit(f"{who}'s story route {story['route']} is no regular fighter: its story has no finale with an ally "
                 "(step 65, slot 6); refusing to export.")
    mate = slots[6]["player"]
    if lost := sorted(set(story["skipDemos"]) - {step["demo"] for step in steps if step["type"] == 2}):
        sys.exit(f"{who}'s story skips demos {lost}, which {story['route']}'s story does not play; refusing to export.")
    for step in steps:
        if step["type"] == 1:
            for slot in filter(None, step["slots"]):
                if slot["player"] == mate:
                    slot["player"] = players[story["partner"]]
        elif step["type"] == 2 and step["demo"] in story["skipDemos"]:
            step["demo"] = 0
        elif step["type"] == 3 and step["condition"] == 2:
            step["value"] += life - route["life"]
    return steps


def line_fields(e, where):
    """A sound's optional `gain` (HPA-1081: a number from 0 to 1, the playback's volume) and `voice` (true: one of the
    fighter's lines, mixed as one, src/game/scene.ts), as a `sound` event or a cue writes them; returns those there."""
    out = {k: e[k] for k in ("gain", "voice") if e.get(k) is not None}
    if "gain" in out and (type(out["gain"]) not in (int, float) or not 0 <= out["gain"] <= 1):
        sys.exit(f"{where} has a gain of {json.dumps(out['gain'])}, not a number from 0 to 1; refusing to export.")
    if "voice" in out and out["voice"] is not True:
        sys.exit(f"{where} has a voice of {json.dumps(out['voice'])}, not true; refusing to export.")
    return out


def move_event(e, last, where):
    """An event a spec writes (moves.json, or a patch's `add`), whole: its op one of MOVE_EVENTS, no field but its own,
    those it leaves out at their defaults, on a tick from 0 to `last`. `where` names what it is in, for a refusal."""
    shape = MOVE_EVENTS.get(e.get("op")) if isinstance(e, dict) else None
    if shape is not None and e["op"] == "power" and "spendMarks" in e:
        shape = dict(shape, spendMarks=[])
    if shape is None or set(e) - set(shape) - {"op", "t"} or type(e.get("t")) is not int or not 0 <= e["t"] <= last:
        sys.exit(f"{where} has an event the exporter cannot take: {e}; refusing to export.")
    # The match reads these as the command enters the move (command), never as it plays.
    if e["t"] and (e["op"] == "veto" or e.get("refuse")):
        sys.exit(f"{where} has a `{e['op']}` that is not on its first tick ({e}), which the match reads as the command "
                 "enters and ignores after; refusing to export.")
    if e.get("refuse") and e.get("atLeast"):
        sys.exit(f"{where} has `refuse` on {e}, which refuses only a stock it pays; refusing to export.")
    out = dict(op=e["op"], **{**shape, **{k: v for k, v in e.items() if k != "op"}})
    if e["op"] == "sound":  # a sound that sets neither is written as the donor's are
        out = {**{k: v for k, v in out.items() if k not in ("gain", "voice")}, **line_fields(out, where)}
    return out


def patch_scripts(scripts, patches, who, donor):
    """A donor's scripts patched in place (the spec's own `patch`, or a graft's): each patch names a `script` and either
    the event to `add` to it (as moves.json writes one, move_event), or the fields that pick its events, which take the fields in `set` or, with `drop`, go.
    With `variants`, the script's `+offset` timelines take it too. One that finds nothing to work on is refused."""
    for p in patches:
        key = p["script"]
        keys = [k for k in scripts if k == key or p.get("variants") and k.startswith(f"{key}+")]
        match = {k: v for k, v in p.items() if k not in ("script", "variants", "add", "set", "drop")}
        found = 0
        for k in keys:
            events = scripts[k]["events"]
            if "add" in p:  # after the events of its tick
                end = scripts[k]["frames"][-1]
                add = move_event(p["add"], end["t"] + end["duration"], f"{who} patch of script {k}")
                at = next((i for i, e in enumerate(events) if e["t"] > add["t"]), len(events))
                events.insert(at, add)
                found += 1
                continue
            hits = [i for i, e in enumerate(events) if all(e.get(f) == v for f, v in match.items())]
            found += len(hits)
            for i in hits:
                events[i] = None if p.get("drop") else dict(events[i], **p["set"])
            scripts[k]["events"] = [e for e in events if e]
        if not found:
            sys.exit(f"{who} patch {p} matches no event of {donor}'s script; refusing to export.")


def graft(g, life, anchors, host_keys, who, donors):
    """One move grafted from another fighter (spec.json `grafts`; the spec's contract, "Grafts"): the donor's scripts
    from its roots, renumbered into the fighter's tables (actions, images and sounds at `base` + the donor's number), with its
    patches, cut jumps, host actions and variables applied, its drawings placed against the donor's own images, and its
    levels and CPU entries. Returns (scripts, drawings {image: drawing}, donor images, sounds, levels, cpu). A donor
    in `donors` is read from there (its file may be named otherwise), any other from generated/<key>.json."""
    donor = donor_export(g["donor"], donors)
    if donor is None:
        sys.exit(f"{who}'s {g['move']} takes from {g['donor']}, which the export has no file of; refusing to export.")
    base, roots = g["base"], [str(r) for r in g["actions"]]
    host = {int(a): b for a, b in g.get("host", {}).items()}
    cut = set(g.get("cut", []))
    variables = {int(a): b for a, b in g.get("variables", {}).items()}
    images = {int(m): d for m, d in g["images"].items()}
    src = json.loads(json.dumps(donor["scripts"]))
    patch_scripts(src, g.get("patch", []), f"{who}'s {g['move']}", g["donor"])

    def action(a):
        return host.get(a, base + a) if a else 0

    def cut_away(e):
        return any(e.get(k) in cut for k in ("action", "busy", "target") if e.get(k))

    for s in src.values():
        s["events"] = [e for e in s["events"] if not cut_away(e)]
    keys, todo = [], list(roots)
    while todo:
        key = todo.pop(0)
        if key in keys:
            continue
        if key not in src:
            sys.exit(f"{who}'s {g['move']} reaches {g['donor']}'s {key}, which is not exported; refusing to export.")
        keys.append(key)
        for target, _ in script_edges(src[key]):
            a, _, o = target.partition("+")
            if int(a) not in host:
                todo.append(target)
            elif script_key(host[int(a)], int(o or 0)) not in host_keys:
                sys.exit(f"{who}'s {g['move']} host action for {g['donor']}'s {target} is not the fighter's; refusing to export.")
    # The donor's reference placements: first in the grafted scripts, then its other scripts, then its clips.
    refs = {}
    for s in [donor["scripts"][k] for k in keys] + list(donor["scripts"].values()) + list(donor["clips"].values()):
        for f in s["frames"] if isinstance(s, dict) else s:
            refs.setdefault(f["image"], (f["dx"], f["dy"]))
    sizes = {i["index"]: i for i in donor["images"]}
    out, drawings, shown, sounds = {}, {}, {}, {}
    for key in keys:
        s = src[key]
        a, _, o = key.partition("+")
        if s["end"] == "jump":
            s["next"] = action(s["next"])
        for e in s["events"]:
            for k in ("action", "busy", "target"):
                if e.get(k):
                    e[k] = action(e[k])
            if e["op"] in ("variable", "add") and e["index"] in variables:
                e["index"] = variables[e["index"]]
            if e["op"] == "test" and 0x40 <= e["selector"] < 0x80 and e["selector"] & 0x3F in variables:
                e["selector"] = 0x40 | variables[e["selector"] & 0x3F]
            if e["op"] == "sound":
                sounds[base + e["index"]] = e["index"]
                e["index"] += base
            if e["op"] == "hold":
                sys.exit(f"{who}'s {g['move']} holds a pose from {g['donor']}'s table; refusing to export.")
        scale_life(s, life, donor["life"])
        for f in s["frames"]:
            m = f["image"]
            if m in (0, 8191):
                continue
            f.update(image=base + m, packed_image=base + m)
            if m in images:
                d = images[m]
                placed(f, anchors[d]["anchor"], anchors[d]["size"], (sizes[m]["width"], sizes[m]["height"]), refs[m])
                drawings[base + m] = d
            else:
                shown[base + m] = dict(sizes[m], index=base + m, own=True)
        out[script_key(action(int(a)), int(o or 0))] = s
    levels = {str(action(int(r))): g.get("level", donor["levels"].get(r)) for r in roots}
    if None in levels.values():
        sys.exit(f"{who}'s {g['move']} roots {roots} need a level; refusing to export.")
    entry = {int(a): b for a, b in g.get("cpu", {}).items()}
    cpu = [dict(c, steps=[dict(t, command=entry.get(t["command"], 0)) for t in c["steps"]]) for c in donor["cpu"]
           if any(t["command"] in entry for t in c["steps"]) and all(not t["command"] or t["command"] in entry for t in c["steps"])]
    by_index = {x["index"]: x for x in donor["sounds"]}
    sounds = [dict(by_index[n], index=i) for i, n in sorted(sounds.items())]
    return out, drawings, shown, sounds, levels, cpu


# A fighter's own moves' drawings that no donor image shows take image numbers from here up (HPA-1359), clear of the donor's
# (under 10000), the script swaps' (10000 + the donor's) and the grafts' (11000 to 14999).
OWN_IMAGES = 20000
# The events a fighter's own move may write (moves.json): each op's fields as decode_event gives them, with the value a
# move that leaves the field out gets.
MOVE_EVENTS = {
    "window": dict(mode=0, type=0, min=0, max=0, action=0),
    "variable": dict(index=0, value=0),
    "handler": dict(slot=0, action=0, offset=0),
    "sound": dict(index=0, gain=None, voice=None),
    "responses": dict(ids=[0] * 6),
    "box": dict(slot=0, x=0, y=0, w=0, h=0, kind=0, damage=0),
    "motion": dict(ax=0, vx=0, vy=0, ay=0, flags=0),
    "power": dict(selfLife=0, selfPower=0, otherLife=0, otherPower=0),
    "spawn": dict(flags=0, action=0, offset=0, x=0, y=0, slot=0, z=0, busy=0, busyOffset=0),
    "screen": dict(fader=None, x=None, y=None),
    "command": dict(action=0, offset=0, window=0, steps=[]),
    "test": dict(selector=0, compare=0, value=0, action=0, offset=0),
    # `refuse` (HPA-1010, src/game/match.ts `command`) makes the command that enters the move refuse itself where the event would
    # jump on too little stock (it pays: not `atLeast`), as a `veto` does; only on the move's first tick, which is where it is read.
    "stock": dict(target=0, offset=0, min=0, add=0, atLeast=False, refuse=False),
    # Jumps to `target` at or below the life mark `value` (`below`), as the cast's supers do at their low-life form.
    "life": dict(target=0, offset=0, below=True, value=0),
    "freeze": dict(add=0),
    "stop": dict(self=0, other=0),
    # A throw's grip and release (HPA-1265): `apply` puts the opponent in the reaction numbered `response` (its own
    # table's), `hold` keeps it in the held pose `pose` (its own held table's); both at (x, y) from the holder, flags as
    # the export's op 0x14 and 0x07 give them.
    "apply": dict(flags=0, response=0, x=0, y=0),
    "hold": dict(flags=0, pose=0, x=0, y=0),
    # Floor marks (HPA-1267, src/game/rules/marks.ts): `mark` makes one where the actor stands (`at` 1: under the
    # opponent the move met) and spawns the object `action` (priority `z`) that draws it; `pick` chooses one of the owner's marks (`which` 0 the nearest its target,
    # 1 the other than it took last) or, with none, jumps to `action`; `place` takes the actor's x from the picked mark.
    "mark": dict(action=0, offset=0, z=0, at=0),
    "pick": dict(which=0, action=0, offset=0),
    "place": dict(),
    # A stuck charge (HPA-1267, src/game/rules/charge.ts): `stick` fixes the object `action` (priority `z`) to the opponent
    # the move met, at (x, y) from it, as the owner's charge; `alter` sends the charge in to the object script `action`;
    # `setoff` sets it off. The stun (src/game/rules/stun.ts), in its two looks: `plant` plants the opponent the move met,
    # for `ticks` (0 is the look's own second); `daze` dazes (HPA-1010) each fighter the owner's own boxes landed on
    # unguarded in the last hit test (not the one met, nor an object's owner) for `ticks` (0: its own 1.2 s) under the stars of
    # the owner's object `stars` (0: none).
    "stick": dict(action=0, offset=0, x=0, y=0, z=0),
    "alter": dict(action=0, offset=0),
    "setoff": dict(),
    "plant": dict(ticks=0),
    "daze": dict(ticks=0, stars=0),
    # (HPA-1267, src/game/rules/marks.ts) `close` closes the mark of the object that runs it (an actor of no mark closes
    # none); `fuse` lights a fuse that, after `ticks`, starts the object `action` (priority `z`) on each mark its owner
    # has; `pick` with `which` 2 chooses the mark nearest the actor. (src/game/rules/bound.ts) `bind` ties the object
    # that runs it to the move its owner plays, which it ends with, or with `state` 1 to the owner's timed state, which
    # it ends with even through a freeze. (src/game/rules/timed.ts) `state` puts the
    # owner in its timed state for `ticks` ticks, or with 0 until the round ends.
    "close": dict(),
    "bind": dict(state=0),
    "fuse": dict(ticks=0, action=0, offset=0, z=0),
    "state": dict(ticks=0),
    # (HPA-1010, src/game/rules/memory.ts) `burn` burns the owner's move memory now, or with `later` 1 when the move it
    # plays ends, however it ends; `recall` starts its full recall (with `start` 1 its time begins to run); `payback` turns the recall into the payback it always
    # ends in (the script `memory.recall.payback`, which the rule also enters when the time is out); `name` flashes on
    # the stage the name of its `index`th learned shard at (x, y) from it (x along its facing). (src/game/match.ts, `command`)
    # `veto` makes the command that enters the move refuse itself while the variable `selector` is (`compare` 1 ==, 2 >,
    # 3 <) `value`, as `test` reads it: nothing is entered, spent or cancelled and its presses are used up. `turn` turns
    # the fighter to the opponent he fights, or with `downwind` 1 (HPA-1051) to where the wind blows.
    "burn": dict(later=0),
    "recall": dict(start=0),
    "payback": dict(),
    "name": dict(index=0, x=0, y=0),
    "veto": dict(selector=0, compare=0, value=0),
    "turn": dict(downwind=0),
    # (HPA-1010, src/game/rules/echo.ts) `echo` leaves the owner's afterimage, which plays again the move he last began, from
    # where it began, as its spec's `echo` block says.
    "echo": dict(),
    # (HPA-1010, src/game/rules/phase.ts) `phase` puts the owner in the phase its spec's `phase` block names, whose settings
    # then apply to the end of the round.
    "phase": dict(),
    # (HPA-1080, src/game/rules/wake.ts) `wake` leaves a still afterimage where the owner stands (with `gap`, none sooner than
    # the spec's `wake.gap` after the last so left); `rally` calls those that wait to dash to him, each hitting for `damage`
    # with the responses `ids` (as `responses` gives them), the call's last contact with `last` when all `wake.most` were out.
    "wake": dict(gap=False),
    "absorb": dict(ticks=0),
    "pulse": dict(life=0),
    "rally": dict(damage=0, ids=[0] * 6, last=None),
    # (HPA-1081) `spend` takes every afterimage that waits: each becomes the object `action` (priority `z`) where it stood,
    # or with action 0 is only gone. Fill missing copies at these forward offsets, in source px.
    "spend": dict(action=0, offset=0, z=0, fill=[]),
    # (HPA-1080, src/game/rules/vault.ts) `vault` leaps the owner over the opponent it met, in an arc of `ticks` ticks,
    # `rise` px high, down `past` px beyond it (source px). With `wake`, he leaves an afterimage at its top, whichever
    # script he is in by then.
    "vault": dict(ticks=0, rise=0, past=0, wake=False),
    # An object's blit (op 0x23) and its afterimages (op 0x25), as the donor's own shots set them.
    "color": dict(mode=0, r=0, g=0, b=0, fade=0),
    "trail": dict(count=0, interval=0, mode=0, tint=0, r=0, g=0, b=0, fade=0),
}
BODY_FIELDS = ("x", "y", "w", "h", "kind", "taken")


def own_moves(spec, anchors, images, sizes, who, donor):
    """The fighter's own moves (moves.json; the spec's contract, "His own moves"): each a script written for it, in
    place of the donor's script under the same key or under a key of its own. Its frames show the fighter's drawings,
    each placed by its anchor (`at` moves the anchor off the position point: x forward, y down, source px; `flip`
    draws it mirrored about its anchor, which stays where it would stand unmirrored: `at` is not mirrored) with the
    body boxes it names; its events are its own, in the export's shape. `images` {drawing: image} are the numbers its drawings already show under; a drawing no donor image
    shows takes the next number from OWN_IMAGES. An object's frame (a thrown ring, HPA-1360) shows `image`, one of
    the donor's image numbers (`fx` redraws keep their size, `sizes`), placed by the export's own `dx`, `dy` instead. `freeze: "hold"` marks an object that holds through a
    super's freeze, `own: true` one whose drawings keep their own colours (an effect's: no colour scheme touches
    them, as an `fx` file's do), `placed: true` one set down rather than shot, which no clash or object's body meets, and
    `loop` (a frame number) one that plays on from that frame for ever (a hole that stays open). Returns (scripts, {image: drawing} for the new numbers, the image numbers that keep their colours)."""
    ids, new, out, effects = dict(images), {}, {}, set()
    own = {d: False for d in images}  # each drawing's colour policy: its own colours (an effect's) or the schemes'
    for key, move in spec["moves"].items():
        frames, t = [], 0
        for f in move["frames"]:
            body = [b for name in f["body"] for b in (spec["bodies"][name] if isinstance(name, str) else [name])]
            if "image" in f:
                if f["image"] not in sizes or "draw" in f or "at" in f or "flip" in f or not {"dx", "dy"} <= set(f):
                    sys.exit(f"{who}'s move {key} shows image {f['image']}, which is not one of {donor}'s images, "
                             "also names a drawing or lacks its dx and dy; refusing to export.")
                image, (w, h), dx, dy = f["image"], sizes[f["image"]], f["dx"], f["dy"]
            else:
                d = f["draw"]
                if d not in anchors:
                    sys.exit(f"{who}'s move {key} shows {d}, which has no anchor; refusing to export.")
                if own.setdefault(d, bool(move.get("own"))) != bool(move.get("own")):
                    sys.exit(f"{who}'s move {key} shows {d} both as an own-colour effect and as a body drawing the colour "
                             "schemes recolour, which share one image number; refusing to export.")
                if d not in ids:
                    ids[d] = OWN_IMAGES + len(new)
                    new[ids[d]] = d
                (ax, ay), (w, h), (x, y) = anchors[d]["anchor"], anchors[d]["size"], f.get("at", (0, 0))
                # a `flip`ped frame is drawn mirrored about its anchor: the image flips and is placed so the anchor stays put
                image, dy = ids[d], h - ay + y
                dx = x + ax - (w - w // 2) if f.get("flip") else w // 2 - ax + x
            if move.get("own") and "draw" in f:
                effects.add(image)
            frames.append(dict(pc=0, image=image, packed_image=image, duration=f["ticks"], dx=dx, dy=dy, flip_x=bool(f.get("flip")),
                               flip_y=False, ignore_facing=False, extra_bytes="", width=w, height=h, t=t,
                               body=[dict(zip(BODY_FIELDS, b)) for b in body]))
            t += f["ticks"]
        # A move that holds its last frame (until a landing ends it) ends on a 0-tick frame, as the donor's air
        # attacks do, and its last events may come on that frame.
        hold = move.get("end") == "hold"
        if hold != (frames[-1]["duration"] == 0) or any(f["duration"] <= 0 for f in frames[:-1]):
            sys.exit(f"{who}'s move {key} must end on a 0-tick frame if and only if it holds (end: hold), with no "
                     "other 0-tick frame; refusing to export.")
        loop = move.get("loop")
        if loop is not None and (hold or type(loop) is not int or not 0 <= loop < len(frames) or frames[-1]["duration"] <= 0):
            sys.exit(f"{who}'s move {key} has loop {loop!r}, which is not one of its frames (and a move that holds does "
                     "not loop); refusing to export.")
        events = []
        for e in move["events"]:
            events.append(move_event(e, t - (not hold), f"{who}'s move {key}"))
        # An object that holds through a super's freeze (rules/freeze.ts), as the cast's shots do.
        if move.get("freeze", "hold") != "hold":
            sys.exit(f"{who}'s move {key} has freeze {move['freeze']!r}; only \"hold\" is known; refusing to export.")
        # sorted by tick, keeping the written order within one (a tick's tests first, responses before a box)
        events = sorted(events, key=lambda e: e["t"])
        out[key] = dict(loop=-1, end="hold" if hold else "end", next=None, frames=frames, events=events)
        if loop is not None:  # it plays on from its frame for ever, with the events from that frame's tick on
            out[key].update(loop=loop, end="loop", loopEvent=next(
                (i for i, e in enumerate(events) if e["t"] >= frames[loop]["t"]), len(events)))
        if "freeze" in move:
            out[key]["freeze"] = "hold"
        # An object set down, not a shot (HPA-1081, a grenade): no clash and no object's body uses up its box (src/game/match.ts).
        if "placed" in move:
            if move["placed"] is not True:
                sys.exit(f"{who}'s move {key} has placed {move['placed']!r}, not true; refusing to export.")
            out[key]["placed"] = True
    return out, new, effects


def missing_targets(scripts, targets):
    """What the scripts enter that `targets` lacks, as "key script": every edge script_edges follows (a handler's,
    command's, test's or spawn's action, a spawn's busy action and a stock event's target)."""
    return sorted({f"{key} {to}" for key, s in scripts.items() for to, _ in script_edges(s) if to not in targets})


FORM_FIELDS = ("grow", "stance", "walk", "back", "punch", "kick", "shrink")


def armour_data(who, spec, anchors, drawings, moves):
    """A fighter's armour (HPA-1008, spec.json `armour`, src/game/rules/armour.ts): it shows while he shows a drawing that is
    neither a plain body drawing (a key of `twins`) nor a hurt one (`hurt`), and while it does, each plain drawing is drawn as
    its twin. The twin drawings that no move shows take the next image numbers after the moves' own (and join `drawings`);
    each image of a plain drawing gets its twin's image, the twin's size and what moves the twin's anchor onto the plain one's
    (the three numbers a draw adds to a frame's dx, unflipped and flipped, and dy), so the swap lands where the plain
    drawing stood whichever way the frame is drawn (placement, standing.ts). The `flash` is two of his own moves (`moves`,
    moves.json), the drawings that play over him as it goes on and off, with the point they take on a drawing with no
    crystal; each image whose drawing has a `crystal` (anchors.json: the pixel of the crystal on his cord, from the drawing's
    top left) gives it in `crystals`, which the flash goes to. Returns None without a block."""
    block = spec.get("armour")
    if not block:
        return None
    named = [*block["twins"], *block["twins"].values(), *block["hurt"]]
    if lost := sorted({d for d in named if d not in anchors}):
        sys.exit(f"{who}'s armour names {lost}, which have no anchor; refusing to export.")
    if clash := sorted(set(block["twins"]) & set(block["hurt"])):
        sys.exit(f"{who}'s armour has {clash} both plain and hurt; refusing to export.")
    if clash := sorted(set(block["twins"].values()) & set(block["hurt"])):
        sys.exit(f"{who}'s armour has {clash} both a twin and hurt; refusing to export.")
    if not isinstance(block["linger"], int) or isinstance(block["linger"], bool) or block["linger"] < 0:
        sys.exit(f"{who}'s armour linger {block['linger']!r} is not a whole number of ticks of 0 or more; refusing to export.")
    if lost := sorted(str(block["flash"][k]) for k in ("on", "off") if str(block["flash"][k]) not in moves):
        sys.exit(f"{who}'s armour flash names {lost}, which are not moves of his (moves.json); refusing to export.")
    numbers = {}
    for image, d in sorted(drawings.items()):
        numbers.setdefault(d, image)
    for twin in block["twins"].values():
        if twin not in numbers:
            numbers[twin] = drawings_next(drawings)
            drawings[numbers[twin]] = twin
    swaps = {}
    for image, d in sorted(drawings.items()):
        if d in block["twins"]:
            twin = block["twins"][d]
            (ax, ay), (w, h) = anchors[d]["anchor"], anchors[d]["size"]
            (bx, by), (v, u) = anchors[twin]["anchor"], anchors[twin]["size"]
            swaps[str(image)] = [numbers[twin], v // 2 - bx - (w // 2 - ax), (u - by) - (h - ay),
                                 (bx - (v - v // 2)) - (ax - (w - w // 2)), v, u]
    hurt = sorted(image for image, d in drawings.items() if d in block["hurt"])
    crystals = {str(image): anchors[d]["crystal"] for image, d in sorted(drawings.items()) if "crystal" in anchors[d]}
    return dict(twins=swaps, hurt=hurt, linger=block["linger"], flash=block["flash"], crystals=crystals)


def drawings_next(drawings):
    """The next image number a fighter's own drawing takes: after the moves' own numbers, from OWN_IMAGES."""
    return max([OWN_IMAGES - 1, *(m for m in drawings if m >= OWN_IMAGES)]) + 1


def form_keys(form):
    """The scripts a giant form plays (spec.json `form`), which only the runtime enters once `grow` has run."""
    return [form["grow"], form["stance"], *form["walk"], *form["back"], form["punch"], form["kick"], form["shrink"]]


def form_data(who, spec, scripts):
    """A giant form (HPA-1357, spec.json `form`): the scripts the match plays while the fighter is in its second body
    (src/game/rules/giant.ts). `grow` is the move that enters it (the form starts as its timeline runs out), then
    `stance`, `walk` and `back` (two steps each, taken in turn), `punch` and `kick` (what G and H play) and `shrink`
    (what plays as the form ends on its clock or the round's end). Passed through as written, once it is whole: every
    field, `walk` and `back` of two scripts, each script one of the fighter's, and a box with a width in `punch` and in
    `kick` (the reach a CPU giant swings at). The form lasts one clock of the fighter's lamp, so a form needs a `lamp`.
    None without a form."""
    form = spec.get("form")
    if not form:
        return None
    if "lamp" not in spec:
        sys.exit(f"{who}'s form needs a lamp, whose clock it lasts; refusing to export.")
    if missing := [k for k in FORM_FIELDS if k not in form]:
        sys.exit(f"{who}'s form lacks {missing}; refusing to export.")
    if steps := [k for k in ("walk", "back") if not isinstance(form[k], list) or len(form[k]) != 2]:
        sys.exit(f"{who}'s form {steps} need two scripts each; refusing to export.")
    if missing := sorted(k for k in form_keys(form) if str(k) not in scripts):
        sys.exit(f"{who}'s form names {missing}, which it lacks; refusing to export.")
    if blind := [k for k in ("punch", "kick")
                 if not any(e["op"] == "box" and e.get("w") for e in scripts[str(form[k])]["events"])]:
        sys.exit(f"{who}'s form {blind} need a box with a width; refusing to export.")
    return form


GUARD_WALK_FIELDS = ("key", "raise", "stance", "walk", "drop")


def guard_keys(guard):
    """The scripts a guard that walks plays (spec.json `guardWalk`), which only the runtime enters once `raise` has run."""
    return [guard[k] for k in GUARD_WALK_FIELDS[1:]]


def guard_data(who, spec, scripts, entries):
    """A guard that walks (HPA-1009, spec.json `guardWalk`, src/game/rules/guardwalk.ts): the control that holds it up
    (`key`, one of the spec's `game.keys`, whose command entry must enter `raise`) and the scripts it plays as it goes up
    (`raise`), stands (`stance`), walks forward (`walk`) and drops (`drop`), each one of the fighter's, a whole number. Passed
    through as written, once it is whole. None without a block (an omitted key: one that is there is checked, even empty)."""
    if "guardWalk" not in spec:
        return None
    guard = spec["guardWalk"]
    if not isinstance(guard, dict):
        sys.exit(f"{who}'s guardWalk is {json.dumps(guard)}, not an object; refusing to export.")
    if lost := [k for k in GUARD_WALK_FIELDS if k not in guard]:
        sys.exit(f"{who}'s guardWalk lacks {lost}; refusing to export.")
    if bad := [k for k in GUARD_WALK_FIELDS[1:] if type(guard[k]) is not int]:
        sys.exit(f"{who}'s guardWalk has {bad}, which are not whole numbers; refusing to export.")
    if lost := sorted(k for k in guard_keys(guard) if str(k) not in scripts):
        sys.exit(f"{who}'s guardWalk names {lost}, which it lacks; refusing to export.")
    pressed = [n for control, n in spec.get("game", {}).get("keys", []) if control == guard["key"]]
    if not any(guard["raise"] in (entries[n - 1][k] for k in ("near", "far", "crouch")) for n in pressed):
        sys.exit(f"{who}'s guardWalk key {guard['key']!r} does not press a command entry that enters its raise "
                 f"{guard['raise']}; refusing to export.")
    return {k: guard[k] for k in GUARD_WALK_FIELDS}


MEMORY_FIELDS = ("slots", "learnAt", "riposte", "spark", "slash", "swipe", "chime", "clang", "cut", "burn")
# The sounds of a memory are clips of the fighter's sound/ folder, not numbers: export_authored numbers them as it
# numbers a cue's.
MEMORY_CLIPS = ("chime", "clang", "cut", "burn")
# The shards of the HUD's row (hud.ts) hold at most five moves.
MEMORY_MOST_SLOTS = 5


RECALL_FIELDS = ("ticks", "above", "payback", "flash", "bonus", "max", "swap", "glow")
RECALL_INTS = ("ticks", "above", "payback", "flash", "bonus", "max")
GLOW_FIELDS = ("mode", "r", "g", "b", "fade")


def memory_keys(memory):
    """The scripts a move memory plays (spec.json `memory`), which only the runtime enters: the riposte it answers with,
    the spark it shows at a catch, the slash it shows at a cut or turned-aside move and the swipe it plays there, and the
    payback its full recall ends in."""
    keys = [memory[k] for k in ("riposte", "spark", "slash", "swipe")]
    if "recall" in memory:
        keys.append(memory["recall"]["payback"])
    for name in ("parry", "stockParry"):
        if name in memory:
            keys.extend(memory[name][k] for k in ("stance", "strike"))
    return keys


def memory_data(who, spec, scripts, folder):
    """A move memory (HPA-1009, spec.json `memory`, src/game/rules/memory.ts): how many moves it keeps (`slots`, 1 to 5, the
    shards the HUD's row holds) and how many times one must open it to be learned (`learnAt`), whole numbers from 1; the scripts it answers a learned move with
    (`riposte`, whose first box is how far it reaches, so it must have one), the effect it shows at a catch (`spark`),
    the effect it shows at a cut or turned-aside one (`slash`) and the move it plays there (`swipe`), each one of the fighter's; and the clips of its
    sound/ folder it plays as a move is learned (`chime`), caught or turned aside (`clang`) and an object of the attacker's
    is cut (`cut`) and as the shards he holds start to burn (`burn`), numbered in export_authored with the cues' clips. `tell`, if there, names one of its `swaps`, which its
    drawings wear while it is not free. `recall`, if there, is a full recall (HPA-1010): `ticks` (whole, from 1) every move counts as learned, `above`
    the life (native points) it needs more than, `payback` the script it always ends in, `flash` the ticks its shards
    flash as that begins, `bonus` the damage that adds for each move caught up to `max`, `swap` one of the fighter's
    `swaps` and `glow` an op 0x23 colour (`mode`, `r`, `g`, `b`, `fade`) its drawings wear while it runs. Passed through as
    written, once it is whole. None without a block (an omitted key: one that is there is checked,
    even empty)."""
    if "memory" not in spec:
        return None
    memory = spec["memory"]
    if not isinstance(memory, dict):
        sys.exit(f"{who}'s memory is {json.dumps(memory)}, not an object; refusing to export.")
    if lost := [k for k in MEMORY_FIELDS if k not in memory]:
        sys.exit(f"{who}'s memory lacks {lost}; refusing to export.")
    if bad := [k for k in MEMORY_FIELDS if k not in MEMORY_CLIPS and (type(memory[k]) is not int or memory[k] < 1)]:
        sys.exit(f"{who}'s memory has {bad}, which are not whole numbers from 1; refusing to export.")
    for name in ("parry", "stockParry"):
        if name not in memory:
            continue
        parry = memory[name]
        if (not isinstance(parry, dict) or set(parry) != {"stance", "ticks", "strike"}
                or any(type(n) is not int or n < 1 for n in parry.values())):
            sys.exit(f"{who}'s memory {name} needs positive integers for stance, ticks and strike; refusing to export.")
        strike = scripts.get(str(parry["strike"]), {})
        if name == "parry" and not any(e["op"] == "box" and e["t"] == 0 and e.get("w") for e in strike.get("events", [])):
            sys.exit(f"{who}'s parry needs a strike with an immediate hit box; refusing to export.")
        if name == "stockParry" and not any(e["op"] == "apply" and e["t"] == 0 for e in strike.get("events", [])):
            sys.exit(f"{who}'s stockParry needs a strike that seizes the attacker immediately; refusing to export.")
    if "recall" in memory:
        recall = memory["recall"]
        if not isinstance(recall, dict):
            sys.exit(f"{who}'s memory recall is {json.dumps(recall)}, not an object; refusing to export.")
        if lost := [k for k in RECALL_FIELDS if k not in recall]:
            sys.exit(f"{who}'s memory recall lacks {lost}; refusing to export.")
        if extra := sorted(set(recall) - set(RECALL_FIELDS)):
            sys.exit(f"{who}'s memory recall has {extra}, which are not recall settings; refusing to export.")
        if bad := [k for k in RECALL_INTS if type(recall[k]) is not int or recall[k] < 1]:
            sys.exit(f"{who}'s memory recall has {bad}, which are not whole numbers from 1; refusing to export.")
        if str(recall["payback"]) not in scripts:
            sys.exit(f"{who}'s memory recall ends in {recall['payback']}, which it lacks; refusing to export.")
        if recall["swap"] not in spec.get("swaps", {}):
            sys.exit(f"{who}'s memory recall swap {recall['swap']!r} is not one of its swaps; refusing to export.")
        glow = recall["glow"]
        if not isinstance(glow, dict) or set(glow) != set(GLOW_FIELDS) or any(type(v) is not int for v in glow.values()):
            sys.exit(f"{who}'s memory recall glow is {json.dumps(glow)}, not whole numbers for {list(GLOW_FIELDS)}; "
                     "refusing to export.")
    if memory["slots"] > MEMORY_MOST_SLOTS:
        sys.exit(f"{who}'s memory keeps {memory['slots']} moves, more than the {MEMORY_MOST_SLOTS} shards of the HUD's row; "
                 "refusing to export.")
    if lost := sorted(k for k in memory_keys(memory) if str(k) not in scripts):
        sys.exit(f"{who}'s memory names {lost}, which it lacks; refusing to export.")
    if not any(e["op"] == "box" and e["w"] for e in scripts[str(memory["riposte"])]["events"]):
        sys.exit(f"{who}'s memory riposte {memory['riposte']} has no box, which is how far it reaches; refusing to export.")
    if lost := [memory[k] for k in MEMORY_CLIPS if type(memory[k]) is not str or not (folder / "sound" / memory[k]).is_file()]:
        sys.exit(f"{who}'s memory plays the clips {lost}, which its sound/ folder lacks; refusing to export.")
    if "tell" in memory and memory["tell"] not in spec.get("swaps", {}):
        sys.exit(f"{who}'s memory tell {memory['tell']!r} is not one of its swaps; refusing to export.")
    if extra := sorted(set(memory) - set(MEMORY_FIELDS) - {"tell", "recall", "parry", "stockParry"}):
        sys.exit(f"{who}'s memory has {extra}, which are not memory settings; refusing to export.")
    return dict(memory)


ECHO_FIELDS = ("window", "damage", "tint", "moves")
ECHO_MOVE_FIELDS = ("starts", "steps")
ECHO_MOVE_OPTIONAL = ("variants", "ready")


def echo_keys(echo):
    """The scripts an afterimage plays (spec.json `echo`), which only the runtime enters: each move's steps and variants."""
    return [k for m in echo["moves"] for k in (*m["steps"], *m.get("variants", []))]


def echo_data(who, spec, scripts):
    """An afterimage (HPA-1010, spec.json `echo`, src/game/rules/echo.ts): `window` the ticks after a move he may leave
    one for (whole, from 1), `damage` the percent of each hit's damage it does (whole, 1 to 100), `tint` an op 0x23 colour
    (`mode`, `r`, `g`, `b`, `fade`) its drawings wear, and `moves`, each with `steps`, the scripts it plays in the order
    he enters them, `starts` the steps one may begin with, `variants` the other scripts of it he may be playing (a
    step's hit and guard branches), and `ready` by script the ticks into it he may enter the command (a move that takes
    him off the screen is not entered until he lands). Every script is one of the fighter's, the starts are steps, and
    the `ready` keys are steps or variants. Passed through as written, once it is whole. None without a block (an omitted key:
    one that is there is checked, even empty)."""
    if "echo" not in spec:
        return None
    echo = spec["echo"]
    if not isinstance(echo, dict):
        sys.exit(f"{who}'s echo is {json.dumps(echo)}, not an object; refusing to export.")
    if lost := [k for k in ECHO_FIELDS if k not in echo]:
        sys.exit(f"{who}'s echo lacks {lost}; refusing to export.")
    if extra := sorted(set(echo) - set(ECHO_FIELDS)):
        sys.exit(f"{who}'s echo has {extra}, which are not echo settings; refusing to export.")
    whole = lambda v: type(v) is int
    if not whole(echo["window"]) or echo["window"] < 1:
        sys.exit(f"{who}'s echo window is {json.dumps(echo['window'])}, not a whole number from 1; refusing to export.")
    if not whole(echo["damage"]) or not 1 <= echo["damage"] <= 100:
        sys.exit(f"{who}'s echo damage is {json.dumps(echo['damage'])}, not a whole percent from 1 to 100; refusing to export.")
    tint = echo["tint"]
    if not isinstance(tint, dict) or set(tint) != set(GLOW_FIELDS) or any(not whole(v) for v in tint.values()):
        sys.exit(f"{who}'s echo tint is {json.dumps(tint)}, not whole numbers for {list(GLOW_FIELDS)}; refusing to export.")
    moves = echo["moves"]
    if not isinstance(moves, list) or not moves:
        sys.exit(f"{who}'s echo moves are {json.dumps(moves)}, not a list of moves; refusing to export.")
    for m in moves:
        if not isinstance(m, dict) or any(k not in m for k in ECHO_MOVE_FIELDS):
            sys.exit(f"{who}'s echo move {json.dumps(m)} lacks {list(ECHO_MOVE_FIELDS)}; refusing to export.")
        if extra := sorted(set(m) - set(ECHO_MOVE_FIELDS) - set(ECHO_MOVE_OPTIONAL)):
            sys.exit(f"{who}'s echo move has {extra}, which are not move settings; refusing to export.")
        lists = [*ECHO_MOVE_FIELDS, *(k for k in ("variants",) if k in m)]
        if bad := [k for k in lists if not isinstance(m[k], list) or not m[k] or any(not whole(v) for v in m[k])]:
            sys.exit(f"{who}'s echo move {json.dumps(m)} has {bad}, which are not lists of scripts; refusing to export.")
        if lost := sorted(k for k in echo_keys(dict(moves=[m])) if str(k) not in scripts):
            sys.exit(f"{who}'s echo plays {lost}, which it lacks; refusing to export.")
        if not set(m["starts"]) <= set(m["steps"]):
            sys.exit(f"{who}'s echo starts {sorted(set(m['starts']) - set(m['steps']))}, which are not steps; refusing to export.")
        ready = m.get("ready", {})
        if not isinstance(ready, dict) or any(not k.isdigit() or int(k) not in {*m["steps"], *m.get("variants", [])}
                                              or not whole(v) or v < 0 for k, v in ready.items()):
            sys.exit(f"{who}'s echo ready {json.dumps(ready)} is not ticks (from 0) by step or variant; refusing to export.")
    return dict(echo)


WAKE_FIELDS = ("most", "ticks", "gap", "speed", "spacing", "fade", "tint", "box", "dash", "streak")
# Optional (HPA-1081): what a timed state of the fighter's quickens, and the clips of its two effects.
WAKE_OPTIONAL = ("faster", "sounds")
WAKE_SOUNDS = ("leave", "return")
WAKE_BOX_FIELDS = ("x", "y", "w", "h", "kind")


def wake_keys(wake):
    """The scripts a wake's called afterimages are drawn by (spec.json `wake`), which only the runtime enters."""
    return [wake["dash"], wake["streak"]]


def wake_data(who, spec, scripts, folder):
    """A wake (HPA-1080, spec.json `wake`, src/game/rules/wake.ts): `most` still afterimages wait, each `ticks` ticks,
    fading over the last `fade`, and one an event asks to space out is left no sooner than `gap` ticks after another. Called,
    each dashes at `speed` (source velocity) `spacing` ticks after the one before it, hitting with `box` (`x`, `y`, `w`, `h`
    and `kind`, as a `box` event's; the call gives its damage), drawn with `tint`, an op 0x23 colour, by the script `dash`,
    with the script `streak` behind it. `most`, `ticks`, `speed` and `fade` are whole numbers from 1, `gap` and `spacing`
    from 0, and both scripts are the fighter's. Optional: `faster` (`scale`, a number above 0, and `scripts`, his scripts
    whose motion it scales while the fighter's timed state runs) and `sounds` (`leave` and `return`, clips in sound/,
    numbered in export_authored). Passed through as written, once it is whole. None without a block (an omitted key: one
    that is there is checked, even empty)."""
    if "wake" not in spec:
        return None
    wake = spec["wake"]
    if not isinstance(wake, dict):
        sys.exit(f"{who}'s wake is {json.dumps(wake)}, not an object; refusing to export.")
    if lost := [k for k in WAKE_FIELDS if k not in wake]:
        sys.exit(f"{who}'s wake lacks {lost}; refusing to export.")
    if extra := sorted(set(wake) - set(WAKE_FIELDS) - set(WAKE_OPTIONAL)):
        sys.exit(f"{who}'s wake has {extra}, which are not wake settings; refusing to export.")
    whole = lambda v: type(v) is int
    least = dict(most=1, ticks=1, gap=0, speed=1, spacing=0, fade=1)
    if bad := [k for k, n in least.items() if not whole(wake[k]) or wake[k] < n]:
        sys.exit(f"{who}'s wake has {bad}, which are not whole numbers of their least or more {least}; refusing to export.")
    tint = wake["tint"]
    if not isinstance(tint, dict) or set(tint) != set(GLOW_FIELDS) or any(not whole(v) for v in tint.values()):
        sys.exit(f"{who}'s wake tint is {json.dumps(tint)}, not whole numbers for {list(GLOW_FIELDS)}; refusing to export.")
    box = wake["box"]
    if (not isinstance(box, dict) or set(box) != set(WAKE_BOX_FIELDS) or any(not whole(v) for v in box.values())
            or box["w"] < 1 or box["h"] < 1):
        sys.exit(f"{who}'s wake box is {json.dumps(box)}, not whole numbers for {list(WAKE_BOX_FIELDS)} with a width and "
                 "a height; refusing to export.")
    if lost := sorted(k for k in wake_keys(wake) if str(k) not in scripts):
        sys.exit(f"{who}'s wake names {lost}, which it lacks; refusing to export.")
    if "faster" in wake:
        faster = wake["faster"]
        if (not isinstance(faster, dict) or set(faster) != {"scale", "scripts"} or type(faster["scale"]) not in (int, float)
                or faster["scale"] <= 0 or not isinstance(faster["scripts"], list) or not faster["scripts"]
                or any(not whole(k) for k in faster["scripts"])):
            sys.exit(f"{who}'s wake faster is {json.dumps(faster)}, not a `scale` above 0 and a list of `scripts`; refusing to export.")
        if lost := sorted(k for k in faster["scripts"] if str(k) not in scripts):
            sys.exit(f"{who}'s wake faster names {lost}, which it lacks; refusing to export.")
    if "sounds" in wake:
        sounds = wake["sounds"]
        if (not isinstance(sounds, dict) or set(sounds) != set(WAKE_SOUNDS)
                or any(type(c) is not str or not (folder / "sound" / c).is_file() for c in sounds.values())):
            sys.exit(f"{who}'s wake sounds are {json.dumps(sounds)}, not a clip in sound/ for each of {list(WAKE_SOUNDS)}; "
                     "refusing to export.")
    return dict(wake)


PHASE_FIELDS = ("at", "move")
PHASE_OPTIONAL = ("stocks", "tint", "swap", "aura", "memory", "guard", "walk", "armour", "cpu")
CPU_FIELDS = ("flags", "probability", "min", "max", "steps")


def phase_keys(phase):
    """The scripts a phase plays (spec.json `phase`), which only the runtime enters: its move and its aura object (any
    script of his, a donor's or a grafted one as well as his own moves)."""
    return [phase["move"], *([phase["aura"]] if "aura" in phase else [])]


def phase_data(who, spec, scripts, commands, donor_stocks):
    """A phase at a life mark (HPA-1010, spec.json `phase`, src/game/rules/phase.ts): `at` the life (native points, scaled
    with the maximum) a hit takes him to or below, once a round, and `move`, the script he plays then, which puts him in the
    phase with its `phase` event (a move with none is refused). Its settings are all optional, read by the rules that own what they change: `stocks` the
    gauge he is topped up to, `tint` an op 0x23 colour (`mode`, `r`, `g`, `b`, `fade`) his drawings wear, `swap` one of
    his `swaps` they wear next to any other (the exporter makes each pair, `<other>+<swap>`, from the drawings' own colours,
    so no swap feeds another), `aura` the object that plays behind him (a script of his), `memory` `{slots, learnAt}` his
    move memory takes (a fighter with a memory, `slots` not fewer than his own: the row may grow, never shrink), `guard` false for no guard of any kind, `walk` the speed (native units)
    he walks at, `armour` true to keep his armour on (a fighter with armour), and `cpu` the table a CPU plays: entries as
    the spec's `cpu` gives, which only press commands of his. Passed through as written, once it is whole. None without a
    block (an omitted key: one that is there is checked, even empty)."""
    if "phase" not in spec:
        return None
    phase = spec["phase"]
    if not isinstance(phase, dict):
        sys.exit(f"{who}'s phase is {json.dumps(phase)}, not an object; refusing to export.")
    if lost := [k for k in PHASE_FIELDS if k not in phase]:
        sys.exit(f"{who}'s phase lacks {lost}; refusing to export.")
    if extra := sorted(set(phase) - set(PHASE_FIELDS) - set(PHASE_OPTIONAL)):
        sys.exit(f"{who}'s phase has {extra}, which are not phase settings; refusing to export.")
    whole = lambda v: type(v) is int
    if bad := [k for k in PHASE_FIELDS + ("stocks", "walk", "aura") if k in phase and (not whole(phase[k]) or phase[k] < 1)]:
        sys.exit(f"{who}'s phase has {bad}, which are not whole numbers from 1; refusing to export.")
    if lost := sorted(k for k in phase_keys(phase) if str(k) not in scripts):
        sys.exit(f"{who}'s phase names {lost}, which it lacks; refusing to export.")
    if not any(e["op"] == "phase" for e in scripts[str(phase["move"])]["events"]):
        sys.exit(f"{who}'s phase move {phase['move']} has no `phase` event, which is what puts him in the phase (he would be safe "
                 "through it and never enter it); refusing to export.")
    most = spec.get("stats", {}).get("stocks", donor_stocks)
    if phase.get("stocks", 0) > most:
        sys.exit(f"{who}'s phase fills the gauge to {phase['stocks']} stocks, more than the {most} he has; refusing to export.")
    if "tint" in phase:
        tint = phase["tint"]
        if not isinstance(tint, dict) or set(tint) != set(GLOW_FIELDS) or any(not whole(v) for v in tint.values()):
            sys.exit(f"{who}'s phase tint is {json.dumps(tint)}, not whole numbers for {list(GLOW_FIELDS)}; refusing to export.")
    if "swap" in phase:
        if phase["swap"] not in spec.get("swaps", {}):
            sys.exit(f"{who}'s phase swap {phase['swap']!r} is not one of its swaps; refusing to export.")
        memory = spec.get("memory", {})
        if used := sorted({memory.get("tell"), memory.get("recall", {}).get("swap"), spec.get("stateSwap")} & {phase["swap"]}):
            sys.exit(f"{who}'s phase swap {used} is also a swap another rule asks for, which it is worn next to; refusing to export.")
    if "memory" in phase:
        block = phase["memory"]
        if "memory" not in spec:
            sys.exit(f"{who}'s phase sets a memory, which he lacks; refusing to export.")
        if not isinstance(block, dict) or set(block) != {"slots", "learnAt"} or any(not whole(v) or v < 1 for v in block.values()):
            sys.exit(f"{who}'s phase memory is {json.dumps(block)}, not whole numbers from 1 for slots and learnAt; refusing to export.")
        if block["slots"] > MEMORY_MOST_SLOTS:
            sys.exit(f"{who}'s phase memory keeps {block['slots']} moves, more than the {MEMORY_MOST_SLOTS} shards of the HUD's row; "
                     "refusing to export.")
        # The slots he holds stay as they are when the phase grows the row (a spec's 3 to 5); one that shrank it would have
        # to take moves away, which the rule does not (the row would hide what `slotOf` still finds), so it is refused.
        if block["slots"] < spec["memory"]["slots"]:
            sys.exit(f"{who}'s phase memory keeps {block['slots']} moves, fewer than the {spec['memory']['slots']} he holds before it, "
                     "which the phase would have to take away; refusing to export.")
    for k in ("guard", "armour"):
        if k in phase and not isinstance(phase[k], bool):
            sys.exit(f"{who}'s phase {k} is {json.dumps(phase[k])}, not true or false; refusing to export.")
    if phase.get("armour") and "armour" not in spec:
        sys.exit(f"{who}'s phase keeps an armour he lacks; refusing to export.")
    if "cpu" in phase:
        table = phase["cpu"]
        live = {n for n in commands["keep"]} | {int(n) for n in commands.get("new", {})}
        if (not isinstance(table, list) or not table
                or any(not isinstance(c, dict) or set(c) - {"needs", "fixedTiming"} != set(CPU_FIELDS) for c in table)
                or any(not isinstance(c["steps"], list) or not c["steps"] for c in table)):
            sys.exit(f"{who}'s phase cpu is not a list of entries with {list(CPU_FIELDS)} (optionally needs and fixedTiming); refusing to export.")
        if lacking := [t for c in table for t in c["steps"] if not isinstance(t, dict) or "command" not in t]:
            sys.exit(f"{who}'s phase cpu has the steps {json.dumps(lacking)}, which press no command; refusing to export.")
        if lost := sorted({t["command"] for c in table for t in c["steps"] if t["command"] and t["command"] not in live}):
            sys.exit(f"{who}'s phase cpu presses {lost}, which are not commands of his; refusing to export.")
        phase = dict(phase, cpu=gate_cpu(who, spec, table, commands, donor_stocks))
    return dict(phase)


def phase_swaps(who, swaps, name):
    """The swaps a phase's swap `name` is worn next to (HPA-1010), each from the drawings' own colours: for every other swap
    `other`, `<other>+<name>` has the pairs of both, so a drawing is recoloured once, never by one swap's result. Two swaps
    that recolour the same colour have no such pair, which is refused."""
    out = {}
    for other, pairs in swaps.items():
        if other == name:
            continue
        if clash := sorted(set(pairs) & set(swaps[name])):
            sys.exit(f"{who}'s swaps {other!r} and {name!r} both recolour {clash}, so they cannot be worn together; refusing to export.")
        out[f"{other}+{name}"] = {**pairs, **swaps[name]}
    return out


def check_hit_impact(who, impact, drawings):
    """A recoil needs at least one frame to draw, and the mixer alternates exactly two flinches."""
    if not isinstance(impact, dict):
        sys.exit(f"{who}'s hitImpact must be an object.")
    flinches = impact.get("flinches")
    if (not isinstance(flinches, list) or len(flinches) != 2
            or not all(isinstance(clip, str) and clip for clip in flinches)):
        sys.exit(f"{who}'s hitImpact.flinches must name two clips.")
    chain = impact.get("chain")
    if not isinstance(chain, list) or not chain:
        sys.exit(f"{who}'s hitImpact.chain must contain at least one recoil sequence.")

    def check_sequence(name, sequence):
        if not isinstance(sequence, list) or not sequence:
            sys.exit(f"{who}'s hitImpact.{name} must contain at least one frame.")
        for i, frame in enumerate(sequence):
            if (not isinstance(frame, list) or len(frame) != 2 or type(frame[0]) is not int
                    or frame[0] not in drawings or type(frame[1]) is not int or frame[1] <= 0):
                sys.exit(f"{who}'s hitImpact.{name}[{i}] needs a known drawing and a positive integer tick count.")

    for i, sequence in enumerate(chain):
        check_sequence(f"chain[{i}]", sequence)
    check_sequence("heavy", impact.get("heavy"))


def check_stats(who, spec):
    """The optional desperation share of spec.json `stats.scale` (the percent of each low-life loss the fighter still
    takes), a whole number from 1 to 100 when present. JSON true is a Python int, but no share."""
    stats = spec.get("stats", {})
    if "scale" in stats and (type(stats["scale"]) is not int or not 1 <= stats["scale"] <= 100):
        sys.exit(f"{who}'s stats.scale is {stats['scale']!r}, not a whole number from 1 to 100; refusing to export.")


# The conditions of its fighter's state an authored CPU entry may ask for (`needs`, src/game/rules/needs.ts).
CPU_NEEDS = ("piercer", "hole", "lowLife", "untimed", "wake", "rebirth", "learned", "br", "brCrowd", "outsideBr", "dark",
             "downwind", "upwind")


def check_cpu(who, cpu, scripts):
    """The optional fields of an authored fighter's CPU entries (SCWU-81, the spec's `cpu`), passed through
    as written: an entry's `needs` is one of CPU_NEEDS, and a step's `during` a non-empty list of whole numbers that are
    scripts of the fighter (`scripts`, their keys without "+offset"), on a step that presses a command. No donor entry
    has these fields. An entry may also opt into fixed step timing."""
    for entry in cpu:
        if "fixedTiming" in entry and not isinstance(entry["fixedTiming"], bool):
            sys.exit(f"{who}'s CPU entry fixedTiming must be true or false; refusing to export.")
        if "needs" in entry and entry["needs"] not in CPU_NEEDS:
            sys.exit(f"{who}'s CPU entry needs {json.dumps(entry['needs'])}, not one of {list(CPU_NEEDS)}; refusing to export.")
        for step in entry["steps"]:
            if "during" not in step:
                continue
            during = step["during"]
            if not isinstance(during, list) or not during or any(type(k) is not int for k in during):
                sys.exit(f"{who}'s CPU step has a during of {json.dumps(during)}, not a list of whole numbers; refusing to "
                         "export.")
            if lost := sorted(set(during) - scripts):
                sys.exit(f"{who}'s CPU step's during names {lost}, which it lacks; refusing to export.")
            if not step["command"]:
                sys.exit(f"{who}'s CPU step {json.dumps(step)} has a during and presses no command; refusing to export.")


def gate_cpu(who, spec, cpu, commands, donor_stocks):
    """The stocks his CPU must hold before it picks an entry (`stocks`, cpu.ts), so it never presses a super it cannot pay
    for (HPA-1114). spec.json `cpuStocks` is `{command: stocks}`, the only way to set a gate: it gates every entry
    that presses the command, the donor's, a graft's and his own (an entry that presses two takes the higher). It is an
    object when it is there at all (a missing key is no gates; `null`, a list or a number is refused). A gate is
    a whole number (not a boolean) from 1 to the stocks he has (`stats.stocks`, else the donor's, `donor_stocks`, as
    `data.update(spec["stats"])` leaves them), on a command of his (`keep` or `new`); his stocks are read only when there are
    gates. No donor entry has the field, so no original fighter's CPU reads one."""
    gates = spec.get("cpuStocks", {})
    if not isinstance(gates, dict):
        sys.exit(f"{who}'s cpuStocks is {json.dumps(gates)}, not an object of {{command: stocks}}; refusing to export.")
    if gates:
        known = {str(n) for n in commands["keep"]} | {str(n) for n in commands.get("new", {})}
        if unknown := sorted(set(gates) - known):
            sys.exit(f"{who}'s cpuStocks gate {unknown}, which are not commands of his; refusing to export.")
        most = spec.get("stats", {}).get("stocks", donor_stocks)
        # bool is an int in Python: JSON `true` is not a gate of 1.
        if bad := [g for g in gates.values() if isinstance(g, bool) or not (isinstance(g, int) and 1 <= g <= most)]:
            sys.exit(f"{who}'s CPU entries gate on {bad} stocks, not 1 to his {most}; refusing to export.")
    if any("stocks" in c for c in cpu):
        sys.exit(f"{who}'s CPU entries carry their own stocks, a gate is set in cpuStocks; refusing to export.")
    by_command = {int(n): g for n, g in gates.items()}
    needs = [max((by_command.get(t["command"], 0) for t in c["steps"]), default=0) for c in cpu]
    return [dict(c, stocks=n) if n else c for c, n in zip(cpu, needs)]


def open_gauge(who, spec, scripts, donor_stocks, per_stock):
    """The EN his gauge charges to as a round opens, in place of the donor's: spec.json `opening`, `{script, en}`. `script`
    is the donor's OP super Charge (39 in the cast's files), which takes the gauge away and then gives the same EN on each of
    its counted steps; the bosses' own take 1000, more than any gauge holds, and so does this. `en` shares out evenly over
    the steps and is no more than his full gauge. Changes that one script in `scripts` (his copy of the donor's); no block,
    no change."""
    opening = spec.get("opening")
    if opening is None:
        return
    if not isinstance(opening, dict) or set(opening) != {"script", "en"} or any(type(v) is not int for v in opening.values()):
        sys.exit(f"{who}'s opening is {json.dumps(opening)}, not {{script, en}} of whole numbers; refusing to export.")
    powers = [e for e in scripts.get(str(opening["script"]), {}).get("events", []) if e["op"] == "power"]
    takes = [e for e in powers if e.get("selfPower", 0) < 0]
    gives = [e for e in powers if e.get("selfPower", 0) > 0]
    if len(takes) != 1 or not gives:
        sys.exit(f"{who}'s opening names script {opening['script']}, which is no opening charge; refusing to export.")
    full = spec["stats"].get("stocks", donor_stocks) * per_stock
    if not 0 < opening["en"] <= full or opening["en"] % len(gives):
        sys.exit(f"{who}'s opening gives {opening['en']} EN, not an even share of {len(gives)} steps up to his {full}; "
                 "refusing to export.")
    takes[0]["selfPower"] = -max(1000, full)
    for e in gives:
        e["selfPower"] = opening["en"] // len(gives)


def export_authored(fighter, folder, donors, originals=()):
    """The authored fighter `fighter` (its key) in `folder` (art/<fighter>/game): generated/<fighter>.json, its images
    under public/assets/<fighter>/ and its sounds as sounds/<fighter>-<n>.wav. Its data is its donor's export (spec.json
    `donor`, one of `donors`) with the spec's stats, command table, drawings, effects, drops and cut input
    checks, its own moves, the moves grafted from other fighters, its select and HUD art, colour schemes and sounds,
    and a lamp's clock and colour swaps when it has one; its story (story_scenario) runs a route among `originals`, the
    recovered fighters' keys (none: a spec with a story is refused). Returns how many images are its own and its entry
    of generated/authored.json (game_settings)."""
    spec = json.loads((folder / "spec.json").read_text(encoding="utf8"))
    anchors = json.loads((folder / "anchors.json").read_text(encoding="utf8"))
    who = spec["name"]
    check_stats(who, spec)
    if spec["donor"] not in donors:
        sys.exit(f"{who}'s donor {spec['donor']} is not a donor the export offers (`donors` in export_assets.py's "
                 "main()); refusing to export.")
    donor, (source, roots, twins) = spec["donor"].upper(), donors[spec["donor"]]
    data = json.loads(json.dumps(source))
    scripts, clips = data["scripts"], data["clips"]
    life = spec["stats"]["life"]
    # Its own changes to the donor's scripts (HPA-1080, spec.json `patch`), written in the donor's terms as a graft's are:
    # a walk's speed, a cancel window, a shot's speed, without a copy of the script.
    patch_scripts(scripts, spec.get("patch", []), who, donor)
    for s in scripts.values():
        scale_life(s, life, source["life"])
    open_gauge(who, spec, scripts, data["stocks"], data["perStock"])
    # The moves grafted from other fighters, added to the donor's scripts before the command table names them.
    grafted, grafted_keys, graft_images, graft_cpu = {}, set(), {}, []
    for g in spec.get("grafts", []):
        # A host action is one of its scripts or one of the engine's own states (the landing, 9, is a clip).
        host_keys = set(scripts) | set(data["neutral"])
        moved, drawn, shown, sounds, levels, cpu = graft(g, life, anchors, host_keys, who, donors)
        if clash := sorted(set(moved) & set(scripts)) + sorted({x["index"] for x in sounds} & {x["index"] for x in data["sounds"]}):
            sys.exit(f"{who}'s {g['move']} numbers {clash} are taken; refusing to export.")
        scripts.update(moved)
        grafted_keys.update(moved)
        grafted.update(drawn)
        graft_images.update(shown)
        data["sounds"] += sounds
        data["levels"].update(levels)
        graft_cpu += cpu
    # Its own moves (HPA-1359, moves.json): scripts written for it, in place of the donor's under the same keys, so the
    # donor's command table, chains and CPU reach them. A drawing a donor image or a graft's already shows keeps that
    # number.
    shows = {}
    for m, d in sorted([(int(m), d) for m, d in spec["images"].items()] + list(grafted.items())):
        shows.setdefault(d, m)
    sizes = {i["index"]: (i["width"], i["height"]) for i in source["images"]}
    written, move_images, effects = own_moves(json.loads((folder / spec["moves"]).read_text(encoding="utf8")), anchors,
                                              shows, sizes, who, donor) if "moves" in spec else ({}, {}, set())
    scripts.update(written)
    if lost := missing_targets(written, set(scripts) | set(data["neutral"])):
        sys.exit(f"{who}'s moves reach {lost}, which it lacks; refusing to export.")
    # The command table: kept entries keep their numbers, new ones take theirs from spec.json, the rest are inert
    # (INERT_COMMAND). A removed move's entry (`swallow`) keeps its motion but enters nothing: matched in a stance the
    # donor's move had, it ends the scan (commands.ts), so the shorter motions inside it do nothing too (HPA-1356).
    entries = data["commands"]["entries"]
    commands = spec["commands"]
    stances = ("air", "near", "far", "crouch")
    for n in range(1, len(entries) + 1):
        if n in commands.get("swallow", []):
            e = source["commands"]["entries"][n - 1]
            entries[n - 1] = dict(e, **dict.fromkeys(stances, 0), swallows=[k for k in stances if e[k]])
        elif n not in commands["keep"]:
            entries[n - 1] = dict(INERT_COMMAND, **commands.get("new", {}).get(str(n), {}))
        entries[n - 1].update(name=commands.get("names", {}).get(str(n), entries[n - 1]["name"]),
                              steps=commands.get("steps", {}).get(str(n), entries[n - 1]["steps"]))
    moves = {e[k] for e in entries for k in ("air", "near", "far", "crouch") if e[k]}
    # Its CPU: the donor's table without the entries that press a command whose donor move it lacks (one it gives a
    # new move, or one it does not keep), then the new moves' own entries (spec.json's and the grafted fighters').
    # `renumber` moves a donor command into one of his new entries, so the donor's rows for it follow it there.
    renumber = commands.get("renumber", {})
    if (not isinstance(renumber, dict)
            or any(not str(n).isdigit() or type(m) is not int for n, m in renumber.items())):
        sys.exit(f"{who}'s commands.renumber is {json.dumps(renumber)}, not an object of {{donor command: his}}; refusing to export.")
    moved = {int(n): m for n, m in renumber.items()}
    if len(set(moved.values())) != len(moved) or any(n == m for n, m in moved.items()):
        sys.exit(f"{who}'s commands.renumber does not move each donor command to one new one; refusing to export.")
    kept = set(commands["keep"])
    if wrong := sorted(n for n in moved if not 1 <= n <= len(entries)):
        sys.exit(f"{who}'s commands.renumber moves {wrong}, outside the donor's command table; refusing to export.")
    if wrong := sorted(n for n in moved if n in kept):
        sys.exit(f"{who}'s commands.renumber moves {wrong}, which it keeps; refusing to export.")
    if wrong := sorted(m for m in moved.values()
                       if not 1 <= m <= len(entries) or str(m) not in commands.get("new", {}) or m in kept):
        sys.exit(f"{who}'s commands.renumber targets {wrong}, which are not new commands of his; refusing to export.")
    donor_cpu = []
    for c in data["cpu"]:
        if all(not t["command"] or t["command"] in kept or t["command"] in moved for t in c["steps"]):
            donor_cpu.append(dict(c, steps=[dict(t, command=moved.get(t["command"], t["command"])) for t in c["steps"]]))
    data["cpu"] = donor_cpu + spec.get("cpu", []) + graft_cpu
    data["cpu"] = gate_cpu(who, spec, data["cpu"], commands, data["stocks"])
    if missing := sorted(m for m in moves if str(m) not in scripts):
        sys.exit(f"{who}'s moves {missing} are not {donor}'s scripts; refusing to export.")
    # The input checks (op 0x16) that jump to actions it lacks (spec.json `cutInputs`), such as an intro's down-held
    # jump into an EX mode it does not have.
    cut_inputs = set(spec.get("cutInputs", []))
    cut_spawns = set(spec.get("cutSpawns", []))  # omit effects tied to the donor's costume
    cut_spawn = lambda e: e["op"] == "spawn" and e["action"] in cut_spawns
    for script in scripts.values():
        script["events"] = [e for e in script["events"]
                            if not (e["op"] == "input" and e["action"] in cut_inputs)
                            and not cut_spawn(e)]
        for frame in script["frames"]:
            if "events" in frame:
                frame["events"] = [e for e in frame["events"] if not cut_spawn(e)]
    for frames in clips.values():
        for frame in frames:
            if "events" in frame:
                frame["events"] = [e for e in frame["events"] if not cut_spawn(e)]
    form = form_data(who, spec, scripts)  # whose scripts only the runtime enters, so no command or jump reaches them
    guard = guard_data(who, spec, scripts, entries)  # likewise: entered by the rule, once `raise` has run
    memory = memory_data(who, spec, scripts, folder)  # likewise: the riposte, the spark, the slash and the swipe are entered by the rule
    phase = phase_data(who, spec, scripts, commands, data["stocks"])  # likewise: its move is entered by the rule
    echo = echo_data(who, spec, scripts)  # likewise: its steps are entered by the afterimage
    wake = wake_data(who, spec, scripts, folder)  # likewise: a called afterimage and its streak are drawn by their scripts
    # The donor's result poses that play from a script (one that rolls, HPA-1080), but those `results` replaces.
    results = {k: v for k, v in source.get("resultScripts", {}).items() if k not in spec.get("results", {})}
    if not echo and any(e["op"] == "echo" for script in scripts.values() for e in script["events"]):
        sys.exit(f"{who}'s moves make an afterimage, which needs an echo block to say what it repeats; refusing to export.")
    if not wake and any(e["op"] in ("wake", "rally", "spend", "absorb", "pulse") or e["op"] == "vault" and e["wake"] for script in scripts.values() for e in script["events"]):
        sys.exit(f"{who}'s moves leave or call a wake, which needs a wake block; refusing to export.")
    own = fighter_scripts(scripts, [*roots, *moves, *(form_keys(form) if form else []), *(guard_keys(guard) if guard else []),
                                    *(memory_keys(memory) if memory else []), *(phase_keys(phase) if phase else []),
                                    *(echo_keys(echo) if echo else []), *(wake_keys(wake) if wake else []),
                                    *results.values()])
    if reached := sorted({k for k in own if int(k.split("+")[0]) in cut_inputs}):
        sys.exit(f"{who} still reaches {reached}, which spec.json's cutInputs cuts; refusing to export.")
    for table in [data["cpu"], *([phase["cpu"]] if phase and "cpu" in phase else [])]:
        # With its own moves.json: a rule may enter a move that no command or jump reaches.
        check_cpu(who, table, {int(str(k).split("+")[0]) for k in [*own, *written]})
    for action, images in spec.get("drop", {}).items():
        for k in fighter_scripts(scripts, [action]):
            scripts[k] = drop_frames(scripts[k], set(images), who)
    # Each donor image's reference placement (the spec's contract, "Placing a drawing"), from the donor's unchanged
    # export: its first frame in the scripts the drawings were placed against first (spec.json `placedFirst`), then in
    # the donor's other scripts, then in its clips.
    refs = {}
    for s in ([source["scripts"][k] for k in spec.get("placedFirst", [])] + list(source["scripts"].values())
              + list(source["clips"].values())):
        for f in s["frames"] if isinstance(s, dict) else s:
            refs.setdefault(f["image"], (f["dx"], f["dy"]))
    idle = [bytearray(r) for r in data["idle"]["records"]]
    for r in idle:
        if r[0] == 0x0c:
            refs.setdefault(u16(r, 3) & 8191, (s16(r, 5), s16(r, 7)))
    drawings = {int(m): d for m, d in spec["images"].items()}
    if clash := sorted(set(grafted) & set(drawings)):
        sys.exit(f"{who}'s grafted images {clash} are numbers of {donor}'s; refusing to export.")
    swaps = {}
    for root, images in spec.get("scriptImages", {}).items():
        for k in fighter_scripts(scripts, [root]):
            swaps.setdefault(k, {}).update({int(m): d for m, d in images.items()})
    # A clip's own drawings (spec.json `clipImages`), numbered as the scripts' are: the donor shows one image in two roles
    # and one of them is a clip (an air guard's 131 is the crouch guard's too).
    clip_swaps = {}
    for name, images in spec.get("clipImages", {}).items():
        if name not in clips:
            sys.exit(f"{who}'s clipImages names {name}, which is not a clip of {donor}'s; refusing to export.")
        if lost := sorted(int(m) for m in images if int(m) not in {f["image"] for f in clips[name]}):
            sys.exit(f"{who}'s clipImages gives {name} drawings for {lost}, which the clip does not show; refusing to "
                     "export.")
        clip_swaps[name] = {int(m): d for m, d in images.items()}
    for (m, d) in sorted({(m, d) for images in [*swaps.values(), *clip_swaps.values()] for m, d in images.items()}):
        if drawings.setdefault(10000 + m, d) != d:
            sys.exit(f"{who}'s image swaps (scriptImages, clipImages) give image {m} the drawings {drawings[10000 + m]} "
                     f"and {d}; refusing to export.")
    if clash := sorted(set(grafted) & set(drawings)):
        sys.exit(f"{who}'s grafted images {clash} are numbers its image swaps (scriptImages, clipImages) take; "
                 "refusing to export.")
    drawings.update(move_images)
    armour = armour_data(who, spec, anchors, drawings, written)

    def place(f, m, image):
        placed(f, anchors[drawings[image]]["anchor"], anchors[drawings[image]]["size"], sizes[m], refs[m])

    for key, s in scripts.items():
        if key in grafted_keys or key in written:  # placed against their own donors (graft), or by its anchors
            continue
        for f in s["frames"]:
            m = f["image"]
            if m in swaps.get(key, {}):
                f.update(image=10000 + m, packed_image=10000 + m)
            if f["image"] in drawings:
                place(f, m, f["image"])
    for name, frames in clips.items():
        for f in frames:
            m = f["image"]
            if m in clip_swaps.get(name, {}):
                f.update(image=10000 + m, packed_image=10000 + m)
            if f["image"] in drawings:
                place(f, m, f["image"])
    # Authored result poses stand on their own anchors. A block's first displays keep their
    # duration, events and boxes, but brace on contact before settling into the held guard.
    def pose(image, duration):
        (ax, ay), (w, h) = anchors[drawings[image]]["anchor"], anchors[drawings[image]]["size"]
        return dict(pc=0, image=image, packed_image=image, duration=duration, dx=w // 2 - ax, dy=h - ay,
                    width=w, height=h, flip_x=False, flip_y=False, ignore_facing=False, extra_bytes="")

    for name, sequence in spec.get("results", {}).items():
        clips[name] = [pose(image, ticks) for image, ticks in sequence]
    # Grounded recoil changes drawings per contact, independently of the reaction's timeline.
    if "hitImpact" in spec:
        impact = spec["hitImpact"]
        check_hit_impact(who, impact, drawings)

        def recoil(sequence):
            return [pose(image, ticks) for image, ticks in sequence]

        data["hitImpact"] = dict(chain=[recoil(sequence) for sequence in impact["chain"]], heavy=recoil(impact["heavy"]))
    if impact := spec.get("blockImpact"):
        for name, frames in list(clips.items()):
            if not re.search(r"^(?:guard|crouchGuard|airGuard)$|Block|^block|TimeStopGuard|^timeStopGuard", name):
                continue
            stance = "air" if name.startswith("air") else "low" if name.startswith("crouch") else "stand"
            # A light block normally shares the guard clip. Keep the unstruck guard separate.
            target = {"guard": "block", "crouchGuard": "crouchBlock", "airGuard": "airBlock"}.get(name, name)
            count = 3 if len(frames) == 5 else 1  # heavy/rapid shake, or the first light/air display
            recoil = []
            for f in frames[:count]:
                body = pose(impact[stance], f["duration"])
                body["dx"] += f["dx"] - frames[0]["dx"]
                recoil.append(dict(f, **body))
            clips[target] = recoil + frames[count:]
    # Held poses (op 0x07) draw from the image's corner (heldPlacement), so they keep the donor's corner offsets,
    # moved by the drawing's anchor against the donor's: its reference point, (w//2 - rx, h - ry), where it shows the
    # image in its own frames, else the image's bottom centre.
    for f in data["held"]:
        if (image := f["image"]) in drawings:
            (ax, ay), (w, h) = anchors[drawings[image]]["anchor"], anchors[drawings[image]]["size"]
            (wd, hd), (rx, ry) = sizes[image], refs.get(image, (0, 0))
            f.update(dx=f["dx"] + wd // 2 - rx - ax, dy=f["dy"] + hd - ry - ay, width=w, height=h)
    for r in idle:
        if r[0] == 0x0c and (u16(r, 3) & 8191) in drawings:
            f = dict(image=u16(r, 3) & 8191, dx=s16(r, 5), dy=s16(r, 7))
            place(f, f["image"], f["image"])
            struct.pack_into("<hh", r, 5, f["dx"], f["dy"])
    data["idle"]["records"] = [list(r) for r in idle]
    # Its files: the drawings, its effects (the donor image's size, so the donor's offsets and boxes stay true) and the
    # HUD face.
    files = {}
    head_pivots = spec.get("headPivots", {})
    expressions = spec.get("expressions", {})
    for image, d in drawings.items():
        # A single idle frame may blink even when its drawing is shared with other poses.
        if expression := expressions.get(str(image), expressions.get(d)):
            data.setdefault("expressions", {})[str(image)] = expression
        if head := head_pivots.get(d):
            data.setdefault("headPivots", {})[str(image)] = head
        shared = anchors[d].get("source")
        path = folder.parent / shared if shared else folder / "drawings"
        files[image] = (path / f"{d}.png").read_bytes()
        if png_size(files[image]) != tuple(anchors[d]["size"]):
            sys.exit(f"{who}'s drawing {d} is not the size anchors.json gives; refusing to export.")
    for image in spec.get("fx", []):
        files[image] = (folder / f"fx/{image}.png").read_bytes()
        if png_size(files[image]) != sizes[image]:
            sys.exit(f"{who}'s fx/{image}.png is not {donor}'s image {image}'s size; refusing to export.")
    for image in spec["ui"]["hudFaceImages"]:
        files[image] = (folder / spec["ui"]["hudFace"]).read_bytes()
    for image, d in grafted.items():
        files[image] = (folder / f"drawings/{d}.png").read_bytes()
    # The select screen (HPA-1308): the donor's select programs (select.ts) are its select face (`face`, the portrait
    # sliding in), which jumps at global 3 = 100 to its TEAM VS card, and its *NAME. The portrait the face shows and the
    # lettering *NAME shows (which the HUD shows too) take the fighter's (spec.json `ui`). The card is not the
    # fighter's: TEAM VS keeps an authored fighter's seat shut, so the card goes and the jump to it is zeroed.
    programs, face = source["select"]["actions"], str(source["select"]["face"])
    cards = {str(u16(bytes(r), 1)) for r in programs[face] if r[0] == 0x1f and u16(bytes(r), 1)}
    # A donor whose face shows no close-up but its small figure, moving in place (HPA-1080, spec.json `ui.portraitAt`):
    # the face stays that figure, as his drawings have it, and the portrait is the VS card's picture, the donor's image
    # `image`, each display of it at `dy`.
    if at := spec["ui"].get("portraitAt"):
        whole = isinstance(at, dict) and set(at) == {"image", "dy"} and all(type(v) is int for v in at.values())
        pictures = [f for s in scripts.values() for f in s["frames"] if whole and f["image"] == at["image"]]
        if not pictures:
            sys.exit(f"{who}'s ui.portraitAt is {json.dumps(at)}, not whole numbers {{image, dy}} with an image {donor}'s scripts show; "
                     "refusing to export.")
        width, height = png_size((folder / spec["ui"]["portrait"]).read_bytes())
        for f in pictures:
            f.update(dx=0, dy=at["dy"], width=width, height=height)

    def shown_by(keys):
        return sorted({u16(bytes(r), 3) & 8191 for k in keys for r in programs[k] if r[0] == 0x0c})

    faces, names = shown_by([face]), shown_by([k for k in programs if k != face and k not in cards])
    portraits = [at["image"]] if at else faces
    if len(portraits) != 1 or len(names) != 1:
        sys.exit(f"{donor}'s select programs show {portraits} and {names}, not one portrait and one name; "
                 "refusing to export.")
    (portrait,), (name,) = portraits, names
    light = game_settings(who, spec, name)
    # Its keys and back dash name command entries that enter an action, and each low-life super's script holds the one op
    # 0x11 jump into it at its desperation mark (30% of its life, as scale_life moved the donor's).
    live = {n for n, e in enumerate(entries, 1) if any(e[k] for k in stances)}
    if bad := sorted(({n for _, n in light["keys"]} | {light["backDash"]}) - live):
        sys.exit(f"{who}'s game.keys and game.backDash name command entries {bad}, which enter nothing; refusing to "
                 "export.")
    for key in light["lowLifeSupers"]:
        lows = [e for e in scripts.get(key, {"events": []})["events"] if e["op"] == "life" and e["value"] > 1]
        if [(e["below"], e["value"]) for e in lows] != [(True, life * 30 // 100)]:
            sys.exit(f"{who}'s game.lowLifeSupers names {key}, which lacks its one op 0x11 jump at its life mark "
                     f"{life * 30 // 100}; refusing to export.")
    if clash := sorted({portrait, name} & set(files)):
        sys.exit(f"{who}'s spec maps {clash}, its select portrait and name; refusing to export.")
    files[portrait] = (folder / spec["ui"]["portrait"]).read_bytes()
    files[name] = (folder / spec["ui"]["name"]).read_bytes()
    # An aura that burns behind the select face (HPA-1080, spec.json `ui.aura`): the drawings of its folder, 0.png on, as
    # images from `image`.
    aura = spec["ui"].get("aura")
    aura_images = []
    if aura:
        drawn = sorted((folder / aura["drawings"]).glob("*.png"), key=lambda p: int(p.stem))
        aura_images = [aura["image"] + i for i in range(len(drawn))]
        # A select program's op 0x0c holds 13 bits of image, whose last is the blank.
        if not drawn or aura_images[-1] >= 8191 or set(aura_images) & (set(files) | {i["index"] for i in source["images"]}):
            sys.exit(f"{who}'s ui.aura is {json.dumps(aura)}, which has no drawings or whose images are taken; refusing to export.")
        files.update(zip(aura_images, (p.read_bytes() for p in drawn)))
    # Every image its own timeline, clips, held poses and idle program show is its own (images 0 and 8191 are the
    # source's blank displays). The black clip is the super darkening's panel, an object of the donor's.
    shown = {f["image"] for k in own for f in scripts[k]["frames"]}
    shown |= {f["image"] for name, frames in clips.items() if name != "black" for f in frames}
    shown |= {h["image"] for h in data["held"]}
    shown |= {u16(r, 3) & 8191 for r in idle if r[0] == 0x0c}
    shown |= set(faces)
    # A fighter who keeps his donor's drawings (HPA-1080, spec.json `keepDrawings`) files each one he shows, or the
    # accents place, as his own, under its number: the donor's placements, offsets and boxes stay as they are.
    kept = {}
    if "keepDrawings" in spec:
        taken = set(files) | set(graft_images) | {0, 8191}
        kept = kept_drawings(folder, spec["keepDrawings"], source["images"], shown, taken, who)
        files.update({image: content for image, (content, _) in kept.items()})
    if unmapped := sorted(shown - set(files) - set(graft_images) - {0, 8191}):
        sys.exit(f"{who} shows {donor}'s images {unmapped}, which spec.json does not map; refusing to export.")
    (PUBLIC / fighter).mkdir(exist_ok=True)
    for image, content in files.items():
        write_if_changed(PUBLIC / f"{fighter}/{image}.png", content)
    # Its drawings and portrait take its colour schemes (palettes below); its effects, HUD face and lettering
    # keep their own colours.
    bodies = {image for image, (_, own) in kept.items() if not own}
    schemed = (set(drawings) - effects) | set(grafted) | bodies | {portrait, *aura_images}
    own_images = [dict(index=i, width=png_size(c)[0], height=png_size(c)[1], filename=f"{fighter}/{i}.png",
                       **({} if i in schemed else {"own": True})) for i, c in files.items()]
    data["images"] = sorted([i for i in source["images"] if i["index"] not in files] + own_images + list(graft_images.values()),
                            key=lambda i: i["index"])
    # A lamp (HPA-1356, spec.json `lamp`) is a three-minute clock that the match runs (src/game/rules/clock.ts). It
    # keeps the minutes gone, `step` each, in the fighter's variable `variable`: 0 full, step * (minutes - 1) red (the
    # last minute, and always at low life), step * minutes dark. The first skill on a full lamp starts the clock.
    # Dark reduces damage at the box, leaving every command and its stock check intact. While the lamp is
    # red, the `strong` scripts' low-life op 0x11s jump to their stronger forms, and `boost`'s shots hit harder
    # (percent, applied by the match). A landed `refund` script (a Chuck) gives a minute back.
    lamp = spec.get("lamp")
    if lamp:
        var, step, minutes = lamp["variable"], lamp["step"], lamp["minutes"]

        def insert(key, event):  # first in its tick, so no jump of that tick skips it (a Chuck's tests at 0)
            events = scripts[key]["events"]
            at = next((i for i, e in enumerate(events) if e["t"] >= event["t"]), len(events))
            scripts[key]["events"] = events[:at] + [event] + events[at:]

        def lamp_test(value, action, offset, t):
            return dict(op="test", selector=0x40 | var, compare=1, value=value, action=action, offset=offset, t=t)

        if missing := sorted(k for k in [*lamp["skills"], *lamp["strong"], *lamp["boost"], *lamp["refund"]]
                             if k not in scripts):
            sys.exit(f"{who}'s lamp names {missing}, which it lacks; refusing to export.")
        for key in lamp["strong"]:
            events = scripts[key]["events"]
            lows = [i for i, e in enumerate(events) if e["op"] == "life" and e["below"]]
            if len(lows) != 1:
                sys.exit(f"{who}'s lamp finds {len(lows)} low-life checks in {key}, not one; refusing to export.")
            low = events[lows[0]]
            events.insert(lows[0], lamp_test(step * (minutes - 1), low["target"], low["offset"], low["t"]))
        for key, t in lamp["refund"].items():
            insert(key, dict(op="add", index=var, value=-step, t=t))
        data["lamp"] = dict(variable=var, step=step, minutes=minutes, minute=lamp["minute"],
                            skills=sorted(int(k) for k in lamp["skills"]), boost=lamp["boost"], darkPercent=lamp["darkPercent"])
    # A giant form (HPA-1357, spec.json `form`), checked whole by form_data above.
    if form:
        data["form"] = form
    # Colour swaps (spec.json `swaps`, a lamp's colours): scene.ts recolours the fighter's drawings by the swap the
    # clock picks (red as it blinks red, dark once it runs out) or its timed state does (a fighter's lenses turning
    # red): each named swap's colour pairs, on every drawing of its.
    if "swaps" in spec:
        # A phase's swap (HPA-1010, phase_data) is worn next to any other, as one more swap that has both's pairs.
        swaps = {**spec["swaps"], **(phase_swaps(who, spec["swaps"], phase["swap"]) if phase and "swap" in phase else {})}
        data["swaps"] = dict(images=sorted((set(drawings) - effects) | set(grafted) | bodies),
                             colors={name: [[int(a, 16), int(b, 16)] for a, b in pairs.items()]
                                     for name, pairs in swaps.items()})
    # The swap its timed state wears (spec.json `stateSwap`, src/game/rules/timed.ts), one of the swaps above.
    if "stateSwap" in spec:
        if spec["stateSwap"] not in spec.get("swaps", {}):
            sys.exit(f"{who}'s stateSwap names {spec['stateSwap']!r}, which is not one of its swaps; refusing to export.")
        data["swaps"]["state"] = spec["stateSwap"]
    data["levels"].update(spec.get("levels", {}))
    # Its eight colour schemes (spec.json `ui.palettes`, HPA-1306): each colour its drawings and portrait use, in all
    # eight. The donor's rows stay for the donor images it still shows (its objects); the fighter's win where a colour
    # is in both.
    table = json.loads((folder / spec["ui"]["palettes"]).read_text(encoding="utf8"))["colors"]
    rows = [[int(c, 16) for c in row] for row in table.values()]
    data["palettes"] = [r for r in source["palettes"] if r[0] not in {row[0] for row in rows}] + rows
    # Its voice and sounds (HPA-1307): spec.json's `sounds` maps one of the donor's sound numbers (or a graft's
    # renumbered one) to a clip in sound/, which every cue of that number then plays. A number it shares with moves
    # that keep it is a cue instead: `cues` puts a clip on one tick of one script (or one frame of a clip,
    # "clip:<name>"), in place of the sound it names or on top of the tick's own. A cue of a clip `sounds` already
    # maps plays that number (its first), so no clip is packed twice; the rest are its own sounds, numbered from
    # OWN_SOUNDS; a memory's four clips (`memory.chime`, `clang`, `cut` and `burn`, which the rule plays: rules/memory.ts) and a
    # lamp's beep, which the clock cues on each red blink (rules/clock.ts), come last.
    (PUBLIC / "sounds").mkdir(exist_ok=True)
    sounds = spec.get("sounds", {})
    if unknown := sorted(int(n) for n in sounds if int(n) not in {s["index"] for s in data["sounds"]}):
        sys.exit(f"{who}'s sounds name {unknown}, which no sound of its has; refusing to export.")
    for sound in data["sounds"]:
        if clip := sounds.get(str(sound["index"])):
            sound["filename"] = f"sounds/{fighter}-{sound['index']}.wav"
            write_if_changed(PUBLIC / sound["filename"], (folder / "sound" / clip).read_bytes())
    mapped = {clip: int(n) for n, clip in reversed(sounds.items())}
    own_sounds = {}

    def own_sound(clip):
        if clip in mapped:
            return mapped[clip]
        if clip not in own_sounds:
            index = own_sounds[clip] = OWN_SOUNDS + len(own_sounds)
            data["sounds"].append({"index": index, "filename": f"sounds/{fighter}-{index}.wav"})
            write_if_changed(PUBLIC / f"sounds/{fighter}-{index}.wav", (folder / "sound" / clip).read_bytes())
        return own_sounds[clip]

    for cue in spec.get("cues", []):
        old = cue.get("replace")
        # (HPA-1081) `index` plays one of the donor's own numbers instead of a clip; `gain` and `voice` go on the events.
        line = line_fields(cue, f"{who}'s cue at {list(cue['at'])}")
        donor_sound = cue.get("index")
        if donor_sound is not None and ("clip" in cue or donor_sound not in {s["index"] for s in data["sounds"]}):
            sys.exit(f"{who}'s cue at {list(cue['at'])} names sound {donor_sound}, which it lacks or gives a clip too; "
                     "refusing to export.")
        # A cue with `replace` and no clip silences that sound there (a donor voice the fighter has no clip for).
        label = cue.get("clip", f"sound {donor_sound}" if donor_sound is not None else f"(silence of {old})")
        if "clip" not in cue and donor_sound is None and old is None:
            sys.exit(f"{who}'s cue at {list(cue['at'])} has no clip and replaces no sound; refusing to export.")
        index = own_sound(cue["clip"]) if "clip" in cue else donor_sound
        if line and index is None:
            sys.exit(f"{who}'s cue {label} silences a sound and gives it a gain or a voice; refusing to export.")
        for target, t in cue["at"].items():
            # Reaction branches draw the script's poses directly. Their sounds live
            # on the display, whereas attack cues run on the script clock.
            frames = None
            if target.startswith("clip:"):
                frames = clips.get(target[5:])
            elif target.startswith("pose:"):
                frames = scripts.get(target[5:], {}).get("frames")
            if target not in scripts and not (frames and 0 <= t < len(frames)):
                sys.exit(f"{who}'s cue {label} names {target} at {t}, which it lacks; refusing to export.")
            events = scripts[target]["events"] if frames is None else frames[t].setdefault("events", [])
            same = [e for e in events if e["op"] == "sound" and e["index"] == old and (frames or e["t"] == t)]
            if old is not None and not same:
                sys.exit(f"{who}'s cue {label} finds no sound {old} at {target} {t}; refusing to export.")
            if index is None:
                events[:] = [e for e in events if not any(e is gone for gone in same)]
            elif old is not None:
                for e in same:
                    e.update(index=index, **line)
            elif frames is not None:
                events.append(dict(op="sound", index=index, **line))
            else:
                events.insert(next((i for i, e in enumerate(events) if e["t"] > t), len(events)),
                              dict(op="sound", index=index, t=t, **line))
    if memory:
        memory.update({k: own_sound(memory[k]) for k in MEMORY_CLIPS})
    if wake and "sounds" in wake:
        wake["sounds"] = {k: own_sound(clip) for k, clip in wake["sounds"].items()}
    if lamp:
        data["lamp"]["beep"] = own_sound(lamp["beep"])
    if impact := spec.get("hitImpact"):
        data["hitImpact"]["flinches"] = [own_sound(clip) for clip in impact["flinches"]]
    # `volumes` ({clip: volume, 0 to 1}, HPA-1011) lowers a clip the mixer plays (scene.ts): as written, under every
    # number the clip has, for a clip some cue, `sounds` or memory plays.
    volumes = spec.get("volumes", {})
    if not isinstance(volumes, dict):
        sys.exit(f"{who}'s volumes are {json.dumps(volumes)}, not an object; refusing to export.")
    if lost := sorted(set(volumes) - set(mapped) - set(own_sounds)):
        sys.exit(f"{who}'s volumes name {lost}, which nothing plays; refusing to export.")
    if bad := {c: v for c, v in volumes.items() if type(v) not in (int, float) or not 0 <= v <= 1}:
        sys.exit(f"{who}'s volumes are {json.dumps(bad)}, which are not numbers from 0 to 1; refusing to export.")
    # A clip `sounds` maps from several numbers (voice-heavy.wav: 6, 10 and 12) is lowered under each, not just its first.
    clips_by_index = {**sounds, **{str(n): clip for clip, n in own_sounds.items()}}
    data["soundVolumes"] = {n: volumes[clip] for n, clip in clips_by_index.items() if clip in volumes}
    # Reactions share the fighter's voice channel, but sit below move calls and KOs.
    data["voiceSounds"] = {
        n: "reaction" if clip in ("voice-flinch.wav", "voice-flinch-alt.wav", "voice-hit.wav", "voice-knockdown.wav") else "line"
        for n, clip in clips_by_index.items() if clip.startswith("voice-")
    }
    # (HPA-1081) Events that mark lines make him a voiced fighter with no `voice-` clip of his (scene.ts).
    if any(e.get("voice") for s in scripts.values() for e in s["events"]):
        data["markedLines"] = True
    # Its select programs (its seat, select.ts): the donor's, without the TEAM VS card (above).
    select = {k: [list(r) for r in v] for k, v in programs.items() if k not in cards}
    for r in select[face]:
        if r[0] == 0x1f and str(u16(bytes(r), 1)) in cards:
            r[1:3] = [0, 0]
    if shown := {u16(bytes(r), 3) & 8191 for v in select.values() for r in v if r[0] == 0x0c} - {*faces, name}:
        sys.exit(f"{who}'s select programs show {donor}'s images {sorted(shown)}; refusing to export.")
    # The face lights its aura as it calls its *NAME (its one op 0x04): a program that shows the drawings in a ring, `ticks`
    # each and `dy` from its spot, one priority behind it. The face's own loop then starts a record later.
    if aura:
        word = lambda n: list((n & 0xffff).to_bytes(2, "little"))
        ring = str(max(int(k) for k in programs) + 1)
        select[ring] = [[0x0c, *word(aura["ticks"]), *word(i), 0, 0, *word(aura["dy"]), *[0] * 7] for i in aura_images]
        select[ring].append([0x0a, *word(int(ring)), *[0] * 13])
        (call,) = [i for i, r in enumerate(select[face]) if r[0] == 0x04]
        for r in select[face]:
            if r[0] == 0x0a and str(u16(bytes(r), 1)) == face and r[3] > call:
                r[3] += 1
        select[face].insert(call + 1, [0x04, 1, *word(int(ring)), *[0] * 9, 0x4f, 0, 0])
    if armour:
        data["armour"] = armour
    if guard:
        data["guardWalk"] = guard
    if memory:
        data["memory"] = memory
    if phase:
        data["phase"] = phase
    if echo:
        data["echo"] = echo
    if wake:
        data["wake"] = wake
    # Its story: the scenario of the route its spec names (story_scenario), or none (an empty scenario) for a boss's,
    # which the game builds, and for a fighter that opens only in VS single.
    data.update(spec["stats"], select=dict(source["select"], actions=select),
                scenario=story_scenario(fighter, spec, donors, originals) if "story" in spec else [],
                resultScripts=results, aliases={}, counters={}, neutralTests={}, twins=twins)
    write_json(GENERATED / f"{fighter}.json", data)
    write_if_changed(GENERATED / f"{fighter}.d.json.ts",
                     b"declare const data: import('../characters').FighterData;\nexport default data;\n")
    return len(files), light


def write_game_settings(light):
    """generated/authored.json: each authored fighter's entry (game_settings) by key. It is small, and no data chunk
    holds it (vite.config.ts), so the Menu and the instructions page can read it without the fighters' data."""
    players = [entry["player"] for entry in light.values()]
    if len(set(players)) != len(players):
        sys.exit(f"Two authored fighters share a `player` number ({players}); refusing to export.")
    write_json(GENERATED / "authored.json", light)
    write_if_changed(GENERATED / "authored.d.json.ts", b"declare const data: Record<string, unknown>;\nexport default data;\n")
