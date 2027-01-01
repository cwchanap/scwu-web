import { animationDuration, exported, NORMAL_COLOR } from './animations';
import { CHARACTERS, lifeOf, SEAT_GATES, twin } from './characters';
import type { Who } from './characters';
import { HISTORY_TICKS } from './commands';
import { CPU_CONTROLS, CPU_TABLES, CpuVM } from './cpu';
import {
  GENERATED_PALETTE_BASE,
  GENERATED_PALETTE_COUNT,
  generatedColor,
  generatedHue,
  generatedHueDistance,
  generatedPalette,
} from './palettes';
import { ROSTER, takePalette } from './select';
import { updateStoryWind } from './rules/wind';
import { middleShift } from './stages';
import type { Battle, Slot } from './story';
import { MAX_FIGHTERS } from './matchWorld';
import { lifeMark, settled, fighter } from './matchActors';
import { KO_DOWN, KO_TIMELINES } from './matchReactions';
import type { Fighter, Corpse } from './matchTypes';
import type { Match } from './match';

export const toughSeat = (slot: Slot | null | undefined) =>
  Boolean(slot?.tough && !(slot.flags & 0x200));
// JS shifts wrap at 32 seats. Number represents the wider B.R. masks
// exactly, including sign extension for the native default mask (-1).
export const seatBit = (mask: number, i: number) =>
  i < 32 ? (mask >>> i) & 1 : (Math.floor(mask / 2 ** 32) >>> (i - 32)) & 1;
const EMPTY_COMMANDS: ReadonlySet<number> = new Set();
export const blockedCpuCommands = (who: Who, br: boolean) =>
  br
    ? (SEAT_GATES[who]?.enChargeCpuCommands ?? EMPTY_COMMANDS)
    : EMPTY_COMMANDS;
export const blankHistory = () => Array<number>(HISTORY_TICKS).fill(0);
// The globals a match starts with when no screen has run: 0, as the title's
// demos leave them, or as VS single's select screen leaves them (CHAR
// SELECT's 2 at 50, its 2P cursor's 1 at 1000 and 3 at 50, KGT PCs 549,
// 541) or VS multi's (TEAM VS's demo, 3 at 100).
export const selected = (global3: number) => {
  const globals = Array<number>(64).fill(0);
  if (global3) Object.assign(globals, { 1: 1000, 2: 50, 3: global3 });
  return globals;
};
// Check when a streamed KO can use a frozen pose. A branched KO down is not
// its canonical corpse pose yet: ZIRO's first timeline branches into the rest
// of his DOWN2/DOWN3 presentation, so only the current branch's full motionless
// pass completes it.
const deathPresentationSettled = (f: Fighter) => {
  if (f.y !== 0 || f.vy !== 0 || f.held?.pose) return false;
  if (f.action === 'koLand') {
    if (!f.branch) return f.age >= animationDuration('koLand', f.who);
    return settled(f) && f.age >= animationDuration(f.branch, f.who);
  }
  return (
    f.action === 'script' &&
    f.hp === 0 &&
    !!f.branch &&
    settled(f) &&
    f.age >= animationDuration(f.branch, f.who)
  );
};

// Every round set-up places the players at 390 and 890 source pixels
// (0x408a2e, 0x408ac3), and their Br. intros move them from there.
// Authored (HPA-1236): a wider stage moves both by its middleShift, so a
// VS round on Z Carrier Deck opens in its middle screen.
const introFighters = (
  [a, b]: [Who, Who],
  shift: number,
): [Fighter, Fighter] => [
  { ...fighter((390 + shift) * 1.5, 1, a), action: 'intro' },
  { ...fighter((890 + shift) * 1.5, -1, b), action: 'intro' },
];

