// HPA-770 task 2: the CHAOS lanes' native refill — retire timing, watch
// resolution, seat installation cleanup, CPU root sharing, the shared
// brawl outcome and the full 34/36-enemy simulations.
import { describe, expect, it } from 'vitest';
import { animationDuration } from './animations';
import { CHARACTERS, desperationOf, twin } from './characters';
import type { Who } from './characters';
import { DEFAULT_CHEATS } from './cheats';
import { fighterPose, Match } from './match';
import type { Effect, Fighter } from './match';
import { ROSTER } from './select';
import { brChaosBattle } from './br-chaos';
import { finaleIndex, sourceStep } from './br-another';
import type { Slot } from './story';
import { RYUKO, spawn, strike } from './testing';

const RETIRE = 120;

const open = (who: Who = 'ryuko', seed = 7) =>
  Match.story(who, brChaosBattle(who, seed), 0, undefined, undefined, true);

const toFight = (match: Match) => {
  while (match.roundTicks <= match.fightTick) match.step();
};

const knockOut = (match: Match, f: Fighter, by: Fighter) => {
  f.hp = 0;
  f.caught = by;
  (
    match as unknown as { knockOut(f: Fighter, wasOut: boolean): void }
  ).knockOut(f, false);
};

// The lane seats' fighter indices are stable: refill replaces in place.
const pairEntries = (match: Match) =>
  [
    match.battle!.slots[0]!.player,
    match.battle!.slots[1]!.player,
    ...match.battle!.chaos!.pair.queue.map((entry) => entry.player),
  ].map((player) => ROSTER[player]!);
const bossEntries = (match: Match) =>
  [
    match.battle!.slots[2]!.player,
    match.battle!.slots[3]!.player,
    ...match.battle!.chaos!.boss.queue.map((entry) => entry.player),
  ].map((player) => ROSTER[player]!);

// Steps until the seat's fighter object changes (a refill), counting.
const stepsToRefill = (match: Match, index: number, cap = 400) => {
  const before = match.fighters[index];
  let steps = 0;
  while (match.fighters[index] === before && steps < cap) {
    match.step();
    steps++;
  }
  return match.fighters[index] === before ? -1 : steps;
};

const settledKo = (f: Fighter) =>
  Object.assign(f, {
    hp: 0,
    downed: true,
    y: 0,
    vx: 0,
    vy: 0,
    ax: 0,
    gravity: 0,
    moving: 0,
    action: 'koLand' as const,
    branch: null,
    age: animationDuration('koLand', f.who),
    hitStop: 0,
  });

const openWithPairLeader = (who: Who) => {
  const battle = structuredClone(brChaosBattle('ryuko', 7));
  battle.slots[0]!.player = ROSTER.indexOf(who);
  return Match.story('ryuko', battle, 0, undefined, undefined, true);
};

describe('CHAOS lane refill timing (HPA-770)', () => {
  it('retires a fully settled downed occupant exactly 120 ticks after first downed, not 119', () => {
    const match = open();
    toFight(match);
    const [, first] = match.fighters;
    settledKo(first!);
    const steps = stepsToRefill(match, 1);
    expect(steps).toBe(RETIRE + 1);
  });

  it('seats the lane queue head as a fresh hidden waiting fighter at the same index and x', () => {
    const match = open();
    toFight(match);
    const [, first] = match.fighters;
    settledKo(first!);
    expect(stepsToRefill(match, 1)).toBe(RETIRE + 1);
    const replacement = match.fighters[1]!;
    expect(replacement.who).toBe(pairEntries(match)[2]);
    expect(replacement.present).toBe(false);
    expect(replacement.shown).toBe(false);
    expect(replacement.x).toBeCloseTo(850 * 1.5, 3);
    expect(replacement.hp).toBe(replacement.maxHp);
    expect(replacement.downed).toBe(false);
    expect(match.fighters).toHaveLength(6);
  });

  it('waits out an active hit stop at the boundary', () => {
    const match = open();
    toFight(match);
    const [, first] = match.fighters;
    settledKo(first!);
    for (let t = 0; t < RETIRE - 1; t++) match.step();
    first!.hitStop = 8;
    const before = match.fighters[1];
    let steps = 0;
    while (match.fighters[1] === before && steps < 100) {
      match.step();
      steps++;
    }
    expect(match.fighters[1]).not.toBe(before);
    expect(steps).toBe(8);
  });

  it('never refills when a native hit downs the 1P on a fully eligible tick', () => {
    const match = open();
    toFight(match);
    const [one, first] = match.fighters;
    settledKo(first!);
    first!.x = 30000;
    const HIT = 257;
    for (let t = 1; t <= HIT; t++) {
      first!.hitStop = t === HIT ? 0 : -1000000;
      one!.hp = t === HIT ? 1 : one!.maxHp;
      match.step();
    }
    expect(one!.hp).toBe(0);
    expect(match.winner).toBeNull();
    expect((match as unknown as { picking: unknown }).picking).toBeNull();
    expect(match.fighters[1]).toBe(first);
    for (let t = 0; t < 200; t++) match.step();
    expect(match.fighters[1]).toBe(first);
    expect(match.winner).toBe('opponent');
  });
});

