import { describe, expect, it } from 'vitest';
import { guardWalkOf } from './characters';
import type { Who } from './characters';
import { firstStrike } from './matchReactions';
import { Match } from './match';
import type { Fighter } from './matchTypes';
import { guardWalkUp } from './rules/guardwalk';
import { ROSTER } from './select';
import { Story, routeLife } from './story';
import type { Route } from './story';
import { RYUKO, enter } from './testing';

// Authored: a move that has caught a fighter keeps the grab to him, but its
// explosions, beams and missiles strike every enemy they reach (rules/grab.ts),
// in each mode that seats two enemies or more: Story and the B.R. routes. A
// round of VS, TEAM VS or practice seats one.

const LIFE = 5000;
const GLOBALS = { 1: 100, 2: 100, 3: 10, 4: 50, 10: 10000 };

// The route's `nth` battle, every enemy a `foe` (Ryuko's punch sets the counter
// off), at the tick two of them stand in it: a seat may wait for the one before
// it to run low. All CPUs are off (a 2P input turns them off).
const brawl = (who: Who, route: Route | null, nth: number, foe: Who) => {
  const story = new Story(who, route, 7);
  const life =
    route === 'br-zero' || route === 'br-another'
      ? routeLife(who, route)
      : 9999;
  let left = nth;
  for (;;) {
    const next = story.next(life);
    if (next.kind !== 'battle' && next.kind !== 'demo')
      throw new Error(`no battle ${nth} on ${route}`);
    if (next.kind !== 'battle' || --left) continue;
    const battle = structuredClone(next.battle);
    for (const slot of battle.slots)
      if (slot) slot.player = ROSTER.indexOf(foe);
    // The globals the character select leaves, under which KUREN ends in its
    // stronger blast.
    const globals = Object.assign(Array<number>(64).fill(0), GLOBALS);
    const match = Match.story(who, battle, 7, undefined, globals, story.br);
    while (match.roundTicks <= match.fightTick) match.step({}, {});
    const foes = () => match.enemiesOfOne.filter((f) => f.present && f.shown);
    for (let t = 0; t < 1500 && foes().length < 2; t++) {
      for (const f of match.fighters.slice(1)) if (f.present) f.hp = 60;
      match.step({}, {});
    }
    const [victim, bystander] = foes() as [Fighter, Fighter];
    return { match, one: match.fighters[0]!, victim, bystander };
  }
};

// The 1P's catch on `victim`, with `bystander` 45 px behind him and everyone
// else out of the way.
const start = (
  who: 'alpha' | 'gon',
  route: Route | null,
  nth: number,
  foe: Who = 'ryuko',
) => {
  const { match, one, victim, bystander } = brawl(who, route, nth, foe);
  const gap = who === 'gon' ? 70 : 60;
  for (const f of match.fighters) {
    if (!f.present) continue;
    match.action(f, 'idle', true);
    Object.assign(f, { x: 40, y: 0, vx: 0, vy: 0, hitStop: 5000 });
  }
  Object.assign(one, { x: 700, facing: 1, stock: 3, hitStop: 0 });
  Object.assign(victim, { x: 700 + gap, facing: -1, hp: LIFE, hitStop: 0 });
  Object.assign(bystander, { x: 745 + gap, facing: -1, hp: LIFE });
  // SCC (329) from its strike; the KUREN stance (376), struck by a punch.
  if (who === 'alpha')
    enter(match, one, 329, firstStrike('alpha', 329, 'ryuko').from - 1);
  else enter(match, one, 376);
  if (foe === 'delta') {
    // The bystander has learned SCC, his list's first command.
    one.entry = 1;
    bystander.memory = {
      slots: [{ who: 'alpha', entry: 1, count: 2, met: 1 }],
      met: 1,
      burnt: 0,
      recall: 0,
    };
  }
  return { match, one, victim, bystander };
};
const scc = () => start('alpha', 'br-chaos', 1);

// Played to its end: the life each lost.
const splash = (...setup: Parameters<typeof start>) => {
  const [who] = setup;
  const { match, one, victim, bystander } = start(...setup);
  let held = false;
  for (let t = 0; t < 900; t++) {
    if (who === 'gon' && t === 12) enter(match, victim, RYUKO.punch);
    match.step({}, {});
    held ||= bystander.held !== null || bystander.action === 'superHeld';
  }
  expect(one.grabbed).toBeNull();
  return { victim: LIFE - victim.hp, bystander: LIFE - bystander.hp, held };
};

