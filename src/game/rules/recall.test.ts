import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { animationDuration } from '../animations';
import { CHARACTERS, memoryOf } from '../characters';
import type { MoveMemory, Who } from '../characters';
import { Match } from '../match';
import { fighter } from '../matchActors';
import type { Fighter } from '../matchTypes';
import { enter, made, scriptsOf } from '../testing';
import { glow, names, NAME_TICKS } from './index';
import {
  BURN_TICKS,
  memoryBoost,
  memoryBurn,
  memoryBurnLater,
  memoryEnd,
  memoryGlow,
  memoryMeets,
  memoryName,
  memoryNames,
  memoryPayback,
  memoryRead,
  memoryRow,
  memorySettle,
  memoryStep,
  memorySwap,
  memoryUnguarded,
  recallBegin,
  recallPayback,
} from './memory';
import type { MemoryMatch, Meeting } from './memory';

// HPA-1010: the burn and the full recall of the move memory (rules/memory.ts),
// played on KIKI against RYUKO's own moves, as rules/memory.test.ts plays the
// memory: the rule is written for any fighter whose spec has a `memory` block
// (with a `recall` block for the full recall), so it is checked with nothing of
// DELTA in it. KIKI is given a riposte, a payback and a recall of her own here.
// DELTA's own supers, with his numbers, are in deltaSupers.test.ts.
const RIPOSTE = 99040;
const SPARK = 99041;
const SWIPE = 99042;
const SLASH = 99043;
const PAYBACK = 99044;
const BURNER = 99045;
const SCRIPTS = [RIPOSTE, SPARK, SWIPE, SLASH, PAYBACK, BURNER];
const RECALL = {
  ticks: 300,
  above: 150,
  payback: PAYBACK,
  flash: 40,
  bonus: 25,
  max: 3,
  swap: 'white',
  glow: { mode: 0, r: 10, g: 10, b: 10, fade: 0 },
};
const MEMORY: MoveMemory = {
  slots: 3,
  learnAt: 2,
  riposte: RIPOSTE,
  spark: SPARK,
  slash: SLASH,
  swipe: SWIPE,
  chime: 45,
  clang: 30,
  cut: 31,
  burn: 32,
  tell: 'dark',
  recall: RECALL,
};
const OWNER: Who = 'kiki';
// RYUKO's command entries, by what they are (rules/memory.test.ts).
const ENTRY = { hitUp: 17, punch: 19, kick: 20, axe: 6, drill: 8 };

beforeAll(() => {
  const data = scriptsOf(OWNER);
  // A lance's thrust, 35, that reaches 150 ahead and knocks down, on a
  // standing body (rules/memory.test.ts).
  data[RIPOSTE] = made(
    OWNER,
    [10, 30],
    [
      { t: 0, op: 'responses', ids: [7, 7, 7, 25, 26, 7] },
      {
        t: 4,
        op: 'box',
        slot: 0,
        x: 75,
        y: -125,
        w: 75,
        h: 125,
        kind: 0x43,
        damage: 35,
      },
      { t: 14, op: 'box', slot: 0, x: 0, y: 0, w: 0, h: 0, kind: 0, damage: 0 },
    ],
  );
  for (const frame of data[RIPOSTE].frames)
    frame.body = [{ x: -20, y: -100, w: 40, h: 100, kind: 3, taken: 100 }];
  for (const key of [SPARK, SWIPE, SLASH, PAYBACK])
    data[key] = made(OWNER, [6], []);
  // A move that burns now, one that burns when it ends, and flashes a name.
  data[BURNER] = made(
    OWNER,
    [10, 10],
    [
      { t: 0, op: 'burn', later: 1 },
      { t: 5, op: 'name', index: 1, x: 100, y: -250 },
      { t: 12, op: 'recall', start: 0 },
      { t: 13, op: 'recall', start: 1 },
      { t: 14, op: 'payback' },
    ],
  );
  (CHARACTERS[OWNER] as { memory?: MoveMemory }).memory = MEMORY;
});

afterAll(() => {
  for (const key of SCRIPTS) delete scriptsOf(OWNER)[key];
  delete (CHARACTERS[OWNER] as { memory?: MoveMemory }).memory;
});

