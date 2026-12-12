import { CHARACTERS, desperationOf, lifeOf, stocksOf } from './characters';
import type { Who } from './characters';
import { CPU_CONTROLS, CPU_LEVEL, CPU_TABLES, CpuVM } from './cpu';
import {
  DEFAULT_CHEATS,
  effectiveSummonCheats,
  enGainOf,
  normalizeCheats,
} from './cheats';
import type { CheatOptions } from './cheats';
import { openingLife } from './hud';
import { takePalette } from './select';
import type { Slot } from './story';
import {
  toughSeat,
  seatBit,
  blockedCpuCommands,
  blankHistory,
  seat,
  storyFighters,
} from './matchSeats';
import { MAX_FIGHTERS, clampStageX } from './matchWorld';
import { lifeMark, fighter } from './matchActors';
import type { Fighter } from './matchTypes';
import type { Match } from './match';

// Append the summon's aligned fighter, CPU and input state.
function installSeat(
  match: Match,
  index: number,
  f: Fighter,
  slot: Slot | null,
  wait: Slot | null,
  seat: number,
  vm: CpuVM,
) {
  match.fighters[index] = f;
  match.previous[index] = {};
  match.inputs[index] = {};
  match.history[index] = blankHistory();
  match.keyed[index] = false;
  match.spent[index] = -1;
  match.slots[index] = slot;
  match.waits[index] = wait;
  match.seats[index] = seat;
  match.cpus[index] = vm;
}

// Authored (HPA-767): installs the Cheats menu's settings as this battle's
// snapshot, exactly once: normalized and frozen into a fresh copy, and
// only ever the first call, which the scene makes before the battle's
// first tick (step seals installation) — so no later call can seat or
// disable cheats mid-battle (fresh values wait for the next battle).
// Authored (HPA-972): a B.R. battle's No partner omits the native ally
// here, at snapshot installation — the constructor had seated before the
// scene could pass the pending values.
export function useCheats(this: Match, options: CheatOptions) {
  if (this.cheatsInstalled) return;
  this.cheatsInstalled = true;
  this.cheatsSnapshot = Object.freeze(normalizeCheats(options));
  if (!this.cheatsSnapshot.enabled) return;
  if (this.battle && this.br && this.cheatsSnapshot.brNoPartner)
    reseatWithoutAlly(this);
  this.fighters.forEach((f, i) => this.cheatSeat(f, i));
}

// Authored (HPA-972): re-runs the constructor's seating once with every
// ally slot (bit 9) left empty on the existing null-slot path, then
// rebuilds the seat's CPUs, inputs and opening objects so none of the old
// seating's pre-fight objects remain. The story's slot indices keep
// their places — a slot is dropped, not renumbered — and the session's
// held palettes stay as asset loading left them.
function reseatWithoutAlly(match: Match) {
  const battle = match.battle!;
  match.held.splice(0, match.held.length, ...match.initialHeld);
  match.summonPalettes = [];
  match.cpus = [null];
  seat(
    match,
    {
      ...battle,
      slots: battle.slots.map((slot) =>
        slot && slot.flags & 0x200 ? null : slot,
      ),
    },
    match.seed,
  );
  match.effects = [];
  match.freeing = [];
  match.kgt = [];
  match.fighters = storyFighters(match);
  match.nativeCount = match.fighters.length;
  if (match.calls) match.hold(0x65, openingLife(match));
  match.clearInput();
}

// Authored (HPA-767): seats a fighter under the effective snapshot: the 1P
// by the Player HP multiplier and the EN limit, every hostile of the 1P
// (the passive practice partner included) by the Enemy HP multiplier and
// the Enemy EN stocks × cap, and every other ally by the Partner HP
// multiplier (HPA-972) — each derived from the seat's route base, so
// re-seating never compounds. Freshly created fighters start native, so
// an enabled-off battle never passes here. Positive EN gain follows each
// fighter's final cap (HPA-972), assigned — never multiplied onto a
// route's own ×2.
export function cheatSeat(this: Match, f: Fighter, i: number) {
  if (!i) {
    f.maxHp = Math.max(
      1,
      Math.round(lifeOf(f.who) * this.cheats.playerHpMultiplier),
    );
    f.maxStock = this.cheats.playerMaxEn / 100;
  } else if (this.hostile(0, i)) {
    // Authored (HPA-858): derive from the seat's route base — 2× life on
    // a tough seat with its five stocks, native otherwise.
    const tough = toughSeat(this.slots[i]);
    f.maxHp = Math.max(
      1,
      Math.round(
        (tough ? 2 : 1) * lifeOf(f.who) * this.cheats.enemyHpMultiplier,
      ),
    );
    f.maxStock = Math.min(
      10,
      (tough ? 5 : stocksOf(f.who)) * this.cheats.enemyStocksMultiplier,
    );
  } else {
    f.maxHp = Math.max(
      1,
      Math.round(lifeOf(f.who) * this.cheats.partnerHpMultiplier),
    );
  }
  f.enGainMultiplier = enGainOf(f.maxStock);
  f.hp = f.maxHp;
}