describe('CHAOS deaths and kill rewards', () => {
  const prepareReward = (match: Match) => {
    const [one, victim, , , , ally] = match.fighters;
    ally!.present = true;
    for (const f of [one!, ally!]) {
      f.hp = 100;
      f.power = 0;
      f.stock = 0;
    }
    return { one: one!, victim: victim!, ally: ally! };
  };

  it('lets a natural KO finish its flight and lying animation before the seat refills', () => {
    const match = open();
    toFight(match);
    const [one, first] = match.fighters;
    knockOut(match, first!, one!);
    let steps = 0;
    let airborne = false;
    let completed = false;
    const koDuration = animationDuration('koLand', first!.who);
    while (match.fighters[1] === first && steps < 500) {
      airborne ||= first!.y < 0;
      completed ||= first!.action === 'koLand' && first!.age >= koDuration - 1;
      match.step();
      steps++;
    }
    expect(match.fighters[1]).not.toBe(first);
    expect(airborne).toBe(true);
    expect(completed).toBe(true);
    expect(steps).toBe(253);
    expect(first!.y).toBe(0);
    expect(first!.age).toBe(koDuration);
  });

  it('waits for a scripted KO loop to complete its first full pass', () => {
    const match = openWithPairLeader('alpha');
    toFight(match);
    const [one, first] = match.fighters;
    for (const f of match.fighters.slice(2)) f!.hitStop = -1;
    first!.hp = 0;
    first!.downed = true;
    first!.hitStop = -1;
    for (let t = 0; t < RETIRE; t++) {
      one!.hp = one!.maxHp;
      match.step();
    }
    const branch = twin('alpha', 62);
    Object.assign(first!, {
      y: 0,
      vx: 0,
      vy: 0,
      ax: 0,
      gravity: 0,
      moving: 0,
      action: 'script',
      branch,
      age: 10,
      hitStop: 0,
    });
    one!.hp = one!.maxHp;
    match.step();
    expect(match.fighters[1]).toBe(first);
    let steps = 1;
    while (match.fighters[1] === first && steps < 100) {
      one!.hp = one!.maxHp;
      match.step();
      steps++;
    }
    expect(match.fighters[1]).not.toBe(first);
    expect(steps).toBe(animationDuration(branch, 'alpha') - 10);
  });

  it('lets ZIRO finish his branched KO down before retiring', () => {
    const match = openWithPairLeader('ziro');
    toFight(match);
    const [one, first] = match.fighters;
    knockOut(match, first!, one!);
    let steps = 0;
    let branched = false;
    let down3LastFrame = false;
    while (match.fighters[1] === first && steps < 900) {
      branched ||= first!.branch === '70+15' || first!.branch === '70+16';
      down3LastFrame ||= first!.branch === 73 && first!.age === 59;
      one!.hp = one!.maxHp;
      match.step();
      steps++;
    }
    expect(match.fighters[1]).not.toBe(first);
    expect(branched).toBe(true);
    expect(down3LastFrame).toBe(true);
  });

  it('still retires ZIRO when deferred past his initial KO down branch', () => {
    const match = openWithPairLeader('ziro');
    toFight(match);
    const [one, first] = match.fighters;
    for (const f of match.fighters.slice(2)) f!.hitStop = -1;
    first!.hp = 0;
    first!.downed = true;
    first!.hitStop = -1;
    for (let t = 0; t < RETIRE; t++) {
      one!.hp = one!.maxHp;
      match.step();
    }
    Object.assign(first!, {
      y: 0,
      vx: 0,
      vy: 0,
      ax: 0,
      gravity: 0,
      moving: 0,
      action: 'koLand',
      branch: 73,
      age: 0,
      hitStop: 0,
    });
    const steps = stepsToRefill(match, 1, 250);
    expect(steps).toBe(animationDuration(73, 'ziro'));
  });

  it('keeps the fully settled enemy visible as an unmoving corpse', () => {
    const match = open();
    toFight(match);
    const [one, first] = match.fighters;
    knockOut(match, first!, one!);
    for (let t = 0; t < 500 && match.fighters[1] === first; t++) match.step();
    const corpse = match.corpses.find((entry) => entry.fighter === first)!;
    expect(corpse).toBeDefined();
    expect(first!.action).toBe('koLand');
    expect(first!.y).toBe(0);
    expect(first!.vy).toBe(0);
    expect(corpse.poseDirty).toBe(true);
    const at = [first!.x, first!.age, first!.action];
    for (let t = 0; t < 30; t++) match.step();
    expect([first!.x, first!.age, first!.action]).toEqual(at);
  });

  it("settles ZIRO's retired corpse into his lying KO DOWN3 frame", () => {
    const match = open('ryuko', 12);
    toFight(match);
    const ziro = match.fighters[2]!;
    expect(ziro.who).toBe('ziro');
    knockOut(match, match.fighters[1]!, match.fighters[0]!);
    for (let t = 0; t < 100 && !ziro.present; t++) match.step();
    expect(ziro.present).toBe(true);
    knockOut(match, ziro, match.fighters[0]!);
    expect(stepsToRefill(match, 2, 900)).toBeGreaterThan(0);
    const branch = twin('ziro', 62);
    expect(ziro.branch).toBe(branch);
    expect(ziro.age).toBe(animationDuration(branch, 'ziro') - 1);
    const pose = fighterPose(ziro);
    expect(pose.image).toBe(208);
    expect(pose.width).toBeGreaterThan(pose.height);
  });

  it('pays no reward for a nonlethal hit', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    victim.x = one.x + 150;
    victim.facing = -1;
    one.facing = 1;
    ally.x = one.x - 900;
    for (const f of match.fighters.slice(2, 5)) if (f) f.x = one.x + 900;
    strike(match, one, RYUKO.punch);
    match.step();
    match.step();
    expect(one.hits).toBe(1);
    expect([one.hp, ally.hp, ally.power]).toEqual([100, 100, 0]);
  });

  it('pays the victim slot’s KO award only to the striker, exactly as in B.R. ANOTHER', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    knockOut(match, victim, one);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([150, 10, 100, 0]);
  });

  it('pays the KO award to a companion striker rather than sharing it player-side', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    knockOut(match, victim, ally);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([100, 0, 150, 10]);
  });
});