// A meeting of `target` (a standing KIKI, facing left at x 400) with RYUKO's
// `entry` at `gap` canvas px from him: as in rules/memory.test.ts.
function meeting(entry: number, gap = 200, over: Partial<Meeting> = {}) {
  const attacker = fighter(400 - gap, 1, 'ryuko');
  const target = fighter(400, -1, OWNER);
  attacker.entry = entry;
  const sounds: { owner: number; index: number }[] = [];
  const spawned: { action: number; owner: number }[] = [];
  const match: MemoryMatch = {
    fighters: [attacker, target],
    sounds,
    spawnObject: (_, owner, { action }) => spawned.push({ action, owner }),
  };
  const cut = vi.fn();
  const contact: Meeting = {
    f: attacker,
    target,
    source: attacker,
    damaging: true,
    grab: false,
    blocked: false,
    x: 300,
    y: -100,
    ...over,
  };
  const meet = (next = entry, change: Partial<Meeting> = {}) => {
    attacker.entry = next;
    return memoryMeets(match, { ...contact, ...change }, cut);
  };
  return { attacker, target, match, sounds, spawned, cut, meet, contact };
}

const states = (f: Fighter) => memoryRow(f)!.map((s) => s.state);
const run = (f: Fighter, ticks: number) => {
  for (let t = 0; t < ticks; t++) memoryStep(f);
};