// State 100 spawns a story's 1P, then each slot's player (0x408b14), every
// slot a CPU of its level (0x408bb0, 0–100). Authored: they roll the
// first one's rand, as the engine's CPUs share one.
export function seat(match: Match, battle: Battle, seed: number) {
  match.seats = [0];
  match.slots = [null];
  battle.slots.forEach((slot, i) => {
    if (!slot) return;
    const who = ROSTER[slot.player]!;
    const level = Math.max(0, Math.min(100, slot.level));
    const vm = new CpuVM(
      CPU_TABLES[who],
      level,
      seed,
      CPU_CONTROLS[who],
      blockedCpuCommands(who, match.br),
    );
    if (match.seats.length > 1) vm.shared = match.cpus[1]!;
    match.cpus[match.seats.length] = vm;
    match.seats.push(i + 1);
    match.slots.push(slot);
  });
}

// The fighter in a seat, if a slot seats one.
export function bySeat(match: Match, seat: number): Fighter | undefined {
  return match.fighters[match.seats.indexOf(seat)];
}

// Each player's story set-up (0x411d0a) at its first step: the 1P fights
// every player but its allies (a slot's flag bit 9), a slot those its +6
// names (a bit per seat), and faces left unless an ally. A slot enters at
// once (bits 1–2 0); after its seconds (+0xb, plus rand % +0xc), stopped
// that long as +0x40 (1); or once its watched player's (+0xd) life falls
// below its mark (+0xe), retrying each step until then (2).
export function storyFighters(match: Match) {
  const battle = match.battle!;
  // Masks by seat, as fighter indices.
  const bits = (mask: number) =>
    match.seats.reduce(
      (bits, seat, i) => bits + seatBit(mask, seat) * 2 ** i,
      0,
    );
  const allies = match.slots.reduce(
    (mask, slot, i) =>
      slot && slot.flags & 0x200 ? mask + 2 ** match.seats[i] : mask,
    0,
  );
  match.waits = match.slots.map(() => null);
  return match.slots.map((slot, i) => {
    const who = slot ? ROSTER[slot.player]! : match.characters[0];
    const ally = !slot || slot.flags & 0x200;
    const f = fighter((slot ?? battle).x * 1.5, ally ? 1 : -1, who);
    // Authored (HPA-858): the boss B.R. ANOTHER route marks its regular
    // enemy seats tough — twice the life, five 100-EN stocks and doubled
    // positive EN gain. The stats seat on every rebuild of the round's
    // fighters (nextRound shares this path), never accumulating, and
    // compose with the Cheats snapshot in cheatSeat.
    if (toughSeat(slot)) {
      f.maxHp = 2 * lifeOf(f.who);
      f.hp = f.maxHp;
      f.maxStock = 5;
      f.enGainMultiplier = 2;
    }
    f.enemies = bits(slot ? slot.enemies : -2 - allies);
    const entry = slot ? (slot.flags >> 1) & 3 : 0;
    if (entry === 2) {
      Object.assign(f, { present: false, shown: false });
      match.waits[i] = slot;
      return f;
    }
    takeSeat(match, i);
    opening(match, f);
    if (entry === 1) {
      f.hitStop = slot!.delay * 100;
      if (slot!.random) f.hitStop += (match.cpu.random() % slot!.random) * 100;
      f.shown = f.hitStop === 0;
    }
    return f;
  });
}

// The fighters hostile to the 1P, by seat — never the 1P itself.
// Authored (HPA-972): only the natives — a summon never decides whether
// the native hostiles are beaten. Authored (HPA-771): exposed read-only,
// so the scene's br-another defeated-enemy fact reads the same native
// hostility the brawl does.
export function enemiesOfOne(match: Match) {
  return match.natives.filter((_, i) => match.hostile(0, i));
}

// Authored: all hostile seats count.
export function brawlEnemies(match: Match) {
  if (!match.battle) return null;
  const enemies = match.enemiesOfOne;
  return enemies.length > 1 ? enemies : null;
}

export function brawlBeaten(match: Match) {
  return match.enemiesOfOne.every((f) => f.downed);
}

export function enemiesRemaining(match: Match): number | undefined {
  if (!match.battle?.chaos) return undefined;
  return match.enemiesOfOne.filter((f) => !f.downed).length;
}

