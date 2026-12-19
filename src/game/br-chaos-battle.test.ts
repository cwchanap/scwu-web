import { describe, expect, it } from 'vitest';
import { animationDuration } from './animations';
import { CHARACTERS, desperationOf, twin } from './characters';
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
import { BOSS_SEATS, STAGE_ONE_POOL, STAGE_TWO_PAIRS } from './br-another';
import { brChaosBattle } from './br-chaos';
import { ROSTER } from './select';
import type { Slot } from './story';
import { RYUKO, knockOut, spawn, strike } from './testing';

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

const openWithPairLeader = (who: Who) => {
  const battle = structuredClone(brChaosBattle('ryuko', 7));
  battle.slots[0]!.player = ROSTER.indexOf(who);
  return Match.story('ryuko', battle, 0, undefined, undefined, true);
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
      ...BOSS_SEATS,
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
    expect(match.enemiesRemaining).toBe(45);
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
    expect(match.enemiesRemaining).toBe(45);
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
    expect(match.enemiesRemaining).toBe(45);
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
    settledKo(first!);
    match.step();
    expect(match.corpses[0]?.fighter).toBe(first);
    expect(match.enemy).not.toBe(1);
    expect(one!.caught).toBeNull();
    expect(watcher!.target).toBeNull();
    expect(watcher!.struckBy).toBeNull();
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
    ['ryuko', false, 48, 4, 52],
    ['ryuko', true, 47, 5, 52],
    ['zmega', false, 50, 3, 53],
    ['zmega', true, 49, 4, 53],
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
      // Z-MEGA's 17 pairs, then the 10 prelude seats, the 4 bosses and the
      // mate (RARIO) on the 1P's side.
      const pairs = match.battle!.chaos!.pairCount;
      const mate = pairs + 15;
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
      const last = 52;
      for (const other of [0, mate - 1]) {
        const expected = other === 0;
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
    ['ryuko', 46],
    ['zmega', 48],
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

  it('pays the victim slot’s KO award to both player-side fighters', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    knockOut(match, victim, one);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([
      150, 10, 150, 10,
    ]);
  });

  it('pays the same player-side award when the companion strikes', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    knockOut(match, victim, ally);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([
      150, 10, 150, 10,
    ]);
  });

  it('pays the player side rather than an enemy striker', () => {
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
    expect([enemy.hp, enemy.power]).toEqual([100, 0]);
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
      150, 10, 100, 0,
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
      150, 10, 150, 10,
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

  it('pays nothing when the victim award bits are 3', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    setAward(match, victim, 3);
    knockOut(match, victim, one);
    expect([one.hp, one.power, ally.hp, ally.power]).toEqual([100, 0, 100, 0]);
  });

  it.each(['player', 'companion', 'enemy'] as const)(
    'applies positive cheat overrides only to 1P on a %s-striker KO',
    (kind) => {
      const match = open();
      match.useCheats({
        ...DEFAULT_CHEATS,
        enabled: true,
        brHpPerKill: 255,
        brEnPerKill: 250,
      });
      toFight(match);
      const { one, victim, ally } = prepareReward(match);
      const enemy = match.enemiesOfOne.find((f) => f.present && f !== victim)!;
      const striker =
        kind === 'player' ? one : kind === 'companion' ? ally : enemy;
      knockOut(match, victim, striker);
      expect([one.hp, one.power, one.stock]).toEqual([355, 50, 2]);
      expect([ally.hp, ally.power, ally.stock]).toEqual([150, 10, 0]);
    },
  );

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

  it('does not pay a downed native ally', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    ally.downed = true;
    ally.hp = 0;
    knockOut(match, victim, one);
    expect([one.hp, one.power]).toEqual([150, 10]);
    expect([ally.hp, ally.power, ally.stock]).toEqual([0, 0, 0]);
  });

  it('does not pay a downed 1P', () => {
    const match = open();
    toFight(match);
    const { one, victim, ally } = prepareReward(match);
    one.downed = true;
    one.hp = 0;
    knockOut(match, victim, ally);
    expect([one.hp, one.power, one.stock]).toEqual([0, 0, 0]);
    expect([ally.hp, ally.power]).toEqual([150, 10]);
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