describe('the burn (HPA-1010)', () => {
  it('shows every shard burnt for BURN_TICKS ticks and then leaves the memory empty, and a burnt memory notes and answers nothing', () => {
    const { target, meet } = meeting(ENTRY.punch);
    meet();
    meet();
    meet(ENTRY.kick);
    expect(states(target)).toEqual(['learned', 'seen', 'empty']);
    memoryBurn(target);
    expect(states(target)).toEqual(['burnt', 'burnt', 'empty']);
    // A learned move that finds him burnt is a blow like any other, and what
    // he meets burnt is not noted: he has nothing when the burn is over.
    expect(meet()).toBe(false);
    expect(meet(ENTRY.hitUp)).toBe(false);
    expect(target.memory!.slots).toHaveLength(2);
    run(target, BURN_TICKS);
    expect(states(target)).toEqual(['empty', 'empty', 'empty']);
    expect(target.memory!.slots).toEqual([]);
    // After it, a move is met afresh.
    expect(meet()).toBe(false);
    expect(states(target)).toEqual(['seen', 'empty', 'empty']);
  });

  it('owes the burn to the move he plays until it is over, however it ends, and pays it once', () => {
    const { target, meet } = meeting(ENTRY.punch);
    meet();
    meet();
    target.entry = 7;
    target.action = 'script';
    memoryBurnLater(target);
    // Nothing burns while he is in that move, nor in a later step of it.
    run(target, 5);
    expect(states(target)).toEqual(['learned', 'empty', 'empty']);
    // The tick after he is out of it (hit, here), it burns.
    target.action = 'hit';
    memoryStep(target);
    expect(states(target)).toEqual(['burnt', 'empty', 'empty']);
    expect(target.memory!.owed).toBeNull();
    // It was paid, once: the burn counts down on and is not started again.
    run(target, 10);
    expect(target.memory!.burnt).toBe(BURN_TICKS - 10);
  });

  it('also pays it when he goes from the move into another of his', () => {
    const { target, meet } = meeting(ENTRY.punch);
    meet();
    meet();
    target.entry = 7;
    target.action = 'script';
    memoryBurnLater(target);
    target.entry = 8;
    memoryStep(target);
    expect(target.memory!.burnt).toBe(BURN_TICKS);
  });

  it('pays an owed burn when a command of his enters the same entry again, which memoryStep cannot tell from the move going on', () => {
    const { target, meet } = meeting(ENTRY.punch);
    meet();
    meet();
    target.entry = 7;
    target.action = 'script';
    memoryBurnLater(target);
    // The move is entered again on the tick it ends: the entry and the action
    // are the same, so the next tick would find him still in it.
    memorySettle(target);
    expect(target.memory!.burnt).toBe(BURN_TICKS);
    expect(target.memory!.owed).toBeNull();
    memoryStep(target);
    expect(target.memory!.burnt).toBe(BURN_TICKS - 1);
    // It pays once: nothing owed, nothing burns, with or without a memory.
    memorySettle(target);
    expect(target.memory!.burnt).toBe(BURN_TICKS - 1);
    memorySettle(fighter(0, 1, 'ryuko'));
  });

  it('ends a recall whose payback is owed its burn as it settles, and leaves a recall that is running alone', () => {
    const { target, meet } = meeting(ENTRY.punch);
    target.hp = 500;
    meet();
    meet();
    target.entry = 3;
    recallBegin(target, false);
    recallBegin(target, true);
    // Running: nothing is owed, so nothing settles.
    memorySettle(target);
    expect(target.memory!.full).not.toBeNull();
    expect(target.memory!.burnt).toBe(0);
    target.action = 'script';
    recallPayback(target, fighter(100, 1, 'ryuko'));
    memorySettle(target);
    expect(target.memory!.full).toBeNull();
    expect(target.memory!.recall).toBe(0);
    expect(target.memory!.burnt).toBe(BURN_TICKS);
  });

  it('pays an owed burn at once when a burn comes sooner, with no second burn after', () => {
    const { target, meet } = meeting(ENTRY.punch);
    meet();
    meet();
    target.entry = 7;
    target.action = 'script';
    memoryBurnLater(target);
    memoryBurn(target);
    expect(target.memory!.owed).toBeNull();
    run(target, 20);
    target.action = 'idle';
    memoryStep(target);
    expect(target.memory!.burnt).toBe(BURN_TICKS - 21);
  });

  it('is started by a move’s own events, `burn` now or with `later` as it ends, in a match, for any fighter', () => {
    const match = new Match('practice', false, 3, [OWNER, 'ryuko']);
    while (match.roundTicks <= match.fightTick) match.step({}, {});
    const [f] = match.fighters;
    f.memory = {
      slots: [{ who: 'ryuko', entry: ENTRY.punch, count: 2, met: 1 }],
      met: 1,
      burnt: 0,
      recall: 0,
    };
    f.entry = 7;
    enter(match, f, BURNER, 0);
    expect(f.memory.burnt).toBe(0);
    // `later` owes it: it is paid as the move ends (20 ticks).
    expect(f.memory.owed).toBe(7);
    const burns: number[] = [];
    for (let t = 0; t < 30 && f.memory.owed != null; t++) {
      match.step({}, {});
      for (const { owner, index } of match.sounds)
        if (owner === 0 && index === MEMORY.burn) burns.push(t);
    }
    expect(f.action).toBe('idle');
    expect(f.memory.burnt).toBeGreaterThan(0);
    expect(f.memory.burnt).toBeLessThanOrEqual(BURN_TICKS);
    // The burn's sound, once, as the burn is paid.
    expect(burns).toHaveLength(1);
  });

  // The burn's sound (`burn`, HPA-1011) is what the rule's functions return as
  // shards he holds start to burn, for the match to play: once, whatever starts
  // the burn.
  it('gives the burn’s sound as the shards he holds start to burn, once: none with no shard, none when they burn already', () => {
    const { target, meet } = meeting(ENTRY.punch);
    // No shard: nothing shows burnt, so nothing sounds.
    expect(memoryBurn(target)).toBeUndefined();
    expect(target.memory!.burnt).toBe(BURN_TICKS);
    run(target, BURN_TICKS);
    meet();
    expect(memoryBurn(target)).toBe(MEMORY.burn);
    // They burn already: the second burn only starts the count again.
    run(target, 10);
    expect(memoryBurn(target)).toBeUndefined();
    expect(target.memory!.burnt).toBe(BURN_TICKS);
    // Only the memory's fighter has one to burn.
    expect(memoryBurn(fighter(0, 1, 'ryuko'))).toBeUndefined();
  });

  it('gives it when a burn owed to his move is paid, as the move ends or a command enters, and gives none for a burn that was paid', () => {
    const { target, meet } = meeting(ENTRY.punch);
    meet();
    target.entry = 7;
    target.action = 'script';
    memoryBurnLater(target);
    expect(memoryStep(target)).toBeUndefined();
    target.action = 'hit';
    expect(memoryStep(target)).toBe(MEMORY.burn);
    // Paid: nothing is owed to burn again.
    expect(memoryStep(target)).toBeUndefined();
    expect(memorySettle(target)).toBeUndefined();
    run(target, BURN_TICKS);
    meet();
    target.action = 'script';
    memoryBurnLater(target);
    expect(memorySettle(target)).toBe(MEMORY.burn);
    expect(memorySettle(target)).toBeUndefined();
    // A move that burns what it owes before it ends sounds once: at the burn.
    run(target, BURN_TICKS);
    meet();
    memoryBurnLater(target);
    expect(memoryBurn(target)).toBe(MEMORY.burn);
    target.action = 'idle';
    expect(memoryStep(target)).toBeUndefined();
  });

  it('gives it when the payback ends the recall and the shards burn, and none when he holds no shard', () => {
    for (const held of [true, false]) {
      const { target, meet } = meeting(ENTRY.punch);
      target.hp = 500;
      if (held) meet();
      target.entry = 3;
      recallBegin(target, false);
      recallBegin(target, true);
      target.action = 'script';
      recallPayback(target, fighter(100, 1, 'ryuko'));
      expect(memorySettle(target), `${held}`).toBe(
        held ? MEMORY.burn : undefined,
      );
    }
  });

  it('is not started by an object’s events, only by the fighter’s own', () => {
    const match = new Match('practice', false, 3, [OWNER, 'ryuko']);
    while (match.roundTicks <= match.fightTick) match.step({}, {});
    const [f] = match.fighters;
    f.memory = { slots: [], met: 0, burnt: 0, recall: 0 };
    const key = 99046;
    scriptsOf(OWNER)[key] = made(OWNER, [6], [{ t: 0, op: 'burn', later: 0 }]);
    try {
      const spawner = { x: f.x, y: 0, facing: f.facing };
      (
        match as unknown as {
          spawnObject(p: object, o: number, e: object): void;
        }
      ).spawnObject(spawner, 0, {
        flags: 5,
        action: key,
        offset: 0,
        x: 0,
        y: 0,
        slot: 0,
        z: 0,
      });
      for (let t = 0; t < 4; t++) match.step({}, {});
      expect(f.memory.burnt).toBe(0);
    } finally {
      delete scriptsOf(OWNER)[key];
    }
  });
});