// Authored (HPA-1223): one scalar row per seated fighter, in fighter order
// — summons and scheduled entrants included, a retired body keeping its
// single row. The 1P is the player; every other seat is an ally unless the
// 1P fights it. State reads present+downed: present is present or down,
// absent is pending or, once downed, out.
export interface Seat {
  key: Who;
  side: 'player' | 'ally' | 'hostile';
  hp: number;
  maxHp: number;
  state: 'present' | 'down' | 'pending' | 'out';
}
export function seatsOf(match: Match): Seat[] {
  return match.fighters.map((f, i) => ({
    key: f.who,
    side: i === 0 ? 'player' : match.hostile(0, i) ? 'hostile' : 'ally',
    hp: f.hp,
    maxHp: f.maxHp,
    state: f.present
      ? f.downed
        ? 'down'
        : 'present'
      : f.downed
        ? 'out'
        : 'pending',
  }));
}

// Streamed battles load their opening fighters and delayed partner first.
export function packFighters(match: Match): Fighter[] {
  if (!match.streamsReinforcements) return match.fighters;
  return match.fighters.filter(
    (f, i) => f.present || match.waits[i]?.watch === 0,
  );
}

export function lookahead(match: Match): Who[] {
  if (!match.streamsReinforcements) return [];
  const pairCount = match.battle?.chaos?.pairCount ?? match.waits.length;
  const heads: Who[] = [];
  const pair = match.waits.findIndex(
    (slot, i) => slot && i <= pairCount && slot.watch !== 0,
  );
  const boss = match.waits.findIndex(
    (slot, i) => slot && i > pairCount && slot.watch !== 0,
  );
  if (pair !== -1) heads.push(match.fighters[pair].who);
  if (boss !== -1) heads.push(match.fighters[boss].who);
  return heads;
}

export function settleStreamedCorpses(match: Match) {
  if (!match.streamsReinforcements) return;
  for (const [i, f] of match.fighters.entries()) {
    if (!f.present || !f.downed || f.hitStop !== 0 || !match.hostile(0, i))
      continue;
    if (!deathPresentationSettled(f)) continue;
    const corpse = {
      fighter: f,
      palette: match.palettes[i]!,
      order: i - 0.5,
      color: { ...NORMAL_COLOR },
      poseDirty: true,
    };
    settleCorpse(corpse);
    match.corpses.push(corpse);
    clearDefeatedSeat(match, i, f);
    // The fighter stays seated. Its frozen body has its own display.
    f.present = false;
    f.shown = false;
    f.trail = null;
  }
}

function settleCorpse(corpse: Corpse) {
  const f = corpse.fighter;
  f.y = 0;
  f.vx = f.vy = f.ax = f.gravity = 0;
  f.moving = 0;
  f.held = null;
  f.copy = null;
  f.action = 'koLand';
  // ZIRO's ordinary B.R. terminal lies in his own KO DOWN3 frame, not the
  // shared clip's standing final image.
  f.branch = KO_TIMELINES.has(f.who) ? twin(f.who, KO_DOWN) : null;
  f.age = f.branch
    ? animationDuration(f.branch, f.who) - 1
    : animationDuration('koLand', f.who);
  f.z = 0x3c;
  f.color = { ...NORMAL_COLOR };
  corpse.color = { ...NORMAL_COLOR };
  corpse.poseDirty = true;
}

// Release actor references once the body freezes. Its permanent index owns
// any objects already in flight and this tick's cues until they end naturally.
function clearDefeatedSeat(match: Match, index: number, old: Fighter) {
  if (match.enemy === index) {
    match.enemy = -1;
    match.enemyTicks = 0;
  }
  for (const f of match.fighters) {
    if (f === old) continue;
    if (f.target === old) f.target = null;
    if (f.struckBy === old) f.struckBy = null;
    // Authored (owner, 25 Dec 2026): a move memory's riposte turns to whom it
    // caught (rules/memory.ts), which a crowd's third fighter can fell.
    if (f.memory?.riposteTarget === old) f.memory.riposteTarget = undefined;
    // `grabbed` keeps the frozen body: the move that caught him still meets
    // no one else until it ends (`Match.action` clears it), and a seat's next
    // fighter is another object (rules/grab.ts).
    const caught = f.caught;
    const caughtOld =
      caught === old ||
      !!(caught && 'clip' in caught && caught.owner === index);
    if (caughtOld) f.caught = null;
    // When held.holder names another active holder, a stale caught alone
    // must not cut its grab.
    const holder = f.held?.holder;
    if (holder ? holder === old : caughtOld) releaseVictim(match, f);
  }
}

