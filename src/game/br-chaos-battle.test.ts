import { describe, expect, it } from 'vitest';
import { animationDuration } from './animations';
import { CHARACTERS, desperationOf, lifeOf, twin } from './characters';
import type { Who } from './characters';
import { DEFAULT_CHEATS } from './cheats';
import { letteringSounds, openingObjects } from './hud';
import { fighterPose } from './matchActors';
import { Match } from './match';
import type { Fighter } from './matchTypes';
import {
  GENERATED_PALETTE_BASE,
  generatedColor,
  generatedHue,
  generatedHueDistance,
} from './palettes';
import { BOSS_PLAYERS, STAGE_ONE_POOL, STAGE_TWO_PAIRS } from './br-another';
import { brChaosBattle } from './br-chaos';
import { ROSTER } from './select';
import type { Slot } from './story';
import { RYUKO, enter, knockOut, objects, spawn, strike } from './testing';

// A seed whose pair lane opens on KIKI and CHUNG (seats 2 and 3), the pair
// the lane tests below were written against; the pool's seeded order moves
// with its pairs (HPA-1072).
const KIKI_SEED = (() => {
  let seed = 0;
  while (brChaosBattle('ryuko', seed).slots[0]!.player !== 2) seed++;
  return seed;
})();

const open = (who: Who = 'ryuko', seed = KIKI_SEED) =>
  Match.story(who, brChaosBattle(who, seed), 0, undefined, undefined, true);

const toFight = (match: Match) => {
  while (match.roundTicks <= match.fightTick) match.step();
};

const openWithPairLeader = (who: Who, globals?: number[]) => {
  const battle = structuredClone(brChaosBattle('ryuko', 7));
  battle.slots[0]!.player = ROSTER.indexOf(who);
  return Match.story('ryuko', battle, 0, undefined, globals, true);
};

// The session globals demo 23 leaves for the CHAOS battle.
const demo23Globals = () =>
  Object.assign(Array<number>(64).fill(0), {
    1: 100,
    2: 100,
    3: 10,
    4: 50,
    10: 10000,
  });

const vsCutIn = (match: Match, owner?: number) =>
  match.effects.some(
    (effect) =>
      (owner === undefined || effect.owner === owner) &&
      effect.screen &&
      effect.z >= 124 &&
      effect.z <= 127 &&
      ((effect.x === 0 && effect.y === 405) ||
        (effect.x === 960 && effect.y === 675)),
  );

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

const settleCorpses = (match: Match) =>
  (
    match as unknown as { settleStreamedCorpses(): void }
  ).settleStreamedCorpses();

