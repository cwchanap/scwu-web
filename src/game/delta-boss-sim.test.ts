import { describe, expect, it } from 'vitest';
import { bossBrAnotherStages, brAnotherStages } from './br-another';
import { brChaosBattle } from './br-chaos';
import { desperationOf, phaseOf } from './characters';
import { CPU_TABLES } from './cpu';
import { Match } from './match';
import { lifeMark } from './matchActors';
import { selected } from './matchSeats';
import type { Fighter, Input } from './matchTypes';
import { ROSTER } from './select';
import { scenarioOf } from './story';
import type { Battle } from './story';
import { knockOut } from './testing';

// Authored (owner, 25 Dec 2026): DELTA in a crowd, with no Phaser. His rules
// (a move memory, a phase with its own CPU table, ECHO, a walking guard and
// armour) were made against one opponent; these play them among many, as the
// 1P and as the CPU's, through to a result.

// The most ticks a run may take, a safety cap well above the longest run.
const LIMIT = 30_000;
// A present enemy is knocked out this often once the fight has begun, so the
// battle is won.
const BEAT = 150;
// Longer than a super's pause and the phase's five-second net: a fighter who
// shows the same picture, or stays held or safe, for this long is stuck.
const STUCK = 1500;
// How long a cracked DELTA is left to fight before the run may fell him.
const CRACKED = 400;
// His command entries: VOLTEKKA, FLASHBACK, FULL RECALL, BLASTER VOLTEKKA,
// ECHO, LUNGE, PASS, CRASH INTRUDE, LANCE WALL, VAULT and PRY.
const COMMANDS = [1, 2, 3, 4, 5, 6, 9, 15, 16, 17, 18];
const [ECHO, LUNGE] = [5, 6];
const DELTA = ROSTER.indexOf('delta');
const CALM = CPU_TABLES.delta;
const BLASTER = phaseOf('delta')!.cpu!;
const CRACK = phaseOf('delta')!.at;

// His story's first brawl: six enemies and SHUWA as the 1P's ally.
const brawl = () => scenarioOf('delta')[5] as Battle;

// A small deterministic stream, so a run repeats.
const stream = (seed: number) => {
  let x = seed || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 2 ** 32;
  };
};

// The tick's input for the 1P: toward or away from the nearest fighter, jumps,
// crouches and buttons in short runs, and a DELTA's commands.
const player = (match: Match, seed: number) => {
  const roll = stream(seed);
  let held: Input = {};
  return (t: number): Input => {
    const f = match.fighters[0];
    // Now and then a DELTA lunges and leaves the lunge's afterimage behind.
    if (f.who === 'delta' && t % 240 < 72)
      return t % 240 === 0
        ? { command: LUNGE }
        : t % 240 === 48
          ? { command: ECHO }
          : {};
    if (t % 12) return held;
    const near = match.fighters
      .filter((o, i) => i && o.present && !o.downed)
      .sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
    const left = !!near && near.x < f.x;
    const toward = left ? { left: true } : { right: true };
    const away = left ? { right: true } : { left: true };
    const pick = roll();
    if (f.who === 'delta' && pick < 0.3) {
      held = {};
      return { command: COMMANDS[Math.floor(roll() * COMMANDS.length)] };
    }
    held =
      pick < 0.6
        ? { ...toward, punch: roll() < 0.5, kick: roll() < 0.5 }
        : pick < 0.65
          ? away
          : pick < 0.72
            ? { jump: true, ...toward }
            : pick < 0.8
              ? { crouch: true, punch: roll() < 0.5, kick: roll() < 0.5 }
              : { punch: roll() < 0.6, kick: roll() < 0.6 };
    return held;
  };
};

// Left a point above the crack's mark, so the next hit that lands cracks him.
const brink = (f: Fighter) => {
  if (!f.phase && f.hp > 0) f.hp = Math.min(f.hp, lifeMark(f, CRACK) + 1);
};

// Whether a DELTA has cracked and fought on for CRACKED ticks.
const fought = (f: Fighter) => !!f.phase?.on && f.phase.age > CRACKED;

// Every BEAT ticks one of the 1P's enemies is knocked out: a DELTA only once
// he has `fought`, and none at all while a DELTA 1P has not, so that the run
// does not end before he cracks.
const fell = (match: Match) => {
  const one = match.fighters[0];
  if (one.who === 'delta' && !fought(one)) return;
  const ticks = match.roundTicks - match.fightTick;
  if (ticks <= 0 || ticks % BEAT) return;
  const enemy = match.enemiesOfOne.find(
    (f) => f.present && !f.downed && (f.who !== 'delta' || fought(f)),
  );
  if (!enemy) return;
  knockOut(match, enemy, match.fighters[0]);
};