function releaseVictim(match: Match, f: Fighter) {
  if (f.hp <= 0 || f.downed) return;
  if (f.action !== 'superHeld' && !f.held?.pose) return;
  f.hitStop = 0;
  f.held = null;
  f.bare = false;
  if (f.pending && !('key' in f.pending) && f.pending.action === 'superHeld')
    f.pending = null;
  match.action(f, 'idle', true);
}

// A downed holder cannot keep its victim frozen at hitStop −1.
export function releaseDownedHolds(match: Match) {
  for (const f of match.fighters) {
    const holder = f.held?.holder;
    if (
      holder &&
      (holder.hp <= 0 ||
        holder.action === 'down' ||
        holder.action === 'koAgain' ||
        holder.action === 'koLand' ||
        (holder.pending &&
          !('key' in holder.pending) &&
          (holder.pending.action === 'down' ||
            holder.pending.action === 'koAgain')))
    )
      releaseVictim(match, f);
  }
}

// A waiting slot's entry condition (0x411e7e): it enters once its
// watched seat's life is below the mark, an empty seat's being 0.
function arrivalDue(match: Match, i: number) {
  const slot = match.waits[i];
  if (!slot) return false;
  // Authored (HPA-767): the watched seat's mark (below) scales with the
  // watched fighter's maximum; a seat no one holds keeps life 0, so a
  // positive mark enters at once and a zero one never (the source's
  // 0 >= below).
  const watched = bySeat(match, slot.watch);
  // On streamed routes a defeated predecessor reads as no life while
  // its corpse settles.
  const watchedHp =
    match.streamsReinforcements && watched?.downed ? 0 : (watched?.hp ?? 0);
  const below = watched ? lifeMark(watched, slot.below) : slot.below;
  // Authored (HPA-770): permanent seats count the whole gauntlet; this
  // cap bounds only lane reinforcements — and therefore their fighter
  // packs — in play at once. The 1P's delayed ally is outside it.
  if (
    match.streamsReinforcements &&
    !(slot.flags & 0x200) &&
    match.fighters.filter((fighter) => fighter.present).length >= MAX_FIGHTERS
  )
    return false;
  return watchedHp < below;
}

// Authored (HPA-770): whether a streamed reinforcement is due but its pack
// is not ready. The scene holds fixed steps on this instead of letting
// asset timing decide the simulation.
export function packHold(match: Match, ready: (who: Who) => boolean) {
  if (!match.streamsReinforcements) return false;
  if (match.fighters[0]?.downed || match.enemiesOfOne.every((f) => f.downed))
    return false;
  return dueStreamedEntries(match).some(({ f }) => !ready(f.who));
}

// Authored (HPA-770): due streamed entries in seat order, with earlier
// entries consuming the lane reinforcement cap before later ones.
export function dueStreamedEntries(match: Match) {
  const due: { i: number; f: Fighter }[] = [];
  let open = MAX_FIGHTERS - match.fighters.filter((f) => f.present).length;
  for (const [i, f] of match.fighters.entries()) {
    if (f.present || !arrivalDue(match, i)) continue;
    const lane = !(match.waits[i]!.flags & 0x200);
    if (lane && open <= 0) continue;
    due.push({ i, f });
    if (lane) open--;
  }
  return due;
}

