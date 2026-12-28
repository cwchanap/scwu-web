// HPA-1052. The poses, hits, holds and stock costs live in SAIBA's moves.json.
// These are the parts that depend on the stage or on another moving actor.
import { commanded } from '../commands';
import { ART_SCALE as px } from '../characters';
import { lifeMark } from '../matchActors';
import type { Match } from '../match';
import type { Effect, Fighter, ScriptBox } from '../matchTypes';
import { FIGHTER_MARGIN, WIDTH } from '../matchWorld';
import { startGale, turnWind } from './wind';

const PUNCH = 8320; // G
const KICK = 8208; // H

const STILL = 19000,
  CUT = 19005,
  BACKHAND = 19006,
  GONE = 19007;
const KURO = 19010,
  SHIRO = 19011,
  BOTH = 19012;
const ADVENT = 19020,
  SHADOW = 19025,
  COUNTER = 19026;
const FLASH = 19030,
  CIRCLE = 19031,
  BIRD = 19032,
  DIVE = 19033;
const FEAR = 19040,
  NOVA = 19045,
  SANCTUS = 19050,
  CHOIR = 19051;
const GUST = 19116; // unseen, it plays the turn's gust
const BLACK = 19110,
  WHITE = 19111,
  RING = 19120,
  FIRE = 19123,
  BALL = 19142;

export interface Wings {
  dir: -1 | 1;
  left: number;
  start: number;
  calm?: boolean;
  cat?: Fighter;
  white?: Effect;
  scratch?: boolean;
  bird?: Effect;
  pull?: number;
}

function draw(
  m: Match,
  f: Fighter,
  action: number,
  x = f.x,
  y = f.y,
  behind = false,
) {
  return m.spawnObject({ x, y, facing: f.facing }, m.fighters.indexOf(f), {
    flags: behind ? 4 : 5,
    action,
    offset: 0,
    x: 0,
    y: 0,
    slot: 0,
    z: 0,
  });
}

export const halo = (f: Fighter) =>
  f.gale && !f.wings
    ? { who: f.who, clip: 19103, age: f.age, alpha: 0.55, atHead: true }
    : undefined;

export function galeHit(m: Match, f: Fighter) {
  if (f.who !== 'saiba' || f.hp > lifeMark(f, 156) || !f.hp || f.gale || m.over)
    return;
  f.gale = true;
  if (!m.wind.gale) {
    startGale(m);
    draw(m, f, 19104, f.x, f.y - 175 * px);
  }
}

// She is casting BE STILL and the wind has yet to turn.
export const turningWind = (f: Fighter) => !!f.wings?.calm;

// A completed cast leaves its reversal pending through any other calm.
// An interrupted cast releases only its own hold on the wind.
function releaseCalm(m: Match, w: Wings) {
  w.calm = false;
  if (m.wind.resume && !m.fighters.some((o) => o.wings?.calm)) {
    m.wind.dir = m.wind.resume;
    delete m.wind.resume;
  }
}

export function foldWings(m: Match, f: Fighter) {
  if (f.wings?.calm) releaseCalm(m, f.wings);
  f.wings = undefined;
  draw(m, f, 19101, f.x, f.y - 118 * px);
  for (const x of [-60, 10, 50])
    draw(m, f, 19102, f.x + x * px, f.y - (150 + x) * px);
}

export const wingMove = (key: number) => key >= STILL && key <= CHOIR;

export function wingsBegin(m: Match, f: Fighter, key: number) {
  if (f.who !== 'saiba' || !wingMove(key)) return;
  const dir = m.wind.dir || m.wind.resume || f.facing;
  f.wings = { dir, left: m.cameraX, start: f.x };
  if (key === STILL && (m.wind.dir || m.wind.resume)) {
    f.wings.calm = true;
    m.wind.resume = dir;
    m.wind.dir = 0;
  }
  if ([KURO, ADVENT, FLASH, FEAR, NOVA].includes(key)) f.facing = dir;
  if (key === SANCTUS) f.facing = dir === 1 ? -1 : 1;
  draw(m, f, 19100, f.x, f.y - 118 * px);
}

