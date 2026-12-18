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


def input_image(job, left=None):
    if job == "placard":
        return source("skybridge-b").crop(PLACARD_BOX).resize((1024, 1024), Image.LANCZOS)
    if job == "deck":
        return deck()
    if job == "deck-left":
        return deck().crop((0, 0, TILE_W, DECK_H)).resize((1536, 1024), Image.LANCZOS)
    if job == "deck-right":
        # The right tile copies the left tile's sharp drawing where they overlap (the prompt says so): the chosen one in
        # source/, so the overlap matches what build.py blends at its seam, or `left` (DECK_LEFT) to try another.
        left = Path(left or "source/deck-left.png")
        if not left.exists():
            sys.exit(f"deck-right needs its left tile: {left} is missing (dvc pull art/stages/source.dvc, or set DECK_LEFT)")
        wide = deck()
        wide.paste(Image.open(left).convert("RGB").resize((TILE_W, DECK_H), Image.LANCZOS), (0, 0))
        print("deck-right copies", left)
        return wide.crop((DECK_W - TILE_W, 0, DECK_W, DECK_H)).resize((1536, 1024), Image.LANCZOS)
    sys.exit(f"unknown job: {job}")


if __name__ == "__main__":
    _, cmd, job = sys.argv
    left = os.environ.get("DECK_LEFT") and Path(os.environ["DECK_LEFT"]).resolve()  # from the caller's folder
    os.chdir(Path(__file__).resolve().parents[1])  # paths below are relative to art/stages
    out = Path("out/fix/in") / f"{job}.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    input_image(job, left).save(out)
    print("input", out)