export function canSummon(match: Match) {
  // Keep the summon allowance CHAOS had with four enemy seats.
  const hasPartner = Boolean(
    (match.slots[match.nativeCount - 1]?.flags ?? 0) & 0x200,
  );
  const limit = match.battle?.chaos
    ? match.nativeCount + MAX_FIGHTERS - 5 - Number(hasPartner)
    : MAX_FIGHTERS;
  return match.fighters.length < limit;
}

// Authored (HPA-972): appends one CPU fighter beyond the native seats for
// the rest of this battle, up to the battle's summon limit. `side` 1
// joins the 1P's side (behind the 1P, facing toward the enemies), −1 the
// enemies' (past the farthest present, living same-side fighter).
// `pendingCheats` combines with the battle's snapshot through
// `effectiveSummonCheats` to scale the new fighter alone — full HP by its
// side, the enemy EN cap included — leaving the frozen battle snapshot
// and every seated fighter as they are. Native indices and all
// per-fighter arrays keep their places; the summons leave at the next
// native seating (nextRound, a battle's new Match).
export function summon(
  this: Match,
  who: Who,
  side: -1 | 1,
  pendingCheats: CheatOptions = DEFAULT_CHEATS,
): Fighter | null {
  if (!this.canSummon) return null;
  const index = this.fighters.length;
  const [one] = this.fighters;
  // Each fighter's side: a native by its hostility to the 1P, an earlier
  // summon by its own mask's 1P bit (the natives' masks toward summons
  // move as the sides demand, so they cannot re-derive a side).
  const onOneSide = (i: number) =>
    i < this.nativeCount ? !this.hostile(0, i) : !this.hostile(i, 0);
  const sameSide = (i: number) => onOneSide(i) === (side === 1);
  const target = this.nearest(one);
  const dir: -1 | 1 = target
    ? one.x < target.x
      ? 1
      : one.x > target.x
        ? -1
        : one.facing
    : one.facing;
  // ponytail: with no present, living same-side fighter to stand past (an
  // all-ally battle, or all hostiles fallen or waiting), the far side
  // falls back to 135 past the 1P. `downed` stays out of this: it holds
  // through a ZAKU or PAC-HELO revival for the brawl's elimination
  // count, and a hostile back on its feet is a living anchor again.
  const far = this.fighters
    .filter((n, i) => sameSide(i) && n.present && n.hp > 0)
    .map((n) => n.x);
  const anchor = far.length
    ? dir === 1
      ? Math.max(...far)
      : Math.min(...far)
    : one.x;
  const f = fighter(
    clampStageX(side === 1 ? one.x - dir * 135 : anchor + dir * 135),
    side === 1 ? dir : (-dir as -1 | 1),
    who,
  );
  // Authored (HPA-972): a seat no native of this battle can ever hold —
  // past every battle slot, so a No-partner reseat's dropped ally seat,
  // every native scorer/watch seat and every native held-palette entry
  // keep their original identity in this and later battles. The summon's
  // palette stays in `summonPalettes`, never mutating `this.held`.
  const seat = this.battle
    ? Math.max(this.battle.slots.length, ...this.seats) + 1
    : Math.max(...this.seats) + 1;
  const vm = new CpuVM(
    CPU_TABLES[who],
    CPU_LEVEL,
    this.seed,
    CPU_CONTROLS[who],
    blockedCpuCommands(who, this.br),
  );
  // Chain to the root that carries the sequence every CPU shares.
  if (this.cpus[1]) vm.shared = this.cpus[1].shared;
  installSeat(this, index, f, null, null, seat, vm);
  // Hostility by side, both directions: the summon strikes the natives
  // across its side, and each native's mask gains or loses its bit.
  f.enemies = this.fighters
    .slice(0, index)
    .reduce<number>((mask, _, i) => (sameSide(i) ? mask : mask + 2 ** i), 0);
  this.fighters.forEach((n, i) => {
    if (i === index) return;
    n.enemies +=
      (Number(!sameSide(i)) - seatBit(n.enemies, index)) * 2 ** index;
  });
  if (this.battle) {
    const taken = [...this.held, ...this.summonPalettes];
    takePalette(taken, taken.length, 0);
    this.summonPalettes.push(taken.at(-1)!);
  }
  const summonCheats = effectiveSummonCheats(this.cheats, pendingCheats);
  if (summonCheats.enabled) {
    const enemy = side === -1;
    f.maxHp = Math.max(
      1,
      Math.round(
        lifeOf(who) *
          (enemy
            ? summonCheats.enemyHpMultiplier
            : summonCheats.partnerHpMultiplier),
      ),
    );
    f.maxStock = enemy
      ? Math.min(10, stocksOf(who) * summonCheats.enemyStocksMultiplier)
      : stocksOf(who);
    f.enGainMultiplier = enGainOf(f.maxStock);
    f.hp = f.maxHp;
  }
  // Its normal VS CHARGE, so the sensors reach its body (op 0x11's 9900
  // down, PC 410) as any seated player's does.
  this.spawnObject(f, index, {
    flags: 0x24,
    action: CHARACTERS[f.who].charge,
    offset: 0,
    x: 0,
    y: 0,
    slot: 0,
    z: 0,
  });
  this.summoned = true;
  return f;
}