// Timed steps use only fresh presses after the current step began. The last
// few ticks of a stop still count, just as for a command event.
export function wingsStep(m: Match, f: Fighter, history: number[]) {
  const w = f.wings!;
  const { dir } = w;
  const t = f.age;
  const press = (button: number) =>
    commanded(history, [button], Math.min(18, t));
  const edge = w.left + (dir > 0 ? WIDTH - FIGHTER_MARGIN : FIGHTER_MARGIN);
  const other = w.left + WIDTH - (edge - w.left);
  switch (f.branch) {
    case STILL:
      if (w.calm && t >= (m.wind.gale ? 20 : 60)) {
        turnWind(m, dir);
        releaseCalm(m, w);
        draw(m, f, GUST);
        f.age = 60;
      }
      break;
    case CUT:
    case BACKHAND:
      if (t >= 18 && t < 39 && press(PUNCH))
        return f.branch === CUT ? BACKHAND : GONE;
      break;
    case GONE:
      if (!t) {
        w.left = m.cameraX;
        w.start = f.x;
        f.facing = dir;
      }
      if (t >= 12 && t <= 32) {
        const wide = m.battle && !(m.battle.letterings & 4);
        const wall = wide
          ? w.left + (dir > 0 ? WIDTH : 0)
          : edge + m.cameraX - w.left;
        const x = w.start + ((wall - w.start) * (t - 12)) / 20;
        if (t === 12) draw(m, f, 19108, x, -157 * px, true);
        if (t < 32) draw(m, f, 19109, x, -157 * px, true);
        f.x = x;
      }
      break;
    case KURO:
      if (t >= 24 && t < 70 && press(KICK)) return SHIRO;
      break;
    case SHIRO:
      if (t >= 18 && press(KICK)) w.scratch = true;
      if (
        w.scratch &&
        w.cat &&
        w.white &&
        (w.white.connected || !m.effects.includes(w.white))
      )
        return BOTH;
      break;
    case ADVENT:
      if (t === 14) draw(m, f, 19115, other, 0, true);
      if (t >= 14 && t < 30) {
        f.x = w.start + ((edge - w.start) * (t - 14)) / 15;
        f.y = -(t - 14) * 9 * px;
      }
      if (t >= 30 && t < 75) {
        f.x = other;
        f.y = -Math.min(1, (75 - t) / 21) * 335 * px;
      }
      if (t === 75) f.y = 0;
      break;
    case CIRCLE:
    case BIRD:
      if (f.branch === BIRD) f.facing = dir;
      if (t === 150 || (t >= 25 && press(PUNCH)))
        return f.branch === CIRCLE ? BIRD : DIVE;
      break;
    case DIVE:
      if (!t) w.start = f.x;
      if (t >= 14 && t <= 24 && w.bird) {
        f.x = w.start + ((w.bird.x - w.start) * (t - 14)) / 10;
      }
      break;
    case NOVA:
      if (t === 14)
        for (const offset of [-150, -85, 85, 150]) {
          const light = draw(
            m,
            f,
            19140,
            f.x + offset * px,
            -(Math.abs(offset) > 100 ? 300 : 400) * px,
          );
          if (light) {
            light.vx = (f.x - light.x) / 60;
            light.vy = (-365 * px - light.y) / 60;
          }
        }
      break;
    case SANCTUS:
      if (t === 12) {
        for (let x = other; (f.x - x) * dir > 95 * px; x += 64 * px * dir) {
          const gust = draw(m, f, 19150, x, 0, true);
          if (gust) gust.facing = dir;
        }
        const curl = draw(m, f, 19151, f.x - dir * 140 * px);
        if (curl) curl.facing = dir;
      }
      break;
    case CHOIR:
      if (t > 0 && t < 29 && f.grabbed?.held) {
        const x = gustHold(f, f.grabbed, 84);
        f.grabbed.held.x = x;
        f.grabbed.x = f.x + f.facing * x * px;
      }
      if (t === 161) f.facing = dir;
      break;
  }
}

// The first hold starts where the floor gust caught its victim. It slides
// into the normal 84 px grip over 30 ticks, then the script owns the pair.
export function gustHold(f: Fighter, other: Fighter, x: number) {
  if (!f.wings || f.branch !== CHOIR || f.age > 29) return x;
  const from = (f.wings.pull ??= ((other.x - f.x) * f.facing) / px);
  return from + ((x - from) * (f.age + 1)) / 30;
}

export function overshadow(
  f: Fighter,
  source: Fighter | Effect,
  grab: boolean,
  damage: number,
) {
  return f.wings &&
    f.branch === SHADOW &&
    f.age < 40 &&
    !('clip' in source) &&
    !grab &&
    damage > 0
    ? COUNTER
    : undefined;
}