export function arrive(
  match: Match,
  f: Fighter,
  i: number,
  packReady: (who: Who) => boolean,
  arrivals?: Set<number>,
) {
  if (match.streamsReinforcements) {
    // Authored (HPA-770): sample the watch and pack state at the
    // tick boundary. A mid-tick life crossing enters on the next tick,
    // ready or not, so streaming cannot move the entry tick.
    if (!arrivals?.has(i) || !packReady(f.who)) return;
  } else if (!arrivalDue(match, i)) return;
  match.waits[i] = null;
  f.present = true;
  updateStoryWind(match, f);
  takeSeat(match, i);
  opening(match, f);
}

function whoAt(match: Match, i: number) {
  const slot = match.slots[i];
  return slot ? ROSTER[slot.player]! : match.characters[0];
}

// A generated scheme is a hue rotation, so copies of one fighter need real
// hue separation, not merely different ids. Thirty degrees is the coarse
// colour-step the eye reads as another colour; the fixed palettes are not
// rotations, so those compare by their recoloured rows instead.
const MIN_GENERATED_HUE_DISTANCE = 30;
const MIN_FIXED_PALETTE_DISTANCE = 0.06;

const colorDistance = (a: number, b: number) =>
  Math.sqrt(
    (((a >> 16) & 255) - ((b >> 16) & 255)) ** 2 +
      (((a >> 8) & 255) - ((b >> 8) & 255)) ** 2 +
      ((a & 255) - (b & 255)) ** 2,
  ) /
  (255 * Math.sqrt(3));

const fixedPaletteDistance = (who: Who, generated: number, fixed: number) => {
  const rows = CHARACTERS[who].palettes;
  const total = rows.reduce(
    (total, row) =>
      total +
      colorDistance(generatedColor(row[0], generated), row[fixed] ?? row[0]),
    0,
  );
  return rows.length ? total / rows.length : 0;
};

const generatedClose = (
  who: Who,
  candidate: number,
  other: number,
  compareFixed: boolean,
) => {
  if (other >= GENERATED_PALETTE_BASE)
    return generatedHueDistance(candidate, other) < MIN_GENERATED_HUE_DISTANCE;
  if (other < 0) return false;
  if (!other) {
    const hue = generatedHue(candidate);
    return Math.min(hue, 360 - hue) < MIN_GENERATED_HUE_DISTANCE;
  }
  return (
    compareFixed &&
    fixedPaletteDistance(who, candidate, other) < MIN_FIXED_PALETTE_DISTANCE
  );
};

const generatedSeatPalette = (match: Match, i: number, seat: number) => {
  const who = whoAt(match, i);
  const conflicts: { palette: number; compareFixed: boolean }[] = [];
  const player = match.held[match.seats[0]];
  if (player >= 0)
    conflicts.push({ palette: player, compareFixed: whoAt(match, 0) === who });
  match.seats.forEach((otherSeat, other) => {
    const palette = match.held[otherSeat];
    if (other && other !== i && palette >= 0 && whoAt(match, other) === who)
      conflicts.push({ palette, compareFixed: true });
  });
  const used = new Set(
    match.seats
      .map((otherSeat, other) => (other === i ? -1 : match.held[otherSeat]))
      .filter((palette) => palette >= GENERATED_PALETTE_BASE),
  );
  const first = generatedPalette(match.seed, seat);
  let fallback: number | undefined;
  for (let tries = 0; tries < GENERATED_PALETTE_COUNT; tries++) {
    const candidate =
      GENERATED_PALETTE_BASE +
      ((first - GENERATED_PALETTE_BASE + tries) % GENERATED_PALETTE_COUNT);
    if (used.has(candidate)) continue;
    fallback ??= candidate;
    if (
      conflicts.every(
        ({ palette, compareFixed }) =>
          !generatedClose(who, candidate, palette, compareFixed),
      )
    )
      return candidate;
  }
  return fallback ?? first;
};