// Authored (HPA-767): the 1P's positive outgoing damage to a hostile
// victim under the snapshot's multiplier — whole HP, floored at 1.
// Everything else (an ally's or the opponent's strikes, the 1P's own
// self-damage, a heal) and a zero or negative strength passes through
// unchanged, so the multiplier never creates damage from nothing.
export function outgoingDamage(
  match: Match,
  striker: Fighter | null | undefined,
  victim: Fighter,
  strength: number,
) {
  if (
    !match.cheats.enabled ||
    strength <= 0 ||
    striker !== match.fighters[0] ||
    !match.hostile(0, match.fighters.indexOf(victim))
  )
    return strength;
  return Math.max(
    1,
    Math.round(strength * match.cheats.playerDamageMultiplier),
  );
}

// Authored (HPA-972, HPA-1251): the Low HP line moves SIN's and SOU's
// idle stance marks (a stance change, never the supers bypass) for every
// fighter under the battle snapshot's cheats; the master off stays at
// the native 30.
export function idleLifeLine(this: Match): number {
  return this.cheats.enabled ? this.cheats.lowHpLine : 30;
}

// Authored (HPA-972, HPA-1251): the low-life line in effective-HP units —
// under the battle snapshot's cheats every fighter reads the Low HP line
// percent off its own effective maximum, the master off the native 30%
// (desperationOf). A fighter reference outside this battle's seats reads
// native, as `lossKeptPercent` does. Exposed read-only for the HUD and
// arena displays.
export function lifeLineMark(this: Match, f: Fighter): number {
  if (!this.cheats.enabled || !this.fighters.includes(f))
    return lifeMark(f, desperationOf(f.who));
  return lineScaledMark(this, f, lifeOf(f.who), 100);
}

// Authored (HPA-972): `value` native HP scaled by the Low HP line over
// the native share it replaces (`lineOver`: 100 for the percent line, 30
// for a 30% gate). The percent keeps full precision through the
// effective-maximum scaling and truncates once, at the threshold — 1% of
// a ×100 bar reads 510, not the 500 a mark truncated before scaling
// gives — while the native sentinels (nonpositive, exact 1) stay
// un-scaled, exactly as lifeMark treats them.
export function lineScaledMark(
  match: Match,
  f: Fighter,
  value: number,
  lineOver: number,
): number {
  const native = (value * match.cheats.lowHpLine) / lineOver;
  if (native <= 0 || native === 1) return native;
  return Math.max(
    1,
    Math.trunc(
      (value * match.cheats.lowHpLine * f.maxHp) / (lineOver * lifeOf(f.who)),
    ),
  );
}

// Authored (HPA-972, HPA-1251): the percent a loss keeps under the line —
// under the battle snapshot's cheats every fighter keeps its native
// reduction (100 − scale) scaled by its side's Damage cut ×, capped by
// that side's Damage cut cap. 1P and every fighter not hostile to it —
// a B.R. partner included — read the player values, hostiles the enemy
// values. A fighter reference outside this battle's seats reads native,
// as `lifeLineMark` does. The cap's 99.9 maximum always leaves a positive
// share, so hit damage keeps its whole-point floor. Exposed read-only for
// damage and `lossCutPercent`'s HUD and arena displays.
export function lossKeptPercent(this: Match, f: Fighter): number {
  const scale = CHARACTERS[f.who].scale;
  if (!this.cheats.enabled) return scale;
  const index = this.fighters.indexOf(f);
  if (index < 0) return scale;
  const playerSide = !this.hostile(0, index);
  const cap = playerSide
    ? this.cheats.playerDamageCutCap
    : this.cheats.enemyDamageCutCap;
  const multiplier = playerSide
    ? this.cheats.playerDamageCutMultiplier
    : this.cheats.enemyDamageCutMultiplier;
  const cut = Math.min(cap, (100 - scale) * multiplier);
  // Decimal percent arithmetic must not turn the 0.1% kept at the 99.9%
  // cap into a lower floating-point residue before whole-HP truncation.
  const kept = Math.round((100 - cut) * 10) / 10;
  return Math.max(0, Math.min(100, kept));
}

// The effective cut shown by the HUD and arena labels, rounded back to
// the cap's tenth-of-a-percent precision.
export function lossCutPercent(this: Match, f: Fighter): number {
  return Math.round((100 - this.lossKeptPercent(f)) * 10) / 10;
}
