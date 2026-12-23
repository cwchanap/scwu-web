import { ART_SCALE } from '../characters';
import type { Fighter } from '../matchTypes';
import { FIGHTER_MARGIN } from '../matchWorld';

// Authored (HPA-1080): a leap over the opponent, a match rule kept outside
// match.ts like the clock: a move's `vault` event throws the leaper in an arc
// `ticks` ticks long and `rise` source px high that comes down `past` source px
// beyond the opponent he met, on its far side from where he began. He steers
// for that spot each tick, so a slide or a push under him does not spoil it.
// Where the stage's end leaves too little room beyond the opponent, it is drawn
// out from the wall over the same ticks, so he still comes down behind it. The
// floor ends it, however soon he meets it (match.ts land). A blow that takes
// him out of the script, or a KO of the opponent, ends it (one that puts him in
// a script of his own, as RARIO's mushrooms do, clears it in match.ts).
// Nothing in it knows whose it is.

export interface Vault {
  foe: Fighter;
  // The side of the opponent he comes down on: its far side from where he began.
  dir: -1 | 1;
  // How far beyond it, in canvas px.
  past: number;
  // Ticks of the arc still to come.
  left: number;
  // Those left at its top, if he leaves an afterimage there, else 0.
  top: number;
}

export function vaultBegin(
  f: Fighter,
  foe: Fighter,
  {
    ticks,
    rise,
    past,
    wake,
  }: { ticks: number; rise: number; past: number; wake: boolean },
) {
  const dir = (Math.sign(foe.x - f.x) || f.facing) as -1 | 1;
  f.vault = {
    foe,
    dir,
    past: past * ART_SCALE,
    left: ticks,
    top: wake ? ticks >> 1 : 0,
  };
  f.ax = 0;
  // n ticks up and down: y(n) = n vy + g n (n + 1) / 2, back at 0 after `ticks`.
  f.gravity = (8 * rise * ART_SCALE) / (ticks + 1) ** 2;
  f.vy = (-f.gravity * (ticks + 1)) / 2;
}

// Each tick of the arc, before he moves: `stageWidth` in source px. True where he
// stands at its top and leaves an afterimage (wake.ts).
export function vaultStep(f: Fighter, stageWidth: number): boolean {
  const { vault } = f;
  if (!vault) return false;
  // One KO'd flies off on its own: he finishes the arc where it was heading.
  if (f.action !== 'script' || !vault.left || !vault.foe.hp) {
    f.vault = null;
    return false;
  }
  const { foe, dir, past, left, top } = vault;
  // Within the stage's end walls (match.ts wallsOf).
  const to = Math.max(
    FIGHTER_MARGIN,
    Math.min(stageWidth * ART_SCALE - FIGHTER_MARGIN, foe.x + dir * past),
  );
  f.vx = (to - f.x) / left;
  foe.x -= (dir * Math.max(0, past - dir * (to - foe.x))) / left;
  vault.left--;
  return left === top;
}