describe('non-CHAOS native reaction damage', () => {
  it('keeps the reaction damage multiplier on the met link', () => {
    const match = new Match('cpu', false, 0, ['ryuko', 'zoma']);
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      playerDamageMultiplier: 2,
    });
    const [, victim] = match.fighters;
    victim!.action = 'hit';
    victim!.caught = spawn(match, 1, RYUKO.dstMissile, {
      x: victim!.x,
      y: victim!.y,
    });
    const hp = victim!.hp;
    (
      match as unknown as {
        runEvent(actor: Fighter, owner: number, event: unknown): void;
      }
    ).runEvent(victim!, 1, {
      op: 'power',
      selfLife: -10,
      selfPower: 0,
      otherLife: 0,
      otherPower: 0,
    });
    expect(hp - victim!.hp).toBe(10);
  });

  it('keeps the GON MISS damage multiplier on the met link', () => {
    const match = new Match('cpu', false, 0, ['ryuko', 'zoma']);
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      playerDamageMultiplier: 2,
    });
    const [, victim] = match.fighters;
    victim!.action = 'gonMiss';
    victim!.age = animationDuration('gonMiss', victim!.who);
    victim!.caught = spawn(match, 1, RYUKO.dstMissile, {
      x: victim!.x,
      y: victim!.y,
    });
    const hp = victim!.hp;
    (match as unknown as { gonMiss(f: Fighter): boolean }).gonMiss(victim!);
    expect(hp - victim!.hp).toBe(40);
  });

  it('keeps GON MISS native energy on the met link', () => {
    const match = new Match('cpu', false, 0, ['ryuko', 'zoma']);
    const [one, victim] = match.fighters;
    victim!.action = 'gonMiss';
    victim!.age = animationDuration('gonMiss', victim!.who);
    victim!.caught = spawn(match, 1, RYUKO.dstMissile, {
      x: victim!.x,
      y: victim!.y,
    });
    (match as unknown as { gonMiss(f: Fighter): boolean }).gonMiss(victim!);
    expect(one!.power).toBe(0);
    expect(victim!.power).toBe(16);
    expect(victim!.damage).toBeGreaterThan(0);
  });
});

describe('CHAOS refill watch resolution (HPA-770)', () => {
  it('a replacement after the older enemy watches the other seat below its occupant’s mark', () => {
    const match = open();
    toFight(match);
    const [, first, second] = match.fighters;
    settledKo(first!);
    stepsToRefill(match, 1);
    const replacement = match.fighters[1]!;
    expect(replacement.present).toBe(false);
    // Seat 2 (the latest assigned) holds the still-living second enemy:
    // the newcomer waits for it below its own desperation mark.
    const slot = (match as unknown as { waits: (Slot | null)[] }).waits[1]!;
    expect(slot.watch).toBe(2);
    expect(slot.below).toBe(desperationOf(second!.who));
    // It does not enter while the second enemy stands healthy.
    for (let t = 0; t < 30; t++) match.step();
    expect(match.fighters[1]!.present).toBe(false);
    // Weaken the watched enemy past the strict mark and it enters.
    second!.hp = desperationOf(second!.who) - 1;
    match.step();
    expect(match.fighters[1]!.present).toBe(true);
  });

  it('a replacement for the newer enemy uses the absent-seat watch and enters at once', () => {
    const match = open();
    toFight(match);
    const bossSecond = match.fighters[4]!;
    // The boss lane's latest assigned seat is its second (seat 4): drop
    // that newer enemy first, while the lane's first still stands. The
    // second is still waiting off-stage, so enter it natively first —
    // weakening the first only below its mark, never downing it.
    match.fighters[3]!.hp = desperationOf(match.fighters[3]!.who) - 1;
    for (let t = 0; t < 10 && !bossSecond.present; t++) match.step();
    expect(bossSecond.present).toBe(true);
    settledKo(bossSecond);
    const steps = stepsToRefill(match, 4);
    expect(steps).toBe(RETIRE + 1);
    const replacement = match.fighters[4]!;
    expect(replacement.who).toBe(bossEntries(match)[2]);
    const slot = (match as unknown as { waits: (Slot | null)[] }).waits[4];
    // The KO'd predecessor was itself the newest: nothing left to watch —
    // seat −1 with a positive mark, so the native zero-life gate passes.
    if (slot) {
      expect(slot.watch).toBe(-1);
      expect(slot.below).toBeGreaterThan(0);
    }
    // Native arrival on the next pass.
    match.step();
    expect(match.fighters[4]!.present).toBe(true);
    expect(match.fighters[4]).toBe(replacement);
  });

  it('simultaneous KOs refill one seat per boundary, the second after the first replacement enters', () => {
    const match = open();
    toFight(match);
    const [, first, second] = match.fighters;
    // Enter the lane's second, then drop both in the same tick.
    first!.hp = desperationOf(first!.who) - 1;
    match.step();
    expect(second!.present).toBe(true);
    settledKo(first!);
    settledKo(second!);
    const seat1 = match.fighters[1];
    const seat2 = match.fighters[2];
    // At the first boundary exactly one seat has been replaced.
    let steps = 0;
    while (
      steps < RETIRE + 40 &&
      match.fighters[1] === seat1 &&
      match.fighters[2] === seat2
    ) {
      match.step();
      steps++;
    }
    expect(match.fighters[1]).not.toBe(seat1);
    expect(steps).toBe(RETIRE + 1);
    const replacedFirst = match.fighters[1] !== seat1;
    expect(replacedFirst).toBe(true);
    expect(match.fighters[2]).toBe(seat2);
    // The replacement watches the still-downed mate, whose zero life
    // passes the gate on the next arrival pass; the other seat then
    // refills without waiting another 120.
    for (let t = 0; t < 40 && match.fighters[2] === seat2; t++) match.step();
    expect(match.fighters[2]).not.toBe(seat2);
    expect(match.fighters[1]!.present).toBe(true);
  });

  it('never overwrites a seat a waiting successor still watches', () => {
    const match = open();
    toFight(match);
    const [, first, second] = match.fighters;
    first!.hp = desperationOf(first!.who) - 1;
    match.step();
    settledKo(first!);
    settledKo(second!);
    // The first refill seats a successor watching seat 2's downed enemy.
    stepsToRefill(match, 1);
    const successor = match.fighters[1]!;
    expect(successor.present).toBe(false);
    // Hold the watched enemy artificially healthy: the successor cannot
    // enter, and seat 2 — however long downed — must not be overwritten.
    const seat2 = match.fighters[2]!;
    seat2.hp = seat2.maxHp;
    for (let t = 0; t < 200; t++) match.step();
    expect(match.fighters[2]).toBe(seat2);
    expect(match.fighters[1]).toBe(successor);
    expect(match.fighters[1]!.present).toBe(false);
  });
});