describe('CHAOS permanent fighters', () => {
  it('keeps the VS cut-in out of openings and reinforcements under demo 23’s globals', () => {
    const match = Match.story(
      'ryuko',
      brChaosBattle('ryuko', 7),
      0,
      undefined,
      demo23Globals(),
      true,
    );
    const [, first, second] = match.fighters;
    const secondOwner = match.fighters.indexOf(second!);

    let openingCutIn = false;
    for (let i = 0; i < 20; i++) {
      match.step();
      openingCutIn ||= vsCutIn(match);
    }
    expect(openingCutIn).toBe(false);
    expect(match.globals[10]).toBe(10000);

    first!.hp = desperationOf(first!.who) - 1;
    for (let i = 0; i < 20 && !second!.present; i++) match.step();
    expect(second!.present).toBe(true);
    let reinforcementCutIn = false;
    for (let i = 0; i < 20; i++) {
      match.step();
      reinforcementCutIn ||= vsCutIn(match, secondOwner);
    }
    expect(reinforcementCutIn).toBe(false);

    const story = Match.story(
      'ryuko',
      brChaosBattle('ryuko', 7),
      0,
      undefined,
      demo23Globals(),
      false,
    );
    let storyCutIn = false;
    for (let i = 0; i < 20; i++) {
      story.step();
      storyCutIn ||= vsCutIn(story);
    }
    expect(storyCutIn).toBe(true);
  });

  it('uses the brief B.R. opening instead of the VS splash under demo 23’s globals', () => {
    const openWithGlobals = (br: boolean) =>
      Match.story(
        'ryuko',
        brChaosBattle('ryuko', 7),
        0,
        undefined,
        demo23Globals(),
        br,
      );
    const match = openWithGlobals(true);
    const story = openWithGlobals(false);
    expect(openingObjects(match)).toEqual([{ z: 127, life: 69 }]);
    expect(openingObjects(story).map(({ z }) => z)).toEqual([
      123, 123, 123, 123,
    ]);

    const heard = (opening: Match) => {
      const ticks: number[] = [];
      while (opening.roundTicks < 200) {
        opening.step();
        if (letteringSounds(opening).includes(12))
          ticks.push(opening.roundTicks);
      }
      return ticks;
    };
    expect(heard(match)).toEqual([]);
    expect(heard(story)).toEqual([152]);
    expect(match.globals[10]).toBe(10000);
  });

  it('sweeps every CHAOS opening fighter for a suppressed cut-in', () => {
    const players = [
      ...STAGE_ONE_POOL.flat(),
      ...STAGE_TWO_PAIRS.flat(),
      ...BOSS_PLAYERS,
      ...(
        ['zaku', 'pachelo', 'golf', 'asura', 'ttro', 'astroman'] as const
      ).map((who) => ROSTER.indexOf(who)),
      ROSTER.indexOf('zmega'),
      ROSTER.indexOf('rario'),
    ];
    const seesCutIn = (player: number, br: boolean) => {
      const battle = structuredClone(brChaosBattle('ryuko', 7));
      battle.slots[0]!.player = player;
      const match = Match.story(
        'ryuko',
        battle,
        0,
        undefined,
        demo23Globals(),
        br,
      );
      let cutIn = false;
      for (let i = 0; i < 12; i++) {
        match.step();
        cutIn ||= vsCutIn(match, 1);
      }
      return cutIn;
    };

    for (const player of players) {
      const who = ROSTER[player]!;
      expect(seesCutIn(player, true), who).toBe(false);
      // Dora exports no 開始時, so he has no positive cut-in control.
      if (who !== 'dora') expect(seesCutIn(player, false), who).toBe(true);
    }
  });

  it('keeps demo 23’s global-10 opening rules while hiding the cut-in', () => {
    const battle = structuredClone(brChaosBattle('ryuko', 7));
    battle.slots[0]!.player = ROSTER.indexOf('masa');
    const match = Match.story(
      'ryuko',
      battle,
      0,
      undefined,
      demo23Globals(),
      true,
    );
    const masa = match.fighters[1]!;

    let cutIn = false;
    for (let i = 0; i < 10; i++) {
      match.step();
      cutIn ||= vsCutIn(match, 1);
    }
    expect(masa.variables[14] ?? 0).toBe(10);
    expect(cutIn).toBe(false);
  });

  it('keeps the original fighter in its seat as its successor enters and its KO settles', () => {
    const match = open();
    toFight(match);
    const [one, first, second] = match.fighters;
    knockOut(match, first!, one!);
    expect(match.enemiesRemaining).toBe(48);
    let airborne = false;
    for (let i = 0; i < 500 && !match.corpses.length; i++) {
      airborne ||= first!.y < 0;
      match.step();
    }
    expect(airborne).toBe(true);
    expect(second!.present).toBe(true);
    expect(match.fighters[1]).toBe(first);
    expect(match.fighters[2]).toBe(second);
    expect(match.corpses[0]?.fighter).toBe(first);
    expect(first!.action).toBe('koLand');
    expect(first!.y).toBe(0);
    expect(match.enemiesRemaining).toBe(48);
  });

  it('keeps a defeated enemy summon’s own palette on its corpse', () => {
    const match = open();
    toFight(match);
    const summon = match.summon('zaku', -1)!;
    expect(summon).toBeDefined();
    const index = match.fighters.indexOf(summon);
    expect(match.palettes[index]).toBeGreaterThan(0);
    settledKo(summon);
    match.step();
    const corpse = match.corpses.find((entry) => entry.fighter === summon);
    expect(corpse?.palette).toBe(match.palettes[index]);
  });

  it('keeps mirror copies visibly off the same fighter’s palette', () => {
    const match = open('zmega');
    const takeSeat = (i: number) =>
      (match as unknown as { takeSeat(i: number): void }).takeSeat(i);
    const zmegaMirror = match.fighters.findIndex(
      (f, i) => i && f.who === 'zmega',
    );
    const rarios = match.fighters.flatMap((f, i) =>
      f.who === 'rario' ? [i] : [],
    );
    expect(zmegaMirror).toBeGreaterThan(0);
    expect(rarios).toHaveLength(2);
    for (let i = 2; i <= 7; i++) takeSeat(i);
    takeSeat(rarios[0]!);
    takeSeat(zmegaMirror);
    takeSeat(rarios[1]!);
    expect(match.palettes[zmegaMirror]).not.toBe(match.palettes[0]);
    expect(match.palettes[rarios[1]!]).not.toBe(match.palettes[rarios[0]!]);
    const playerHue = generatedHue(match.palettes[zmegaMirror]);
    expect(Math.min(playerHue, 360 - playerHue)).toBeGreaterThanOrEqual(30);
    expect(
      generatedHueDistance(
        match.palettes[rarios[0]!],
        match.palettes[rarios[1]!],
      ),
    ).toBeGreaterThanOrEqual(30);
  });

  it('keeps a mirror off the 1P’s nonzero fixed palette too', () => {
    const match = Match.story(
      'zmega',
      brChaosBattle('zmega', 7),
      12,
      [4],
      undefined,
      true,
    );
    for (let i = 2; i <= 7; i++)
      (match as unknown as { takeSeat(i: number): void }).takeSeat(i);
    const mirror = match.fighters.findIndex((f, i) => i && f.who === 'zmega');
    expect(mirror).toBeGreaterThan(0);
    (match as unknown as { takeSeat(i: number): void }).takeSeat(mirror);
    const distance = (a: number, b: number) =>
      Math.sqrt(
        (((a >> 16) & 255) - ((b >> 16) & 255)) ** 2 +
          (((a >> 8) & 255) - ((b >> 8) & 255)) ** 2 +
          ((a & 255) - (b & 255)) ** 2,
      ) /
      (255 * Math.sqrt(3));
    const rows = CHARACTERS.zmega.palettes;
    const paletteDistance =
      rows.reduce(
        (total, row) =>
          total +
          distance(
            generatedColor(row[0], match.palettes[mirror]),
            row[4] ?? row[0],
          ),
        0,
      ) / rows.length;
    expect(paletteDistance).toBeGreaterThanOrEqual(0.06);
  });

  it('keeps the prelude’s source colours and gives the other CPU seats generated palettes a retry reuses', () => {
    const openSeeded = (seed: number, held?: number[]) =>
      Match.story(
        'ryuko',
        brChaosBattle('ryuko', 7),
        seed,
        held,
        undefined,
        true,
      );
    const seatAll = (match: Match) => {
      for (let i = 1; i < match.fighters.length; i++)
        (match as unknown as { takeSeat(i: number): void }).takeSeat(i);
    };
    const held: number[] = [];
    const match = openSeeded(11, held);
    seatAll(match);
    const palettes = match.palettes;
    expect(palettes[0]).toBeLessThan(GENERATED_PALETTE_BASE);
    const fixed = new Set<Who>([
      'zaku',
      'pachelo',
      'golf',
      'asura',
      'ttro',
      'astroman',
    ]);
    const generated: number[] = [];
    match.fighters.forEach((f, i) => {
      if (!i) return;
      if (fixed.has(f.who)) expect(palettes[i], f.who).toBe(0);
      else {
        expect(palettes[i], f.who).toBeGreaterThanOrEqual(
          GENERATED_PALETTE_BASE,
        );
        generated.push(palettes[i]);
      }
    });
    expect(new Set(generated).size).toBe(generated.length);

    const again = openSeeded(11);
    seatAll(again);
    expect(again.palettes).toEqual(palettes);
    const retry = openSeeded(12, held);
    seatAll(retry);
    expect(retry.palettes).toEqual(palettes);
    const reseeded = openSeeded(12);
    seatAll(reseeded);
    expect(reseeded.palettes.slice(1)).not.toEqual(palettes.slice(1));
  });

  it('lets a defeated fighter’s object finish and play its cue after the corpse settles', () => {
    const match = open();
    toFight(match);
    const [, first] = match.fighters;
    const soundClip = Object.entries(CHARACTERS[first!.who].scripts)
      .map(([key, clip]) => ({
        action: Number(key),
        event: clip.events.find((event) => event.op === 'sound'),
      }))
      .find((entry) => Number.isInteger(entry.action) && entry.event);
    expect(soundClip).toBeDefined();
    const effect = spawn(match, 1, soundClip!.action, {
      x: first!.x,
      y: first!.y,
    });
    effect.age = soundClip!.event!.t - 1;
    settledKo(first!);
    match.step();
    expect(match.corpses[0]?.fighter).toBe(first);
    expect(match.effects).toContain(effect);
    expect(match.sounds.some((sound) => sound.owner === 1)).toBe(true);
  });

  it('holds lane entries at ten present fighters until a corpse settles', () => {
    const match = open();
    toFight(match);
    for (const [i, vm] of match.cpus.entries()) if (i) vm!.input = () => ({});
    const [, first, second] = match.fighters;
    for (const f of match.fighters) f.present = false;
    for (const i of [0, 1, 3, 4, 5, 6, 7, 8, 9, 10])
      match.fighters[i]!.present = true;
    first!.hp = desperationOf(first!.who) - 1;
    match.step();
    expect(second!.present).toBe(false);

    settledKo(first!);
    match.step();
    expect(second!.present).toBe(false);
    match.step();
    expect(second!.present).toBe(true);
    expect(match.fighters.filter((f) => f.present)).toHaveLength(10);
  });

  it('does not hold for a due pack an earlier ready entry capacity-blocks', () => {
    const match = open();
    toFight(match);
    const [, first, second, third] = match.fighters;
    for (const f of match.fighters) f.present = false;
    for (const i of [0, 1, 4, 5, 6, 7, 8, 9, 10])
      match.fighters[i]!.present = true;
    first!.hp = desperationOf(first!.who) - 1;
    second!.hp = desperationOf(second!.who) - 1;

    expect(match.packHold((who) => who === second!.who)).toBe(false);
    expect(match.packHold((who) => who === third!.who)).toBe(true);
  });

  it('keeps a reinforcement offstage when its pack is missing as life crosses mid-tick', () => {
    const match = open();
    toFight(match);
    const [one, first, second] = match.fighters;
    first!.hp = desperationOf(first!.who) + 1;
    first!.x = one!.x + 150;
    first!.facing = -1;
    one!.facing = 1;
    for (const f of match.enemiesOfOne) if (f !== first) f.x = one!.x + 900;
    strike(match, one!, RYUKO.punch);

    match.step({}, undefined, () => false);
    match.step({}, undefined, () => false);
    expect(first!.hp).toBeLessThan(desperationOf(first!.who));
    expect(second!.present).toBe(false);
    match.step({}, undefined, () => true);
    expect(second!.present).toBe(true);
  });

  it('samples reinforcement life at the tick boundary even when the pack is ready', () => {
    const match = open();
    toFight(match);
    const [one, first, second] = match.fighters;
    first!.hp = desperationOf(first!.who) + 1;
    first!.x = one!.x + 150;
    first!.facing = -1;
    one!.facing = 1;
    for (const f of match.enemiesOfOne) if (f !== first) f.x = one!.x + 900;
    strike(match, one!, RYUKO.punch);

    let crossed = false;
    for (let step = 0; step < 2 && !crossed; step++) {
      match.step();
      crossed = first!.hp < desperationOf(first!.who);
      if (crossed) expect(second!.present).toBe(false);
    }
    expect(crossed).toBe(true);
    match.step();
    expect(second!.present).toBe(true);
  });

  it('keeps ending-tick arrivals offstage while their pack is missing', () => {
    const match = open();
    toFight(match);
    const [one, first, second] = match.fighters;
    one!.downed = true;
    first!.hp = desperationOf(first!.who) - 1;

    match.step({}, undefined, () => false);
    expect(second!.present).toBe(false);
  });

  // HPA-1223: the browser CHAOS spec drives this exact bounded input
  // sequence (walk right, punch whenever idle) with only Chung's pack
  // unavailable, checking packHold before each step as the scene does.
  // Seed 13 opens the pair lane on KIKI and CHUNG with the seventeenth
  // pair in the pool (HPA-1072), as seed 7 did before it.
  // Positions and HP are never written.
  it('reaches the pair-lane seat wait by bounded inputs and enters on release', () => {
    const match = Match.story(
      'ryuko',
      brChaosBattle('ryuko', 13),
      13,
      undefined,
      demo23Globals(),
      true,
    );
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      playerHpMultiplier: 100,
      playerDamageMultiplier: 100,
    });
    const ready = (who: Who) => who !== 'chung';
    const [one, kiki, chung] = match.fighters as [
      Fighter,
      Fighter,
      Fighter,
      ...Fighter[],
    ];
    const lineup = match.fighters.map((f) => f.who);
    expect([kiki.who, chung.who, chung.present]).toEqual([
      'kiki',
      'chung',
      false,
    ]);
    const mark = Math.trunc((kiki.maxHp * 30) / 100);
    expect(mark).toBe(desperationOf('kiki'));

    let waitedAt = -1;
    for (let t = 0; t < 20_000; t++) {
      if (match.packHold(ready)) {
        waitedAt = t;
        break;
      }
      match.step(
        one.action === 'idle' ? { right: true, punch: true } : {},
        undefined,
        ready,
      );
    }
    expect(waitedAt).toBe(682);
    expect(chung.present).toBe(false);
    expect(kiki.who).toBe('kiki');
    expect(kiki.downed || kiki.hp < mark).toBe(true);
    expect(match.enemiesRemaining).toBe(48);
    expect(one.hp).toBeGreaterThan(0);

    const readyAll = () => true;
    for (let t = 0; t < 100 && !chung.present; t++)
      match.step({}, undefined, readyAll);
    expect(chung.present).toBe(true);
    expect(match.fighters[1]).toBe(kiki);
    expect(match.fighters[2]).toBe(chung);
    expect(match.fighters.map((f) => f.who)).toEqual(lineup);
    for (let t = 0; t < 5_000 && !match.corpses.length; t++)
      match.step({}, undefined, readyAll);
    expect(match.corpses[0]?.fighter).toBe(kiki);
    expect(match.fighters[1]).toBe(kiki);
  });

  it('holds the pair successor at the mark exactly and is due below it', () => {
    const match = Match.story(
      'ryuko',
      brChaosBattle('ryuko', 13),
      13,
      undefined,
      demo23Globals(),
      true,
    );
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      playerHpMultiplier: 100,
      playerDamageMultiplier: 100,
    });
    const ready = (who: Who) => who !== 'chung';
    toFight(match);
    const [, kiki, chung] = match.fighters as [
      Fighter,
      Fighter,
      Fighter,
      ...Fighter[],
    ];
    const mark = Math.trunc((kiki.maxHp * 30) / 100);
    expect(mark).toBe(desperationOf('kiki'));
    kiki.hp = mark;
    match.step({}, undefined, ready);
    expect(chung.present).toBe(false);
    expect(match.packHold(ready)).toBe(false);
    kiki.hp = mark - 1;
    expect(match.packHold(ready)).toBe(true);
    match.step({}, undefined, () => true);
    expect(chung.present).toBe(true);
  });

  it('lets the delayed ally enter at ten present lane fighters', () => {
    const match = open();
    toFight(match);
    const [one] = match.fighters;
    const ally = match.fighters.at(-1)!;
    expect(ally.present).toBe(false);
    for (const f of match.fighters) f.present = false;
    for (const i of [0, 1, 3, 4, 5, 6, 7, 8, 9, 10])
      match.fighters[i]!.present = true;
    one!.hp = desperationOf(one!.who) - 1;

    match.step();
    expect(ally.present).toBe(true);
  });

  it('clears a defeated seat’s actor references when its corpse settles', () => {
    const match = open();
    toFight(match);
    const [one, first, , watcher] = match.fighters;
    match.enemy = 1;
    one!.caught = first!;
    watcher!.target = first!;
    watcher!.struckBy = first!;
    // Authored (owner, 25 Dec 2026): a move memory's catch (DELTA's) too.
    watcher!.memory = { slots: [], met: 0, burnt: 0, recall: 0 };
    watcher!.memory.riposteTarget = first!;
    settledKo(first!);
    match.step();
    expect(match.corpses[0]?.fighter).toBe(first);
    expect(match.enemy).not.toBe(1);
    expect(one!.caught).toBeNull();
    expect(watcher!.target).toBeNull();
    expect(watcher!.struckBy).toBeNull();
    expect(watcher!.memory.riposteTarget).toBeUndefined();
  });

  it('releases a living victim when its defeated holder’s corpse settles', () => {
    const match = open();
    toFight(match);
    const [, first, , victim] = match.fighters;
    victim!.caught = first!;
    victim!.action = 'superHeld';
    victim!.hitStop = -1;
    victim!.held = { pose: 1, flags: 0x10, x: 10, y: 0, holder: first! };
    victim!.bare = true;
    settledKo(first!);
    match.step();
    expect(victim!.caught).toBeNull();
    expect(victim!.hitStop).toBe(0);
    expect(victim!.held).toBeNull();
    expect(victim!.bare).toBe(false);
    expect(victim!.action).not.toBe('superHeld');
  });

  it('keeps another active holder’s grab when a defeated seat’s caught is stale', () => {
    const match = open();
    toFight(match);
    const [, retired, , activeHolder, victim] = match.fighters;
    victim!.caught = retired!;
    victim!.action = 'superHeld';
    victim!.hitStop = -1;
    victim!.held = {
      pose: 1,
      flags: 0x10,
      x: 10,
      y: 0,
      holder: activeHolder!,
    };
    victim!.bare = true;
    settledKo(retired!);
    match.step();
    expect(victim!.caught).toBeNull();
    expect(victim!.action).toBe('superHeld');
    expect(victim!.hitStop).toBe(-1);
    expect(victim!.held?.holder).toBe(activeHolder);
    expect(victim!.bare).toBe(true);
  });

  it('preserves a queued throw release when a downed holder releases its victim', () => {
    const match = open();
    toFight(match);
    const [, first] = match.fighters;
    const victim = match.fighters.find((f, i) => i > 1 && f.present)!;
    const m = match as unknown as {
      runEvent(actor: Fighter, owner: number, event: object): boolean;
      releaseDownedHolds(): void;
    };
    first!.caught = victim!;
    victim!.caught = first!;
    victim!.action = 'superHeld';
    victim!.hitStop = -1;
    victim!.held = { pose: 1, flags: 0x10, x: 10, y: 0, holder: first! };
    victim!.bare = true;
    m.runEvent(first!, 1, { op: 'apply', flags: 0, response: 37, x: 0, y: 0 });
    expect(victim!.pending).toMatchObject({ action: 'flySide' });
    first!.hp = 0;
    first!.downed = true;
    m.releaseDownedHolds();
    expect(victim!.pending).toMatchObject({ action: 'flySide' });
    match.step();
    expect(victim!.pending).toBeNull();
    expect(victim!.action).toBe('flySide');
  });

  it("settles ZIRO's corpse into his lying KO DOWN3 frame", () => {
    const match = openWithPairLeader('ziro');
    toFight(match);
    const [one, ziro] = match.fighters;
    expect(ziro!.who).toBe('ziro');
    knockOut(match, ziro!, one!);
    for (let i = 0; i < 900 && !match.corpses.length; i++) match.step();
    expect(match.corpses[0]?.fighter).toBe(ziro);
    const branch = twin('ziro', 62);
    expect(ziro!.branch).toBe(branch);
    expect(ziro!.age).toBe(animationDuration(branch, 'ziro') - 1);
    const pose = fighterPose(ziro!);
    expect(pose.image).toBe(208);
    expect(pose.width).toBeGreaterThan(pose.height);
  });

  it.each([
    ['ryuko', false, 51, 2, 53],
    ['ryuko', true, 50, 3, 53],
    ['zmega', false, 53, 0, 53],
    ['zmega', true, 52, 1, 53],
    ['rario', false, 53, 0, 53],
    ['rario', true, 52, 1, 53],
  ] as const)(
    '%s with brNoPartner=%s starts with %i fighters and allows %i summons (%i total)',
    (who, brNoPartner, natives, summons, total) => {
      const match = open(who);
      match.useCheats({ ...DEFAULT_CHEATS, enabled: true, brNoPartner });
      expect(match.fighters).toHaveLength(natives);
      for (let i = 0; i < summons; i++)
        expect(match.summon('zaku', -1)).toBeTruthy();
      expect(match.fighters).toHaveLength(total);
      expect(match.canSummon).toBe(false);
      expect(match.summon('zaku', -1)).toBeNull();
    },
  );

  it('lifts packHold once either side has decided the battle', () => {
    const won = open();
    const [, first] = won.fighters;
    first!.hp = 0;
    expect(won.packHold(() => false)).toBe(true);
    for (const f of won.enemiesOfOne) f.downed = true;
    expect(won.packHold(() => false)).toBe(false);

    const lost = open();
    const [one, lostFirst] = lost.fighters;
    lostFirst!.hp = 0;
    one!.downed = true;
    expect(lost.packHold(() => false)).toBe(false);
  });

  it('keeps hostility independent above seat 31 with or without the partner', () => {
    for (const brNoPartner of [false, true]) {
      const match = open('zmega');
      match.useCheats({ ...DEFAULT_CHEATS, enabled: true, brNoPartner });
      const { fighters } = match;
      // Z-MEGA's 17 pairs, then the 10 prelude seats, the 7 bosses and the
      // mate (RARIO) on the 1P's side.
      const pairs = match.battle!.chaos!.pairCount;
      const mate = pairs + 18;
      expect(pairs).toBe(34);
      for (const i of fighters.keys())
        for (const j of fighters.keys()) {
          const ally = (seat: number) => seat === 0 || seat === mate;
          const mates =
            i >= 1 && i <= pairs && j === (i % 2 === 1 ? i + 1 : i - 1);
          const prelude = (seat: number) => seat > pairs && seat <= pairs + 10;
          expect(match['hostile'](i, j), `${i} → ${j}`).toBe(
            i !== j &&
              !mates &&
              !(ally(i) && ally(j)) &&
              !(prelude(i) && prelude(j)),
          );
        }
      while (match.canSummon) expect(match.summon('zaku', -1)).toBeTruthy();
      expect(match.fighters).toHaveLength(53);
      expect(match.canSummon).toBe(false);
      // With the partner the last seat is RARIO. Without it the last
      // seat is the enemy summon added above.
      const last = 52;
      for (const other of [0, mate - 1]) {
        const expected = brNoPartner ? other === 0 : other !== 0;
        expect(match['hostile'](last, other), `${last} → ${other}`).toBe(
          expected,
        );
        expect(match['hostile'](other, last), `${other} → ${last}`).toBe(
          expected,
        );
      }
    }
  });

  it.each([
    ['ryuko', 49],
    ['zmega', 51],
  ] as const)(
    'wins %s’s full %i-enemy battle with stable seat identities',
    (who, total) => {
      const match = open(who);
      toFight(match);
      const fighters = [...match.fighters];
      const one = fighters[0]!;
      const enemies = match.enemiesOfOne;
      expect(enemies).toHaveLength(total);
      for (let i = 0; i < total && !match.winner; i++) {
        const enemy = enemies.find((f) => f.present && !f.downed);
        expect(enemy, `enemy after ${i} KOs`).toBeDefined();
        knockOut(match, enemy!, one);
        settledKo(enemy!);
        settleCorpses(match);
        match.step();
        expect(match.enemiesRemaining).toBe(total - i - 1);
        expect(match.winner).toBeNull();
      }
      for (let i = 0; i < 3; i++) match.step();
      expect(match.matchWinner).toBe('player');
      expect(match.fighters).toHaveLength(total + 2);
      for (const [i, f] of fighters.entries())
        expect(match.fighters[i]).toBe(f);
    },
  );

  it('loses when the 1P trades KOs with the final enemy', () => {
    const match = open();
    toFight(match);
    const [one, last] = match.fighters;
    for (const enemy of match.enemiesOfOne)
      if (enemy !== last) Object.assign(enemy, { downed: true, hp: 0 });
    knockOut(match, last!, one!);
    knockOut(match, one!, last!);
    for (let i = 0; i < 3; i++) match.step();
    expect(match.enemiesRemaining).toBe(0);
    expect(match.matchWinner).toBe('opponent');
  });
});

