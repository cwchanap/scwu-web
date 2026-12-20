import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import * as animations from '../animations';
import { hurtboxes } from '../animations';
import type { Script } from '../animations';
import { CHARACTERS, memoryOf } from '../characters';
import type { GuardWalk, MoveMemory, Who } from '../characters';
import { basicOf, entriesOf } from '../commands';
import { Match } from '../match';
import { fighter, newEffect } from '../matchActors';
import { struck } from '../matchReactions';
import type { Effect, Fighter, Input, ScriptBox } from '../matchTypes';
import { filled, made, playing, scriptsOf } from '../testing';
import { guardWalkUp } from './guardwalk';
import {
  CATCH_FREEZE,
  caughtBodies,
  memoryFree,
  BURN_TICKS,
  memoryBurn,
  memoryMeets,
  memoryRecall,
  memoryRow,
  memoryStep,
  memoryWall,
  memorySwap,
  moveLabel,
} from './memory';
import type { Meeting, MemoryMatch } from './memory';

// HPA-1009: the move memory (rules/memory.ts), played on KIKI against RYUKO's
// own moves, so the rule is checked on its own, for any fighter, with nothing of
// DELTA in it. The rule reads the fighter's `memory` data (spec.json), which
// these tests write for KIKI, with a riposte and two effects of their own that
// only they give her. DELTA's own is in delta.test.ts, and every fighter's
// moves against his in deltaMemory.test.ts.
const RIPOSTE = 99040; // a lance's thrust, 35, that reaches 150 ahead and knocks down
const SPARK = 99041;
const SWIPE = 99042;
const SLASH = 99043;
const SCRIPTS = [RIPOSTE, SPARK, SWIPE, SLASH];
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
};
const OWNER: Who = 'kiki';
// RYUKO's command entries (the donor of the cast's tables), by what they are.
const ENTRY = { hitUp: 17, throw: 18, punch: 19, kick: 20, axe: 6, drill: 8 };

const standing = (script: Script): Script => {
  for (const frame of script.frames)
    frame.body = [{ x: -20, y: -100, w: 40, h: 100, kind: 3, taken: 100 }];
  return script;
};

beforeAll(() => {
  const data = scriptsOf(OWNER);
  data[RIPOSTE] = standing(
    made(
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
        {
          t: 14,
          op: 'box',
          slot: 0,
          x: 0,
          y: 0,
          w: 0,
          h: 0,
          kind: 0,
          damage: 0,
        },
      ],
    ),
  );
  data[SPARK] = made(OWNER, [6], []);
  data[SWIPE] = made(OWNER, [6], []);
  data[SLASH] = made(OWNER, [6], []);
  (CHARACTERS[OWNER] as { memory?: MoveMemory }).memory = MEMORY;
});

afterAll(() => {
  // The test files share one module graph (isolate is off).
  for (const key of SCRIPTS) delete scriptsOf(OWNER)[key];
  delete (CHARACTERS[OWNER] as { memory?: MoveMemory }).memory;
});

// A meeting of `target` (a standing KIKI, facing left at x 400) with RYUKO's
// `entry` at `gap` canvas px from him, made by his own body unless `source` is
// another. No match: `sounds` and `spawned` are what the rule asks of one.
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
  // Meets again, with `entry` (a different move) and whatever `over` changes.
  const meet = (next = entry, change: Partial<Meeting> = {}) => {
    attacker.entry = next;
    return memoryMeets(match, { ...contact, ...change }, cut);
  };
  return { attacker, target, match, sounds, spawned, cut, meet, contact };
}
const counts = (f: Fighter) => f.memory?.slots.map((s) => s.count);

