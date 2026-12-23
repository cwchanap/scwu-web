import { lampOf } from '../characters';
import type { Lamp } from '../characters';
import type { Effect, Fighter } from '../matchTypes';

// Authored (HPA-1356): SHUWA's lamp is a three-minute clock, the first match
// rule kept outside match.ts. The match holds each fighter's clock
// (`Fighter.clock`) and calls in at five points: a command entering a move
// (clockPressed), a script reading or writing the lamp's variable (clockRead,
// clockWrite), an object setting a box (clockBoost), and the end of each tick
// (clockStep).
// The HUD and the scene read it through rules/index.ts.
//
// The lamp starts each round full, the clock still. The first skill or super
// he begins starts it, and it runs in real time: `minutes` minutes of
// `minute` ticks. Skills cost nothing while it runs. The last minute is red:
// his beams hit harder. Then it is dark, and his scripts' own test plays
// RECHARGE for any skill or super pressed (export_authored), which stands it
// full and still again. A landed Chuck gives a minute back. At the low-life
// line the lamp stays red and never goes dark.

// What the clock reads of the match.
export interface ClockMatch {
  ticks: number;
  lifeLineMark(f: Fighter): number;
}

// The ticks since a skill started the clock, or null while it stands full and
// still. A plain number, so a fighter copy carries its own.
export type Clock = number | null;

export type LampState = 'lit' | 'red' | 'dark';

const minutesLeft = (lamp: Lamp, clock: Clock) =>
  clock === null
    ? lamp.minutes
    : Math.max(0, lamp.minutes - Math.floor(clock / lamp.minute));

// Lit until the last minute, red through it, dark once it runs out; red at
// the low-life line whatever the clock reads. No lamp, no state.
export function lampState(
  match: ClockMatch,
  f: Fighter,
): LampState | undefined {
  const lamp = lampOf(f.who);
  if (!lamp) return undefined;
  if (f.hp <= match.lifeLineMark(f)) return 'red';
  const left = minutesLeft(lamp, f.clock);
  return left > 1 ? 'lit' : left ? 'red' : 'dark';
}

// Whether the clock has run all its minutes, whatever his life: the low-life
// line keeps the lamp red and never dark (lampState), but the giant form
// (rules/giant.ts) lasts one clock and ends on its ticks.
export function clockOut(f: Fighter) {
  const lamp = lampOf(f.who);
  return (
    lamp !== undefined &&
    f.clock !== null &&
    f.clock >= lamp.minutes * lamp.minute
  );
}

// A red lamp blinks: red for the first 25 ticks of every 50 (250 ms), then
// blue. The beep sounds as each red begins.
export const redShown = (match: ClockMatch) =>
  Math.floor(match.ticks / 25) % 2 === 0;

// The lamp's variable as his scripts' tests read it (export_authored): the
// minutes gone, `step` each, red always reading as the last minute. It is
// worked out at the read from the clock and his life as they stand, so a
// life change earlier in the tick counts. Undefined for any other variable,
// which the match keeps itself.
export function clockRead(match: ClockMatch, f: Fighter, index: number) {
  const lamp = lampOf(f.who);
  if (lamp?.variable !== index) return undefined;
  const gone =
    lampState(match, f) === 'red'
      ? lamp.minutes - 1
      : lamp.minutes - minutesLeft(lamp, f.clock);
  return gone * lamp.step;
}

// After a command entered `action`: a skill that began (not turned into
// RECHARGE, a refused super or a busy stand) starts a still clock.
export function clockPressed(f: Fighter, action: number) {
  if (
    f.clock === null &&
    lampOf(f.who)?.skills.includes(action) &&
    f.action === 'script' &&
    f.branch === action
  )
    f.clock = 0;
}

// A script's write to the lamp's variable, which the clock takes in place of
// the variable: RECHARGE's refill (a set to 0) stands it full and still, and
// a landed Chuck's add of −step gives a minute back. False for any other
// variable, which the match writes itself.
export function clockWrite(
  f: Fighter,
  index: number,
  value: number,
  add: boolean,
) {
  const lamp = lampOf(f.who);
  if (lamp?.variable !== index) return false;
  const ticks = (value / lamp.step) * lamp.minute;
  if (!add) f.clock = value ? ticks : null;
  else if (f.clock !== null)
    f.clock = Math.min(
      lamp.minutes * lamp.minute,
      Math.max(0, f.clock + ticks),
    );
  return true;
}

// The damage of a box an object sets: while its owner's lamp is red, the
// shots the lamp names (`boost`: SPECIUM's) hit harder.
export function clockBoost(
  match: ClockMatch,
  self: Fighter | undefined,
  actor: Fighter | Effect,
  damage: number,
) {
  if (!self || !damage || !('clip' in actor)) return damage;
  const percent = lampOf(self.who)?.boost[String(actor.clip)];
  if (!percent || lampState(match, self) !== 'red') return damage;
  return Math.round((damage * percent) / 100);
}

// The end of a tick: a running clock moves on, and a red lamp beeps as each
// red blink begins (the sound returned), not for a fighter at 0 life: his lamp
// reads red, and a knocked-out ally stays present to the battle's end.
export function clockStep(match: ClockMatch, f: Fighter) {
  const lamp = lampOf(f.who);
  if (!lamp) return undefined;
  if (f.clock !== null)
    f.clock = Math.min(lamp.minutes * lamp.minute, f.clock + 1);
  return lamp.beep !== undefined &&
    f.present &&
    f.hp > 0 &&
    match.ticks % 50 === 0 &&
    lampState(match, f) === 'red'
    ? lamp.beep
    : undefined;
}

// The HUD's lamps (hud.ts), nearest his face first: one lit for each minute
// left, the last minute's blinking red, a dark one for each minute gone. At
// the low-life line all blink red.
export type Pip =
  | 'lit'
  | 'red'
  | 'dark'
  // Authored (HPA-1080): 5-TIMES's wake's diamonds (rules/wake.ts): his own,
  // one that waits and an empty one.
  | 'gold'
  | 'ruby'
  | 'hollow';
export function clockPips(match: ClockMatch, f: Fighter): Pip[] | undefined {
  const lamp = lampOf(f.who);
  if (!lamp) return undefined;
  const blink: Pip = redShown(match) ? 'red' : 'lit';
  const low = f.hp <= match.lifeLineMark(f);
  const left = minutesLeft(lamp, f.clock);
  return Array.from({ length: lamp.minutes }, (_, i) =>
    low ? blink : i >= left ? 'dark' : left === 1 ? blink : 'lit',
  );
}

// His chest lamp's swap (scene.ts): red while a red blink shows, dark once
// the clock is out, none while lit.
export function clockSwap(match: ClockMatch, f: Fighter) {
  const state = lampState(match, f);
  return state === 'dark'
    ? 'dark'
    : state === 'red' && redShown(match)
      ? 'red'
      : undefined;
}