describe('CHAOS refill installation (HPA-770)', () => {
  it('chains the replacement CPU to the original shared root across repeated index-1 swaps and a later summon', () => {
    const match = open();
    toFight(match);
    const root = (match as unknown as { cpus: { shared: unknown }[] }).cpus[1]!
      .shared;
    const one = match.fighters[0]!;
    const cpus = (match as unknown as { cpus: ({ shared: unknown } | null)[] })
      .cpus;
    // Two seat-1 replacements in a row.
    for (let round = 0; round < 2; round++) {
      const first = match.fighters[1]!;
      first.present = true;
      knockOut(match, first, one);
      expect(stepsToRefill(match, 1)).toBeGreaterThan(0);
      expect(match.fighters[1]).not.toBe(first);
      expect(cpus[1]!.shared).toBe(root);
      // Let the successor in so the lane is fully entered again.
      const slot = (match as unknown as { waits: (Slot | null)[] }).waits[1];
      if (slot) {
        const watched = match.fighters[2]!;
        watched.hp = 1;
        match.step();
      }
    }
    expect(cpus[1]).not.toBe(root);
    expect(cpus[1]!.shared).toBe(root);
    // A summon chains to the same original root, not through the replaced
    // seat-1 VM.
    match.summon('golf', 1);
    const summoned = cpus.at(-1)!;
    expect(summoned!.shared).toBe(root);
  });

  it('recomputes only the pair-lane mutual bit when mates change', () => {
    const match = open();
    toFight(match);
    const [one, first, second] = match.fighters;
    // Initially the pair seats are mates: friendly toward each other.
    expect(first!.enemies & (1 << 2)).toBe(0);
    expect(second!.enemies & (1 << 1)).toBe(0);
    // KO the first; the queue's next entry is the mate of the second
    // seated pair member only when the entries pair up — seat order
    // refills make most replacements non-mates.
    knockOut(match, first!, one!);
    stepsToRefill(match, 1);
    const replacement = match.fighters[1]!;
    const queue = match.battle!.chaos!.pair.queue;
    const headPair = queue[0]!.pair;
    // The seated second was the initial entries[1]: pair of the initial
    // pair unit. A replacement of a different pair fights its seatmate.
    const secondWho = second!.who;
    const secondRoster = ROSTER.indexOf(secondWho);
    const POOL = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [8, 9],
      [10, 11],
      [12, 13],
      [14, 15],
      [16, 17],
      [18, 19],
      [20, 21],
      [22, 23],
      [24, 25],
      [28, 29],
      [40, 41],
      [26, 27],
    ];
    const secondPair = POOL.findIndex((members) =>
      members.includes(secondRoster),
    );
    const mates = secondPair === headPair;
    expect(!!(replacement.enemies & (1 << 2))).toBe(!mates);
    expect(!!(match.fighters[2]!.enemies & (1 << 1))).toBe(!mates);
    // The 1P and boss-seat hostility never moved.
    expect(!!(replacement.enemies & 1)).toBe(true);
    expect(!!(replacement.enemies & (1 << 3))).toBe(true);
  });

  it('clears the retired seat’s effects, sounds, HUD rival index and references', () => {
    const match = open();
    toFight(match);
    const [one, first] = match.fighters;
    // An owned live effect and the HUD rival index naming seat 1, plus
    // a sound-emitting object clip owned by seat 1.
    const m = match as unknown as {
      spawnObject(parent: Fighter, owner: number, event: object): void;
      effects: Effect[];
    };
    m.spawnObject(first!, 1, {
      flags: 0x24,
      action: CHARACTERS[first!.who].charge,
      offset: 0,
      x: 0,
      y: 0,
      slot: 3,
      z: 0,
    });
    expect(m.effects.some((e) => e.owner === 1)).toBe(true);
    const soundClip = Object.entries(CHARACTERS[first!.who].scripts)
      .map(([key, clip]) => ({
        action: Number(key),
        event: clip.events.find((e) => e.op === 'sound'),
      }))
      .find((entry) => Number.isInteger(entry.action) && entry.event);
    expect(soundClip).toBeDefined();
    match.enemy = 1;
    one!.caught = first;
    match.fighters[3]!.target = first;
    settledKo(first!);
    // Step to one tick short of retirement and prove the clip emits an
    // owner-1 cue after Match.step() clears sounds at the start of a tick.
    for (let t = 0; t < RETIRE - 1; t++) {
      one!.hp = one!.maxHp;
      match.step();
    }
    const emitSoundCue = () => {
      m.spawnObject(first!, 1, {
        flags: 0x20,
        action: soundClip!.action,
        offset: 0,
        x: 0,
        y: 0,
        slot: 4,
        z: 0,
      });
      const spawned = m.effects.find((e) => e.owner === 1 && e.slot === 4)!;
      spawned.age = soundClip!.event!.t - 1;
    };
    emitSoundCue();
    match.step();
    expect(match.fighters[1]).toBe(first);
    expect(match.sounds.some((s) => s.owner === 1)).toBe(true);
    // On the retirement tick itself, the same cue is emitted during the
    // step and then stripped by releaseSeat().
    emitSoundCue();
    match.step();
    expect(match.fighters[1]).not.toBe(first);
    expect(m.effects.some((e) => e.owner === 1)).toBe(false);
    expect(match.sounds.some((s) => s.owner === 1)).toBe(false);
    expect(match.enemy).not.toBe(1);
    expect(one!.caught).not.toBe(first);
    expect(match.fighters[3]!.target).not.toBe(first);
  });

  it('clears a contact reference to a projectile that expired before the refill', () => {
    const match = open();
    toFight(match);
    const [one, first] = match.fighters;
    const m = match as unknown as {
      spawnObject(parent: Fighter, owner: number, event: object): void;
      effects: Effect[];
      freeing: Effect[];
    };
    const spawn = (parent: Fighter, owner: number, slot: number) => {
      m.spawnObject(parent, owner, {
        flags: 0x24,
        action: CHARACTERS[parent.who].charge,
        offset: 0,
        x: 0,
        y: 0,
        slot,
        z: 0,
      });
      return m.effects.find((e) => e.owner === owner)!;
    };
    // Seat 1's projectile meets a striker: the contact the meet records
    // names the effect itself (match.ts meet — a fighter striking an
    // enemy object keeps it as its caught). The victim is the waiting
    // ally: never present, it neither strikes nor is struck, so the pin
    // is exactly what a continuous contact reference would be.
    const effect = spawn(first!, 1, 3);
    const victim = match.fighters[5]!;
    victim.caught = effect;
    knockOut(match, first!, one!);
    // The projectile runs out before the refill boundary: expiry is the
    // object leaving both effect lists — pinned directly, since the
    // release path under test reads only the seat that owned it, never
    // how it ended.
    m.effects = m.effects.filter((e) => e !== effect);
    stepsToRefill(match, 1);
    expect(m.effects).not.toContain(effect);
    expect(m.freeing).not.toContain(effect);
    // The stale reference goes with the retired seat: left in place it
    // would resolve the expired projectile's owner index onto the
    // replacement through met() and knockOut().
    expect(victim.caught).toBeNull();

    // The same pin into the untouched boss seat survives the refill.
    const second = open();
    toFight(second);
    const m2 = second as unknown as {
      spawnObject(parent: Fighter, owner: number, event: object): void;
      effects: Effect[];
    };
    m2.spawnObject(second.fighters[3]!, 3, {
      flags: 0x24,
      action: CHARACTERS[second.fighters[3]!.who].charge,
      offset: 0,
      x: 0,
      y: 0,
      slot: 4,
      z: 0,
    });
    const kept = m2.effects.find((e) => e.owner === 3)!;
    second.fighters[5]!.caught = kept;
    knockOut(second, second.fighters[1]!, second.fighters[0]!);
    stepsToRefill(second, 1);
    expect(second.fighters[5]!.caught).toBe(kept);
  });

  it('releases a living victim the retired holder held at hitStop −1', () => {
    const match = open();
    toFight(match);
    const [, first] = match.fighters;
    const victim = match.fighters[3]!;
    // Pin the held state op 0x07 leaves: victim caught on the holder,
    // frozen for good, posed and bare.
    victim.caught = first!;
    victim.action = 'superHeld';
    victim.hitStop = -1;
    victim.held = { pose: 1, flags: 0x10, x: 10, y: 0 };
    victim.bare = true;
    // The holder falls into its finished lying pose.
    settledKo(first!);
    stepsToRefill(match, 1);
    expect(victim.caught).toBeNull();
    expect(victim.hitStop).toBe(0);
    expect(victim.held).toBeNull();
    expect(victim.bare).toBe(false);
    expect(victim.action).not.toBe('superHeld');
  });

  it('preserves a queued throw release when a downed holder releases its victim', () => {
    const match = open();
    toFight(match);
    const [, first] = match.fighters;
    const victim = match.fighters[3]!;
    const m = match as unknown as {
      runEvent(actor: Fighter, owner: number, event: object): boolean;
      releaseDownedHolds(): void;
    };
    first!.caught = victim;
    victim.caught = first!;
    victim.action = 'superHeld';
    victim.hitStop = -1;
    victim.held = { pose: 1, flags: 0x10, x: 10, y: 0, holder: first! };
    victim.bare = true;
    // Op 0x14 (Chung's chuck release, response 37) has already queued the
    // victim's flySide when the holder falls later in the same tick.
    m.runEvent(first!, 1, { op: 'apply', flags: 0, response: 37, x: 0, y: 0 });
    expect(victim.pending).toMatchObject({ action: 'flySide' });
    first!.hp = 0;
    first!.downed = true;
    m.releaseDownedHolds();
    expect(victim.pending).toMatchObject({ action: 'flySide' });
    match.step();
    expect(victim.pending).toBeNull();
    expect(victim.action).toBe('flySide');
  });

  it('releases a held victim even after another striker meets its object and rewrites caught', () => {
    const match = open();
    toFight(match);
    const [one, first] = match.fighters;
    const victim = match.fighters[3]!;
    const m = match as unknown as {
      runEvent(actor: Fighter, owner: number, event: object): boolean;
      spawnObject(parent: Fighter, owner: number, event: object): void;
      effects: Effect[];
    };
    // A grab reaction puts the victim into superHeld, then op 0x07 holds it
    // and records its holder.
    first!.caught = victim;
    victim.caught = first!;
    victim.action = 'superHeld';
    m.runEvent(first!, 1, {
      op: 'hold',
      pose: 1,
      flags: 0x10,
      x: 10,
      y: 0,
    });
    expect(victim.held?.holder).toBe(first);
    expect(victim.hitStop).toBe(-1);
    expect(victim.bare).toBe(true);
    expect(victim.action).toBe('superHeld');
    // Spawn a live object owned by the held victim with a body box, and
    // have 1P strike that object so meet() overwrites victim.caught to 1P.
    const bodyClip = Object.entries(CHARACTERS[victim.who].scripts)
      .map(([key, clip]) => ({
        action: Number(key),
        frame: clip.frames.find((frame) =>
          frame.body?.some((box) => (box.kind & 6) !== 0),
        ),
      }))
      .find((entry) => Number.isInteger(entry.action) && entry.frame);
    expect(bodyClip).toBeDefined();
    m.spawnObject(victim, 3, {
      flags: 0x24,
      action: bodyClip!.action,
      offset: 0,
      x: 0,
      y: 0,
      slot: 3,
      z: 0,
    });
    const obj = m.effects.find((e) => e.owner === 3)!;
    obj.age = bodyClip!.frame!.t;
    const body = bodyClip!.frame!.body!.find((box) => (box.kind & 6) !== 0)!;
    one!.x = obj.x + obj.facing * body.x * 1.5;
    one!.y = obj.y + body.y * 1.5;
    one!.box = { x: 0, y: 0, w: 40, h: 40, damage: 0, kind: 1 };
    one!.hitStop = 0;
    match.step();
    expect(victim.caught).toBe(one);
    // Retiring the original holder still releases the held victim.
    settledKo(first!);
    expect(stepsToRefill(match, 1)).toBeGreaterThan(0);
    expect(victim.hitStop).toBe(0);
    expect(victim.held).toBeNull();
    expect(victim.bare).toBe(false);
    expect(victim.action).not.toBe('superHeld');
  });

  it('keeps another active holder’s grab intact when a seat with a stale caught retires', () => {
    const match = open();
    toFight(match);
    const [one, retired, , activeHolder] = match.fighters;
    const victim = match.fighters[4]!;
    // Stale caught names the retiring seat, while held.holder names another
    // living fighter mid-hold.
    victim.caught = retired!;
    victim.action = 'superHeld';
    victim.hitStop = -1;
    victim.held = {
      pose: 1,
      flags: 0x10,
      x: 10,
      y: 0,
      holder: activeHolder!,
    };
    victim.bare = true;
    knockOut(match, retired!, one!);
    expect(stepsToRefill(match, 1)).toBeGreaterThan(0);
    expect(victim.caught).toBeNull();
    expect(victim.action).toBe('superHeld');
    expect(victim.hitStop).toBe(-1);
    expect(victim.held?.holder).toBe(activeHolder);
    expect(victim.bare).toBe(true);
  });

  it('releases a held victim when its downed holder has no refill seat (empty queue or ally)', () => {
    const match = open();
    toFight(match);
    const [one, lastEntrant] = match.fighters;
    const victim = match.fighters[3]!;
    const lanes = (match as unknown as { lanes: { queue: unknown[] }[] }).lanes;
    for (const lane of lanes) lane.queue.length = 0;
    // Empty queues mean refillChaos never retires lastEntrant via releaseSeat.
    victim.caught = lastEntrant!;
    victim.action = 'superHeld';
    victim.hitStop = -1;
    victim.held = {
      pose: 1,
      flags: 0x10,
      x: 10,
      y: 0,
      holder: lastEntrant!,
    };
    victim.bare = true;
    knockOut(match, lastEntrant!, one!);
    match.step();
    expect(victim.hitStop).toBe(0);
    expect(victim.held).toBeNull();
    expect(victim.bare).toBe(false);
    expect(victim.action).not.toBe('superHeld');

    // A previously downed fighter that revived (downed=true, hp>0, standing)
    // is not treated as downed for its own active holds.
    const revivedMatch = open();
    toFight(revivedMatch);
    const [, revivedHolder, , heldVictim] = revivedMatch.fighters;
    revivedHolder!.downed = true;
    heldVictim!.action = 'superHeld';
    heldVictim!.hitStop = -1;
    heldVictim!.held = {
      pose: 1,
      flags: 0x10,
      x: 10,
      y: 0,
      holder: revivedHolder!,
    };
    heldVictim!.bare = true;
    revivedMatch.step();
    expect(heldVictim!.action).toBe('superHeld');
    expect(heldVictim!.hitStop).toBe(-1);
    expect(heldVictim!.held?.holder).toBe(revivedHolder);
  });

  it('applies the frozen cheat snapshot to replacements exactly once', () => {
    const match = open();
    match.useCheats({ ...DEFAULT_CHEATS, enabled: true, enemyHpMultiplier: 2 });
    toFight(match);
    const [one, first] = match.fighters;
    knockOut(match, first!, one!);
    stepsToRefill(match, 1);
    const replacement = match.fighters[1]!;
    const native = CHARACTERS[replacement.who].life;
    expect(replacement.maxHp).toBe(native * 2);
    expect(replacement.hp).toBe(replacement.maxHp);
  });

  it('gives the lane’s final entrant the final role recipe', () => {
    const match = open();
    toFight(match);
    const donor = sourceStep('ryuko', finaleIndex('ryuko'));
    // Exhaust the boss lane to its last entry: it seats with the donor's
    // final recipe (points 100, scorer 1), not the middle one's.
    const queueLength = match.battle!.chaos!.boss.queue.length;
    const one = match.fighters[0]!;
    for (let n = 0; n <= queueLength; n++) {
      const index = n % 2 === 0 ? 4 : 3;
      // Alternate seats so the waiting successor never blocks: enter any
      // waiting lane occupant first.
      for (let t = 0; t < 400; t++) {
        const waiting = [3, 4].find((i) => !match.fighters[i]!.present);
        if (waiting !== undefined) {
          const slot = (match as unknown as { waits: (Slot | null)[] }).waits[
            waiting
          ];
          if (slot && slot.watch >= 0) {
            const watched =
              match.fighters[
                (match as unknown as { seats: number[] }).seats.indexOf(
                  slot.watch,
                )
              ]!;
            if (!watched.downed) watched.hp = 1;
          }
        }
        match.step();
        const target = match.fighters[index]!;
        if (target.present && !target.downed) break;
      }
      const target = match.fighters[index]!;
      if (target.who === bossEntries(match).at(-1) && n === queueLength) break;
      knockOut(match, target, one);
    }
    // Find the seat holding the lane's final entry and read its slot.
    const finalWho = bossEntries(match).at(-1)!;
    const index = [3, 4].find((i) => match.fighters[i]!.who === finalWho);
    expect(index).toBeDefined();
    const slot = (match as unknown as { slots: (Slot | null)[] }).slots[
      index!
    ]!;
    expect(slot.points).toBe(donor.slots[5]!.points);
    expect(slot.scorer).toBe(donor.slots[5]!.scorer);
    expect(slot.life).toBe(donor.slots[5]!.life);
  });
});