describe('the move memory (HPA-1009)', () => {
  it("reads a fighter's memory, and one without it notes and answers nothing", () => {
    expect(memoryOf(OWNER)).toEqual(MEMORY);
    expect(memoryOf('ryuko')).toBeUndefined();
    const { target, meet } = meeting(ENTRY.punch);
    // RYUKO has none of his own: a meeting that finds him is not one. The
    // striker is in a move of his own that would be noted (his punch), so it
    // is the missing memory that makes it none.
    target.entry =
      entriesOf(OWNER).findIndex((_, i) => basicOf(OWNER, i + 1) === 'punch') +
      1;
    expect(target.entry).toBeGreaterThan(0);
    const { attacker, match, cut } = meeting(ENTRY.punch);
    const other = match.fighters[0];
    expect(
      memoryMeets(
        match,
        {
          f: target,
          target: other,
          source: target,
          damaging: true,
          grab: false,
          blocked: false,
          x: 0,
          y: 0,
        },
        cut,
      ),
    ).toBe(false);
    expect(attacker.memory).toBeNull();
    expect(meet()).toBe(false);
  });

  describe('what a move is, and its label', () => {
    it('is PUNCH, KICK or HIT UP for each fighter’s basics, whatever they are called, and a throw has none', () => {
      expect(moveLabel('ryuko', ENTRY.punch)).toBe('PUNCH');
      expect(moveLabel('ryuko', ENTRY.kick)).toBe('KICK');
      expect(moveLabel('ryuko', ENTRY.hitUp)).toBe('HIT UP');
      expect(moveLabel('ryuko', ENTRY.throw)).toBeUndefined();
      // 3-TIMES's throw is the entry called HP; DoraEmon's punch is his HP,
      // his kick his LK and his Hit Up the HK that plays SP3's launch.
      expect(basicOf('times', 12)).toBe('throw');
      expect(moveLabel('times', 12)).toBeUndefined();
      expect(moveLabel('dora', 35)).toBe('PUNCH');
      expect(moveLabel('dora', 38)).toBe('KICK');
      expect(moveLabel('dora', 36)).toBe('HIT UP');
      expect(moveLabel('dora', 30)).toBeUndefined();
    });

    it('is the entry’s name in capitals, cut to seven letters, for any other entry', () => {
      expect(moveLabel('ryuko', 8)).toBe('DRILL P');
      expect(moveLabel('ryuko', 3)).toBe('MUSASHI');
      expect(moveLabel('ryuko', 1)).toBe('CGA');
      expect(moveLabel('kiki', 2)).toBe('MAGIC F');
      // Letters that have no capitals stay as they are.
      expect(moveLabel('dora', 4)).toBe('覇神極突貫 H');
      // Every name is cut to seven letters at most, and none ends in a space.
      for (const who of Object.keys(CHARACTERS) as Who[])
        for (let n = 1; n <= entriesOf(who).length; n++) {
          const label = moveLabel(who, n);
          if (label === undefined) continue;
          expect([...label].length).toBeLessThanOrEqual(7);
          expect(label).toBe(label.trimEnd());
        }
    });

    it('has each basic once in every fighter’s command list', () => {
      for (const who of Object.keys(CHARACTERS) as Who[]) {
        const basics = entriesOf(who).map((_, i) => basicOf(who, i + 1));
        for (const basic of ['punch', 'kick', 'hitUp', 'throw'] as const)
          expect(
            basics.filter((b) => b === basic).length,
            `${who} ${basic}`,
          ).toBe(1);
      }
    });
  });

  describe('noting', () => {
    it('notes a clean opener once as seen and the second time as learned, with the chime', () => {
      const { target, meet, sounds } = meeting(ENTRY.punch);
      expect(meet()).toBe(false);
      expect(filled(target)).toEqual([{ state: 'seen', label: 'PUNCH' }]);
      expect(sounds).toEqual([]);
      expect(meet()).toBe(false);
      expect(filled(target)).toEqual([{ state: 'learned', label: 'PUNCH' }]);
      // The chime, once, from the one who learned it (seat 1).
      expect(sounds).toEqual([{ owner: 1, index: MEMORY.chime }]);
    });

    it('counts every attack of a button as the one move, and keeps the shards in the order filled', () => {
      const { target, meet } = meeting(ENTRY.kick);
      meet();
      meet(ENTRY.punch);
      meet(ENTRY.hitUp);
      meet(ENTRY.punch);
      expect(filled(target)).toEqual([
        { state: 'seen', label: 'KICK' },
        { state: 'learned', label: 'PUNCH' },
        { state: 'seen', label: 'HIT UP' },
      ]);
    });

    it('keeps the same entry of another fighter apart', () => {
      const { target, meet, attacker, contact, match, cut } = meeting(
        ENTRY.punch,
      );
      meet();
      attacker.who = 'zoma';
      memoryMeets(match, { ...contact, f: attacker }, cut);
      expect(counts(target)).toEqual([1, 1]);
    });

    it('does not note a hit he guards, a throw, a command grab, a box with no damage or a move with no entry', () => {
      const { target, meet } = meeting(ENTRY.punch);
      meet(ENTRY.punch, { blocked: true });
      // A throw by its own entry, and a grab whichever entry it is.
      meet(ENTRY.throw);
      meet(ENTRY.drill, { grab: true });
      meet(ENTRY.drill, { damaging: false });
      meet(0);
      expect(target.memory).toBeNull();
    });

    it('does not note a hit while he is already reeling: a combo’s later hits, one that finds him down', () => {
      const { target, meet } = meeting(ENTRY.punch);
      target.reaction = 8;
      meet();
      expect(target.memory).toBeNull();
      // Guarding is reeling too (a block sets 0xc).
      target.reaction = 0xc;
      meet();
      expect(target.memory).toBeNull();
      // Attacking, a hit does not reel him (bit 8 clear): an opener.
      target.reaction = 4;
      meet();
      expect(counts(target)).toEqual([1]);
    });

    it('notes an opener whatever he is doing: attacking, in the air', () => {
      const { target, meet } = meeting(ENTRY.punch);
      Object.assign(target, { action: 'script', branch: 178 });
      meet();
      Object.assign(target, { action: 'jump', y: -100 });
      meet(ENTRY.kick);
      expect(counts(target)).toEqual([1, 1]);
    });

    it('takes the place of the move he has gone longest without meeting when all the slots are taken', () => {
      const { target, meet } = meeting(ENTRY.punch);
      meet(ENTRY.punch); // met 1
      meet(ENTRY.kick); // 2
      meet(ENTRY.hitUp); // 3
      meet(ENTRY.kick); // 4: the punch is the longest unmet
      meet(ENTRY.axe);
      expect(filled(target).map((s) => s.label)).toEqual([
        moveLabel('ryuko', ENTRY.axe),
        'KICK',
        'HIT UP',
      ]);
      // Seen once: the axe is new, the kick learned.
      expect(counts(target)).toEqual([1, 2, 1]);
      // The hit up has gone longest now, then the kick, then the axe's turn.
      meet(ENTRY.drill);
      expect(filled(target).map((s) => s.label)).toEqual([
        moveLabel('ryuko', ENTRY.axe),
        'KICK',
        moveLabel('ryuko', ENTRY.drill),
      ]);
    });

    it('counts a catch as meeting the move for the replacement', () => {
      const { target, meet } = meeting(ENTRY.punch);
      meet(ENTRY.punch); // met 1
      meet(ENTRY.punch); // 2: learned
      meet(ENTRY.kick); // 3
      meet(ENTRY.hitUp); // 4: the punch is the longest unmet...
      expect(meet(ENTRY.punch)).toBe(true); // ...but this catch meets it (5)
      meet(ENTRY.axe); // so the kick goes
      expect(filled(target).map((s) => s.label)).toEqual([
        'PUNCH',
        moveLabel('ryuko', ENTRY.axe),
        'HIT UP',
      ]);
    });

    it('starts empty with each round, which seats new fighters', () => {
      const match = new Match('practice', false, 3, [OWNER, 'ryuko']);
      const [f] = match.fighters;
      expect(f.memory).toBeNull();
      f.memory = {
        slots: [{ who: 'ryuko', entry: 19, count: 2, met: 1 }],
        met: 1,
        burnt: 0,
        recall: 0,
      };
      (match as unknown as { nextRound(): void }).nextRound();
      expect(match.fighters[0].memory).toBeNull();
      expect(filled(match.fighters[0])).toEqual([]);
    });
  });

  // The row of shards the HUD draws (Part 3): a shard for each slot the spec
  // gives, nearest his face first.
  describe('the row of shards', () => {
    const states = (f: Fighter) => memoryRow(f)!.map((s) => s.state);

    it('has none for a fighter with no memory', () => {
      expect(memoryRow(fighter(300, 1, 'ryuko'))).toBeUndefined();
      expect(memoryRow(fighter(300, 1, 'shuwa'))).toBeUndefined();
    });

    it('is empty at the start, one shard for each slot', () => {
      const { target } = meeting(ENTRY.punch);
      expect(target.memory).toBeNull();
      expect(memoryRow(target)).toEqual([
        { state: 'empty', label: '' },
        { state: 'empty', label: '' },
        { state: 'empty', label: '' },
      ]);
    });

    it('fills from the first, seen at the first meeting and learned at the second, with the name', () => {
      const { target, meet } = meeting(ENTRY.punch);
      meet();
      meet(ENTRY.kick);
      expect(memoryRow(target)).toEqual([
        { state: 'seen', label: 'PUNCH' },
        { state: 'seen', label: 'KICK' },
        { state: 'empty', label: '' },
      ]);
      meet(ENTRY.punch);
      expect(memoryRow(target)).toEqual([
        { state: 'learned', label: 'PUNCH' },
        { state: 'seen', label: 'KICK' },
        { state: 'empty', label: '' },
      ]);
    });

    it('has a shard for every slot the spec gives, up to five', () => {
      const own = CHARACTERS[OWNER] as { memory?: MoveMemory };
      try {
        for (const slots of [1, 3, 5]) {
          own.memory = { ...MEMORY, slots };
          expect(memoryRow(fighter(300, 1, OWNER))).toHaveLength(slots);
        }
        // Five moves fill the five.
        own.memory = { ...MEMORY, slots: 5 };
        const { target, meet } = meeting(ENTRY.punch);
        for (const entry of [19, 20, 17, 6, 8]) meet(entry);
        expect(states(target)).toEqual(Array(5).fill('seen'));
      } finally {
        own.memory = MEMORY;
      }
    });

    it('shows every shard he holds burnt for a second, then the memory is empty', () => {
      const { target, meet } = meeting(ENTRY.punch);
      meet();
      meet();
      meet(ENTRY.kick);
      memoryBurn(target);
      expect(states(target)).toEqual(['burnt', 'burnt', 'empty']);
      expect(memoryRow(target)!.map((s) => s.label)).toEqual(['', '', '']);
      for (let t = 1; t < BURN_TICKS; t++) memoryStep(target);
      expect(states(target)).toEqual(['burnt', 'burnt', 'empty']);
      memoryStep(target);
      expect(states(target)).toEqual(['empty', 'empty', 'empty']);
      expect(filled(target)).toEqual([]);
      // It counts down no further, and what he meets next is noted afresh.
      memoryStep(target);
      meet(ENTRY.punch);
      expect(memoryRow(target)![0]).toEqual({ state: 'seen', label: 'PUNCH' });
    });

    it('lights as many shards white, reading ALL, as the full recall counts, from his face, the far end going out first', () => {
      const { target, meet } = meeting(ENTRY.punch);
      const full = { state: 'full', label: 'ALL' };
      const out = { state: 'empty', label: '' };
      memoryRecall(target, 3);
      expect(memoryRow(target)).toEqual([full, full, full]);
      // What he holds does not show through it.
      meet();
      expect(memoryRow(target)).toEqual([full, full, full]);
      memoryRecall(target, 2);
      expect(memoryRow(target)).toEqual([full, full, out]);
      memoryRecall(target, 1);
      expect(memoryRow(target)).toEqual([full, out, out]);
      // None lit is no recall: the memory shows again.
      memoryRecall(target, 0);
      expect(memoryRow(target)).toEqual([
        { state: 'seen', label: 'PUNCH' },
        out,
        out,
      ]);
      // Nor does a count that went below 0 (the ticket that counts it down may
      // overshoot): it never hides what he holds.
      memoryRecall(target, 1);
      memoryRecall(target, -1);
      expect(target.memory!.recall).toBe(0);
      expect(memoryRow(target)).toEqual([
        { state: 'seen', label: 'PUNCH' },
        out,
        out,
      ]);
    });

    it('starts empty with each round, and the match counts a burn down', () => {
      const match = new Match('practice', false, 3, [OWNER, 'ryuko']);
      const [f] = match.fighters;
      memoryBurn(f);
      memoryRecall(f, 3);
      (match as unknown as { nextRound(): void }).nextRound();
      expect(states(match.fighters[0])).toEqual(['empty', 'empty', 'empty']);
      // The match counts a burn down with its own steps.
      const burning = new Match('practice', false, 3, [OWNER, 'ryuko']);
      burning.step();
      memoryBurn(burning.fighters[0]);
      for (let t = 0; t < BURN_TICKS; t++) burning.step();
      expect(burning.fighters[0].memory).toMatchObject({ slots: [], burnt: 0 });
    });
  });

  describe('answering a learned move', () => {
    const learned = (gap = 200, over: Partial<Meeting> = {}) => {
      const m = meeting(ENTRY.punch, gap, over);
      m.meet();
      m.meet();
      m.sounds.length = 0;
      return m;
    };
    const FREE = [
      'idle',
      'walk',
      'backwalk',
      'turn',
      'crouchTurn',
      'crouch',
      'crouchEnter',
      'stand',
      'guard',
      'crouchGuard',
    ] as const;
    const NOT_FREE = [
      'script',
      'takeoff',
      'jump',
      'land',
      'airGuard',
      'block',
      'hit',
      'airHit',
      'launchUp',
      'knockdown',
      'getUp',
      'shock',
    ] as const;

    it('catches it while he is free, from either side: no damage taken, the attacker held, the riposte entered', () => {
      for (const behind of [false, true]) {
        const m = learned(behind ? -200 : 200);
        for (const action of FREE) {
          m.target.action = action;
          m.target.pending = null;
          m.attacker.hitStop = 0;
          m.sounds.length = 0;
          expect(m.meet(), action).toBe(true);
          expect(m.attacker.hitStop).toBe(CATCH_FREEZE);
          expect(m.target.pending).toEqual({ key: RIPOSTE });
          // He turns to the attacker, and the riposte is no move of his list.
          expect(m.target.facing).toBe(behind ? 1 : -1);
          expect(m.target.entry).toBe(0);
          expect(m.target.memory!.riposteTarget).toBe(m.attacker);
          expect(m.sounds).toEqual([{ owner: 1, index: MEMORY.clang }]);
        }
        expect(
          m.spawned.every((s) => s.action === SPARK && s.owner === 1),
        ).toBe(true);
        expect(m.cut).not.toHaveBeenCalled();
      }
      expect(CATCH_FREEZE).toBe(30);
    });

    it('lets it land as usual while he attacks, jumps, reels, is down or gets up', () => {
      const m = learned();
      for (const action of NOT_FREE) {
        m.target.action = action;
        if (action === 'jump' || action === 'airGuard') m.target.y = -100;
        m.sounds.length = 0;
        expect(m.meet(), action).toBe(false);
        expect(m.attacker.hitStop).toBe(0);
        expect(m.target.pending).toBeNull();
        expect(m.sounds).toEqual([]);
        m.target.y = 0;
      }
      expect(m.spawned).toEqual([]);
    });

    it('is free in neutral only on the floor, and not while a reaction waits to enter', () => {
      const m = learned();
      expect(memoryFree(m.target)).toBe(true);
      m.target.y = -1;
      expect(memoryFree(m.target)).toBe(false);
      // A few px below it, where some holds and rushes leave him at rest, he is
      // on his feet all the same.
      m.target.y = 3;
      expect(memoryFree(m.target)).toBe(true);
      m.target.y = 0;
      // A reaction an earlier contact of this tick queued: he is reeling.
      m.target.pending = { key: 5 };
      expect(m.meet()).toBe(false);
      expect(m.target.pending).toEqual({ key: 5 });
    });

    it('measures the riposte’s reach along the floor between their places, whatever the attacker’s height', () => {
      // The riposte's box ends 150 source px (225 canvas px) ahead of him.
      const near = learned(225);
      expect(near.meet()).toBe(true);
      expect(near.attacker.hitStop).toBe(CATCH_FREEZE);
      expect(near.target.pending).toEqual({ key: RIPOSTE });
      // Nor does his height matter: a strike from up in the air is caught the
      // same (the body the riposte meets is the next test's).
      const high = learned(100);
      high.attacker.y = -300;
      expect(high.meet()).toBe(true);
      expect(high.target.pending).toEqual({ key: RIPOSTE });
    });

    it('gives the caught attacker a body in front of the lance: his own height as far as its box reaches, brought down until his stance’s lowest edge is a pixel inside the box’s top above it', () => {
      const m = learned(100);
      const { attacker, target } = m;
      expect(m.meet()).toBe(true);
      target.action = 'script';
      target.branch = RIPOSTE;
      const idle = hurtboxes('idle', 0, 'ryuko');
      // RYUKO's stance ends 10 source px below the floor.
      const bottom = Math.max(...idle.map((b) => b.y + b.h));
      expect(bottom).toBe(10);
      // The bodies' places on the canvas (target.y + y * 1.5), as the hit test
      // reads them.
      const places = (y: number) => {
        attacker.y = y;
        return caughtBodies(target, target, attacker)!.map((b) =>
          Math.round(attacker.y + b.y * 1.5),
        );
      };
      // His own place while the stance's lowest edge is below the riposte's
      // box's top (-125 - 125 source px) by a pixel or more: up to 259 source
      // px up, which is 388.5 canvas px.
      for (const y of [0, -150, -300, -375, -388])
        expect(places(y), `${y}`).toEqual(
          idle.map((b) => Math.round(y + b.y * 1.5)),
        );
      // Above it, that edge a pixel inside the top (-249 source px), whatever
      // his height.
      for (const y of [-389, -600, -2000])
        expect(places(y), `${y}`).toEqual(
          idle.map((b) => Math.round((-249 - bottom + b.y) * 1.5)),
        );
      // Only his own riposte meets him so, and only the one he holds.
      expect(caughtBodies(target, attacker, attacker)).toBeUndefined();
      expect(caughtBodies(target, target, target)).toBeUndefined();
    });

    // No fighter's idle stance ends at or above the floor (they end 9 to 14
    // source px below it), so the case is made: a stance 200 source px tall
    // (h is a half height) whose lowest edge is 50 above it. Brought down to put its feet at the
    // box's top, it would be 50 above the box's top, and miss.
    it('meets an attacker caught high whose stance ends above the floor: the box reaches the lowest edge, and one in range keeps his height', () => {
      const m = learned(100);
      const { attacker, target } = m;
      expect(m.meet()).toBe(true);
      target.action = 'script';
      target.branch = RIPOSTE;
      const box = scriptsOf(OWNER)[RIPOSTE].events.find(
        (e) => e.op === 'box' && e.w,
      ) as ScriptBox;
      const floating = [{ x: 0, y: -150, w: 40, h: 100, kind: 3, taken: 100 }];
      const spy = vi.spyOn(animations, 'hurtboxes').mockReturnValue(floating);
      try {
        const reaches = (y: number) => {
          attacker.y = y;
          const bodies = caughtBodies(target, target, attacker)!;
          return {
            met: struck(target, target.facing, box, attacker, bodies),
            at: bodies.map((b) => attacker.y + b.y * 1.5),
          };
        };
        // The stance ends at -50 source px; the box's top is at -250.
        for (const y of [0, -150, -298, -300, -375, -1000, -5000])
          expect(reaches(y).met, `${y}`).toBeDefined();
        // His own place while he is in range (up to 298.5 canvas px up).
        for (const y of [0, -150, -298])
          expect(reaches(y).at, `${y}`).toEqual([y - 225]);
        // Above, his lowest edge is a pixel inside the box's top.
        for (const y of [-300, -1000, -5000])
          expect(reaches(y).at[0] + 100 * 1.5, `${y}`).toBeCloseTo(-249 * 1.5);
      } finally {
        spy.mockRestore();
      }
    });

    it('turns a strike aside, with no riposte, when it comes from beyond the riposte’s reach: the swipe, nothing held', () => {
      const far = learned(226);
      expect(far.meet()).toBe(true);
      expect(far.attacker.hitStop).toBe(0);
      expect(far.target.pending).toEqual({ key: SWIPE });
      expect(far.target.memory!.riposteTarget).toBeUndefined();
      expect(far.target.facing).toBe(-1);
      expect(far.target.entry).toBe(0);
      // No spark: the slash.
      expect(far.spawned).toEqual([{ action: SLASH, owner: 1 }]);
      expect(far.sounds).toEqual([{ owner: 1, index: MEMORY.clang }]);
      expect(far.cut).not.toHaveBeenCalled();
      // The strike is over: it enters nothing on a hit.
      expect(far.attacker.onHit).toBe(0);
      expect(far.attacker.onGuard).toBe(0);
    });

    it('cuts a shot, a beam or a helper in two: it is gone, with no riposte whatever the distance, and he swipes toward its owner', () => {
      for (const gap of [100, 900]) {
        const m = learned(gap);
        const shot: Effect = newEffect({
          owner: 0,
          who: 'ryuko',
          clip: 1,
          entry: ENTRY.punch,
        });
        expect(m.meet(ENTRY.punch, { source: shot })).toBe(true);
        expect(m.cut).toHaveBeenCalledWith(shot);
        expect(m.attacker.hitStop).toBe(0);
        expect(m.target.pending).toEqual({ key: SWIPE });
        expect(m.target.facing).toBe(-1);
        expect(m.spawned).toEqual([{ action: SLASH, owner: 1 }]);
      }
    });

    it('is free in his swipe, so a volley is cut shot by shot, and a catch in it replaces it', () => {
      const m = learned(100);
      const shot = () =>
        newEffect({ owner: 0, who: 'ryuko', clip: 1, entry: ENTRY.punch });
      expect(m.meet(ENTRY.punch, { source: shot() })).toBe(true);
      // The swipe is waiting to enter, and then it plays.
      expect(m.meet(ENTRY.punch, { source: shot() })).toBe(true);
      m.target.pending = null;
      Object.assign(m.target, { action: 'script', branch: SWIPE });
      expect(memoryFree(m.target)).toBe(true);
      expect(m.meet(ENTRY.punch, { source: shot() })).toBe(true);
      expect(m.cut).toHaveBeenCalledTimes(3);
      // A strike in reach is caught from it.
      expect(m.meet()).toBe(true);
      expect(m.target.pending).toEqual({ key: RIPOSTE });
      // Any other script is not free.
      m.target.branch = 178;
      expect(memoryFree(m.target)).toBe(false);
    });

    // The swipe is the flick that follows the slash, played from a plain stand:
    // a volley is cut shot by shot with a slash each, and the swipe never
    // restarts under the next shot, so it cannot keep him from acting; nor does
    // it stand a crouching fighter up or lower a guard.
    it('plays the swipe only from a plain stand, and cuts with the slash alone anywhere else', () => {
      const shot = () =>
        newEffect({ owner: 0, who: 'ryuko', clip: 1, entry: ENTRY.punch });
      const stands = ['idle', 'walk', 'backwalk', 'turn'];
      for (const action of FREE) {
        const m = learned(100);
        m.target.action = action;
        expect(m.meet(ENTRY.punch, { source: shot() }), action).toBe(true);
        expect(m.target.pending, action).toEqual(
          stands.includes(action) ? { key: SWIPE } : null,
        );
        expect(m.spawned, action).toEqual([{ action: SLASH, owner: 1 }]);
        expect(m.cut).toHaveBeenCalledTimes(1);
        // The cut has its own sound, which a strike turned aside lacks.
        expect(m.sounds, action).toEqual([{ owner: 1, index: MEMORY.cut }]);
        // Turned aside is the same, with the clang.
        const far = learned(300);
        far.target.action = action;
        expect(far.meet(), action).toBe(true);
        expect(far.target.pending, action).toEqual(
          stands.includes(action) ? { key: SWIPE } : null,
        );
        expect(far.spawned, action).toEqual([{ action: SLASH, owner: 1 }]);
        expect(far.sounds, action).toEqual([{ owner: 1, index: MEMORY.clang }]);
      }
    });

    it('does not restart the swipe under the next shot of a volley: another slash, nothing more', () => {
      const m = learned(100);
      Object.assign(m.target, { action: 'script', branch: SWIPE, age: 9 });
      m.target.entry = 0;
      for (let n = 1; n <= 4; n++) {
        const shot = newEffect({
          owner: 0,
          who: 'ryuko',
          clip: 1,
          entry: ENTRY.punch,
        });
        expect(m.meet(ENTRY.punch, { source: shot })).toBe(true);
        expect(m.target.pending).toBeNull();
        expect(m.target.age).toBe(9);
        expect(m.spawned).toHaveLength(n);
        expect(m.cut).toHaveBeenCalledTimes(n);
      }
    });

    describe('behind a walking guard', () => {
      const GUARD = {
        key: 'ex',
        raise: 99050,
        stance: 99051,
        walk: 99052,
        drop: 99053,
      };
      const guarded = (gap = 100) => {
        (CHARACTERS[OWNER] as { guardWalk?: GuardWalk }).guardWalk = GUARD;
        const m = learned(gap);
        Object.assign(m.target, {
          action: 'script',
          branch: GUARD.stance,
          entry: 16,
        });
        expect(guardWalkUp(m.target)).toBe(true);
        return m;
      };
      afterEach(() => {
        delete (CHARACTERS[OWNER] as { guardWalk?: GuardWalk }).guardWalk;
      });

      it('cuts a shot or turns a strike aside with the slash alone: he stays behind the guard, as he faces', () => {
        const shot = () =>
          newEffect({ owner: 0, who: 'ryuko', clip: 1, entry: ENTRY.punch });
        for (const gap of [100, 300, -100]) {
          const m = guarded(gap);
          const hit =
            gap === 300 ? m.meet() : m.meet(ENTRY.punch, { source: shot() });
          expect(hit, `${gap}`).toBe(true);
          // No answer to enter, no turn, and his entry is the guard's still.
          expect(m.target.pending, `${gap}`).toBeNull();
          expect(m.target.facing, `${gap}`).toBe(-1);
          expect(m.target.entry, `${gap}`).toBe(16);
          expect(m.target.branch, `${gap}`).toBe(GUARD.stance);
          expect(m.spawned, `${gap}`).toEqual([{ action: SLASH, owner: 1 }]);
          expect(m.sounds, `${gap}`).toEqual([
            { owner: 1, index: gap === 300 ? MEMORY.clang : MEMORY.cut },
          ]);
          expect(m.target.memory!.walled).toBeFalsy();
        }
      });

      it('leaves it for the riposte when it catches, and takes it up again, without a new press, when the riposte is over and the key is still held', () => {
        const m = guarded();
        expect(m.meet()).toBe(true);
        expect(m.target.pending).toEqual({ key: RIPOSTE });
        expect(m.target.entry).toBe(0);
        expect(m.target.memory!.walled).toBe(true);
        const f = m.target;
        const E = { ex: true };
        // While the riposte is queued or plays, nothing yet.
        memoryWall(f, E);
        expect(f.pending).toEqual({ key: RIPOSTE });
        f.pending = null;
        Object.assign(f, { action: 'script', branch: RIPOSTE });
        memoryWall(f, E);
        expect(f.pending).toBeNull();
        expect(f.memory!.walled).toBe(true);
        // Over, on his feet, E held: the guard is raised, once, with him
        // acting as a pressed key's raise has him.
        f.action = 'idle';
        f.reaction = 0;
        memoryWall(f, E);
        expect(f.pending).toEqual({ key: GUARD.raise });
        expect(f.reaction & 0xc).toBe(4);
        expect(f.memory!.walled).toBe(false);
        f.pending = null;
        memoryWall(f, E);
        expect(f.pending).toBeNull();
      });

      // The match reads the keys as the riposte ends: forward held, he is
      // already walking (or backing, or turning) by the next memoryWall.
      it.each(['walk', 'backwalk', 'turn'])(
        'takes it up again from %s too, and not from a crouch',
        (action) => {
          const m = guarded();
          m.meet();
          const f = m.target;
          f.pending = null;
          f.action = action as Fighter['action'];
          memoryWall(f, { ex: true, right: true });
          expect(f.pending).toEqual({ key: GUARD.raise });
          const crouch = guarded();
          crouch.meet();
          crouch.target.pending = null;
          crouch.target.action = 'crouch';
          memoryWall(crouch.target, { ex: true });
          expect(crouch.target.pending).toBeNull();
        },
      );

      it.each([
        ['let go', 'idle', {}],
        ['struck in the riposte', 'hit', { ex: true }],
        ['knocked down', 'knockdown', { ex: true }],
      ])('does not take it up again when E is %s', (_, action, input) => {
        const m = guarded();
        m.meet();
        const f = m.target;
        f.pending = null;
        Object.assign(f, { action: 'script', branch: RIPOSTE });
        f.action = action as Fighter['action'];
        memoryWall(f, input);
        expect(f.pending).toBeNull();
        expect(f.memory!.walled).toBe(false);
      });

      it('has no guard to take up again when he was not behind one, or his fighter has none', () => {
        const m = learned();
        expect(m.meet()).toBe(true);
        expect(m.target.memory!.walled).toBe(false);
        m.target.pending = null;
        m.target.action = 'idle';
        memoryWall(m.target, { ex: true });
        expect(m.target.pending).toBeNull();
        // Behind a guard that was taken from him, with the key held, but none in his spec.
        m.target.memory!.walled = true;
        memoryWall(m.target, { ex: true });
        expect(m.target.pending).toBeNull();
      });
    });

    it('notes a shot as the move that threw it, and lets an unlearned one land', () => {
      const m = meeting(ENTRY.axe);
      const shot = newEffect({
        owner: 0,
        who: 'ryuko',
        clip: 1,
        entry: ENTRY.axe,
      });
      m.meet(ENTRY.axe, { source: shot });
      m.meet(ENTRY.axe, { source: shot });
      expect(filled(m.target)).toEqual([
        { state: 'learned', label: moveLabel('ryuko', ENTRY.axe)! },
      ]);
      // An object with no entry (a hit spark, a stage's) is no move at all.
      const none = meeting(ENTRY.punch);
      none.meet(0, { source: newEffect({ owner: 0, who: 'ryuko', clip: 1 }) });
      expect(none.target.memory).toBeNull();
    });

    it('answers a guarded learned move too: the guard changes nothing', () => {
      const m = learned();
      expect(m.meet(ENTRY.punch, { blocked: true })).toBe(true);
      expect(m.target.pending).toEqual({ key: RIPOSTE });
    });

    it('does not answer a damage-free box or a grab, and never learned a throw', () => {
      const m = learned();
      expect(m.meet(ENTRY.punch, { damaging: false })).toBe(false);
      expect(m.meet(ENTRY.punch, { grab: true })).toBe(false);
      expect(m.meet(ENTRY.throw)).toBe(false);
    });
  });

  describe('the tell', () => {
    it('is the spec’s swap while he is not free, and none while he is, or for a fighter without one', () => {
      const f = fighter(0, 1, OWNER);
      expect(memorySwap(f)).toBeUndefined();
      f.action = 'script';
      expect(memorySwap(f)).toBe('dark');
      f.action = 'knockdown';
      expect(memorySwap(f)).toBe('dark');
      expect(memorySwap(fighter(0, 1, 'ryuko'))).toBeUndefined();
      const bare = { ...MEMORY, tell: undefined };
      (CHARACTERS[OWNER] as { memory?: MoveMemory }).memory = bare;
      f.action = 'script';
      expect(memorySwap(f)).toBeUndefined();
      (CHARACTERS[OWNER] as { memory?: MoveMemory }).memory = MEMORY;
    });
  });
});

