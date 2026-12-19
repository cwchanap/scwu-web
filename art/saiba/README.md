# SAIBA key drawings · HPA-1047

The city idle and six-wing hover are the two proposed references for step 1.
The city idle is 183 × 236 px. The hover is 368 × 277 px including the wings and rays.
Place the hover about 10 px above the floor in the comparison. Keep the cats, wind and transformation effects separate.

## Sources and export

The built-in image generator drew both forms. `refs/concept.png` is the approved
sheet from HPA-1047. `poses.txt` records the order, references and canvas sizes of
the studies that led to `refs/city.png` and `refs/six-wing.png`. Each row uses
`prompts/<pose>.txt` with the same reference syntax as `art/shuwa/draw.sh`.
The temporary style reference was a row of first idle sprites from the local packs
in the order RYUKO, ZENKA, REMU, AYA, SIN, SOU, ZOMA. It stays outside Git and DVC.

With the references hydrated, run `python3 -I art/saiba/tools/keys.py` from the repo
root with Pillow, NumPy and SciPy installed. The script calls SHUWA's shared
`crisp.sprite` to remove the blue background, map colours to flat ramps, vote down
to game size, thin contours and retain small facial details. It writes transparent
PNGs in `game/drawings/`. The city scale uses the full drawing height. The angel
scale uses the face and sword, leaving room for the wings and halo.

## Game colours

Each RGB channel is a multiple of eight. The skin ramp comes from SHUWA.
The gold on the halo and robe still shares a ramp in this first pass.
Separate the robe bands before remapping colours for HPA-1048.

| Material | Light  | Shadow | Outline |
| -------- | ------ | ------ | ------- |
| Skin     | F8D8C0 | E89080 | A85040  |
| Hair     | F0C088 | 986840 | 583828  |
| Ink      | 201828 | 201828 | 101018  |
| White    | F8F8F8 | D0D0E8 | 686888  |
| Gold     | F8C830 | C87808 | 804810  |
| Teal     | 28B0B0 | 087078 | 084058  |
| Ruby     | E01828 | 980820 | 580818  |
| Coat     | F8E8D0 | B89880 | 604840  |
| Skirt    | 383860 | 202040 | 101028  |
| Boots    | 905028 | 583018 | 382010  |
| Wings    | F0F0F8 | 90C0D8 | 406088  |
| Armour   | B8B8D0 | 707090 | 404058  |
