# 5-TIMES · Commander

The selected look for HPA-1076 combines Imperial's burgundy armour, gold crest and collar (B)
with Flare's graphite panels, gloves and pink visor beam (C).

Pull the game art and comparison sheet with
`dvc pull art/fivetimes/game/drawings.dvc art/fivetimes/game/ui/*.dvc art/fivetimes/studies/commander.png.dvc`.
The interactive sheet on HPA-1076 switches the portrait and poses between all eight schemes.

## Game art

- `game/ui/` contains the select close-up, cell 29 tile (24 × 60), HUD face (70 × 21), lettering (115 × 20)
  and eight schemes in `palettes.json`. The first colour in each row is the Commander source colour.
  Apply the schemes to the portrait and four poses. Keep the other UI and effects in their original colours.
- `game/drawings/` contains the eight indexed sprites below. Index 0 is transparent. Coordinates in
  `game/anchors.json` start at the top left. The fighter faces right.

| Move               | Drawings                | Anchor                          |
| ------------------ | ----------------------- | ------------------------------- |
| CATCH UP and FIVE! | `call`                  | Ground between boots            |
| TWO                | `two-windup`, `two-cut` | Ground between boots            |
| FIVE-POINT COMET   | `comet-finish`          | Ground between boots            |
| CATCH UP           | `catch-up-streak`       | Right tip, trailing to the left |
| PIN 5              | `pin-5`, `pin-5-blast`  | Centre                          |
| FIVE-POINT COMET   | `comet-star`            | Centre                          |

## Shared drawings

Keep 3-TIMES's existing body silhouettes and anchors. For the shared frames, map the armour ramp
`580808 / a01010 / c82020 / e02020` to `380810 / 680818 / 901028 / b01830` and the dark panels
`402830 / 684050` to `302830 / 504050` before applying a scheme. The crest, trim and visor need local
accents because the donor uses the same reds on the helmet and body. Use `call` for placement and colour.
Keep the blond hair and skin colours shared with 3-TIMES.

HPA-1080 and HPA-1081 cover integration. THE WAKE uses up to four stored poses tinted red at 50% opacity.
The sheet simulates this effect. There are no separate afterimage sprites.

## Review only

- `studies/commander.png` shows the final pieces beside 3-TIMES idle 113 and SHIN-Z select 318.
- `studies/selection.png` compares the original Ruby, Imperial and Flare proposals on the idle and portrait.
- `studies/commanders.png` holds the three concept portraits in that order, in 724 px square cells.

These studies stay outside the game export. Pull the complete set with `dvc pull art/fivetimes/studies/*.dvc`.