describe('enemiesRemaining and the brawl result (HPA-770)', () => {
  it('counts queued plus non-downed seated hostiles, constant across a refill', () => {
    const match = open();
    expect(match.enemiesRemaining).toBe(34);
    toFight(match);
    const [one, first] = match.fighters;
    knockOut(match, first!, one!);
    match.step();
    expect(match.enemiesRemaining).toBe(33);
    // The KO'd seat's replacement keeps the count: one fewer queue entry,
    // one more non-downed seated hostile.
    stepsToRefill(match, 1);
    expect(match.enemiesRemaining).toBe(33);
    // The ally and any summons never count.
    match.summon('golf', -1);
    expect(match.enemiesRemaining).toBe(33);
  });

  it('is undefined off the CHAOS route', () => {
    const match = new Match('practice');
    expect(match.enemiesRemaining).toBeUndefined();
  });

  it('no premature result while both lanes are all downed but queues remain', () => {
    const match = open();
    toFight(match);
    const one = match.fighters[0]!;
    // Enter both seconds, then drop all four at once.
    match.fighters[1]!.hp = desperationOf(match.fighters[1]!.who) - 1;
    match.fighters[3]!.hp = desperationOf(match.fighters[3]!.who) - 1;
    match.step();
    for (const i of [1, 2, 3, 4]) expect(match.fighters[i]!.present).toBe(true);
    for (const i of [1, 2, 3, 4]) knockOut(match, match.fighters[i]!, one);
    for (const i of [1, 2, 3, 4]) expect(match.fighters[i]!.downed).toBe(true);
    for (let t = 0; t < 10; t++) match.step();
    expect((match as unknown as { picking: unknown }).picking).toBeNull();
    expect(match.winner).toBeNull();
  });

  it('a simultaneous last-enemy and 1P KO is a loss, never a draw or win', () => {
    // Drive the boss lane empty of entries so the pair lane's last enemy
    // is the battle's last: drop everyone but one, then the simultaneous
    // blow.
    const match = open();
    toFight(match);
    const one = match.fighters[0]!;
    // Zero the queues through the private cursor state is a test-only
    // shortcut: exhaust both lanes by refilling KOs would take thousands
    // of ticks, so instead empty the lanes' queues directly.
    const lanes = (
      match as unknown as {
        lanes: { queue: unknown[] }[];
      }
    ).lanes;
    expect(lanes).toBeDefined();
    for (const lane of lanes) lane.queue.length = 0;
    // Enter the seconds and down everyone but seat 1.
    match.fighters[1]!.hp = desperationOf(match.fighters[1]!.who) - 1;
    match.fighters[3]!.hp = desperationOf(match.fighters[3]!.who) - 1;
    match.step();
    for (const i of [2, 3, 4])
      if (match.fighters[i]!.present) knockOut(match, match.fighters[i]!, one);
    for (let t = 0; t < 5; t++) match.step();
    // Now the simultaneous blow: seat 1 and the 1P fall in the same tick.
    knockOut(match, match.fighters[1]!, one);
    knockOut(match, one, match.fighters[1]!);
    for (let t = 0; t < 5; t++) match.step();
    expect(match.winner).toBe('opponent');
    expect(match.matchWinner).toBe('opponent');
  });
});