// The same, through a match: KIKI on the left, RYUKO 150 px away, both past the
// intro. Each blow is one of RYUKO's own moves, pressed as a player presses it.
function duel(gap = 130) {
  const match = new Match('practice', false, 3, [OWNER, 'ryuko']);
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const [f, other] = match.fighters;
  other.x = f.x + gap;
  const step = (mine: Input = {}, theirs: Input = {}) =>
    match.step(mine, theirs);
  // Lets both settle in neutral, then RYUKO presses `input` once and `ticks`
  // pass; what each lost and the sounds it played.
  const blow = (input: Input, ticks = 200, mine: Input = {}) => {
    for (let t = 0; t < 200; t++) {
      if (
        playing(f) === 'idle' &&
        playing(other) === 'idle' &&
        !f.pending &&
        !(f.reaction & 8) &&
        !(other.reaction & 8)
      )
        break;
      step({}, {});
    }
    other.x = f.x + gap;
    const [hp, otherHp] = [f.hp, other.hp];
    const sounds: number[] = [];
    for (let t = 0; t < ticks; t++) {
      step(mine, t === 0 ? input : {});
      for (const s of match.sounds) if (s.owner === 0) sounds.push(s.index);
    }
    return { lost: hp - f.hp, dealt: otherHp - other.hp, sounds };
  };
  return { match, f, other, step, blow };
}