// Authored (B.R. CHAOS multi-catch): a source that grabs meets one fighter, the
// nearest, where the original's box takes every fighter it reaches
// (rules/grab.ts).
describe('CHAOS grabs', () => {
  const MOVES = [
    ['Chuck', RYUKO.grab],
    ['Musashi', RYUKO.musashi],
  ] as const;

  // The CHAOS opening past its intro, under the globals demo 23 leaves for it
  // (global 3 at 10, so the throws end in their ZA, as in play), its CPUs off
  // (a 2P input turns them off for the tick). Three fighters are in it, all
  // hostile to each other: the 1P, the pair leader (a Ryuko too, unless `who`
  // says otherwise, so he has the 1P's moves) and ZAKU.
  const crowd = (who: Who = 'ryuko') => {
    const match = openWithPairLeader(who, demo23Globals());
    while (match.roundTicks <= match.fightTick) match.step({}, {});
    const seats = match.fighters.filter((f) => f.present);
    expect(seats.map((f) => f.who)).toEqual(['ryuko', who, 'zaku']);
    for (const a of seats)
      for (const b of seats)
        if (a !== b)
          expect(
            match['hostile'](
              match.fighters.indexOf(a),
              match.fighters.indexOf(b),
            ),
          ).toBe(true);
    const [one, leader, zaku] = seats as [Fighter, Fighter, Fighter];
    return { match, one, leader, zaku };
  };

  const piercerCrowd = () => {
    const { match, one, leader, zaku } = crowd('toppa');
    Object.assign(leader, { stock: 3, x: 1000, y: 0, facing: 1 });
    match.action(one, 'idle', true);
    Object.assign(one, { x: 600, y: 0, facing: 1 });
    match.action(zaku, 'idle', true);
    Object.assign(zaku, { x: 1108, y: 0, facing: -1, hitStop: 20 });
    return { match, one, leader, zaku };
  };

  it('keeps HEAVEN PIERCER on stage while a third fighter plays', () => {
    const { match, one, leader, zaku } = piercerCrowd();
    const hp = zaku.hp;
    strike(match, leader, 16201);
    for (let tick = 0; tick < 40; tick++) match.step({ left: true }, {});
    expect(leader.branch).toBe(16203);
    expect(zaku.held?.holder).toBe(leader);
    expect(zaku.y).toBeLessThan(-250);
    expect(one.x).toBeLessThan(600);
    for (let tick = 0; tick < 38; tick++) match.step({}, {});
    expect(leader.branch).toBe(16204);
    expect(zaku.held).toBeNull();
    expect(zaku.hp).toBeLessThan(hp);
    expect(one.hp).toBe(lifeOf('ryuko'));
  });

  it('keeps HEAVEN PIERCER’s slam when Ryuko’s axe crosses the falling victim', () => {
    const { match, one, leader, zaku } = piercerCrowd();
    const hp = zaku.hp;
    enter(match, leader, 16200);
    for (let t = 0; t < 100 && zaku.action !== 'drillDown'; t++)
      match.step({}, {});
    for (let t = 0; t < 8; t++) match.step({}, {});
    expect(zaku.action).toBe('drillDown');
    expect(zaku.y).toBeLessThan(0);
    expect(leader.stock).toBe(0);
    spawn(match, 0, RYUKO.axe, { x: zaku.x - 30, y: zaku.y - 80 });
    for (let t = 0; t < 20; t++) match.step({}, {});
    expect(leader.branch).toBe(16204);
    expect(leader.damage).toBe(180);
    expect(hp - zaku.hp).toBe(180);
    expect(one.damage).toBe(0);
  });

  // `holder` starts `move` at x = 1000, facing right, and the match steps until
  // the fighter he holds is let go (the throw begins), a few ticks more for its
  // damage, or until his move is over with no one held. Each foe stands facing
  // him `gap` px in front (a negative gap puts him behind the holder), in
  // `stance`, held there so that none turns away (in CHAOS they turn to fight
  // each other, and a turning fighter is not grabbable); a guard is real, the
  // one the hit test reads. What happened to each foe, over the whole move
  // (`held`, `superHeld` and `queued`, a reaction queued) or up to the throw
  // (`lost`, `thrown`: its damage); `total` is the life each lost by the end of
  // the move, its ending's blows included (`over`: the move did end). `orphan` is whether any foe stood in
  // the hold with no holder, up to the throw.
  const play = (
    match: Match,
    holder: Fighter,
    move: number,
    foes: [Fighter, number, ('idle' | 'guard')?][],
  ) => {
    Object.assign(holder, { x: 1000, y: 0, facing: 1 as const });
    strike(match, holder, move);
    for (const [f, gap, stance = 'idle'] of foes) {
      Object.assign(f, {
        x: 1000 + gap,
        y: 0,
        facing: gap < 0 ? (1 as const) : (-1 as const),
      });
      match.action(f, stance, true);
      f.hitStop = 20;
    }
    const life = foes.map(([f]) => f.hp);
    const seen = foes.map(() => ({
      held: false,
      superHeld: false,
      queued: false,
      lost: 0,
    }));
    let orphan = false;
    // Whether a foe is, or was, in a hold or had a reaction queued: over the
    // whole move.
    const look = () =>
      foes.forEach(([f], i) => {
        seen[i]!.held ||= f.held?.holder === holder;
        seen[i]!.superHeld ||= f.action === 'superHeld';
        seen[i]!.queued ||= f.pending !== null;
      });
    let released = 0;
    for (let tick = 0; tick < 900 && released < 4; tick++) {
      match.step({}, {});
      look();
      if (released || (seen.some((o) => o.held) && !foes.some(([f]) => f.held)))
        released++;
      else {
        foes.forEach(([f], i) => {
          seen[i]!.lost = life[i]! - f.hp;
          orphan ||= f.action === 'superHeld' && f.held?.holder !== holder;
        });
        if (holder.action !== 'script' && !seen.some((o) => o.held)) break;
      }
    }
    const thrown = foes.map(([f], i) => life[i]! - f.hp);
    // The move's whole damage: on to the end of the holder's move, which a
    // throw's ending (its strike, its apply) may land after the hold is let go.
    for (let tick = 0; tick < 2000 && holder.action === 'script'; tick++) {
      match.step({}, {});
      look();
    }
    return {
      orphan,
      // Whether the holder's move was over: `total` is its whole damage.
      over: holder.action !== 'script',
      foes: foes.map(([f], i) => ({
        ...seen[i]!,
        thrown: thrown[i]!,
        total: life[i]! - f.hp,
        freed: f.held === null && f.action !== 'superHeld',
      })),
    };
  };

  // Where the bystander stands behind the holder for a one-on-one: the move
  // played so is what its victim is read against, and it meets him no more
  // than the one it meets with a bystander in reach.
  const OUT_OF_REACH = -600;
  // A fighter the move never met, over the whole of it: not held, not in the
  // hold, no reaction queued, no life lost, not thrown.
  const UNTOUCHED = {
    held: false,
    superHeld: false,
    queued: false,
    lost: 0,
    thrown: 0,
    total: 0,
    freed: true,
  };

  // A bystander the objects of the move strike: he takes a reaction, and is
  // never held.
  const SPLASHED = {
    held: false,
    superHeld: false,
    queued: true,
    freed: true,
  };

  // The one caught was held, then let go with the throw's damage, all as in a
  // one-on-one (`alone`: the same move with the other fighter out of reach);
  // the other was never touched, over the whole move.
  const caughtOnly = (
    { orphan, foes: [caught, free] }: ReturnType<typeof play>,
    { foes: [alone] }: ReturnType<typeof play>,
  ) => {
    expect(orphan).toBe(false);
    expect(caught).toMatchObject({ held: true, superHeld: true, freed: true });
    expect(caught!.thrown).toBeGreaterThan(0);
    expect(caught).toEqual(alone);
    expect(free).toEqual(UNTOUCHED);
  };

  it.each(MOVES)(
    'holds only the nearer of two fighters the 1P’s %s reaches',
    (_, move) => {
      for (const near of ['leader', 'zaku'] as const) {
        const at = (far: number) => {
          const { match, one, ...foes } = crowd();
          const other = near === 'leader' ? 'zaku' : 'leader';
          return play(match, one, move, [
            [foes[near], 100],
            [foes[other], far],
          ]);
        };
        caughtOnly(at(130), at(OUT_OF_REACH));
      }
    },
  );

  it.each(MOVES)(
    'holds the later seat when two fighters stand as near to the 1P’s %s',
    (_, move) => {
      const at = (earlier: number) => {
        const { match, one, leader, zaku } = crowd();
        return play(match, one, move, [
          [zaku, 100],
          [leader, earlier],
        ]);
      };
      caughtOnly(at(100), at(OUT_OF_REACH));
    },
  );

  // The seat is a CPU's in CHAOS, but with the CPUs off no AI plays: the move is
  // entered by the test, and what is checked is that a seat other than the 1P's
  // meets one fighter too.
  it.each(MOVES)(
    'an enemy seat’s %s holds only the nearer of the 1P and another enemy it reaches',
    (_, move) => {
      for (const near of ['one', 'zaku'] as const) {
        const at = (far: number) => {
          const { match, one, leader, zaku } = crowd();
          const foes = { one, zaku };
          const other = near === 'one' ? 'zaku' : 'one';
          return play(match, leader, move, [
            [foes[near], 100],
            [foes[other], far],
          ]);
        };
        caughtOnly(at(130), at(OUT_OF_REACH));
      }
    },
  );

  // A grab names its hold on the hit half of its responses only, and the guard
  // half is a guard reaction or 0 (op 0x17 belongs to the source, not to the
  // box): LIZARD's 230 and 231 are [30, 30, 30, 28, 29, 27] (the ZA endings'
  // guard half, FENG's 236 or DIDO's 227, is 0, but one only plays after a
  // catch: the tests below). A guarding fighter's contact is no grab one, so a
  // box reaching a guarding fighter and a free one left the one it met last
  // linked as the one caught: the grab then held or hurt the guarding one, or
  // left the free one frozen in the hold with nobody holding him. The source
  // meets the nearest of the two instead, who plays out as he does with the
  // other out of reach. With both guarding, no contact is a grab one, but the
  // box would grab either of them unguarded: it is still a grab, and only the
  // nearer blocks it.
  const GUARDABLE = [
    ['LIZARD 230', 'lizard', 230],
    ['LIZARD 231', 'lizard', 231],
  ] as const;
  it.each(
    GUARDABLE.flatMap(([name, who, move]) =>
      (['the 1P', 'ZAKU'] as const).flatMap((near) =>
        (['nearer', 'farther', 'both'] as const).map(
          (guarding) => [name, near, guarding, who, move] as const,
        ),
      ),
    ),
  )(
    'a %s grab meets only the nearer of two fighters: %s is nearer, guarding: %s',
    (_, near, guarding, who, move) => {
      // The two fighters 100 and 130 px in front of the grabber, one in a
      // guard and the other free, or with the farther one behind the grabber,
      // out of reach: what a one-on-one makes of the grab.
      const at = (farther: number) => {
        const { match, one, leader, zaku } = crowd(who);
        const [nearer, other] = near === 'ZAKU' ? [zaku, one] : [one, zaku];
        return play(match, leader, move, [
          [nearer, 100, guarding === 'farther' ? 'idle' : 'guard'],
          [other, farther, guarding === 'nearer' ? 'idle' : 'guard'],
        ]);
      };
      const { orphan, foes } = at(130);
      const [alone] = at(-130).foes;
      expect(orphan).toBe(false);
      expect(foes[0]).toEqual(alone);
      // Not a grab that missed: the fighter it met was hit, held or blocked.
      expect(alone!.queued || alone!.lost > 0).toBe(true);
      expect(foes[1]).toEqual(UNTOUCHED);
    },
  );

  // Real play: with global 3 at 10, which story keeps from CHAR SELECT, most
  // throws end in their ZA, a finishing script of its own whose box (a blow
  // with `apply`, or a strike) lands on the fighter the throw holds; and a
  // super can grab again mid-move (OGI's 277 into its 280). Each grab box
  // finds its victim on its own tick, so nothing remembered whom the move had
  // caught: with the victim held and bare, nothing could hit him, the box went
  // on a bystander, who was put in the hold, thrown or struck, and a later
  // grab took the nearer of the two. The move keeps its one victim
  // (`Fighter.grabbed`), who is first among what it reaches, and from then
  // until it ends its blows and throws meet no one else: the bystander is never
  // held, thrown or hurt over the whole move, its finishing blows included, and
  // the victim gets what a one-on-one gives him. Only the move's objects strike
  // the bystander too: DST's missiles.
  const ONE_VICTIM = [
    // [name, who, move, the bystander's gap]
    ['FENG Chuck 228 (ending 236, apply)', 'feng', 228, 65],
    ['KAY Chuck 223 (ending 225, a strike)', 'kay', 223, 65],
    ['DIDO Chuck 224 (ending 227, its box behind her)', 'dido', 224, -120],
    ['OGI 277 (super), a bystander near', 'ogi', 277, 65],
    ['OGI 277 (super), a bystander far', 'ogi', 277, 135],
    // Review 3: whole moves whose ending still hit, held or threw the
    // bystander. Ryuko's Chuck 196 into 198 (a 31 dstToss box, 20 damage)
    ['Ryuko Chuck 196 (ending 198), a bystander near', 'ryuko', 196, 65],
    ['Ryuko Chuck 196 (ending 198), a bystander far', 'ryuko', 196, 135],
    // Ryuko's DST 214 (the bystander took 32 and the victim 32, not 54)
    ['Ryuko DST 214, a bystander behind', 'ryuko', 214, -65],
    ['Ryuko DST 214, a bystander near', 'ryuko', 214, 65],
    ['Ryuko DST 214, a bystander far', 'ryuko', 214, 135],
    // MASA's 244 (its 245 strike reached both, its apply held the bystander)
    ['MASA 244, a bystander behind', 'masa', 244, -65],
    ['MASA 244, a bystander near', 'masa', 244, 65],
    ['MASA 244, a bystander far', 'masa', 244, 135],
    // SIN's 225 (its 229 box hit both, its apply held the bystander)
    ['SIN 225, a bystander near', 'sin', 225, 65],
    ['SIN 225, a bystander far behind', 'sin', 225, -300],
    // Ryuko's Musashi 256 (a bystander took the full 120)
    ['Ryuko Musashi 256, a bystander behind', 'ryuko', 256, -65],
    ['Ryuko Musashi 256, a bystander near', 'ryuko', 256, 65],
    ['Ryuko Musashi 256, a bystander far', 'ryuko', 256, 135],
  ] as const;
  it.each(
    ONE_VICTIM.flatMap(([name, who, move, gap]) =>
      (['the 1P', 'ZAKU'] as const).map(
        (victim) => [name, victim, who, move, gap] as const,
      ),
    ),
  )(
    '%s touches only its victim, %s, with another fighter in reach',
    (_, victim, who, move, gap) => {
      const at = (bystander: number) => {
        const { match, one, leader, zaku } = crowd(who);
        const [caught, other] = victim === 'ZAKU' ? [zaku, one] : [one, zaku];
        return play(match, leader, move, [
          [caught, 15],
          [other, bystander],
        ]);
      };
      const { orphan, over, foes } = at(gap);
      const { over: loneOver, foes: lone } = at(OUT_OF_REACH);
      expect([over, loneOver]).toEqual([true, true]);
      expect(orphan).toBe(false);
      // What a one-on-one makes of the move: its victim held, then its damage.
      expect(lone[0]).toMatchObject({ held: true, freed: true });
      expect(lone[0]!.total).toBeGreaterThan(0);
      expect(lone[1]).toEqual(UNTOUCHED);
      expect(foes[0]).toEqual(lone[0]);
      // The bystander is never in the hold, queued a reaction, thrown or hurt,
      // before the victim is let go or after, but by the missiles.
      if (move === RYUKO.dst) {
        expect(foes[1]).toMatchObject(SPLASHED);
        expect(foes[1]!.total).toBeGreaterThan(0);
      } else expect(foes[1]).toEqual(UNTOUCHED);
    },
  );

  // A strike that opens a hold: the box is a shock (response 33), no grab, and
  // its hit handler holds whom it met (op 0x14 on +0xdef9): SUNEO's 311 into
  // 316, HISO's 304 into 305. It reached both fighters and shocked both, and
  // the handler held the one met last, the later seat, while the other stood
  // in the shock until the super was over (10.85 s for SUNEO's). The move is a
  // grab (`opensHold`): it meets the nearer alone and holds him as a
  // one-on-one does.
  const HOLD_OPENERS = [
    ['SUNEO 311 (handler 316)', 'suneo', 311],
    ['HISO 304 (handler 305)', 'hiso', 304],
  ] as const;
  it.each(
    HOLD_OPENERS.flatMap(([name, who, move]) =>
      (['the 1P', 'ZAKU'] as const).map(
        (near) => [name, near, who, move] as const,
      ),
    ),
  )(
    '%s holds only the nearer of two fighters it shocks: %s is nearer',
    (_, near, who, move) => {
      const at = (farther: number) => {
        const { match, one, leader, zaku } = crowd(who);
        leader.stock = 3;
        const [nearer, other] = near === 'ZAKU' ? [zaku, one] : [one, zaku];
        return play(match, leader, move, [
          [nearer, 100],
          [other, farther],
        ]);
      };
      const { orphan, over, foes } = at(130);
      const { over: loneOver, foes: lone } = at(OUT_OF_REACH);
      // The whole super, its finisher included (SUNEO's lands some 1,400
      // ticks in), so a finisher that went astray would show.
      expect([over, loneOver]).toEqual([true, true]);
      expect(orphan).toBe(false);
      expect(lone[0]).toMatchObject({ held: true, superHeld: true });
      expect(lone[0]!.total).toBeGreaterThan(100);
      expect(lone[1]).toEqual(UNTOUCHED);
      expect(foes[0]).toEqual(lone[0]);
      // The super's objects reach the farther one, whom it never holds.
      expect(foes[1]).toMatchObject(SPLASHED);
    },
  );

  // A shock with no hold behind it is a blow, and still hits every fighter it
  // reaches: ERUS's 484 and ALPHA's 257 (response 33, no hit handler).
  it.each([
    ['ERUS 484', 'erus', 484, 100, 130],
    ['ALPHA 257', 'alpha', 257, 150, 180],
  ] as const)(
    'keeps a shock with no hold, %s, on every fighter it reaches',
    (_, who, move, nearer, farther) => {
      const { match, one, leader, zaku } = crowd(who);
      leader.stock = 3;
      const { foes } = play(match, leader, move, [
        [one, nearer],
        [zaku, farther],
      ]);
      for (const foe of foes) {
        expect(foe).toMatchObject({ queued: true, held: false });
        expect(foe.total).toBeGreaterThan(0);
      }
    },
  );

  // A hit handler whose reaction ends by itself holds no one: Ryuko's Air Drill
  // (its handler, 209 + 12, applies the drill's fall, 56) still drills every
  // fighter it reaches, and its move names no victim.
  it('keeps the Air Drill, whose hit handler holds no one, on every fighter it reaches', () => {
    const { match, one, leader, zaku } = crowd();
    const foes = [leader, zaku];
    const life = foes.map((f) => f.hp);
    Object.assign(one, { x: 1000, y: -100, facing: 1 as const });
    enter(match, one, RYUKO.airDrill, 22);
    for (const [i, f] of foes.entries()) {
      Object.assign(f, { x: 1120 + i * 30, y: 0, facing: -1 as const });
      match.action(f, 'idle', true);
      f.hitStop = 20;
    }
    for (let tick = 0; tick < 300; tick++) {
      match.step({}, {});
      expect(one.grabbed).toBeNull();
    }
    for (const [i, f] of foes.entries())
      expect(life[i]! - f.hp, f.who).toBeGreaterThan(0);
  });

  // A shot of the grabber's in flight as his move catches a fighter hits whom it
  // reaches, on the tick of the catch and after.
  it('lets a shot of the grabber’s hit another while he holds his victim', () => {
    const run = (spawnAt: number, victim: number) => {
      const { match, one, leader, zaku } = crowd();
      Object.assign(leader, { x: 1000, y: 0, facing: 1 as const });
      strike(match, leader, RYUKO.grab);
      for (const [f, gap] of [
        [one, victim],
        [zaku, 350],
      ] as const) {
        Object.assign(f, { x: 1000 + gap, y: 0, facing: -1 as const });
        match.action(f, 'idle', true);
        f.hitStop = 30;
      }
      const life = zaku.hp;
      let caught = -1;
      for (let tick = 0; tick < 60; tick++) {
        if (tick === spawnAt)
          spawn(match, 1, RYUKO.axe, { x: zaku.x - 30, y: -80 });
        match.step({}, {});
        if (caught < 0 && leader.grabbed) caught = tick;
      }
      return { caught, lost: life - zaku.hp };
    };
    // With no one caught, the axe hits ZAKU on either tick.
    expect(run(0, OUT_OF_REACH)).toEqual({ caught: -1, lost: 30 });
    expect(run(1, OUT_OF_REACH)).toEqual({ caught: -1, lost: 30 });
    // The Chuck catches the 1P on its first tick.
    expect(run(0, 100)).toEqual({ caught: 0, lost: 30 });
    expect(run(1, 100)).toEqual({ caught: 0, lost: 30 });
  });

  // The shot may be of the same command as the grab, or both of none.
  it.each([0, 6])(
    'spends an axe an earlier move threw on the bystander it hits, both moves of entry %i',
    (entry) => {
      const { match, one, leader, zaku } = crowd();
      for (const [f, x] of [
        [leader, 1000],
        [one, 400],
        [zaku, 1500],
      ] as const) {
        match.action(f, 'idle', true);
        const facing: -1 | 1 = f === leader ? 1 : -1;
        Object.assign(f, { x, y: 0, facing, hitStop: f === leader ? 0 : 500 });
      }
      enter(match, leader, RYUKO.axeThrow);
      leader.entry = entry;
      for (let t = 0; t < 40 && !objects(match, RYUKO.axe, 1).length; t++)
        match.step({}, {});
      const [axe] = objects(match, RYUKO.axe, 1);
      while (axe!.x < 1250) match.step({}, {});
      // The axe flies above a ZAKU on the floor.
      zaku.y = -80;
      match.action(leader, 'idle', true);
      Object.assign(one, { x: leader.x + 100, y: 0 });
      strike(match, leader, RYUKO.grab);
      leader.entry = entry;
      const life = zaku.hp;
      for (let t = 0; t < 100 && zaku.hp === life; t++) match.step({}, {});
      expect(leader.grabbed).toBe(one);
      expect(life - zaku.hp).toBe(30);
      expect(axe!.connected).toBe(true);
    },
  );

  it('keeps a strike on every fighter it reaches', () => {
    const { match, one, leader, zaku } = crowd();
    const foes = [leader, zaku];
    const life = foes.map((f) => f.hp);
    Object.assign(one, { x: 1000, y: 0, facing: 1 as const });
    strike(match, one, RYUKO.punch);
    for (const [i, f] of foes.entries()) {
      Object.assign(f, { x: 1070 + i * 20, y: 0, facing: -1 as const });
      match.action(f, 'idle', true);
      f.hitStop = 20;
    }
    match.step({}, {});
    for (const [i, f] of foes.entries())
      expect(life[i]! - f.hp, f.who).toBeGreaterThan(0);
  });

  // The victim is the move's alone: once the move is over, his next blow
  // reaches anyone again (a `grabbed` left set would make it pass through all
  // but the old victim).
  it('forgets its victim when the move ends, so the next blow hits another', () => {
    const { match, one, leader, zaku } = crowd();
    const { foes } = play(match, leader, RYUKO.grab, [
      [one, 100],
      [zaku, OUT_OF_REACH],
    ]);
    expect(foes[0]).toMatchObject({ held: true });
    expect(leader.action).not.toBe('script');
    expect(leader.grabbed).toBeNull();
    one.x = leader.x - leader.facing * 600;
    Object.assign(zaku, {
      x: leader.x + leader.facing * 70,
      y: 0,
      facing: -leader.facing as -1 | 1,
    });
    match.action(zaku, 'idle', true);
    zaku.hitStop = 20;
    const life = zaku.hp;
    strike(match, leader, RYUKO.punch);
    match.step({}, {});
    expect(life - zaku.hp).toBeGreaterThan(0);
  });
});

