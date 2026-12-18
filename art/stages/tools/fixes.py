"""Inputs for fix.sh, built from the chosen first-pass drawings in source/ (1536 x 1024, as codex drew them).

  fixes.py input JOB   -> out/fix/in/JOB.png, image 1 of the job's prompt

The crops are the ones tools/build.py uses to put the results back, so both read them from here.
"""
import os
import sys
from pathlib import Path
from PIL import Image

# Expo Skybridge: the left end of the queue, in source pixels, drawn at twice the size (1024 x 1024).
PLACARD_BOX = (85, 512, 597, 1024)
# Z Carrier Deck: the 2:1 band of the source that becomes the stage, from just above the bottom edge, so the floor's back
# edge (source row 928) lands at game row 854 instead of 840.
DECK_BOX = (0, 245, 1536, 1013)
DECK_W, DECK_H = 1920, 960
TILE_W = 1440  # deck-left is game x 0..1440, deck-right is game x 480..1920; both drawn at 1536 x 1024


def source(name):
    return Image.open(Path("source") / f"{name}.png").convert("RGB")


def deck():
    return source("deck-b").crop(DECK_BOX).resize((DECK_W, DECK_H), Image.LANCZOS)


def input_image(job):
    if job == "placard":
        return source("skybridge-b").crop(PLACARD_BOX).resize((1024, 1024), Image.LANCZOS)
    if job == "deck":
        return deck()
    if job == "deck-left":
        return deck().crop((0, 0, TILE_W, DECK_H)).resize((1536, 1024), Image.LANCZOS)
    if job == "deck-right":
        # The right tile copies the left tile's sharp drawing where they overlap (the prompt says so): the newest
        # drawing in out/fix/ if there is one, else the chosen one in source/.
        left = next((p for p in (Path("out/fix/deck-left-a.png"), Path("source/deck-left.png")) if p.exists()), None)
        if left is None:
            sys.exit("deck-right needs a left tile: draw deck-left first (out/fix/deck-left-a.png) or dvc pull source")
        wide = deck()
        wide.paste(Image.open(left).convert("RGB").resize((TILE_W, DECK_H), Image.LANCZOS), (0, 0))
        print("deck-right copies", left)
        return wide.crop((DECK_W - TILE_W, 0, DECK_W, DECK_H)).resize((1536, 1024), Image.LANCZOS)
    sys.exit(f"unknown job: {job}")


if __name__ == "__main__":
    os.chdir(Path(__file__).resolve().parents[1])  # paths are relative to art/stages
    _, cmd, job = sys.argv
    out = Path("out/fix/in") / f"{job}.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    input_image(job).save(out)
    print("input", out)