// The ring and gust boundaries in the mockup measure to the fighter's
// position. A wide body overlapping from outside must still be safe.
export function windReaches(
  f: Fighter,
  source: Fighter | Effect,
  target: Fighter,
) {
  if ('clip' in source) {
    if (!source.flight) return true;
    const distance = ((target.x - source.flight.from) * source.facing) / px;
    if (source.clip === RING) return distance >= -70;
    return distance >= 0 && distance <= source.flight.range;
  }
  const w = f.wings;
  if (!w) return true;
  const distance = ((target.x - f.x) * w.dir) / px;
  switch (f.branch) {
    case FEAR:
      return distance >= -150 && distance <= 300;
    case SANCTUS:
      return (
        distance <= 100 && target.x >= w.left && target.x <= w.left + WIDTH
      );
    case GONE:
      return (
        distance >= -30 && target.x >= w.left && target.x <= w.left + WIDTH
      );
    case ADVENT:
      return f.age >= 69 || distance >= -30;
    case BOTH:
      return w.cat === target;
  }
  return true;
}

// BOTH scratches where the cats clung, even beyond the camera in a gale.
// The script's box offsets are local to SAIBA and mirrored by her facing.
export function placeScratch(f: Fighter, box: ScriptBox) {
  const target = f.wings?.cat;
  if (f.branch !== BOTH || !target) return;
  box.x += ((target.x - f.x) * f.facing) / px;
  box.y += (target.y - f.y) / px;
}

export function launch(m: Match, f: Fighter, e: Effect) {
  const w = f.wings;
  if (!w || ![BLACK, WHITE, RING, FIRE, BALL].includes(Number(e.clip))) return;
  e.facing = w.dir;
  const cat = e.clip === BLACK || e.clip === WHITE;
  e.flight = { from: f.x, range: cat && !m.wind.gale ? 420 : m.stageWidth };
  if (e.clip === FIRE) w.bird = e;
  if (e.clip === WHITE) w.white = e;
}

// Already travelling with the wind captured on release. Never accelerate
// again under windShot or turn with a later BE STILL. True retires the shot.
export function flightStep(m: Match, e: Effect) {
  const flight = e.flight!;
  if (e.held || e.hitStop || e.age < 0) return false;
  if (e.connected && e.clip !== FIRE) return true;
  const t = e.age,
    dir = e.facing;
  switch (e.clip) {
    case BLACK:
    case WHITE:
      e.x += dir * 8 * px;
      if (e.clip === WHITE)
        e.y = -(95 + 62 * Math.sin(Math.min(1, t / 46) * Math.PI)) * px;
      break;
    case RING:
      if (t >= 15) e.x += dir * 14 * px;
      break;
    case FIRE:
      if (
        t >= 180 ||
        (m.fighters[e.owner]?.branch === DIVE && m.fighters[e.owner].age >= 24)
      )
        return true;
      if (!e.connected) e.x += dir * 3 * px;
      break;
    case BALL:
      if (t < 14) {
        e.x += (dir * 110 * px) / 14;
        e.y += (255 * px) / 14;
      } else e.x += dir * 8 * px;
      break;
  }
  return (
    (e.x - flight.from) * dir > flight.range * px ||
    e.x < 0 ||
    e.x > m.stageWidth * px
  );
}

export const novaChip = (source: Fighter | Effect) =>
  'clip' in source && source.flight && source.clip === BALL ? 90 : undefined;

export function wingHit(
  m: Match,
  f: Fighter,
  source: Fighter | Effect,
  target: Fighter,
) {
  const pending = target.pending;
  if (!pending || !('action' in pending) || !target.hp) return;
  if ('clip' in source && source.flight) {
    if (source.clip === FIRE) pending.stop = 50;
    if (
      (source.clip === BLACK || source.clip === WHITE) &&
      f.wings &&
      (f.branch === KURO || f.branch === SHIRO)
    )
      f.wings.cat = target;
  } else if (f.wings && f.branch === BOTH) {
    pending.stop = 70;
    for (const [clip, x, y] of [
      [19112, -24, -70],
      [19113, 14, -160],
    ]) {
      const cat = draw(m, f, clip);
      if (cat) cat.follow = { parent: target, x, y };
    }
  }
}