describe('the full recall (HPA-1010)', () => {
  const recalling = (gap = 200) => {
    const m = meeting(ENTRY.punch, gap);
    m.target.entry = 0;
    return m;
  };

  it('reads as a spec setting: the full recall is the memory’s `recall` block, and a fighter without it has none', () => {
    expect(memoryOf(OWNER)!.recall).toEqual(RECALL);
    expect(memoryOf('ryuko')).toBeUndefined();
    const { target } = recalling();
    // Without the block there is nothing to begin.
    const bare = { ...MEMORY, recall: undefined };
    (CHARACTERS[OWNER] as { memory?: MoveMemory }).memory = bare;
    try {
      recallBegin(target, false);
      expect(target.memory?.full ?? null).toBeNull();
    } finally {
      (CHARACTERS[OWNER] as { memory?: MoveMemory }).memory = MEMORY;
    }
  });

  it('lights every shard white, reading ALL, with its time waiting for the cast until `start`', () => {
    const { target } = recalling();
    recallBegin(target, false);
    const full = { state: 'full', label: 'ALL' };
    expect(memoryRow(target)).toEqual([full, full, full]);
    expect(target.memory!.full).toMatchObject({
      ticks: RECALL.ticks,
      waiting: true,
      paying: false,
    });
    // The time does not run while the cast waits.
    run(target, 50);
    expect(target.memory!.full!.ticks).toBe(RECALL.ticks);
    recallBegin(target, true);
    run(target, 10);
    expect(target.memory!.full!.ticks).toBe(RECALL.ticks - 10);
  });

  it('goes out one shard at a time as the time runs: the row is the timer, the far end first', () => {
    const { target } = recalling();
    recallBegin(target, false);
    recallBegin(target, true);
    const lit = () => states(target).filter((s) => s === 'full').length;
    const seen = new Map<number, number>();
    for (let t = 1; t <= RECALL.ticks; t++) {
      memoryStep(target);
      if (!seen.has(lit())) seen.set(lit(), t);
    }
    // Three, two, one lit, then none: each a third of the time.
    expect([...seen.keys()]).toEqual([3, 2, 1, 0]);
    expect(seen.get(2)).toBe(RECALL.ticks / 3);
    expect(seen.get(1)).toBe((RECALL.ticks * 2) / 3);
    expect(seen.get(0)).toBe(RECALL.ticks);
    expect(states(target)).toEqual(['empty', 'empty', 'empty']);
  });

  it('counts every move as learned while its time runs: caught with no note, and every shot cut', () => {
    const { target, attacker, meet, cut, sounds } = recalling();
    recallBegin(target, false);
    recallBegin(target, true);
    // Nothing is learned, nothing is seen, yet a move he has never met is
    // caught: the clang, the attacker held, the riposte entered.
    expect(meet(ENTRY.drill)).toBe(true);
    expect(target.pending).toEqual({ key: RIPOSTE });
    expect(attacker.hitStop).toBeGreaterThan(0);
    expect(sounds.map((s) => s.index)).toContain(MEMORY.clang);
    expect(target.memory!.slots).toEqual([]);
    expect(target.memory!.full!.caught).toBe(1);
    // A shot is cut, whatever it is, and is not a move caught.
    target.pending = null;
    const shot = fighter(100, 1, 'ryuko');
    shot.entry = ENTRY.axe;
    expect(
      meet(ENTRY.axe, {
        source: { ...shot, clip: 1 } as never,
      }),
    ).toBe(true);
    expect(cut).toHaveBeenCalled();
    expect(target.memory!.full!.caught).toBe(1);
  });

  it('counts each catch, whichever move, for the payback', () => {
    const { target, meet } = recalling();
    recallBegin(target, false);
    recallBegin(target, true);
    for (const entry of [ENTRY.punch, ENTRY.kick, ENTRY.punch, ENTRY.hitUp]) {
      target.pending = null;
      expect(meet(entry)).toBe(true);
    }
    expect(target.memory!.full!.caught).toBe(4);
  });

  it('lets a throw and a blow that finds him busy or in the air land as ever', () => {
    const { target, meet } = recalling();
    recallBegin(target, false);
    recallBegin(target, true);
    expect(meet(ENTRY.punch, { grab: true })).toBe(false);
    expect(meet(ENTRY.punch, { damaging: false })).toBe(false);
    target.action = 'script';
    expect(meet(ENTRY.punch)).toBe(false);
    target.action = 'jump';
    target.y = -100;
    expect(meet(ENTRY.punch)).toBe(false);
    expect(target.memory!.full!.caught).toBe(0);
  });

  it('notes nothing while it runs and not once it is out of time: what he met before is kept, not answered', () => {
    const { target, meet } = recalling();
    meet(ENTRY.kick);
    meet(ENTRY.kick);
    expect(states(target)).toEqual(['learned', 'empty', 'empty']);
    recallBegin(target, false);
    recallBegin(target, true);
    target.pending = null;
    meet(ENTRY.hitUp);
    // Out of time: no move counts as learned, learned ones included.
    target.memory!.full!.ticks = 0;
    target.memory!.recall = 0;
    expect(meet(ENTRY.drill)).toBe(false);
    expect(meet(ENTRY.kick)).toBe(false);
    expect(target.memory!.slots).toHaveLength(1);
    expect(target.memory!.slots[0].entry).toBe(ENTRY.kick);
    // The row stays empty as long as the recall is not over: the shards he
    // held are not shown again between the time-out and PAYBACK.
    expect(states(target)).toEqual(['empty', 'empty', 'empty']);
  });

  it('is read by his moves as player variables: shards learned, the recall’s state, and whether one may start', () => {
    const { target, meet } = recalling();
    const f = target;
    f.hp = 500;
    // Variables 35 (learned), 36 (state) and 37 (may start).
    expect([35, 36, 37].map((v) => memoryRead(f, v))).toEqual([0, 0, 1]);
    meet();
    meet();
    meet(ENTRY.kick);
    meet(ENTRY.kick);
    expect(memoryRead(f, 35)).toBe(2);
    // Burnt, and in a recall, none counts.
    memoryBurn(f);
    expect(memoryRead(f, 35)).toBe(0);
    f.memory!.burnt = 0;
    expect(memoryRead(f, 35)).toBe(2);
    recallBegin(f, false);
    // Running, none is learned; the state reads 1, and a second command may
    // still fire PAYBACK early, so 37 reads 1 whatever his life.
    expect([35, 36, 37].map((v) => memoryRead(f, v))).toEqual([0, 1, 1]);
    recallBegin(f, true);
    f.memory!.full!.ticks = 0;
    expect(memoryRead(f, 36)).toBe(2);
    // Paying: he is in the payback's own script, which is playing.
    f.action = 'script';
    f.branch = RIPOSTE;
    f.age = 0;
    recallPayback(f);
    expect(memoryRead(f, 36)).toBe(2);
    // The tick the script is over reads as out of it, though the burn it owes
    // is paid the next tick (a super typed then is not refused).
    f.age = animationDuration(RIPOSTE, OWNER);
    expect([36, 37].map((v) => memoryRead(f, v))).toEqual([0, 1]);
    f.age = 0;
    // A hit takes him out of it: another move is not the payback.
    f.action = 'hit';
    expect(memoryRead(f, 36)).toBe(0);
    memoryEnd(f);
    expect([36, 37].map((v) => memoryRead(f, v))).toEqual([0, 1]);
    // Another variable is none of its business, nor is a fighter without one.
    expect(memoryRead(f, 34)).toBeUndefined();
    expect(memoryRead(fighter(0, 1, 'ryuko'), 35)).toBeUndefined();
  });

  it('may start only above the spec’s life mark, strictly', () => {
    const { target } = recalling();
    for (const [hp, may] of [
      [500, 1],
      [151, 1],
      [150, 0],
      [149, 0],
      [1, 0],
    ] as const) {
      target.hp = hp;
      expect(memoryRead(target, 37), String(hp)).toBe(may);
    }
  });

  it('does not guard, and wears the spec’s white swap and glow, while it runs and through its payback', () => {
    const { target } = recalling();
    expect(memoryUnguarded(target)).toBe(false);
    expect(memorySwap(target)).toBeUndefined();
    expect(memoryGlow(target)).toBeUndefined();
    recallBegin(target, false);
    recallBegin(target, true);
    expect(memoryUnguarded(target)).toBe(true);
    expect(memorySwap(target)).toBe('white');
    expect(memoryGlow(target)).toEqual(RECALL.glow);
    // The screen reads both through the rules index.
    expect(glow(target)).toEqual(RECALL.glow);
    // Not the tell: his swap is white free or not, in a riposte or not.
    target.action = 'script';
    expect(memorySwap(target)).toBe('white');
    recallPayback(target);
    expect(memoryUnguarded(target)).toBe(true);
    expect(memorySwap(target)).toBe('white');
    memoryEnd(target);
    expect(memoryUnguarded(target)).toBe(false);
    expect(memoryGlow(target)).toBeUndefined();
    // Only the tell is left, while he is not free.
    expect(memorySwap(target)).toBe('dark');
    target.action = 'idle';
    expect(memorySwap(target)).toBeUndefined();
  });

  it('ends at once with no payback when something ends it (the crack, a KO), and the shards come back as he holds them', () => {
    const { target, meet } = recalling();
    meet();
    meet();
    recallBegin(target, false);
    recallBegin(target, true);
    memoryEnd(target);
    expect(target.memory!.full).toBeNull();
    expect(target.memory!.recall).toBe(0);
    expect(states(target)).toEqual(['learned', 'empty', 'empty']);
    // It is never entered: the payback was never due.
    expect(memoryPayback(target)).toBe(false);
    expect(target.pending).toBeNull();
    // A KO ends it too, on his next active tick.
    recallBegin(target, false);
    target.hp = 0;
    memoryStep(target);
    expect(target.memory!.full).toBeNull();
    // Ending what is not running does nothing.
    memoryEnd(fighter(0, 1, OWNER));
  });
});

