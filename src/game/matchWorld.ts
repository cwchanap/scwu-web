import { script } from './animations';
import type { SourceEvent } from './animations';
import { CHARACTERS } from './characters';
import type { Who } from './characters';
import type { Fighter, ShakeAxis } from './matchTypes';

export const SUPER_CONTROLS = [
  'getterBeam',
  'musashi',
  'changeAttack',
  'blackRush',
  'megaBeam',
] as const;

export const TICK_MS = 10;
export const WIDTH = 960;
export const HEIGHT = 720;
export const GROUND = 636;
// ART_SCALE lives in characters.ts: the select screen needs it, and importing
// it from here made select and match a two-way import cycle (HPA-770).
// The walls with the camera at either end of the stage: 50 source pixels in.
export const FIGHTER_MARGIN = 50 * 1.5;
// Authored (HPA-972): the roster cap for summons, beyond which `summon`
// refuses — the palette and bit-mask paths have no automatic safe cap.
export const MAX_FIGHTERS = 10;
// Opcode 1 uses 16.16 velocity scaled by floor(65536 / 100) at speed 10.
// Convert the recovered source velocities to the web's 1.5-scale arena.
export const SOURCE_VELOCITY_SCALE = (655 / 65536) * 1.5;
// Opcode 1 acceleration uses floor(0x3c0000 / 100²) in the same 16.16 units.
export const SOURCE_ACCELERATION_SCALE = (393 / 65536) * 1.5;
// The same block's 510 life. Its 30% (153, desperationOf) selects desperation
// branches and, in 0x40e7c0, shrinks every loss to 60%.
export const LIFE = 510;
// Vs. single play's rounds to win (0x470048, 0x4087da): GAME.INI's
// Editor.TestPlay.VSSinglePlay, 3 (0x414afc).
export const ROUNDS_TO_WIN = 3;
// 0x4124c9 deletes an object that doesn't follow its parent once it leaves
// x −50..width + 50 (−50..1330 on the recovered 1280 stage) or y −50..1010
// source pixels; the floor is y 920 (0x412247).
export const inWorld = ({ x, y }: { x: number; y: number }, width: number) =>
  x >= -50 * 1.5 && x <= (width + 50) * 1.5 && y >= -970 * 1.5 && y <= 90 * 1.5;
// The summon seat keeps 50 source pixels from each stage end (50..1230 on
// the recovered 1280 stage).
export const clampStageX = (x: number, width: number) =>
  Math.min((width - 50) * 1.5, Math.max(50 * 1.5, x));
// The camera views 640 source pixels and clamps to 0..width − 640
// (0x40b2cc–0x40b314; 0..640 on the recovered 1280 stage). Authored
// (HPA-1236): `left` keeps it to a span of `width` that starts there.
export const clampCamera = (
  { x, y }: { x: number; y: number },
  width: number,
  left = 0,
) => ({
  x: Math.max(left, Math.min(left + width - 640, x)),
  y: Math.max(0, Math.min(480, y)),
});
// Op 0x01: flag bit 0 adds; bits 1–4 keep vx, vy, ax and ay unchanged.
export function motion(
  actor: Pick<Fighter, 'vx' | 'vy' | 'ax' | 'gravity' | 'facing'>,
  event: Extract<SourceEvent, { op: 'motion' }>,
) {
  const set = (current: number, value: number) =>
    event.flags & 1 ? current + value : value;
  if (!(event.flags & 2))
    actor.vx = set(actor.vx, actor.facing * event.vx * SOURCE_VELOCITY_SCALE);
  if (!(event.flags & 4))
    actor.vy = set(actor.vy, event.vy * SOURCE_VELOCITY_SCALE);
  if (!(event.flags & 8))
    actor.ax = set(
      actor.ax,
      actor.facing * event.ax * SOURCE_ACCELERATION_SCALE,
    );
  if (!(event.flags & 16))
    actor.gravity = set(actor.gravity, event.ay * SOURCE_ACCELERATION_SCALE);
}
// Forward enters the default-action table's walk and back its back walk
// (+0x757c, 0x4111b3–0x411209), each moving at its own op 0x01: Ryuko's raw
// 230 and −180 (PCs 32, 41), 3-TIMES's 350 and −300.
export function walkSpeed(who: Who, back: boolean) {
  const { events } = script(CHARACTERS[who].walks[Number(back)], who);
  const launch = events.find((event) => event.op === 'motion');
  return launch?.op === 'motion' ? launch.vx * SOURCE_VELOCITY_SCALE : 0;
}

export function stepShake(
  axis: ShakeAxis,
  frame: number,
  random: () => number,
) {
  if (!axis.left) return;
  if (!--axis.left) {
    axis.offset = 0;
    return;
  }
  const p = Math.trunc((axis.left * 100) / axis.frames);
  const { type, amplitude } = axis;
  if (type === 1) axis.offset = Math.trunc((amplitude * p) / 100);
  else if (type === 2) axis.offset = Math.trunc((amplitude * (100 - p)) / 100);
  else if (type === 3) axis.offset = amplitude;
  else if (type === 4 && amplitude) axis.offset = random() % amplitude;
  if (frame & 1) axis.offset = -axis.offset;
}

export class FixedClock {
  private remainder = 0;
  advance(deltaMs: number, tick: () => void) {
    // ponytail: discard long stalls after 250 ms; no background catch-up for a local match.
    this.remainder += Math.max(0, Math.min(250, deltaMs));
    while (this.remainder >= TICK_MS) {
      this.remainder -= TICK_MS;
      tick();
    }
  }
  reset() {
    this.remainder = 0;
  }
}
