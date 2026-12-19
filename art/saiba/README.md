# SAIBA key drawings · HPA-1047

The city idle and six-wing hover are the two proposed references for step 1.
The city idle is 183 × 236 px. The hover is 368 × 277 px including the wings and rays.
Place the hover about 10 px above the floor in the comparison. Keep the cats, wind and transformation effects separate.

## Sources and export

The built-in image generator drew both forms. `refs/concept.png` is the approved
sheet from HPA-1047. `poses.txt` records the order, references and canvas sizes of
the studies that led to `refs/city.png` and `refs/six-wing.png`. The rows use
`prompts/<pose>.txt` and the reference syntax from `art/shuwa/draw.sh`.
The recorded sizes are the generator's outputs. Only the final references
are needed to rebuild the sprites. The intermediate studies and style sheet
stay local. The sheet used the first idle sprites of RYUKO, ZENKA, REMU,
AYA, SIN, SOU and ZOMA from the game packs.

From the repository root, pull the references and review sprites, then
rebuild with Pillow, NumPy and SciPy installed.

```sh
dvc pull art/saiba/refs.dvc art/saiba/sprites.dvc
python3 -I art/saiba/tools/keys.py
dvc status art/saiba/sprites.dvc
```

The script calls SHUWA's shared `crisp.sprite` to remove the blue background,
map colours to flat ramps, downsample to game size by majority vote,
thin contours and retain small facial details. Both drawings
must pass the size and sword checks before the script writes transparent
PNGs in `sprites/`. These review drawings stay outside the game's asset export.
The city scale uses the full cropped drawing height. The angel
scale uses the face and sword, leaving room for the wings and halo.
The export checks the distance from the teal guard centre to the furthest
opaque blade pixel. Both keys must measure 84 ± 1 px. The city blade measures
84.0 px and the raised blade measures 83.2 px.

## Game colours

Each RGB channel is a multiple of eight. The skin ramp comes from SHUWA.
For HPA-1048, swap only Coat, Skirt, Boots, Armour and Bands. The robe trim
has separate golds from the halo and sword. Outside the garment boundaries
in `tools/keys.py`, any matching coat, skirt, boot or armour shade uses a fixed
copy with red reduced by eight. Leave those copies unchanged in all schemes.
The boundaries and sword landmarks belong to these two poses only.

| Material | Light  | Shadow | Outline |
| -------- | ------ | ------ | ------- |
| Skin     | F8D8C0 | E89080 | A85040  |
| Hair     | F0C088 | 986840 | 583828  |
| Ink      | 201828 | 201828 | 101018  |
| White    | F8F8F8 | D0D0E8 | 686888  |
| Gold     | F8C830 | C87808 | 804810  |
| Bands    | F8C030 | C87008 | 804010  |
| Teal     | 28B0B0 | 087078 | 084058  |
| Ruby     | E01828 | 980820 | 580818  |
| Coat     | F8E8D0 | B89880 | 604840  |
| Skirt    | 383860 | 202040 | 101028  |
| Boots    | 905028 | 583018 | 382010  |
| Wings    | F0F0F8 | 90C0D8 | 406088  |
| Armour   | B8B8D0 | 707090 | 404058  |