describe('the payback (HPA-1010)', () => {
  const ended = () => {
    const { target, meet } = meeting(ENTRY.punch);
    target.hp = 500;
    // Two shards in hand, and the move that casts the recall.
    meet();
    meet();
    meet(ENTRY.kick);
    meet(ENTRY.kick);
    target.entry = 3;
    recallBegin(target, false);
    recallBegin(target, true);
    return { target, meet, other: fighter(100, 1, 'ryuko') };
  };

  it('is not due while the time runs, and is due the tick it is out: he is sent into the payback as the move that cast it, a super', () => {
    const { target, other } = ended();
    target.entry = 0;
    expect(memoryPayback(target, other)).toBe(false);
    run(target, RECALL.ticks - 1);
    expect(memoryPayback(target, other)).toBe(false);
    memoryStep(target);
    expect(target.memory!.full!.ticks).toBe(0);
    target.facing = 1;
    expect(memoryPayback(target, other)).toBe(true);
    expect(target.pending).toEqual({ key: PAYBACK });
    // Turned to the other, in the entry that cast it, as a super.
    expect(target.facing).toBe(-1);
    expect(target.entry).toBe(3);
    expect(target.super).toBe(true);
  });

  it.each([
    ['a queued action', (f: Fighter) => (f.pending = { key: 1 })],
    ['hit-stop', (f: Fighter) => (f.hitStop = 3)],
    ['the air', (f: Fighter) => (f.y = -20)],
    ['a rise', (f: Fighter) => (f.vy = -3)],
    ['a take-off', (f: Fighter) => (f.action = 'takeoff')],
    ['a move', (f: Fighter) => (f.action = 'script')],
    ['a hit', (f: Fighter) => (f.action = 'hit')],
    ['a knockdown', (f: Fighter) => (f.action = 'knockdown')],
  ])(
    'waits out %s: the payback comes once he is able, never lost',
    (_, spoil) => {
      const { target, other } = ended();
      target.memory!.full!.ticks = 0;
      const action = target.action;
      spoil(target);
      expect(memoryPayback(target, other)).toBe(false);
      expect(target.pending).not.toEqual({ key: PAYBACK });
      // Able again.
      Object.assign(target, {
        pending: null,
        hitStop: 0,
        y: 0,
        vy: 0,
        action,
      });
      expect(memoryPayback(target, other)).toBe(true);
    },
  );

  // The shock that loops until a strike ends it (RYUKO's B G opens with one) is
  // no free state: the opponent's super goes on through it and reaches him, and
  // a payback begun in it would find nobody. It waits for the super to end, and
  // is lost if the round is decided first.
  it('waits out the looping shock of a hold super, and begins the tick he is free of it', () => {
    const { target, other } = ended();
    target.memory!.full!.ticks = 0;
    target.action = 'shock';
    // Held or let go of, in the air or on the floor: it does not start.
    for (const [held, y] of [
      [true, 0],
      [false, 0],
      [false, -60],
    ] as const) {
      target.held = held ? ({} as Fighter['held']) : null;
      target.y = y;
      expect(memoryPayback(target, other)).toBe(false);
      expect(target.pending).toBeNull();
    }
    // The super is over and he is on his feet.
    Object.assign(target, { held: null, y: 0, action: 'idle' });
    expect(memoryPayback(target, other)).toBe(true);
    expect(target.pending).toEqual({ key: PAYBACK });
    expect(target.entry).toBe(3);
    expect(target.super).toBe(true);
  });

  it('is lost with the recall when the round is decided before he is free', () => {
    const { target, other } = ended();
    target.memory!.full!.ticks = 0;
    target.action = 'shock';
    expect(memoryPayback(target, other)).toBe(false);
    memoryEnd(target);
    target.action = 'idle';
    expect(target.memory!.full).toBeNull();
    expect(memoryPayback(target, other)).toBe(false);
    expect(target.pending).toBeNull();
  });

  it('comes from a few px below the floor, where some holds and rushes leave him at rest, as from the floor', () => {
    const { target, other } = ended();
    target.memory!.full!.ticks = 0;
    target.y = 3;
    expect(memoryPayback(target, other)).toBe(true);
    expect(target.pending).toEqual({ key: PAYBACK });
    // And on it: the move draws him there, as the phase rule's move does.
    expect(target.y).toBe(0);
  });

  it('is entered once: its own `payback` event closes the recall to a second entry', () => {
    const { target, other } = ended();
    target.memory!.full!.ticks = 0;
    expect(memoryPayback(target, other)).toBe(true);
    target.pending = null;
    // He is in the payback's script now.
    target.action = 'script';
    recallPayback(target, other);
    expect(target.memory!.full).toMatchObject({ paying: true, ticks: 0 });
    expect(memoryPayback(target, other)).toBe(false);
    // The event twice does no more than once: the flash is not restarted.
    memoryStep(target);
    const flash = target.memory!.full!.flash;
    recallPayback(target, other);
    expect(target.memory!.full!.flash).toBe(flash);
    expect(memoryPayback(target, other)).toBe(false);
  });

  it('flashes the shards for the spec’s ticks as it begins, blinking, then shows what he holds', () => {
    const { target, other } = ended();
    target.action = 'script';
    recallPayback(target, other);
    expect(target.memory!.recall).toBe(0);
    expect(target.memory!.full!.flash).toBe(RECALL.flash);
    const seen: string[] = [];
    for (let t = 0; t < RECALL.flash + 2; t++) {
      seen.push(states(target).join());
      memoryStep(target);
    }
    // It blinks between lit and out until the flash is over; then the row is
    // empty until the payback ends and the burn takes the shards, not showing
    // the memory the recall already went through.
    expect(new Set(seen.slice(0, RECALL.flash))).toEqual(
      new Set(['full,full,full', 'empty,empty,empty']),
    );
    expect(seen.slice(-2)).toEqual(['empty,empty,empty', 'empty,empty,empty']);
    expect(target.memory!.full!.flash).toBe(0);
  });

  it('turns to the one it is aimed at, and does nothing with no recall, or one that is paying', () => {
    const { target, other } = ended();
    target.facing = 1;
    recallPayback(target, other);
    expect(target.facing).toBe(-1);
    // Nothing to pay back.
    const free = fighter(400, -1, OWNER);
    recallPayback(free, other);
    expect(free.memory).toBeNull();
    expect(memoryPayback(free, other)).toBe(false);
  });

  it('adds the spec’s bonus to the payback’s damage for each move caught, up to its maximum, and to nothing else', () => {
    const { target, meet, other } = ended();
    const damages = [] as number[];
    for (let caught = 0; caught <= 5; caught++) {
      const fresh = ended();
      fresh.target.memory!.full!.caught = caught;
      // While the recall runs, nothing of his is boosted.
      expect(memoryBoost(fresh.target, 120)).toBe(120);
      recallPayback(fresh.target, fresh.other);
      damages.push(memoryBoost(fresh.target, 120));
      // A box with no damage (a grab, a marker) stays none.
      expect(memoryBoost(fresh.target, 0)).toBe(0);
    }
    expect(damages).toEqual([120, 145, 170, 195, 195, 195]);
    expect(memoryBoost(fighter(0, 1, OWNER), 55)).toBe(55);
    void target;
    void meet;
    void other;
  });

  it('burns the shards when it ends, however it ends, and the recall ends with it', () => {
    const { target, other } = ended();
    target.action = 'script';
    recallPayback(target, other);
    expect(target.memory!.owed).toBe(3);
    run(target, 30);
    expect(target.memory!.full).not.toBeNull();
    expect(target.memory!.burnt).toBe(0);
    // Out of the move: the recall is over and the shards burn.
    target.action = 'idle';
    memoryStep(target);
    expect(target.memory!.full).toBeNull();
    expect(target.memory!.burnt).toBe(BURN_TICKS);
    expect(states(target)).toEqual(['burnt', 'burnt', 'empty']);
    // Nothing is guarded, glowing or swapped now.
    expect(memoryUnguarded(target)).toBe(false);
    expect(memoryGlow(target)).toBeUndefined();
  });
});