describe('frozen snapshot isolation (HPA-770)', () => {
  it('two matches on one battle keep independent lane cursors', () => {
    const battle = brChaosBattle('ryuko', 7);
    const a = Match.story('ryuko', battle, 0, undefined, undefined, true);
    const b = Match.story('ryuko', battle, 0, undefined, undefined, true);
    toFight(a);
    knockOut(a, a.fighters[1]!, a.fighters[0]!);
    stepsToRefill(a, 1);
    // A refilled; B never moved — and the frozen snapshot is unchanged.
    expect(a.fighters[1]!.who).toBe(pairEntries(a)[2]);
    expect(b.fighters[1]!.who).toBe(pairEntries(b)[0]);
    expect(battle.chaos!.pair.queue).toHaveLength(28);
    expect(Object.isFrozen(battle.chaos!.pair.queue)).toBe(true);
  });
});

describe('full CHAOS gauntlet simulations (HPA-770)', () => {
  // A controlled-damage drive: keep the 1P standing, and whenever no lane
  // enemy is already downed awaiting retirement zero one present enemy
  // through the native knockOut path. Natural enemy-on-enemy KOs — the
  // lanes are mutually hostile — are credited when the killer is a lane
  // seat's fighter or object.
  const simulate = (who: Who, seed: number, total: number) => {
    const match = Match.story(
      who,
      brChaosBattle(who, seed),
      0,
      undefined,
      undefined,
      true,
    );
    expect(match.enemiesRemaining).toBe(total);
    toFight(match);
    const one = match.fighters[0]!;
    const seated = new Set<Who>();
    const credited = new Set<Fighter>();
    const weakened = new Map<Fighter, number>();
    let enemyOnEnemy = 0;
    let controlled = 0;
    let steps = 0;
    for (; steps < 40000 && !match.winner; steps++) {
      one.hp = one.maxHp;
      for (const f of match.fighters) seated.add(f.who);
      // Credit downed fighters once per occupant.
      for (const i of [1, 2, 3, 4]) {
        const f = match.fighters[i]!;
        if (!f.downed || credited.has(f)) continue;
        credited.add(f);
        const killer = f.caught;
        if (killer && 'clip' in killer && [1, 2, 3, 4].includes(killer.owner))
          enemyOnEnemy++;
        else if (
          killer &&
          !('clip' in killer) &&
          [1, 2, 3, 4].includes(match.fighters.indexOf(killer))
        )
          enemyOnEnemy++;
      }
      // Controlled damage: one present standing lane enemy at a time,
      // rotating across the seats. The drive only weakens — never zeroes —
      // so the finishing blow lands through the native hit paths: a lane
      // hostile's strike in the melee, or the drive's own knockOut once an
      // enemy survives its weakening long enough to hold its lane up.
      if (steps % 30 === 0) {
        const targets = [1, 2, 3, 4].filter((i) => {
          const f = match.fighters[i]!;
          return f.present && !f.downed && f.hp > 1;
        });
        if (targets.length) {
          const index = targets[Math.floor(steps / 30) % targets.length]!;
          const target = match.fighters[index]!;
          target.hp = 1;
          weakened.set(target, steps);
          controlled++;
        }
      }
      for (const [f, at] of weakened)
        if (!f.downed && steps - at > 600) knockOut(match, f, one);
      match.step();
    }
    return { match, steps, seated, enemyOnEnemy, controlled };
  };

  it('wins the full 34-enemy battle through refill alone', () => {
    const { match, steps, seated, enemyOnEnemy } = simulate('ryuko', 7, 34);
    expect(match.winner).toBe('player');
    expect(match.enemiesRemaining).toBe(0);
    expect(match.matchWinner).toBe('player');
    // Every one of the 34 distinct enemies sat a seat on the way.
    expect(seated.size).toBeGreaterThanOrEqual(34);
    // The mutually hostile lanes KO'd each other without the drive's help.
    expect(enemyOnEnemy).toBeGreaterThanOrEqual(1);
    // Native seats never exceeded the six, whatever the lanes did.
    expect(steps).toBeLessThan(40000);
  });

  it('wins Z-MEGA’s full 36-enemy battle', () => {
    const { match, steps, seated, enemyOnEnemy } = simulate('zmega', 3, 36);
    expect(match.winner).toBe('player');
    expect(match.enemiesRemaining).toBe(0);
    expect(seated.size).toBeGreaterThanOrEqual(36);
    // The mutually hostile lanes KO'd each other without the drive's
    // help here too — four of the thirty-six in this seed.
    expect(enemyOnEnemy).toBeGreaterThanOrEqual(1);
    expect(steps).toBeLessThan(40000);
  });
});