// Each player's set-up takes its palette (0x412056): a slot's player
// enters with none (0x411edf), so palette 0, and every player moves on
// from one any other seat holds, this battle's or one an earlier battle
// seated, which keeps it.
export function takeSeat(match: Match, i: number) {
  const seat = match.seats[i];
  const held = match.held[seat];
  if (seat) match.held[seat] = -1;
  // B.R. LONG and CHAOS give CPU permanent story seats generated schemes,
  // apart from CHAOS's fixed-colour prelude fighters. The story's held array
  // keeps that scheme on Continue, so a retry reuses its recoloured textures
  // rather than rolling and caching another set; a seat entering for the first
  // time draws from this attempt's seed. The 1P keeps the palette its select
  // key chose.
  const fixedPalettePlayer = (player: number | undefined) =>
    match.battle?.chaos?.fixedPalettes.includes(player ?? -1);
  const fixedPalette = fixedPalettePlayer(match.slots[i]?.player);
  if (i && match.battle?.randomPalettes) {
    if (fixedPalette) {
      match.held[seat] = 0;
      return;
    }
    match.held[seat] =
      held !== undefined && held >= GENERATED_PALETTE_BASE
        ? held
        : generatedSeatPalette(match, i, seat);
    return;
  }
  // Authored (HPA-972): a summon's palette is used too, so an arriving
  // native keeps off it; the summons sit past a seat-indexed copy.
  const taken = [...match.held];
  // A retry rebuilds the fixed-colour prelude seats rather than carrying them
  // over, so their palette 0 does not move the 1P off the selected palette.
  if (!i)
    match.slots.forEach((slot, other) => {
      if (slot && fixedPalettePlayer(slot.player))
        taken[match.seats[other]] = -1;
    });
  taken.length = Math.max(taken.length, seat + 1);
  taken.push(...match.summonPalettes);
  takePalette(taken, seat, Math.max(0, match.held[seat] ?? -1));
  let palette = taken[seat]!;
  // Authored: once repeats are unavoidable, a copy still moves off any
  // palette another copy of its own fighter holds.
  const who = whoAt(match, i);
  for (
    let tries = 0;
    tries < 8 &&
    match.seats.some(
      (otherSeat, other) =>
        other !== i &&
        match.held[otherSeat] === palette &&
        whoAt(match, other) === who,
    );
    tries++
  )
    palette = (palette + 1) % 8;
  match.held[seat] = palette;
}

// Each fighter's palette: native seats read the session's held palettes,
// while story summons keep their own per-round palettes so a departed
// summon never leaks into later rounds or battles (HPA-972).
export function palettes(match: Match) {
  return match.seats.map((seat, i) =>
    i < match.nativeCount
      ? Math.max(0, match.held[seat] ?? -1)
      : (match.summonPalettes[i - match.nativeCount] ?? 0),
  );
}

// Each set-up enters each player's 開始時 (+0x759c, 0x412180), which plays
// as a script from the round's first step: VS single's intro for global 3
// = 50, and otherwise its jump to 開始時 BR, the Br. intro. DoraEmon's
// exports none (his BR first jumps into a scene with SEAN), so he plays
// the authored Br. intro clip, whatever the mode.
export function entrants(match: Match) {
  const fighters = introFighters(
    match.characters,
    middleShift(match.stageWidth),
  );
  fighters.forEach((f) => opening(match, f));
  return fighters;
}

function opening(match: Match, f: Fighter) {
  const start = CHARACTERS[f.who].start;
  if (!exported(start, f.who)) {
    f.action = 'intro';
    return;
  }
  match.action(f, 'script', true, start);
  f.age = -1;
  f.opening = true;
}

// 0x404e2d: in a story, a life bar under each player past the 1P whose
// slot sets bit 0 (+0xdf0d), the allies, once it has entered and shown a
// display, while it has life. Authored (HPA-972): the Enemy HP bars
// option adds the present, shown living hostiles in every mode — a
// session option, no cheats needed; a summoned ally always keeps one
// too, holding no slot and no hostile mask toward the 1P.
export function lifeBars(match: Match) {
  return match.fighters.filter(
    (f, i) =>
      ((match.slots[i]?.flags ?? 0) & 1 ||
        (match.practice.enemyBars && match.hostile(0, i)) ||
        (i >= match.nativeCount && !match.hostile(0, i))) &&
      f.present &&
      f.shown &&
      f.hp,
  );
}
