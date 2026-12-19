# 5-TIMES · Commander studies

HPA-1076 starts with a choice of colour and portrait. These studies stay outside the game export.
Pull both with `dvc pull art/fivetimes/studies/*.dvc`.

- `studies/selection.png` compares the three portraits and their idle colours to 3-TIMES and SHIN-Z. The lower strip
  shows four red echoes at half opacity and one solid fighter. The game will draw the echoes from stored poses.
- `studies/commanders.png` is the transparent portrait source generated with Codex image generation. The three
  724 px square cells run from left to right in the order below.

| Look         | Armour                           | Visor           |
| ------------ | -------------------------------- | --------------- |
| A · Ruby     | Ruby red with fine gold edging   | Cyan glass      |
| B · Imperial | Burgundy, gold crest and collar  | Amber glass     |
| C · Flare    | Hot crimson with graphite panels | Pink light band |

The preview uses 3-TIMES idle 113, poses 117, 119, 116 and 127, and SHIN-Z select 318 as scale and style references.
The gold and glass details in the idle mockups are local colour accents. A global swap of the red ramp alone cannot
isolate the helmet crest, collar or visor. Keep the body silhouette and anchors unchanged.

After the look is chosen, finish the eight schemes, select and HUD pieces, move poses and effects in this same art PR.
HPA-1080 and HPA-1081 cover gameplay integration.