describe('the move memory in a match (HPA-1009)', () => {
  it('records the entry each fighter enters, keeps it through a chain, and drops it when he is free again', () => {
    const { f, other, step } = duel();
    expect(other.entry).toBe(0);
    step({}, { punch: true });
    expect(other.entry).toBe(ENTRY.punch);
    // The chain's later steps keep the first's entry.
    const seen = new Set<number>();
    for (let t = 0; t < 300; t++) {
      step({ guard: true }, t === 6 || t === 20 ? { punch: true } : {});
      if (other.action === 'script') seen.add(other.entry);
    }
    expect([...seen]).toEqual([ENTRY.punch]);
    expect(other.entry).toBe(0);
    expect(f.entry).toBe(0);
    // A skill is its own entry: the drill.
    step({}, { drill: true });
    expect(other.entry).toBe(ENTRY.drill);
    // A jumping punch is the same entry as a standing one, a kick another.
    const air = duel();
    air.step({}, { jump: true });
    for (let t = 0; t < 60 && air.other.y === 0; t++) air.step({}, {});
    air.step({}, { punch: true });
    expect(air.other.y).toBeLessThan(0);
    expect(air.other.entry).toBe(ENTRY.punch);
    const crouch = duel();
    crouch.step({}, { crouch: true });
    crouch.step({}, { crouch: true, kick: true });
    expect(crouch.other.entry).toBe(ENTRY.kick);
  });

  it('gives an object the entry its owner was in when it was made', () => {
    const { other, step, match } = duel(400);
    step({}, { axe: true });
    for (let t = 0; t < 40; t++) step({}, {});
    const shots = match.effects.filter((e) => e.owner === 1 && e.entry);
    expect(shots.length).toBeGreaterThan(0);
    expect(shots.every((e) => e.entry === ENTRY.axe)).toBe(true);
    // He is free again by now; the shot keeps the entry.
    expect(other.entry === 0 || other.entry === ENTRY.axe).toBe(true);
  });

  it('notes a clean opener, learns on the second with the chime, and catches the third: no damage, a riposte', () => {
    const { match, f, other, blow } = duel();
    expect(blow({ punch: true }).lost).toBeGreaterThan(0);
    expect(filled(f)).toEqual([{ state: 'seen', label: 'PUNCH' }]);
    const second = blow({ punch: true });
    expect(second.lost).toBeGreaterThan(0);
    expect(second.sounds).toContain(MEMORY.chime);
    expect(filled(f)).toEqual([{ state: 'learned', label: 'PUNCH' }]);
    const hp = other.hp;
    const third = blow({ punch: true }, 14);
    // Caught as the blow lands: no damage, the clang, the attacker held.
    expect(third.lost).toBe(0);
    expect(third.sounds[0]).toBe(MEMORY.clang);
    expect(other.hitStop).toBeGreaterThan(0);
    expect(f.action).toBe('script');
    expect(f.branch).toBe(RIPOSTE);
    // It hits him wherever it finds him, for its damage and a knockdown.
    const seen = new Set<string>();
    for (let t = 0; t < 160; t++) {
      match.step({}, {});
      seen.add(`${other.action}`);
    }
    expect(hp - other.hp).toBeGreaterThanOrEqual(35);
    expect(seen).toContain('getUp');
  });

  it('notes only the opener of a combo, and nothing he guards', () => {
    const duelled = duel();
    // A chain: three punches, the later ones landing while he reels.
    const { f, other, step } = duelled;
    for (let t = 0; t < 80; t++)
      step({}, t === 0 || t === 14 || t === 50 ? { punch: true } : {});
    expect(other.hits).toBeGreaterThan(1);
    expect(counts(f)).toEqual([1]);
    // Guarding: held back, RYUKO's punch is blocked and not noted.
    const guarded = duel();
    guarded.blow({ punch: true }, 100, { guard: true });
    expect(guarded.f.memory).toBeNull();
  });

  it('never notes a throw', () => {
    const { f, other, blow } = duel(60);
    for (let n = 0; n < 3; n++) blow({ throw: true }, 160);
    expect(other.hits).toBeGreaterThan(0);
    expect(f.memory).toBeNull();
  });

  it('lets a learned move land while he attacks', () => {
    const { match, f, other, blow } = duel();
    blow({ punch: true });
    blow({ punch: true });
    const hp = f.hp;
    // His skill (entry 3) is under way when the punch arrives.
    for (let t = 0; t < 12; t++) {
      match.step(t === 0 ? { command: 3 } : {}, t === 2 ? { punch: true } : {});
      if (t < 8) expect(f.action).toBe('script');
    }
    expect(f.hp).toBeLessThan(hp);
    expect(f.branch).not.toBe(RIPOSTE);
    expect(other.hitStop).toBeGreaterThanOrEqual(0);
  });

  it('cuts a learned shot: it is gone, nothing happens to him', () => {
    const { match, f, other, blow } = duel(300);
    blow({ axe: true }, 150);
    blow({ axe: true }, 150);
    expect(filled(f)).toEqual([
      { state: 'learned', label: moveLabel('ryuko', ENTRY.axe)! },
    ]);
    const hp = f.hp;
    const third = blow({ axe: true }, 150);
    expect(f.hp).toBe(hp);
    expect(third.sounds).toContain(MEMORY.cut);
    expect(third.sounds).not.toContain(MEMORY.clang);
    // No riposte, no hold on the thrower, and the axe is not still flying.
    expect(f.branch).not.toBe(RIPOSTE);
    expect(other.hitStop).toBe(0);
    expect(
      match.effects.some((e) => e.owner === 1 && e.entry === ENTRY.axe),
    ).toBe(false);
  });
});
