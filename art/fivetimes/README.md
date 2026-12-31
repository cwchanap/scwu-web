# 5-TIMES · Commander

The selected look for HPA-1076 combines Imperial's burgundy armour, gold crest and collar (B)
with Flare's graphite panels, gloves and pink visor beam (C).

Pull the game art and comparison sheet with
`dvc pull art/fivetimes/game/drawings.dvc art/fivetimes/game/ui/*.dvc art/fivetimes/studies/commander.png.dvc`.
The interactive sheet on HPA-1076 switches the portrait and poses between all eight schemes.

## Game art

The VS cut-in uses the selected palette for both the portrait and the fighter.
`src/game/commanderCutIn.ts` draws the card. VS, Story and B.R. share the stage
entrance in `game/moves.json` (18130). The setup scripts hand off after spawning
the usual charge. The zero-life lower bound sends every entrant through the same
208 ticks. `commanderHeight` in `src/game/matchActors.ts` positions both the
fighter and the light column in `src/game/skillEffects.ts`. The axe lands at
tick 60. He holds it high for his line at tick 87 and salutes at tick 154.

- `game/ui/` contains the VS card's portrait (214 × 219), cell 29 tile (24 × 60), HUD face (70 × 21), lettering (115 × 20)
  and eight schemes in `palettes.json`. The first colour in each row is the Commander source colour.
  Apply the schemes to the portrait, the new poses and the accented shared poses. Keep the other UI and
  effects in their original colours.
- `game/ui/aura/` holds the eight looping drawings of the flames and embers that burn around him on the select screen (the
  owner's ask: more like a boss). `tools/aura.py` draws them from his idle silhouette, in four of the colours of
  `palettes.json`, so each scheme burns in its own.
- `game/drawings/` contains the eight indexed sprites below. Index 0 is transparent. Coordinates in
  `game/anchors.json` start at the top left. The fighter faces right.

| Move               | Drawings                | Anchor                          |
| ------------------ | ----------------------- | ------------------------------- |
| CATCH UP and FIVE! | `call`                  | Ground between boots            |
| TWO, COMET's four  | `two-windup`, `two-cut` | Ground between boots            |
| FIVE-POINT COMET   | `comet-finish`          | Ground between boots            |
| CATCH UP           | `catch-up-streak`       | Right tip, trailing to the left |
| PIN 5              | `pin-5`, `pin-5-blast`  | Centre                          |
| FIVE-POINT COMET   | `comet-star`            | Centre                          |

## Shared drawings

`game/accents.json` places the Commander colours on 43 shared 3-TIMES frames. Keep their silhouettes,
alpha and anchors. The HTML sheet uses this data for all three idle frames, the run, jump, axe and two
hit poses. For HPA-1080, apply the accents to the shared frames before the standard palette swap.

1. Look up the donor image number in `poses`. Each entry gives `[dx, dy, degrees, scale]` from idle 113
   to that frame. Use integer pixel coordinates from the top left. Mirror X first for a negative scale,
   scale by its magnitude, rotate clockwise around the origin, then translate by `dx, dy`.
2. For each opaque pixel, start with the source colour mapped through `masks.base`, keeping unmapped
   colours. Apply `regions` in order, followed by the optional `trim` group named by `trimByFrame`.
   Each region pairs a mask name with polygon vertices `[x1, y1, x2, y2, …]` in idle 113 coordinates.
   Inside a polygon, look up the **original** source colour in that mask. The last matching entry wins.
   Do not transform the polygon vertices or round any coordinate. For each opaque destination pixel at
   integer coordinate `(x, y)` (not its centre), inverse-transform that coordinate into idle 113 space:
   `X = x - dx`, `Y = y - dy`, `u = cos(degrees × π / 180) / abs(scale)`,
   `v = sin(degrees × π / 180) / abs(scale)`, `px = sign × (X × u + Y × v)` and
   `py = Y × u - X × v`, where `sign` is `-1` for a negative scale and `1` otherwise. Test `(px, py)`
   against the untransformed vertices using this exact even-odd scanline rule: an edge
   `(x1, y1)`–`(x2, y2)` counts when `(y1 > py) !== (y2 > py)` and
   `px < x1 + (x2 - x1) × (py - y1) / (y2 - y1)`; horizontal edges do not count. This keeps the visor
   light off the helmet outline and leaves the empty eye openings on 155–162 clear.
   The `blade` group gives the axe on 127–129 the gold of his own drawings, so it takes each scheme's trim
   as theirs does; only those frames, as 137 and 138 use one of the two colours on their muzzle flame.
3. Use the result for Commander and as the source for the other seven schemes in `ui/palettes.json`.
   The new poses and portrait already use Commander colours.

HPA-1080 and HPA-1081 cover integration. `game/spec.json` builds him on 3-TIMES's export (the keys are in
[`../shuwa/README.md`](../shuwa/README.md), "The game's spec"); its `keepDrawings` files the shared frames with these accents. THE WAKE uses up to four stored poses tinted red (spec.json `wake`), and CATCH UP's
called ones dash on the axe swing with `catch-up-streak` behind them. There are no separate afterimage sprites.

His own moves are in `game/moves.json` (RED WAKE, COMET RISE, CATCH UP, the ONE to FIVE! chain and the supers, FIVE TIMES
FASTER, PIN 5 and FIVE-POINT COMET): they show the donor's drawings as `{"image": n, "dx", "dy"}` frames and these drawings
by `draw`: `call` (CATCH UP and FIVE!), `two-windup` and `two-cut` (TWO, and COMET's four copies), `pin-5` and `pin-5-blast`
(PIN 5's grenades), `comet-star` and `comet-finish`. His calls on the donor's voice and the wake's two effects
(`game/sound/`) are set out in [`sound/README.md`](sound/README.md) and wired by `moves.json` and `spec.json`.

## Review only

- `studies/commander.png` shows the final pieces beside 3-TIMES idle 113 and SHIN-Z select 318.
- `studies/portrait.png` is the portrait as drawn (358 × 367), which `game/ui/portrait.png` reduces to the card's size in
  the same colours. The select screen shows his whole body, as 3-TIMES's does (the owner's choice).
- `studies/selection.png` compares the original Ruby, Imperial and Flare proposals on the idle and portrait.
- `studies/commanders.png` holds the three concept portraits in that order, in 724 px square cells.

These studies stay outside the game export. Pull the complete set with `dvc pull art/fivetimes/studies/*.dvc`.