// Steps `match` until its result is in, the 1P kept alive (a DELTA only above
// his mark, with his gauge filled now and then), `watch` each tick: finite
// positions, nobody stuck, no riposte turned to a fighter whose seat was
// cleared, and the player's win.
const run = (match: Match, seed: number, watch: (t: number) => void) => {
  const one = match.fighters[0];
  const input = player(match, seed);
  const floor = one.who === 'delta' ? lifeMark(one, CRACK) + 1 : one.maxHp - 1;
  const seen = new Map<
    Fighter,
    { picture: string; still: number; safe: number; held: number }
  >();
  for (let t = 0; t < LIMIT && !match.resultReady; t++) {
    match.step(input(t));
    one.hp = Math.max(one.hp, floor);
    if (t % 300 === 0) one.stock = one.maxStock;
    fell(match);
    watch(t);
    for (const e of match.effects)
      if (!Number.isFinite(e.x) || !Number.isFinite(e.y))
        throw new Error(`an object at tick ${t}: ${e.x}, ${e.y}`);
    for (const f of match.fighters) {
      if (!f.present) continue;
      // Only a DELTA has a move memory, so only his can name a cleared seat.
      if (f.memory?.riposteTarget?.present === false)
        throw new Error(`a riposte turned to a cleared seat at tick ${t}`);
      if (![f.x, f.y, f.hp].every(Number.isFinite))
        throw new Error(`${f.who} at tick ${t}: ${f.x}, ${f.y}, ${f.hp}`);
      if (f.downed) continue;
      const picture = `${f.action} ${f.branch} ${f.age} ${f.x} ${f.y}`;
      const was = seen.get(f) ?? { picture, still: 0, safe: 0, held: 0 };
      const now = {
        picture,
        still: was.picture === picture ? was.still + 1 : 0,
        safe: f.phase?.safe ? was.safe + 1 : 0,
        held: f.held ? was.held + 1 : 0,
      };
      seen.set(f, now);
      if (Math.max(now.still, now.safe, now.held) > STUCK)
        throw new Error(`${f.who} is stuck at tick ${t}: ${picture}`);
    }
  }
  expect(match.matchWinner).toBe('player');
};

// The CPU seats a DELTA sits in.
const deltas = (match: Match) =>
  match.fighters.flatMap((f, seat) =>
    seat && f.who === 'delta' ? [{ f, seat }] : [],
  );