describe('a catch’s explosion strikes the enemies around its victim', () => {
  it.each([
    ['Story', null, 3],
    ['B.R. ANOTHER', 'boss-br', 1],
    ['B.R. LONG', 'br-long', 1],
    ['B.R. CHAOS', 'br-chaos', 1],
  ] as const)('ALPHA’s SCC in %s', (_, route, nth) => {
    expect(splash('alpha', route, nth)).toEqual({
      victim: 180,
      bystander: 80,
      held: false,
    });
  });

  it('leaves the victim the explosion a DELTA who learned the move turns aside', () => {
    expect(splash('alpha', 'br-chaos', 1, 'delta')).toEqual({
      victim: 180,
      bystander: 0,
      held: false,
    });
  });

  it.each([
    ['B.R. ZERO', 'br-zero', 2],
    ['B.R. ANOTHER', 'br-another', 2],
    ['B.R. LONG', 'br-long', 1],
    ['B.R. CHAOS', 'br-chaos', 1],
  ] as const)('GON’s KUREN counter in %s', (_, route, nth) => {
    expect(splash('gon', route, nth)).toEqual({
      victim: 110,
      bystander: 110,
      held: false,
    });
  });

  it('stops neither HISO nor his victim (219) as a DELTA behind his LANCE WALL takes the shot (225)', () => {
    const { match, one, victim, bystander } = brawl(
      'hiso',
      'br-chaos',
      1,
      'delta',
    );
    for (const f of match.fighters) {
      if (!f.present) continue;
      match.action(f, 'idle', true);
      Object.assign(f, { x: 40, y: 0, vx: 0, vy: 0, hitStop: 5000 });
    }
    Object.assign(one, { x: 700, facing: 1, stock: 3, hitStop: 0 });
    Object.assign(victim, { x: 760, facing: -1, hp: LIFE, hitStop: 0 });
    enter(match, one, 219, firstStrike('hiso', 219, 'ryuko').from - 1);
    for (let t = 0; t < 100 && !one.grabbed; t++) match.step({}, {});
    expect(one.grabbed).toBe(victim);
    enter(match, bystander, guardWalkOf('delta')!.stance);
    Object.assign(bystander, { x: victim.x + 45, facing: -1, hp: LIFE });
    bystander.hitStop = 5000;
    for (let t = 0; t < 200 && bystander.hp === LIFE; t++) match.step({}, {});
    // The chip of a blocked shot, and he stands.
    expect(bystander.hp).toBe(LIFE - 1);
    expect(guardWalkUp(bystander)).toBe(true);
    expect([one.hitStop, victim.hitStop]).toEqual([0, 0]);
  });

  it('leaves the grabber’s cancel and the object’s own stop as they were', () => {
    const before = scc();
    let ticks = 0;
    while (before.bystander.hp === LIFE) {
      before.match.step({}, {});
      ticks++;
    }
    // Again, but he stands clear until the blast's box is out and stopped.
    const { match, one, bystander } = scc();
    for (let t = 1; t < ticks; t++) match.step({}, {});
    const { x } = bystander;
    bystander.x = 40;
    match.step({}, {});
    one.contact = 1;
    for (const e of match.effects) if (e.owner === 0) e.hitStop = 9;
    bystander.x = x;
    match.step({}, {});
    expect(bystander.hp).toBe(LIFE - 80);
    const blast = match.effects.find((e) => e.splashed?.length)!;
    expect([one.contact, blast.hitStop]).toEqual([1, 8]);
  });

  it('stops nobody else as a splash’s HIT UP becomes HISA (variable 8 above 99)', () => {
    const { match, one, victim, bystander } = scc();
    bystander.variables[8] = 100;
    bystander.pending = {
      action: 'launchUp',
      stop: 10,
      attackerStop: 0,
      power: 0,
    };
    const stops = [one.hitStop, victim.hitStop];
    (match as unknown as { enterPending(f: Fighter): void }).enterPending(
      bystander,
    );
    expect(bystander.action).toBe('launchAway');
    expect([one.hitStop, victim.hitStop]).toEqual(stops);
  });
});