describe('CHAOS kill rewards', () => {
  const prepareReward = (match: Match) => {
    const [one, victim] = match.fighters;
    const ally = match.fighters.at(-1)!;
    ally!.present = true;
    for (const f of [one!, ally!]) {
      f.hp = 100;
      f.power = 0;
      f.stock = 0;
    }
    return { one: one!, victim: victim!, ally: ally! };
  };

  const setAward = (match: Match, f: Fighter, award: 0 | 1 | 2 | 3) => {
    const slots = (match as unknown as { slots: (Slot | null)[] }).slots;
    const index = match.fighters.indexOf(f);
    const slot = slots[index];
    if (!slot) throw new Error(`no slot for fighter ${index}`);
    slots[index] = {
      ...slot,
      flags: (slot.flags & ~0x180) | (award << 7),
    };
  };

  it('pays no reward for a nonlethal hit', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    victim.x = one.x + 150;
    victim.facing = -1;
    one.facing = 1;
    ally.x = one.x - 900;
    for (const f of match.enemiesOfOne) if (f !== victim) f.x = one.x + 900;
    strike(match, one, RYUKO.punch);
    match.step();
    match.step();
    expect(one.hits).toBe(1);
    expect([one.hp, ally.hp, ally.power]).toEqual([100, 100, 0]);
  });

  it('pays the victim slot’s KO award to both player-side fighters and the striking player in parallel', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    knockOut(match, victim, one);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([
      200, 20, 150, 10,
    ]);
  });

  it('pays the player-side award and the striking companion’s original award in parallel', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    knockOut(match, victim, ally);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([
      150, 10, 200, 20,
    ]);
  });

  it('pays the player side and an enemy striker in parallel', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    const enemy = match.enemiesOfOne.find((f) => f.present && f !== victim)!;
    enemy.hp = 100;
    enemy.power = 0;
    enemy.stock = 0;
    knockOut(match, victim, enemy);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([
      150, 10, 150, 10,
    ]);
    expect([enemy.hp, enemy.power]).toEqual([150, 10]);
  });

  it('pays the player side when no striker is named', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    victim.hp = 0;
    victim.caught = null;
    (
      match as unknown as { knockOut(f: Fighter, wasOut: boolean): void }
    ).knockOut(victim, false);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([
      150, 10, 150, 10,
    ]);
  });

  it('does not pay a waiting native ally', () => {
    const match = open();
    toFight(match);
    const [one, victim] = match.fighters;
    const ally = match.fighters.at(-1)!;
    expect(ally.present).toBe(false);
    for (const f of [one!, ally]) {
      f.hp = 100;
      f.power = 0;
      f.stock = 0;
    }
    knockOut(match, victim!, one!);
    expect([one!.hp, one!.power, ally.hp, ally.power]).toEqual([
      200, 20, 100, 0,
    ]);
  });

  it('does not pay a summoned player-side ally', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    const summon = match.summon('zaku', 1)!;
    expect(summon).toBeTruthy();
    summon.hp = 100;
    summon.power = 0;
    summon.stock = 0;
    knockOut(match, victim, one);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([
      200, 20, 150, 10,
    ]);
    expect([summon.hp, summon.power, summon.stock]).toEqual([100, 0, 0]);
  });

  it('pays nothing for a lane-final no-award slot, even with cheats and an enemy striker', () => {
    const match = open();
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      brHpPerKill: 255,
      brEnPerKill: 250,
    });
    toFight(match);
    const { one, ally } = prepareReward(match);
    const victim = match.fighters[match.battle!.chaos!.pairCount]!;
    victim.present = true;
    const enemy = match.enemiesOfOne.find((f) => f.present && f !== victim)!;
    enemy.hp = 100;
    enemy.power = 0;
    enemy.stock = 0;
    knockOut(match, victim, enemy);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([100, 0, 100, 0]);
    expect([enemy.hp, enemy.power]).toEqual([100, 0]);
  });

  it('pays the slot’s player award in parallel with the player-side share', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    setAward(match, victim, 1);
    const enemy = match.enemiesOfOne.find((f) => f.present && f !== victim)!;
    enemy.hp = 100;
    enemy.power = 0;
    enemy.stock = 0;
    knockOut(match, victim, enemy);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([
      200, 20, 150, 10,
    ]);
    expect([enemy.hp, enemy.power]).toEqual([100, 0]);
  });

  it('pays only the original striker award on a boss’s CHAOS', () => {
    const match = open('zenka');
    toFight(match);
    const [one, victim] = match.fighters;
    Object.assign(one!, { hp: 100, power: 0, stock: 0 });
    expect(match.fighters.some((f, i) => i > 0 && !match.hostile(0, i))).toBe(
      false,
    );
    knockOut(match, victim!, one!);
    expect([one!.hp, one!.power]).toEqual([150, 10]);
  });

  it('pays only an enemy striker’s original award on a boss’s CHAOS', () => {
    const match = open('zenka');
    toFight(match);
    const [one, victim] = match.fighters;
    Object.assign(one!, { hp: 100, power: 0, stock: 0 });
    const enemy = match.enemiesOfOne.find((f) => f.present && f !== victim)!;
    Object.assign(enemy, { hp: 100, power: 0, stock: 0 });
    knockOut(match, victim!, enemy);
    expect([one!.hp, one!.power]).toEqual([100, 0]);
    expect([enemy.hp, enemy.power]).toEqual([150, 10]);
  });

  it('pays nothing when the victim award bits are 3', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    setAward(match, victim, 3);
    knockOut(match, victim, one);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([100, 0, 100, 0]);
  });

  it.each(['player', 'companion', 'enemy'] as const)(
    'applies positive cheat overrides once per kill for 1P on a %s-striker KO',
    (kind) => {
      const match = open();
      match.useCheats({
        ...DEFAULT_CHEATS,
        enabled: true,
        brHpPerKill: 75,
        brEnPerKill: 20,
      });
      toFight(match);
      const { one, victim, ally } = prepareReward(match);
      const enemy = match.enemiesOfOne.find((f) => f.present && f !== victim)!;
      enemy.hp = 100;
      enemy.power = 0;
      enemy.stock = 0;
      const striker =
        kind === 'player' ? one : kind === 'companion' ? ally : enemy;
      knockOut(match, victim, striker);
      expect([one.hp, one.power, one.stock]).toEqual([175, 20, 0]);
      expect([ally.hp, ally.power, ally.stock]).toEqual(
        kind === 'companion' ? [200, 20, 0] : [150, 10, 0],
      );
      expect([enemy.hp, enemy.power, enemy.stock]).toEqual(
        kind === 'enemy' ? [150, 10, 0] : [100, 0, 0],
      );
    },
  );

  it('applies positive overrides once when the slot award names 1P', () => {
    const match = open();
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      brHpPerKill: 75,
      brEnPerKill: 20,
    });
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    setAward(match, victim, 1);
    const enemy = match.enemiesOfOne.find((f) => f.present && f !== victim)!;
    enemy.hp = 100;
    enemy.power = 0;
    enemy.stock = 0;
    knockOut(match, victim, enemy);
    expect([one.hp, one.power]).toEqual([175, 20]);
    expect([ally.hp, ally.power]).toEqual([150, 10]);
    expect([enemy.hp, enemy.power]).toEqual([100, 0]);
  });

  it('keeps parallel source awards when per-kill cheats stay at game defaults', () => {
    const match = open();
    match.useCheats({ ...DEFAULT_CHEATS, enabled: true });
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    knockOut(match, victim, one);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([
      200, 20, 150, 10,
    ]);
  });

  it('applies an HP override once while blank EN keeps both source shares', () => {
    const match = open();
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      brHpPerKill: 75,
    });
    toFight(match);
    const { one, victim } = prepareReward(match);
    knockOut(match, victim, one);
    expect([one.hp, one.power]).toEqual([175, 20]);
  });

  it('lets zero cheat overrides suppress only 1P’s player-side share', () => {
    const match = open();
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      brHpPerKill: 0,
      brEnPerKill: 0,
    });
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    const enemy = match.enemiesOfOne.find((f) => f.present && f !== victim)!;
    knockOut(match, victim, enemy);
    expect([one.hp, one.power, one.stock]).toEqual([100, 0, 0]);
    expect([ally.hp, ally.power, ally.stock]).toEqual([150, 10, 0]);
  });

  it('lets zero cheat overrides suppress both parallel 1P receipts', () => {
    const match = open();
    match.useCheats({
      ...DEFAULT_CHEATS,
      enabled: true,
      brHpPerKill: 0,
      brEnPerKill: 0,
    });
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    knockOut(match, victim, one);
    expect([one.hp, one.power, one.stock]).toEqual([100, 0, 0]);
    expect([ally.hp, ally.power]).toEqual([150, 10]);
  });

  it('does not pay a downed native ally', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    ally.downed = true;
    ally.hp = 0;
    knockOut(match, victim, one);
    expect([one.hp, one.power]).toEqual([200, 20]);
    expect([ally.hp, ally.power, ally.stock]).toEqual([0, 0, 0]);
  });

  it('does not pay the shared award to a downed 1P', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    one.downed = true;
    one.hp = 0;
    knockOut(match, victim, ally);
    expect([one.hp, one.power, one.stock]).toEqual([0, 0, 0]);
    expect([ally.hp, ally.power]).toEqual([200, 20]);
  });

  it('keeps a downed 1P’s original award to EN without restoring life', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    one.downed = true;
    one.hp = 0;
    setAward(match, victim, 1);
    const enemy = match.enemiesOfOne.find((f) => f.present && f !== victim)!;
    Object.assign(enemy, { hp: 100, power: 0, stock: 0 });
    knockOut(match, victim, enemy);
    expect([one.hp, one.power, one.downed]).toEqual([0, 10, true]);
    expect([ally.hp, ally.power]).toEqual([150, 10]);
    expect([enemy.hp, enemy.power]).toEqual([100, 0]);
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