describe('DELTA in a crowd', () => {
  it('spends stocks before and after the crack as the opening B.R. boss', () => {
    // ALEX's regular finale puts DELTA up against the player and two allies.
    // Leave 1P idle and let both sides earn meter and take damage normally.
    const match = Match.story(
      'alex',
      brAnotherStages('alex').stage3,
      2,
      undefined,
      undefined,
      true,
    );
    const delta = match.fighters[1];
    expect(delta.who).toBe('delta');
    const casts = new Map<number, number>();
    for (let t = 0; t < 6000 && !match.winner && !delta.downed; t++) {
      const stock = delta.stock;
      match.step({});
      if (delta.stock < stock)
        casts.set(Number(delta.branch), stock - delta.stock);
    }
    expect(casts.get(17130)).toBe(3); // FULL RECALL
    expect(casts.get(17160)).toBe(3); // BLASTER VOLTEKKA
  });

  it('as the 1P in his story brawl, cracks, learns and leaves afterimages', () => {
    const match = Match.story('delta', brawl(), 3);
    const [one] = match.fighters;
    let on = 0;
    let echoed = 0;
    let learned = 0;
    // GON lands a clean opener and DELTA has room to replay ECHO.
    run(match, 2, (t) => {
      if (t >= 600) brink(one);
      if (one.phase?.on) on++;
      if (match.effects.some((e) => e.echo)) echoed++;
      learned = Math.max(learned, one.memory?.slots.length ?? 0);
    });
    expect(on).toBeGreaterThan(CRACKED);
    expect(echoed).toBeGreaterThan(0);
    expect(learned).toBeGreaterThan(0);
  }, 120_000);

  it('keeps the two throws separate when SHUWA catches OGI as GON throws DELTA', () => {
    const match = Match.story('delta', brawl(), 3);
    const [one, gon, ogi] = match.fighters;
    const shuwa = match.fighters.find((f) => f.who === 'shuwa')!;
    let heldLife = 0;
    let slammed = false;
    run(match, 5, (t) => {
      if (t >= 600) brink(one);
      if (one.held?.holder === gon && ogi.held?.holder === shuwa)
        heldLife = ogi.hp;
      if (heldLife && !slammed && ogi.action === 'slamBounce') {
        expect(ogi.held).toBeNull();
        expect(heldLife - ogi.hp).toBe(40);
        // GON's throw cannot teach DELTA a move.
        expect(one.memory?.slots ?? []).toHaveLength(0);
        slammed = true;
      }
    });
    expect(slammed).toBe(true);
  }, 120_000);

  it('as two CPU enemies, keeps each one’s memory, phase and CPU table his own', () => {
    const battle = structuredClone(brawl());
    battle.slots[0]!.player = battle.slots[1]!.player = DELTA;
    // This draw gives both DELTAs a chance to learn before the scripted KOs.
    const match = Match.story('ryuko', battle, 7);
    const [a, b] = deltas(match);
    let apart = 0;
    let learned = [0, 0];
    run(match, 7, (t) => {
      const ticks = match.roundTicks - match.fightTick;
      // One cracks early, the other long after.
      if (ticks > 200) brink(a.f);
      if (ticks > 800) brink(b.f);
      // A decided round ends the phase and leaves the table to the next one.
      if (match.over) return;
      for (const { f, seat } of [a, b])
        expect(match.cpus[seat]!.entries, `seat ${seat} at ${t}`).toBe(
          f.phase?.on ? BLASTER : CALM,
        );
      if (a.f.phase?.on && !b.f.phase?.on) apart++;
      // A burn empties a memory, so the most each one held is kept.
      learned = [a, b].map(({ f }, i) =>
        Math.max(learned[i]!, f.memory?.slots.length ?? 0),
      );
    });
    expect(apart).toBeGreaterThan(0);
    for (const { f } of [a, b]) expect(f.phase).toBeTruthy();
    expect(a.f.phase).not.toBe(b.f.phase);
    for (const slots of learned) expect(slots).toBeGreaterThan(0);
    expect(a.f.memory).not.toBe(b.f.memory);
  }, 120_000);

  it.each([
    ['ryuko', () => brAnotherStages('ryuko').stage3],
    ['zenka', () => bossBrAnotherStages('zenka').stage3],
    ['delta', () => bossBrAnotherStages('delta').stage3],
  ] as const)(
    'on %s’s B.R. ANOTHER last stage, cracks among the seven bosses',
    (who, stage3) => {
      const match = Match.story(who, stage3(), 3, undefined, undefined, true);
      const [one] = match.fighters;
      const enemies = deltas(match);
      // DELTA's own route fights him too: his mirror.
      expect(enemies).toHaveLength(1);
      const [{ f: delta, seat }] = enemies;
      let seated = 0;
      let swapped = 0;
      run(match, 9, (t) => {
        if (delta.present && ++seated > 100) brink(delta);
        // Boss SAIBA opens with a 168-damage CYFLASH. From half life
        // it cracks the player instead of knocking him out at 166 HP.
        if (who === 'delta' && t === 600)
          one.hp = Math.min(one.hp, one.maxHp / 2);
        if (match.cpus[seat]!.entries === BLASTER) swapped++;
      });
      expect(swapped).toBeGreaterThan(CRACKED);
      expect(delta.hp).toBe(0);
      if (who === 'delta') expect(one.phase).toBeTruthy();
    },
    120_000,
  );

  it('as a CPU enemy in B.R. CHAOS, cracks and leaves nothing pointing at his cleared seat', () => {
    const match = Match.story(
      'ryuko',
      brChaosBattle('ryuko', 7),
      7,
      undefined,
      selected(10),
      true,
    );
    const [{ f: delta, seat }] = deltas(match);
    let swapped = 0;
    let cleared = false;
    run(match, 11, (t) => {
      // Each lane's next fighter enters as the one before him nears death.
      if (t % 200 === 199)
        for (const f of match.fighters.slice(1))
          if (f.present && !f.downed && f !== delta)
            f.hp = Math.min(f.hp, desperationOf(f.who) - 1);
      if (delta.present) brink(delta);
      if (match.cpus[seat]!.entries === BLASTER) swapped++;
      if (cleared || delta.present || !delta.downed) return;
      cleared = true;
      expect(match.enemy).not.toBe(seat);
      for (const f of match.fighters) {
        if (f === delta) continue;
        expect(f.target, f.who).not.toBe(delta);
        expect(f.struckBy, f.who).not.toBe(delta);
        expect(f.caught, f.who).not.toBe(delta);
        expect(f.held?.holder, f.who).not.toBe(delta);
      }
    });
    expect(swapped).toBeGreaterThan(CRACKED);
    expect(cleared).toBe(true);
    // His afterimages play out like any object in flight; none is left over.
    expect(match.effects.filter((e) => e.owner === seat && e.echo)).toEqual([]);
  }, 120_000);

  // A riposte's catch is staged, since these runs seldom see a learned move land
  // on him: his memory names an enemy in the ring, and once that seat is cleared
  // the next one, so `run` finds any seat cleared with his name still on it.
  it('as the 1P in B.R. CHAOS, cracks, wins and forgets each riposte’s catch whose seat is cleared', () => {
    const match = Match.story(
      'delta',
      brChaosBattle('delta', 7),
      7,
      undefined,
      selected(10),
      true,
    );
    const [one] = match.fighters;
    let on = 0;
    let named = 0;
    run(match, 13, (t) => {
      if (t % 200 === 199)
        for (const f of match.fighters.slice(1))
          if (f.present && !f.downed)
            f.hp = Math.min(f.hp, desperationOf(f.who) - 1);
      if (t >= 600) brink(one);
      if (one.phase?.on) on++;
      const { memory } = one;
      if (!memory || memory.riposteTarget) return;
      memory.riposteTarget = match.enemiesOfOne.find(
        (f) => f.present && !f.downed,
      );
      if (memory.riposteTarget) named++;
    });
    expect(on).toBeGreaterThan(CRACKED);
    expect(named).toBeGreaterThan(5);
  }, 120_000);
});