describe('the names on the stage (HPA-1010)', () => {
  const learned = () => {
    const { target, meet } = meeting(ENTRY.punch);
    meet();
    meet();
    meet(ENTRY.kick);
    meet(ENTRY.kick);
    meet(ENTRY.hitUp);
    meet(ENTRY.hitUp);
    target.x = 600;
    target.y = 0;
    return target;
  };

  it('flashes the label of the shard he asks for, at the place he asks for along his facing, for NAME_TICKS ticks', () => {
    const f = learned();
    f.facing = -1;
    memoryName(f, 1, 110, -250);
    expect(memoryNames(f)).toEqual([
      { label: 'KICK', x: 600 - 110 * 1.5, y: -250 * 1.5, left: NAME_TICKS },
    ]);
    f.facing = 1;
    memoryName(f, 2, 110, -250);
    expect(memoryNames(f)[1]).toMatchObject({
      label: 'HIT UP',
      x: 600 + 110 * 1.5,
    });
    // The screen reads them through the rules index and they fade.
    expect(names(f)).toBe(memoryNames(f));
    run(f, NAME_TICKS - 1);
    expect(memoryNames(f)).toHaveLength(2);
    run(f, 1);
    expect(memoryNames(f)).toEqual([]);
  });

  it('flashes nothing for a shard he does not have, or when he is burnt or in a recall: the learned are the ones counted', () => {
    const f = learned();
    memoryName(f, 3, 0, 0);
    expect(memoryNames(f)).toEqual([]);
    memoryBurn(f);
    memoryName(f, 0, 0, 0);
    expect(memoryNames(f)).toEqual([]);
    f.memory!.burnt = 0;
    recallBegin(f, false);
    memoryName(f, 0, 0, 0);
    expect(memoryNames(f)).toEqual([]);
    expect(NAME_TICKS).toBe(50);
    expect(memoryNames(fighter(0, 1, 'ryuko'))).toEqual([]);
  });

  it('counts only the shards that are learned, in the order of the row, the seen ones passed over', () => {
    const { target, meet } = meeting(ENTRY.punch);
    meet(ENTRY.punch);
    meet(ENTRY.kick);
    meet(ENTRY.kick);
    memoryName(target, 0, 0, 0);
    expect(memoryNames(target).map((n) => n.label)).toEqual(['KICK']);
    memoryName(target, 1, 0, 0);
    expect(memoryNames(target)).toHaveLength(1);
  });
});

describe('the round (HPA-1010)', () => {
  let match: Match;
  beforeEach(() => {
    match = new Match('practice', false, 3, [OWNER, 'ryuko']);
    while (match.roundTicks <= match.fightTick) match.step({}, {});
  });

  it('lets go of a recall when the round is decided, and the next round seats new fighters without one', () => {
    const [f] = match.fighters;
    recallBegin(f, false);
    recallBegin(f, true);
    expect(f.memory!.full).not.toBeNull();
    match.winner = 'opponent';
    match.step({}, {});
    expect(f.memory!.full).toBeNull();
    (match as unknown as { nextRound(): void }).nextRound();
    const seated = match.fighters[0];
    expect(seated.memory ?? null).toBeNull();
    expect(memoryUnguarded(seated)).toBe(false);
  });
});
