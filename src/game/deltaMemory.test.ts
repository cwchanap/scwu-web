import { describe, expect, it } from 'vitest';
import { hurtboxes } from './animations';
import type { Script } from './animations';
import { CHARACTERS, lifeOf, memoryOf, responseEffectsOf } from './characters';
import type { Who } from './characters';
import { basicOf, entriesOf, usesButton } from './commands';
import { Match } from './match';
import type { Input } from './matchTypes';
import { colorSwap } from './rules';
import { guardWalkUp } from './rules/guardwalk';
import { markPick, marksClosing, NEAREST } from './rules/marks';
import { moveLabel } from './rules/memory';
import {
  enter,
  filled,
  made,
  playing,
  RYUKO,
  scriptsOf,
  spawn,
} from './testing';

// DELTA's move memory, his catch and his tell (HPA-1009, Part 2): the rule is
// rules/memory.ts, tested apart from him in rules/memory.test.ts; here it is
// DELTA's own numbers (spec.json `memory`), his RIPOSTE, the crystals, and the
// rule against every fighter in the game. A meeting is one blow of the
// opponent's, pressed on its own through `Input.command` (an entry of the
// opponent's list) or a button, with DELTA's own inputs and the opponent
// placed `gap` web px away.
const RIPOSTE = 17060;
const SPARK = 17061;
// The slash across a learned shot or strike, which the rule spawns where it
// met him, and the swipe he plays after it from a plain stand.
const CUT = 17062;
const SWIPE = 17063;
// The hit effect of the riposte's blow (its response 7, effect 340).
const HIT = responseEffectsOf('delta')[7];
const MEMORY = memoryOf('delta')!;
const WALL = { raise: 17040, stance: 17041, walk: 17042 };
const WALL_STANCE = WALL.stance;
const E: Input = { ex: true };

interface Meeting {
  // The life he lost, and the life he had when the riposte began (nothing of
  // the blow had landed yet if it is the life he started with).
  lost: number;
  start: number;
  atRiposte: number | null;
  riposte: boolean;
  // The sounds he played (sound numbers of his export), his effects seen (the
  // spark and the slash), the longest the opponent was held, the life the
  // opponent lost, the actions the opponent played, whether his armour was on
  // while he riposted and while he swiped (the swipe played), and the most
  // ticks the slash was on screen.
  sounds: number[];
  effects: Set<number>;
  held: number;
  dealt: number;
  actions: Set<string>;
  armoured: boolean;
  swiped: boolean;
  swipeArmoured: boolean;
  slashTicks: number;
  // What DELTA played, each key as it began, the slashes spawned (each one
  // object), how many swipes he began and the most ticks one ran.
  played: unknown[];
  slashes: number;
  swipes: number;
  longestSwipe: number;
}

function arena(opponent: Who = 'ryuko', gap = 100) {
  const match = new Match('practice', false, 3, ['delta', opponent]);
  while (match.roundTicks <= match.fightTick) match.step({}, {});
  const [f, o] = match.fighters;
  // Both settle in neutral with nothing in the air.
  const settle = () => {
    for (let t = 0; t < 600; t++) {
      if (
        f.action === 'idle' &&
        o.action === 'idle' &&
        !f.pending &&
        !o.pending &&
        !(f.reaction & 8) &&
        !(o.reaction & 8) &&
        f.hitStop === 0 &&
        o.hitStop === 0 &&
        match.effects.every((e) => e.owner !== 1)
      )
        return;
      match.step({}, {});
    }
  };
  // The opponent presses `theirs` at tick `at` (0 on), DELTA `mine(t)`.
  const meet = (
    theirs: Input,
    {
      mine = () => ({}),
      at = 0,
      ticks = 200,
      away = gap,
      behind = false,
    }: {
      mine?: (t: number) => Input;
      at?: number;
      ticks?: number;
      away?: number;
      behind?: boolean;
    } = {},
  ): Meeting => {
    settle();
    // Every meeting starts with his full life: the blows of a few of them add
    // up to his crack at 30% (HPA-1010), which these do not look at.
    f.hp = lifeOf('delta');
    // Enough stock for a super, which costs the opponent's own, and a fresh
    // clock (SHUWA's lamp runs out in the time three meetings take).
    o.stock = o.maxStock;
    o.clock = null;
    o.x = f.x + (behind ? -away : away);
    if (behind) o.facing = 1;
    const meeting: Meeting = {
      lost: 0,
      start: f.hp,
      atRiposte: null,
      riposte: false,
      sounds: [],
      effects: new Set(),
      held: 0,
      dealt: 0,
      actions: new Set(),
      armoured: false,
      swiped: false,
      swipeArmoured: false,
      slashTicks: 0,
      played: [],
      slashes: 0,
      swipes: 0,
      longestSwipe: 0,
    };
    let slash = 0;
    let swipe = 0;
    const slashed = new Set<unknown>();
    const opponentLife = o.hp;
    for (let t = 0; t < ticks; t++) {
      match.step(mine(t), t === at ? theirs : {});
      for (const s of match.sounds)
        if (s.owner === 0) meeting.sounds.push(s.index);
      for (const e of match.effects)
        if (e.owner === 0 && (e.clip === SPARK || e.clip === CUT))
          meeting.effects.add(e.clip as number);
      slash = match.effects.some((e) => e.owner === 0 && e.clip === CUT)
        ? slash + 1
        : 0;
      meeting.slashTicks = Math.max(meeting.slashTicks, slash);
      for (const e of match.effects)
        if (e.owner === 0 && e.clip === CUT && !slashed.has(e)) {
          slashed.add(e);
          meeting.slashes++;
        }
      if (meeting.played.at(-1) !== playing(f)) meeting.played.push(playing(f));
      meeting.held = Math.max(meeting.held, o.hitStop);
      meeting.actions.add(playing(o) as string);
      if (f.action === 'script' && f.branch === RIPOSTE) {
        if (!meeting.riposte) meeting.atRiposte = f.hp;
        meeting.riposte = true;
        if (f.armour > 0) meeting.armoured = true;
      }
      if (f.action === 'script' && f.branch === SWIPE) {
        meeting.swiped = true;
        if (f.armour > 0) meeting.swipeArmoured = true;
        if (!swipe++) meeting.swipes++;
        meeting.longestSwipe = Math.max(meeting.longestSwipe, swipe);
      } else swipe = 0;
    }
    meeting.lost = meeting.start - f.hp;
    meeting.dealt = opponentLife - o.hp;
    return meeting;
  };
  return { match, f, o, settle, meet };
}

const PUNCH: Input = { punch: true };

describe('DELTA’s move memory (HPA-1009)', () => {
  it('has three slots and learns a move the second time he meets it, which the spec says and the match reads', () => {
    expect(MEMORY).toMatchObject({ slots: 3, learnAt: 2, tell: 'dark' });
    expect(CHARACTERS.delta.memory).toBe(MEMORY);
    expect(memoryOf('ryuko')).toBeUndefined();
  });

  it('notes a clean opener, learns it the second time with the chime, and catches it the third', () => {
    const { f, o, meet } = arena();
    const first = meet(PUNCH);
    expect(first.lost).toBeGreaterThan(0);
    expect(first.riposte).toBe(false);
    expect(filled(f)).toEqual([{ state: 'seen', label: 'PUNCH' }]);
    expect(first.sounds).not.toContain(MEMORY.chime);
    const second = meet(PUNCH);
    expect(second.lost).toBeGreaterThan(0);
    expect(second.riposte).toBe(false);
    expect(second.sounds).toContain(MEMORY.chime);
    expect(filled(f)).toEqual([{ state: 'learned', label: 'PUNCH' }]);
    // The third meets it learned: no damage, the clang, the attacker held
    // for 0.3 s, and RIPOSTE.
    const third = meet(PUNCH);
    expect(third.lost).toBe(0);
    expect(third.riposte).toBe(true);
    expect(third.atRiposte).toBe(third.start);
    expect(third.sounds[0]).toBe(MEMORY.clang);
    expect(third.sounds).not.toContain(MEMORY.chime);
    expect(third.held).toBe(30);
    expect(third.effects).toEqual(new Set([SPARK]));
    // RIPOSTE: 45 damage on the stand-in body he strikes (100% for RYUKO) and a
    // knockdown, never a guard reaction.
    expect(third.dealt).toBe(45);
    expect(third.actions.has('knockdown')).toBe(true);
    expect([...third.actions].some((a) => /guard|block/i.test(a))).toBe(false);
    expect(filled(f)).toEqual([{ state: 'learned', label: 'PUNCH' }]);
    expect(o.entry).toBe(0);
  });

  it('is empty at the start of each round', () => {
    const { match, f, meet } = arena();
    meet(PUNCH);
    expect(filled(f)).toHaveLength(1);
    (match as unknown as { nextRound(): void }).nextRound();
    expect(filled(match.fighters[0])).toEqual([]);
  });

  it('counts PUNCH, KICK and HIT UP as one move each, however the basic attack was done', () => {
    const { f, meet } = arena();
    meet(PUNCH);
    // A crouching punch and the opponent's own entry for it are the same move.
    meet({ punch: true, crouch: true });
    meet({ command: 19 });
    expect(filled(f)).toEqual([{ state: 'learned', label: 'PUNCH' }]);
    meet({ kick: true });
    meet({ hitUp: true });
    expect(filled(f).map((s) => s.label)).toEqual(['PUNCH', 'KICK', 'HIT UP']);
  });

  it('shows a skill as its name cut to seven letters', () => {
    const { f, meet } = arena();
    meet({ drill: true });
    expect(filled(f)).toEqual([{ state: 'seen', label: 'DRILL P' }]);
  });

  it('notes only the opener of a combo, nothing he guards, and never a throw', () => {
    // RYUKO's punch chain: the later hits land while he reels.
    const chain = arena();
    chain.settle();
    chain.o.x = chain.f.x + 100;
    const life = chain.f.hp;
    for (let t = 0; t < 80; t++)
      chain.match.step({}, t === 0 || t === 14 || t === 50 ? PUNCH : {});
    // Two hits landed (8, then the chain's 5 while he reeled), one is noted.
    expect(life - chain.f.hp).toBeGreaterThan(10);
    expect(filled(chain.f)).toEqual([{ state: 'seen', label: 'PUNCH' }]);
    // A blocked blow, any number of times.
    const guard = arena();
    for (let n = 0; n < 3; n++)
      guard.meet(PUNCH, { mine: () => ({ guard: true }), ticks: 60 });
    expect(guard.f.memory).toBeNull();
    // A throw (RYUKO's entry 18).
    const thrown = arena('ryuko', 40);
    for (let n = 0; n < 3; n++) {
      const meeting = thrown.meet({ throw: true });
      expect(meeting.lost, `throw ${n}`).toBeGreaterThan(0);
    }
    expect(thrown.f.memory).toBeNull();
  });

  // The command grabs: a hold that lands is no opener, whatever the entry
  // (a throw's own entry is the basic one the first test checks).
  it.each([
    ['sin', 5],
    ['kate', 13],
    ['rear', 7],
    ['yinan', 9],
  ] as [Who, number][])(
    'never notes %s’s command grab #%i, however often it lands',
    (who, entry) => {
      const a = arena(who, 40);
      for (let n = 0; n < 3; n++) {
        const meeting = a.meet({ command: entry });
        expect(meeting.lost, `${who} #${entry} grab ${n}`).toBeGreaterThan(0);
        expect(meeting.riposte, `${who} ${n}`).toBe(false);
      }
      expect(a.f.memory, `${who} #${entry}`).toBeNull();
    },
  );

  it('replaces the move he has gone longest without meeting with a fourth, and a catch counts as meeting it', () => {
    const { f, meet } = arena();
    meet(PUNCH);
    meet({ kick: true });
    meet({ hitUp: true });
    // A fourth takes the place of the punch (met longest ago).
    meet({ drill: true });
    expect(filled(f).map((s) => s.label)).toEqual([
      'DRILL P',
      'KICK',
      'HIT UP',
    ]);
    // The kick is the one gone longest now; meeting it again (learned) is a
    // catch, which counts, so the next new move takes the hit up's place.
    meet({ kick: true });
    expect(meet({ kick: true }).riposte).toBe(true);
    meet({ command: 9 });
    expect(filled(f).map((s) => s.label)).toEqual(['DRILL P', 'KICK', 'IORI']);
  });
});

describe('DELTA’s catch (HPA-1009)', () => {
  const learned = (opponent: Who = 'ryuko', gap = 100) => {
    const a = arena(opponent, gap);
    a.meet(PUNCH);
    a.meet(PUNCH);
    return a;
  };

  it('catches a learned move from either side, turning to the attacker', () => {
    const front = learned();
    const caught = front.meet(PUNCH);
    expect([caught.lost, caught.riposte]).toEqual([0, true]);
    expect(front.f.facing).toBe(1);
    const behind = learned();
    const back = behind.meet(PUNCH, { behind: true });
    expect([back.lost, back.riposte]).toEqual([0, true]);
    expect(back.held).toBe(30);
    expect(behind.f.facing).toBe(-1);
  });

  it.each([
    ['standing', () => ({})],
    ['walking forward', () => ({ right: true })],
    ['walking back', () => ({ left: true })],
    ['crouching', () => ({ crouch: true })],
    ['guarding', () => ({ guard: true })],
    ['guarding crouching', () => ({ guard: true, crouch: true })],
  ] as [string, () => Input][])('catches it while he is %s', (_, mine) => {
    const a = learned();
    const caught = a.meet(PUNCH, { mine, ticks: 60 });
    expect([caught.lost, caught.riposte]).toEqual([0, true]);
    expect(caught.atRiposte).toBe(caught.start);
  });

  it('catches it behind LANCE WALL, which he does not leave to be struck', () => {
    const a = learned();
    const caught = a.meet(PUNCH, { mine: () => E, at: 30, ticks: 90 });
    expect([caught.lost, caught.riposte]).toEqual([0, true]);
    // He was behind the wall when it arrived (the rule's own test).
    const b = learned();
    b.settle();
    b.o.x = b.f.x + 100;
    for (let t = 0; t < 30; t++) b.match.step(E, {});
    expect(guardWalkUp(b.f)).toBe(true);
    expect(playing(b.f)).toBe(WALL_STANCE);
  });

  it('does not make his riposte a move of his list: from behind LANCE WALL it is not noted as LANCE WALL by the other DELTA', () => {
    // A mirror: the riposte he starts behind the wall (entry 16) lands on the
    // other DELTA, whose memory must stay empty.
    const a = learned('delta');
    const caught = a.meet(PUNCH, {
      mine: () => ({ ex: true }),
      at: 30,
      ticks: 90,
    });
    expect([caught.lost, caught.riposte]).toEqual([0, true]);
    expect(caught.dealt).toBeGreaterThanOrEqual(45);
    expect(a.f.entry).toBe(0);
    expect(a.o.memory).toBeNull();
  });

  // LANCE WALL stands for as long as E is held (the ticket): a cut or a strike
  // turned aside leaves it up, and a catch, which he answers with the riposte,
  // gives it back when the riposte is over.
  describe('behind LANCE WALL', () => {
    it('cuts a learned shot and stays behind the wall, the slash alone, so the next unlearned blow is guarded', () => {
      const a = arena('ryuko', 300);
      a.meet({ axe: true });
      a.meet({ axe: true });
      expect(filled(a.f)).toEqual([{ state: 'learned', label: 'FIRE' }]);
      // Each meeting starts with his full life.
      const hp = lifeOf('delta');
      const cut = a.meet({ axe: true }, { mine: () => E, at: 30, ticks: 100 });
      // No swipe, no riposte: the wall rises and stands; the shot is gone.
      expect(cut.played).toEqual([WALL.raise, WALL.stance]);
      expect([cut.lost, cut.swiped, cut.riposte]).toEqual([0, false, false]);
      expect(cut.effects).toEqual(new Set([CUT]));
      expect(cut.slashes).toBe(1);
      expect(cut.sounds).toContain(MEMORY.cut);
      expect(a.f.hp).toBe(hp);
      expect(guardWalkUp(a.f)).toBe(true);
      expect(a.match.effects.some((e) => e.owner === 1 && e.entry)).toBe(false);
      // E held on: a blow he has not learned is guarded by the wall.
      a.o.x = a.f.x + 100;
      for (let t = 0; t < 60; t++) {
        a.match.step(E, t === 0 ? PUNCH : {});
        expect(guardWalkUp(a.f), `${t}`).toBe(true);
      }
      expect(a.f.hp).toBe(hp);
    });

    it('turns a learned strike from beyond the lance aside the same way, and cuts a shot from behind without turning', () => {
      const far = arena('delta', 330);
      far.meet({ command: 6 });
      far.meet({ command: 6 });
      const aside = far.meet(
        { command: 6 },
        { mine: () => E, at: 30, ticks: 100 },
      );
      expect(aside.played).toEqual([WALL.raise, WALL.stance]);
      expect([aside.swiped, aside.riposte, aside.slashes]).toEqual([
        false,
        false,
        1,
      ]);
      expect(guardWalkUp(far.f)).toBe(true);
      // A shot that comes from behind him is cut, and he does not turn: the
      // wall never turns to anyone (she comes round once it is up).
      const back = arena('ryuko', 300);
      back.meet({ axe: true });
      back.meet({ axe: true });
      // Mid-stage, so that there is room behind him.
      back.f.x = 700;
      const facing = back.f.facing;
      const cut = back.meet(
        { axe: true },
        {
          mine: (t) => {
            if (t === 25) {
              back.o.x = back.f.x - 300 * facing;
              back.o.facing = facing;
            }
            return E;
          },
          at: 30,
          ticks: 100,
        },
      );
      expect(cut.played).toEqual([WALL.raise, WALL.stance]);
      expect([cut.lost, cut.swiped, cut.slashes]).toEqual([0, false, 1]);
      expect(back.f.facing).toBe(facing);
      expect(guardWalkUp(back.f)).toBe(true);
    });

    it('catches with the riposte and raises the wall again when it is over, E still held, with no new press', () => {
      const a = learned();
      const caught = a.meet(PUNCH, { mine: () => E, at: 30, ticks: 170 });
      expect([caught.lost, caught.riposte]).toEqual([0, true]);
      expect(caught.dealt).toBeGreaterThanOrEqual(45);
      expect(caught.played).toEqual([
        WALL.raise,
        WALL.stance,
        RIPOSTE,
        'idle',
        WALL.raise,
        WALL.stance,
      ]);
      expect(guardWalkUp(a.f)).toBe(true);
      expect(a.f.memory!.walled).toBe(false);
      // The next blow, one he has not learned, is guarded by it.
      const hp = a.f.hp;
      a.o.x = a.f.x + 100;
      for (let t = 0; t < 40; t++)
        a.match.step(E, t === 0 ? { kick: true } : {});
      expect(a.f.hp).toBe(hp);
      expect(guardWalkUp(a.f)).toBe(true);
    });

    // The raise the rule queues is a pressed wall's: he is acting in it
    // (markActing, as a free state's command marks him), so the hold-back guard
    // of a fighter free in neutral does not work there, and a blow from behind
    // lands.
    it('raises it again as a pressed one is raised, acting: no hold-back guard in the raise, and a blow from behind lands', () => {
      const a = learned();
      a.settle();
      a.o.x = a.f.x + 100;
      let riposted = false;
      for (let t = 0; t < 300; t++) {
        a.match.step(E, t === 30 ? PUNCH : {});
        riposted ||= playing(a.f) === RIPOSTE;
        if (riposted && playing(a.f) === WALL.raise) break;
      }
      expect(playing(a.f)).toBe(WALL.raise);
      // As when E is pressed from a stand.
      const b = arena();
      b.settle();
      b.match.step(E, {});
      expect(playing(b.f)).toBe(WALL.raise);
      expect(a.f.reaction & 0xc).toBe(b.f.reaction & 0xc);
      expect(a.f.reaction & 0xc).toBe(4);
      // He holds back from the opponent, who stands up behind him and kicks.
      const hp = a.f.hp;
      Object.assign(a.o, {
        x: a.f.x - 100,
        facing: 1,
        action: 'idle',
        age: 0,
        reaction: 0,
      });
      enter(a.match, a.o, RYUKO.kick);
      for (let t = 0; t < 20; t++) a.match.step({ ex: true, right: true }, {});
      expect(a.f.hp).toBeLessThan(hp);
    });

    // The ticks around the end of the riposte, behind the wall: a learned shot
    // of the opponent's (an object of his, which meets him on the step it is
    // made) is answered the tick the riposte is over, when he is free and
    // nothing is queued for him, and lands the tick after, when the match has
    // queued the raise and his step has entered it (he is acting in it, not
    // free), as it lands on a raise he pressed. The tell shows what the shot
    // met: green after the step it was answered on, dark after each where it
    // lands, so there is no tick where he shows free and a learned move is not
    // answered.
    it('answers a learned shot the tick the riposte is over, lets it land in the raise the next, and the tell agrees on every tick', () => {
      const SHOT = 99005;
      scriptsOf('ryuko')[SHOT] = made(
        'ryuko',
        [30],
        [
          { t: 0, op: 'responses', ids: [1, 1, 2, 22, 23, 2] },
          {
            t: 0,
            op: 'box',
            slot: 0,
            x: 0,
            y: -100,
            w: 60,
            h: 60,
            kind: 3,
            damage: 10,
          },
        ],
      );
      // A learned DELTA behind the wall, E held from the first step, who catches
      // the opponent's punch (pressed on the 30th); `meet` has a shot meet him
      // on step `at`, `riposteOver` finds the step the riposte is over on.
      const behind = () => {
        const a = learned();
        a.settle();
        a.o.x = a.f.x + 100;
        return a;
      };
      const riposteOver = () => {
        const a = behind();
        let riposted = false;
        for (let t = 0; t < 200; t++) {
          a.match.step(E, t === 30 ? PUNCH : {});
          riposted ||= playing(a.f) === RIPOSTE;
          if (riposted && playing(a.f) !== RIPOSTE) return t;
        }
        throw new Error('no riposte');
      };
      // `after` is what he plays on each of the `ticks` steps after the shot's,
      // with `keys` held (E), and whether the wall is still owed to him then.
      const meet = (
        at: number,
        ticks = 0,
        keys: (t: number) => Input = () => E,
      ) => {
        const a = behind();
        let met;
        const after: { playing: unknown; walled: boolean | undefined }[] = [];
        for (let t = 0; t <= at + ticks; t++) {
          const hp = a.f.hp;
          const shot =
            t === at
              ? spawn(a.match, 1, SHOT, { x: a.f.x, y: 0, facing: -1 })
              : undefined;
          if (shot) shot.entry = 19;
          a.match.step(keys(t), t === 30 ? PUNCH : {});
          if (shot)
            met = {
              // The cut's sound, the shot gone and nothing lost.
              answered:
                a.match.sounds.some(
                  (s) => s.owner === 0 && s.index === MEMORY.cut,
                ) &&
                !a.match.effects.includes(shot) &&
                a.f.hp === hp,
              playing: playing(a.f),
              green: colorSwap(a.match, a.f) === undefined,
            };
          else if (t > at)
            after.push({ playing: playing(a.f), walled: a.f.memory!.walled });
        }
        if (!met) throw new Error('no shot');
        return { ...met, after, f: a.f };
      };
      try {
        const over = riposteOver();
        // Answered exactly where the tell shows him free after it.
        for (const d of [-2, -1, 0, 1, 2, 3]) {
          const { answered, green } = meet(over + d);
          expect(green, `${d}`).toBe(answered);
        }
        // In the riposte it lands (he is not free); the tick it is over he is
        // idle and answers; the next the raise is entered, and it lands there.
        expect(meet(over - 1)).toMatchObject({
          playing: RIPOSTE,
          answered: false,
        });
        expect(meet(over)).toMatchObject({ playing: 'idle', answered: true });
        expect(meet(over + 1)).toMatchObject({
          playing: WALL.raise,
          answered: false,
        });
        expect(meet(over + 2)).toMatchObject({
          playing: WALL.raise,
          answered: false,
        });
        // As on a raise he pressed: it is not free there either.
        const b = behind();
        const shot = spawn(b.match, 1, SHOT, { x: b.f.x, y: 0, facing: -1 });
        shot.entry = 19;
        const hp = b.f.hp;
        b.match.step(E, {});
        expect(playing(b.f)).toBe(WALL.raise);
        expect(b.f.hp).toBeLessThan(hp);
        expect(colorSwap(b.match, b.f)).toBeDefined();
        // The shot answered on the first idle tick queues the swipe, which he
        // plays for 18 ticks (over + 1 to over + 18) with the wall still owed
        // to him; he is idle on over + 19 (walking, with forward held), and the
        // raise is entered on over + 20, as the tick after the riposte's end
        // enters it, and the guard is up when its 10 ticks are played (over +
        // 30). Let go of E on that tick (and stay off it) and it does not come.
        const swiped = (keys: Input, release = false) => {
          const { after, f } = meet(over, 40, (t) =>
            release && t >= over + 20 ? {} : keys,
          );
          return { after: (d: number) => after[d - 1], f };
        };
        for (const [keys, stand, up] of [
          [E, 'idle', WALL.stance],
          [{ ex: true, right: true }, 'walk', WALL.walk],
        ] as const) {
          const { after, f } = swiped(keys);
          for (let d = 1; d <= 18; d++)
            expect(after(d), `${stand} ${d}`).toEqual({
              playing: SWIPE,
              walled: true,
            });
          expect(after(19), stand).toEqual({ playing: stand, walled: true });
          expect(after(20), stand).toEqual({
            playing: WALL.raise,
            walled: false,
          });
          expect(after(29), stand).toEqual({
            playing: WALL.raise,
            walled: false,
          });
          expect(after(30), stand).toEqual({ playing: up, walled: false });
          expect(guardWalkUp(f), stand).toBe(true);
        }
        const released = swiped(E, true);
        expect(released.after(19)).toEqual({ playing: 'idle', walled: true });
        expect(released.after(20)).toEqual({ playing: 'idle', walled: false });
        for (let d = 21; d <= 40; d++)
          expect(released.after(d).playing, `${d}`).toBe('idle');
        expect(guardWalkUp(released.f)).toBe(false);
        // A second catch while the wall is still owed (in that swipe: the
        // opponent is stood up in front of him and punches) keeps it owed: the
        // raise is entered the tick after the second riposte is over.
        const again = behind();
        let second = false;
        let end = -1;
        for (let t = 0; t < 400 && end < 0; t++) {
          if (t === over) {
            const shot = spawn(again.match, 1, SHOT, {
              x: again.f.x,
              y: 0,
              facing: -1,
            });
            shot.entry = 19;
          }
          if (t === over + 1)
            Object.assign(again.o, {
              x: again.f.x + 100,
              y: 0,
              vy: 0,
              facing: -1,
              action: 'idle',
              age: 0,
              reaction: 0,
            });
          const inSwipe = playing(again.f) === SWIPE;
          again.match.step(E, t === 30 || t === over + 2 ? PUNCH : {});
          if (inSwipe && playing(again.f) === RIPOSTE) second = true;
          if (second && playing(again.f) !== RIPOSTE) end = t;
        }
        expect(second).toBe(true);
        expect(playing(again.f)).toBe('idle');
        expect(again.f.memory!.walled).toBe(true);
        again.match.step(E, {});
        expect(playing(again.f)).toBe(WALL.raise);
      } finally {
        delete scriptsOf('ryuko')[SHOT];
      }
    });

    // The match reads E on the tick the riposte ends, not the tick before: let
    // go that tick, the wall does not rise (it would play out and drop).
    it('does not raise it again when E is let go on the tick the riposte is over', () => {
      const a = learned();
      let riposted = false;
      const mine = () => {
        riposted ||= playing(a.f) === RIPOSTE;
        return riposted && playing(a.f) === 'idle' ? {} : E;
      };
      const caught = a.meet(PUNCH, { mine, at: 30, ticks: 170 });
      expect([caught.lost, caught.riposte]).toEqual([0, true]);
      expect(caught.played).toEqual([WALL.raise, WALL.stance, RIPOSTE, 'idle']);
      expect(a.f.memory!.walled).toBe(false);
      expect(guardWalkUp(a.f)).toBe(false);
    });

    // How the wall is played: the match reads the keys on the tick the riposte
    // ends, so with forward or back held with E he is already walking by then.
    it.each([
      ['forward', { ex: true, right: true }, 'walk', WALL.walk],
      ['back', { ex: true, left: true }, 'backwalk', WALL.stance],
    ])(
      'raises the wall again when the riposte is over with E and %s held',
      (_, keys, walking, up) => {
        const a = learned();
        const caught = a.meet(PUNCH, { mine: () => keys, at: 30, ticks: 170 });
        expect([caught.lost, caught.riposte]).toEqual([0, true]);
        expect(caught.played).toEqual([
          WALL.raise,
          up,
          RIPOSTE,
          walking,
          WALL.raise,
          up,
        ]);
        expect(guardWalkUp(a.f)).toBe(true);
        expect(a.f.memory!.walled).toBe(false);
      },
    );

    it('does not raise it again when E is let go before the riposte is over, nor after a catch he made standing', () => {
      const a = learned();
      const released = a.meet(PUNCH, {
        mine: (t) => (t < 50 ? E : {}),
        at: 30,
        ticks: 170,
      });
      expect(released.played).toEqual([
        WALL.raise,
        WALL.stance,
        RIPOSTE,
        'idle',
      ]);
      expect(guardWalkUp(a.f)).toBe(false);
      // Standing, E held only after the riposte began: nothing raises it (it
      // was not up when the blow came), the key must be pressed.
      const b = learned();
      const standing = b.meet(PUNCH, {
        mine: (t) => (t >= 45 ? E : {}),
        at: 30,
        ticks: 170,
      });
      expect(standing.played).toEqual(['idle', RIPOSTE, 'idle']);
      expect(b.f.memory!.walled).toBe(false);
    });

    it('is still ended by a blow he takes from behind: E must be pressed again', () => {
      const a = learned();
      // He is struck in the riposte's last ticks by a blow he has not learned.
      const hit = a.meet(PUNCH, {
        mine: () => E,
        at: 30,
        ticks: 40,
      });
      expect(hit.riposte).toBe(true);
      a.f.pending = null;
      a.f.action = 'hit';
      for (let t = 0; t < 10; t++) a.match.step(E, {});
      expect(a.f.memory!.walled).toBe(false);
      expect(guardWalkUp(a.f)).toBe(false);
    });
  });

  describe('a volley', () => {
    it('is cut shot by shot with a slash each, and the swipe is not restarted: it holds him 18 ticks at a time and he acts between', () => {
      const a = arena('astroman', 400);
      a.meet({ command: 8 });
      a.meet({ command: 8 });
      expect(filled(a.f)).toEqual([{ state: 'learned', label: 'ASS GUN' }]);
      // His own punch pressed all the while, for the free ticks between.
      const volley = a.meet({ command: 8 }, { ticks: 200, mine: () => PUNCH });
      expect(volley.slashes).toBeGreaterThanOrEqual(3);
      expect(volley.longestSwipe).toBeLessThanOrEqual(18);
      expect(volley.played.some((k) => String(k).startsWith('178'))).toBe(true);
    });

    it('never holds him in the swipe for more than its own 18 ticks, however many shots arrive', () => {
      const a = arena('astroman', 400);
      a.meet({ command: 8 });
      a.meet({ command: 8 });
      const volley = a.meet({ command: 8 }, { ticks: 200 });
      expect(volley.lost).toBe(0);
      expect(volley.swipes).toBeGreaterThanOrEqual(1);
      expect(volley.longestSwipe).toBe(18);
      expect(volley.slashes).toBeGreaterThan(volley.swipes);
      expect(a.match.effects.some((e) => e.owner === 1 && e.entry)).toBe(false);
    });
  });

  it('does not stand a crouching DELTA up to cut a learned shot, or lower a guard: the slash alone', () => {
    const a = arena('ryuko', 300);
    a.meet({ axe: true });
    a.meet({ axe: true });
    const cut = a.meet(
      { axe: true },
      { mine: () => ({ crouch: true }), at: 30, ticks: 100 },
    );
    expect([cut.lost, cut.swiped, cut.riposte, cut.slashes]).toEqual([
      0,
      false,
      false,
      1,
    ]);
    expect(cut.effects).toEqual(new Set([CUT]));
    expect(String(a.f.action).startsWith('crouch')).toBe(true);
    expect(cut.played.every((k) => String(k).startsWith('crouch'))).toBe(true);
    // A guard held back is kept the same way.
    const guard = arena('ryuko', 300);
    guard.meet({ axe: true });
    guard.meet({ axe: true });
    const kept = guard.meet(
      { axe: true },
      { mine: () => ({ guard: true }), at: 30, ticks: 100 },
    );
    expect([kept.lost, kept.swiped, kept.slashes]).toEqual([0, false, 1]);
  });

  // What a caught, turned-aside or cut move would have entered on a hit never
  // starts: DELTA's LUNGE enters its contact stage (17011), which reads the next
  // G, and G then plays SPLIT (17012). Met a third time and turned aside, G
  // finds nothing. The first two meetings are the same sequence unlearned.
  it('ends a strike it turns aside: what it would have entered on a hit never starts', () => {
    const a = arena('delta', 330);
    const lunge = () => {
      a.settle();
      a.o.x = a.f.x + 330;
      const played = new Set<unknown>();
      for (let t = 0; t < 140; t++) {
        a.match.step(
          {},
          // One follow-up press. Mashing after recovery also teaches PUNCH.
          t === 0 ? { command: 6 } : t === 20 ? { punch: true } : {},
        );
        if (a.o.action === 'script') played.add(a.o.branch);
      }
      return played;
    };
    for (let n = 0; n < 2; n++) {
      const played = lunge();
      expect(played, `unlearned ${n}`).toContain(17011);
      expect(played, `unlearned ${n}`).toContain(17012);
    }
    expect(filled(a.f)).toEqual([{ state: 'learned', label: 'LUNGE' }]);
    const played = lunge();
    expect(played).toContain(17010);
    expect(played).not.toContain(17011);
    expect(played).not.toContain(17012);
  });

  it('counts a caught or turned-aside strike as meeting nothing: it opens no cancel window', () => {
    // The cancel counter (Fighter.contact) is armed by the strike's own box
    // and raised to 2 by a contact, which opens its chain's window.
    const raised = (
      a: ReturnType<typeof arena>,
      theirs: Input,
      gap: number,
    ) => {
      a.settle();
      a.o.x = a.f.x + gap;
      let most = 0;
      for (let t = 0; t < 30; t++) {
        a.match.step({}, t === 0 ? theirs : {});
        most = Math.max(most, a.o.contact);
      }
      return most;
    };
    // RYUKO's punch caught, and DELTA's own LUNGE turned aside.
    for (const [who, theirs, gap] of [
      ['ryuko', PUNCH, 100],
      ['delta', { command: 6 }, 330],
    ] as [Who, Input, number][]) {
      const a = arena(who, gap);
      expect(raised(a, theirs, gap), `${who} lands`).toBe(2);
      expect(raised(a, theirs, gap), `${who} learned`).toBe(2);
      expect(raised(a, theirs, gap), `${who} answered`).toBeLessThan(2);
    }
  });

  it('plays the riposte armoured, 150 reach, unguardable and with the attacker held through its blow', () => {
    const a = learned();
    const caught = a.meet(PUNCH);
    expect(caught.armoured).toBe(true);
    // Its box: 150 source px ahead (75 + 75), 45 damage, kind 0x43 (bit 0x40
    // is no guard): the exporter's script.
    const script = (
      CHARACTERS.delta as unknown as {
        scripts: Record<
          string,
          {
            events: {
              op: string;
              x?: number;
              w?: number;
              kind?: number;
              damage?: number;
            }[];
          }
        >;
      }
    ).scripts[`${RIPOSTE}`];
    const strike = script.events.find((e) => e.op === 'box' && e.w)!;
    expect(strike).toMatchObject({ x: 75, w: 75, kind: 0x43, damage: 45 });
    expect(strike.kind! & 0x40).toBe(0x40);
    // The blow opens on the 16th tick, inside the 30 the attacker is held.
    expect(caught.held).toBe(30);
    expect(caught.dealt).toBeGreaterThanOrEqual(45);
  });

  // Nothing avoids the riposte: the attacker it holds has a body in front of
  // the lance, however high he was when it caught him. RYUKO's punch with its
  // box moved down to where DELTA stands, from the heights at which the lance's
  // own box (375 canvas px up) no longer reaches the body his idle stance has
  // at his place. Returns whether DELTA riposted, the life he lost, the life the
  // attacker lost, and where the blow's hit effect appeared and the attacker was
  // then.
  const caughtAt = (height: number) => {
    const a = arena('ryuko', 100);
    a.settle();
    const high = JSON.parse(
      JSON.stringify(scriptsOf('ryuko')[RYUKO.punch]),
    ) as Script;
    for (const e of high.events)
      if (e.op === 'box' && e.w) e.y += (-100 - height) / 1.5 + 77;
    scriptsOf('ryuko')[99001] = high;
    try {
      a.f.memory = {
        slots: [{ who: 'ryuko', entry: 19, count: 2, met: 1 }],
        met: 1,
        burnt: 0,
        recall: 0,
      };
      a.o.x = a.f.x + 100;
      a.o.y = height;
      enter(a.match, a.o, 99001);
      a.o.entry = 19;
      const hp = [a.f.hp, a.o.hp];
      let riposted = false;
      let hit: { y: number; at: number } | undefined;
      for (let t = 0; t < 120; t++) {
        a.match.step({}, {});
        riposted ||= a.f.action === 'script' && a.f.branch === RIPOSTE;
        const shown = a.match.effects.find(
          (e) => e.owner === 0 && e.clip === HIT,
        );
        if (shown && !hit) hit = { y: shown.y, at: a.o.y };
      }
      return {
        riposted,
        lost: hp[0] - a.f.hp,
        dealt: hp[1] - a.o.hp,
        hit,
      };
    } finally {
      delete scriptsOf('ryuko')[99001];
    }
  };

  it.each([-250, -450, -900, -2000])(
    'lands the riposte on an attacker caught %i canvas px up',
    (height) => {
      const caught = caughtAt(height);
      expect(caught.riposted).toBe(true);
      expect([caught.lost, caught.dealt]).toEqual([0, 45]);
    },
  );

  // He keeps his own height as far as the lance's box reaches, so the blow's
  // spark is on him; it was at DELTA's waist, 130 px below a jump-in's feet,
  // when every attacker was brought down to the floor.
  it('shows the blow’s spark on a jump-in the lance reaches, not below him at the floor', () => {
    const caught = caughtAt(-270);
    expect(caught.riposted).toBe(true);
    const idle = hurtboxes('idle', 0, 'ryuko');
    const [top, bottom] = [
      Math.min(...idle.map((b) => (b.y - b.h) * 1.5)),
      Math.max(...idle.map((b) => (b.y + b.h) * 1.5)),
    ];
    const { y, at } = caught.hit!;
    expect(y).toBeGreaterThan(at + top);
    expect(y).toBeLessThan(at + bottom);
  });

  it('turns a learned strike from beyond the lance aside, with no riposte: the swipe, the slash and nothing else', () => {
    // DELTA's own LUNGE (the 6th entry) reaches 330 web px; the riposte's lance
    // reaches 225 canvas px (150 source px) along the floor, so a learned one
    // from there is turned aside.
    const a = arena('delta', 330);
    const [first, second, third] = [
      a.meet({ command: 6 }),
      a.meet({ command: 6 }),
      a.meet({ command: 6 }),
    ];
    expect([first.lost > 0, second.lost > 0]).toEqual([true, true]);
    expect(filled(a.f)).toEqual([{ state: 'learned', label: 'LUNGE' }]);
    expect(third.lost).toBe(0);
    expect(third.riposte).toBe(false);
    expect(third.held).toBe(0);
    expect(third.sounds[0]).toBe(MEMORY.clang);
    expect(third.swiped).toBe(true);
    expect(third.effects).toEqual(new Set([CUT]));
    // The same strike up close is caught.
    const near = arena('delta', 130);
    for (let n = 0; n < 2; n++) near.meet({ command: 6 });
    const caught = near.meet({ command: 6 });
    expect([caught.lost, caught.riposte]).toEqual([0, true]);
    expect(caught.swiped).toBe(false);
  });

  it('reads the giant as one move: THREE MINUTES is one entry, and the riposte hurts him for 45 and never knocks him down', () => {
    // SHUWA's giant form keeps the entry of the command that grew it, so its
    // chop and its stomp are the same move to DELTA, and a giant is held by
    // nothing (rules/giant.ts, formHolds): the blow lands, he stays standing.
    const a = arena('shuwa', 150);
    a.settle();
    a.o.stock = 3;
    // ↓→↓→K, read toward DELTA (the opponent faces left).
    const keys: Input[] = [
      { crouch: true },
      { left: true },
      { crouch: true },
      { left: true },
      { left: true, kick: true },
    ];
    for (let t = 0; a.o.form === null && t < 300; t++)
      a.match.step({}, t < 2 ? {} : (keys[(t - 2) >> 1] ?? {}));
    expect(a.o.form).not.toBeNull();
    const [first, second, third] = [
      a.meet(PUNCH),
      a.meet(PUNCH),
      a.meet(PUNCH),
    ];
    expect([first.lost > 0, second.lost > 0]).toEqual([true, true]);
    expect(filled(a.f)).toEqual([{ state: 'learned', label: 'THREE M' }]);
    expect([third.lost, third.riposte]).toEqual([0, true]);
    expect(third.dealt).toBe(45);
    expect(third.actions.has('knockdown')).toBe(false);
    expect(a.o.form).not.toBeNull();
  });

  it('cuts a learned shot in two: nothing happens to him, the shot is gone and he swipes', () => {
    const a = arena('ryuko', 300);
    a.meet({ axe: true });
    a.meet({ axe: true });
    expect(filled(a.f)).toEqual([{ state: 'learned', label: 'FIRE' }]);
    const cut = a.meet({ axe: true });
    expect(cut.lost).toBe(0);
    expect(cut.riposte).toBe(false);
    expect(cut.held).toBe(0);
    expect(cut.swiped).toBe(true);
    expect(cut.effects).toEqual(new Set([CUT]));
    expect(cut.sounds).toContain(MEMORY.cut);
    expect(a.match.effects.some((e) => e.owner === 1 && e.entry === 6)).toBe(
      false,
    );
  });

  it('shows the cut: an armoured swipe in his own drawings with the crystals lit, and a slash that stays up long enough to see', () => {
    const a = arena('ryuko', 300);
    for (let n = 0; n < 2; n++) a.meet({ axe: true });
    a.settle();
    expect(a.f.armour).toBe(0);
    a.o.x = a.f.x + 300;
    const shown: string[] = [];
    const swaps = new Set<string | undefined>();
    // The acting bits he has from the tick the swipe is queued through it: it
    // is no attack of his (only a catch marks him acting), so none.
    const acting = new Set<number>();
    let armoured = false;
    let slash = 0;
    let longest = 0;
    for (let t = 0; t < 120; t++) {
      a.match.step({}, t === 0 ? { axe: true } : {});
      const { pending } = a.f;
      if (pending && 'key' in pending && pending.key === SWIPE)
        acting.add(a.f.reaction & 0xc);
      if (a.f.action === 'script' && a.f.branch === SWIPE) {
        acting.add(a.f.reaction & 0xc);
        shown.push(`${playing(a.f)}`);
        armoured ||= a.f.armour > 0;
        swaps.add(colorSwap(a.match, a.f));
      }
      slash = a.match.effects.some((e) => e.owner === 0 && e.clip === CUT)
        ? slash + 1
        : 0;
      longest = Math.max(longest, slash);
    }
    // He plays the swipe, whole: a flick long enough to read.
    expect(shown.length).toBeGreaterThanOrEqual(12);
    expect(acting).toEqual(new Set([0]));
    expect(armoured).toBe(true);
    // His crystals read lit on the armoured drawing: he is free in the swipe.
    expect(swaps).toEqual(new Set([undefined]));
    // The slash: more than the old 8 ticks of a thin mark.
    expect(longest).toBeGreaterThanOrEqual(12);
  });

  it('lets a learned move land while he attacks', () => {
    const a = learned();
    // He has begun LOW CUT when their punch reaches him. He can still
    // be hit here, even with that punch learned.
    const hit = a.meet(PUNCH, {
      mine: (t) => (t === 8 ? { kick: true } : {}),
      at: 2,
    });
    expect(hit.played).toContain(186);
    expect(hit.lost).toBeGreaterThan(0);
    expect(hit.dealt).toBe(0);
    expect(hit.riposte).toBe(false);
    // The pause of an ordinary hit (10), not the catch's 30.
    expect(hit.held).toBeLessThan(30);
    expect(hit.sounds).not.toContain(MEMORY.clang);
  });

  it('lets a learned move land while he is launched, in the air and reeling', () => {
    const a = learned();
    // RYUKO's Hit Up (not learned) launches him high; his learned punch,
    // pressed at 128, arrives while he is still up there.
    a.settle();
    a.o.x = a.f.x + 100;
    let airborne = false;
    let lost = 0;
    for (let t = 0; t < 220; t++) {
      const before = a.f.hp;
      a.match.step({}, t === 0 ? { hitUp: true } : t === 128 ? PUNCH : {});
      if (t > 100 && a.f.hp < before) {
        lost += before - a.f.hp;
        airborne = a.f.y < 0 && (a.f.reaction & 8) !== 0;
      }
      expect(a.f.branch === RIPOSTE && a.f.action === 'script').toBe(false);
    }
    expect(lost).toBeGreaterThan(0);
    expect(airborne).toBe(true);
  });

  it('lets a learned shot land while he is in the air', () => {
    const a = arena('ryuko', 100);
    for (let n = 0; n < 2; n++) a.meet({ axe: true });
    a.settle();
    a.o.x = a.f.x + 100;
    let lost = 0;
    for (let t = 0; t < 220; t++) {
      const before = a.f.hp;
      a.match.step(
        {},
        t === 0 ? { hitUp: true } : t === 110 ? { axe: true } : {},
      );
      if (t > 100) lost += Math.max(0, before - a.f.hp);
    }
    expect(lost).toBe(30);
    expect(a.match.effects.some((e) => e.clip === CUT)).toBe(false);
  });
});

describe('DELTA’s tell (HPA-1009)', () => {
  it('shows both crystals green while he is free and dark while he is not', () => {
    const { match, f, settle } = arena();
    const swap = () => colorSwap(match, f);
    settle();
    // Free: standing, walking, crouching, guarding.
    for (const input of [
      {},
      { right: true },
      { left: true },
      { crouch: true },
      { guard: true },
    ] as Input[]) {
      for (let t = 0; t < 12; t++) match.step(input, {});
      expect([input, swap()]).toEqual([input, undefined]);
    }
    // Behind LANCE WALL.
    settle();
    for (let t = 0; t < 30; t++) match.step({ ex: true }, {});
    expect(guardWalkUp(f)).toBe(true);
    expect(swap()).toBeUndefined();
    // Attacking, in the air, reeling, down and getting up: dark.
    settle();
    const dark: string[] = [];
    const states = new Set<string>();
    match.step({ punch: true }, {});
    expect(f.action).toBe('script');
    expect(swap()).toBe('dark');
    settle();
    match.step({ jump: true }, {});
    for (let t = 0; t < 20; t++) {
      match.step({}, {});
      if (f.y < 0) expect(swap()).toBe('dark');
    }
    settle();
    f.x = 300;
    match.fighters[1].x = 400;
    for (let t = 0; t < 260; t++) {
      match.step({}, t === 0 ? { hitUp: true } : {});
      if (f.action !== 'idle') {
        states.add(f.action === 'script' ? 'script' : f.action);
        dark.push(`${f.action}:${swap()}`);
      }
    }
    expect(states).toContain('launchUp');
    expect(states).toContain('knockdown');
    expect(states).toContain('getUp');
    expect(new Set(dark.map((d) => d.split(':')[1]))).toEqual(
      new Set(['dark']),
    );
    settle();
    expect(swap()).toBeUndefined();
  });

  it('turns only his own crystals: no other fighter swaps, and the swap maps the drawings’ own colours', () => {
    const { match } = arena();
    for (const who of Object.keys(CHARACTERS) as Who[]) {
      if (who === 'delta') continue;
      const other = new Match('practice', false, 3, [who, 'ryuko']);
      expect(colorSwap(other, other.fighters[0]), who).toBeUndefined();
    }
    expect(match.fighters[1].who).toBe('ryuko');
  });
});

// Every fighter's own moves against his memory (HPA-1009): each one's basic
// attacks, one skill and one shot where it has them, met three times each:
// noted, learned with the chime, and then caught (the strike answered by
// RIPOSTE before a blow of it lands), turned aside (no riposte), or, for a
// shot or any other object, cut. The skills and shots are the first of each
// kind that connects from `gap` web px (the sweep of the roster that made the
// tables: every entry of every fighter was met three times), by entry number
// and name, so a change to a fighter's list shows here.
type Pick = [entry: number, name: string];
const SKILLS: Partial<Record<Who, Pick>> = {
  ryuko: [8, 'Drill Punch'],
  zoma: [6, 'DRAGON'],
  kiki: [4, "K'"],
  chung: [6, 'Dragon'],
  amiro: [7, 'Dragon'],
  anmc: [6, 'twis att'],
  giant: [7, 'H PUNCH'],
  suneo: [5, 'DRILL KNIEE'],
  yo: [2, 'HIDDEN'],
  sin: [9, 'WOLF att'],
  lizard: [6, 'Cross'],
  kay: [3, 'SUPER P'],
  dido: [1, 'Hidden300'],
  sakuya: [8, 'DRAGON KICK'],
  alex: [16, 'reflect'],
  sou: [12, 'MID SLASS'],
  hiso: [11, 'Dragon p'],
  erus: [10, 'INATUMA'],
  feng: [7, 'dragon'],
  sean: [13, 'Dragon'],
  gon: [11, 'DRAGON'],
  kate: [10, 'neko punch'],
  remu: [10, 'tatsumaki'],
  rear: [11, 'SAMA'],
  gigi: [5, 'Dragon'],
  sww: [4, 'Healing'],
  ogi: [12, 'Dragon'],
  ziro: [11, 'nataku K'],
  masa: [4, 'SHORYU'],
  times: [6, 'DASH'],
  zenka: [6, 'DRAGON'],
  zmega: [11, 'GIGA'],
  alpha: [13, 'NC START'],
  shinz: [11, 'GIGA'],
  zaku: [3, 'sp p'],
  pachelo: [5, 'roll'],
  golf: [2, 'SP K'],
  asura: [3, 'tatumaki'],
  ttro: [8, 'DASH K'],
  astroman: [7, 'Punch'],
  yinan: [2, 'R300'],
  aya: [5, 'SHO'],
  dora: [13, '機猫神天翔 HP'],
  rario: [4, 'DRAGON'],
  shuwa: [8, 'SHUWATCH'],
  toppa: [4, 'DRILL'],
  delta: [6, 'LUNGE'],
  fivetimes: [13, 'RED WAKE'],
  saiba: [8, 'CUT · CUT · GONE'],
};
const SHOTS: Partial<Record<Who, Pick>> = {
  ryuko: [5, 'hidden sup'],
  zoma: [5, 'g beam'],
  kiki: [2, 'MAGIC FIRE'],
  chung: [7, 'Fire ball'],
  amiro: [4, 'funnal'],
  anmc: [4, 'ball fire'],
  giant: [8, 'base ball'],
  suneo: [6, 'FIRE BALL'],
  yo: [6, 'Dragon'],
  lizard: [1, 'HIDDEN'],
  kay: [8, 'Fire'],
  dido: [8, 'fire'],
  sakuya: [12, 'FIRE'],
  alex: [7, 'haou'],
  sou: [15, 'Fire Kick'],
  hiso: [14, 'striker'],
  erus: [14, 'Coin'],
  feng: [1, 'EN300'],
  sean: [15, 'whip attack'],
  gon: [15, 'fire ball'],
  kate: [4, 'en300'],
  remu: [2, 'MINAMI'],
  rear: [16, 'Fire ball'],
  sww: [7, 'SUPER RSK'],
  ogi: [15, 'FIRE K'],
  ziro: [10, 'Fire Ball'],
  masa: [7, '3Fire'],
  times: [4, 'SHORYU'],
  zenka: [3, 'daisharin'],
  zmega: [14, 'Fire BALL'],
  shinz: [5, 'GAISA'],
  zaku: [2, 'Super K'],
  ttro: [3, 'EN300'],
  astroman: [8, 'ASS GUN'],
  aya: [9, 'FB'],
  rario: [6, 'HADO'],
  shuwa: [6, 'ULTRA SLASH'],
  toppa: [1, 'GIGA DRILL'],
  fivetimes: [4, 'COMET RISE'],
  saiba: [9, 'KURO · SHIRO · BOTH'],
};
// The fighters whose basic attack throws an object (their kick is a shot), and
// the one whose kick only reaches from farther.
const SHOT_BASICS = new Set(['times kick', 'fivetimes kick', 'zaku kick']);
const FAR_BASICS: Record<string, number> = { 'zaku kick': 140 };
// The practice dummy has no strike: its P takes 100 life with no blow.
const FIGHTERS = (Object.keys(CHARACTERS) as Who[]).filter(
  (who) => who !== 'training',
);

describe('DELTA’s move memory against every fighter (HPA-1009)', () => {
  // The three meetings of one move: noted, learned, then answered.
  const meetings = (
    who: Who,
    entry: number,
    label: string,
    how: 'body' | 'shot',
    gap = 100,
  ) => {
    const a = arena(who, gap);
    const input: Input = { command: entry };
    const first = a.meet(input);
    const second = a.meet(input);
    const third = a.meet(input);
    const name = `${who} #${entry} ${label}`;
    expect(first.lost, `${name} lands`).toBeGreaterThan(0);
    expect(first.riposte, name).toBe(false);
    expect(first.effects.size, name).toBe(0);
    expect(filled(a.f)).toEqual([{ state: 'learned', label }]);
    expect(second.sounds, `${name} learned`).toContain(MEMORY.chime);
    expect(first.sounds, `${name} seen only`).not.toContain(MEMORY.chime);
    if (how === 'body') {
      // Caught: the riposte began before any of the blow had landed.
      expect(third.riposte, `${name} caught`).toBe(true);
      expect(third.atRiposte, `${name} no damage`).toBe(third.start);
      expect(third.sounds[0], name).toBe(MEMORY.clang);
      expect(third.held, name).toBe(30);
      // The riposte lands on the held attacker, whatever his drawing shows.
      expect(third.dealt, `${name} answered`).toBeGreaterThan(0);
    } else {
      expect(third.lost, `${name} cut`).toBe(0);
      expect(third.riposte, name).toBe(false);
      expect(third.effects, name).toEqual(new Set([CUT]));
      expect(third.sounds, name).toContain(MEMORY.cut);
      expect(third.sounds, name).not.toContain(MEMORY.clang);
    }
  };

  it.each(FIGHTERS)(
    '%s: punch, kick and Hit Up, a skill and a shot',
    (who) => {
      const labels = { punch: 'PUNCH', kick: 'KICK', hitUp: 'HIT UP' } as const;
      for (const basic of ['punch', 'kick', 'hitUp'] as const) {
        // The fighter has the button (a few have no Hit Up, and no entry to meet).
        if (!usesButton(who, basic)) continue;
        const entry =
          entriesOf(who).findIndex((_, i) => basicOf(who, i + 1) === basic) + 1;
        expect(entry, `${who} ${basic}`).toBeGreaterThan(0);
        expect(moveLabel(who, entry)).toBe(labels[basic]);
        const key = `${who} ${basic}`;
        meetings(
          who,
          entry,
          labels[basic],
          SHOT_BASICS.has(key) ? 'shot' : 'body',
          FAR_BASICS[key],
        );
      }
      for (const [table, how] of [
        [SKILLS, 'body'],
        [SHOTS, 'shot'],
      ] as const) {
        const pick = table[who];
        if (!pick) continue;
        const [entry, name] = pick;
        expect(entriesOf(who)[entry - 1].name).toBe(name);
        meetings(
          who,
          entry,
          [...name.toUpperCase()].slice(0, 7).join('').trimEnd(),
          how,
        );
      }
    },
    60_000,
  );

  // The strikes that, at a 60 px gap, land 30 to 170 px away with a body that
  // has no hurtbox at that tick or only one at the feet (ZENKA's DRAGON has
  // none, DORA's #13 and SHIN-Z's SAMA only the feet): the review's sweep of
  // every entry of every fighter. All are inside the lance's reach, so each is
  // caught and the riposte lands on the held attacker; only one entry of the
  // whole roster (AYA's #6, which lands 247 px away) lands from beyond it. The
  // last three are caught as well but would not be answered without the
  // rule's other care: REMU's THUNDER P is pushed through him while held (he
  // keeps turned to the attacker), DORA's blow keeps boxes that would clash
  // with the riposte's (they go), and his rush's own guard against strikes
  // (HPA-973) does not hold against the riposte. A
  // move is met until it is learned (a many-hit move may be noted twice at
  // once), and then it is caught.
  it.each([
    ['zenka', 6, 'DRAGON'],
    ['kiki', 3, 'EN3 majic dance'],
    ['yinan', 4, 'EN Driver'],
    ['shinz', 12, 'SAMA'],
    ['asura', 1, 'Shinku TATU'],
    ['aya', 1, 'EN3'],
    ['dora', 13, '機猫神天翔 HP'],
    ['dora', 16, '(LP) 機猫神双槌'],
    ['dora', 8, '鬼神双乱槌 HP'],
    ['dora', 4, '覇神極突貫 HK'],
    ['dora', 15, '(HP) 機猫神双槌'],
    ['delta', 15, 'CRASH INTRUDE'],
    ['remu', 5, 'Thander p'],
    ['sww', 6, 'GOD DRAGON'],
    ['lizard', 3, 'dragon sp'],
    ['yo', 3, 'snake'],
    ['sakuya', 2, 'en300'],
    ['hiso', 3, 'en300'],
    ['sww', 3, 'EN300'],
    ['astroman', 2, 'SUPER P'],
  ] as [Who, number, string][])(
    'catches %s’s #%i %s at point blank, whatever body it has',
    (who, entry, name) => {
      expect(entriesOf(who)[entry - 1].name).toBe(name);
      const a = arena(who, 60);
      for (let n = 0; n < 3 && filled(a.f)[0]?.state !== 'learned'; n++)
        expect(
          a.meet({ command: entry }).lost,
          `${name} lands`,
        ).toBeGreaterThan(0);
      expect(filled(a.f)[0]).toMatchObject({ state: 'learned' });
      const caught = a.meet({ command: entry });
      expect(caught.riposte, `${name} caught`).toBe(true);
      expect(caught.atRiposte, `${name} no damage`).toBe(caught.start);
      expect(caught.held, name).toBeGreaterThanOrEqual(30);
      expect(caught.dealt, `${name} answered`).toBeGreaterThan(0);
    },
    30_000,
  );

  it('meets a skill of every fighter but the practice dummy, and a shot of all but nine', () => {
    expect(FIGHTERS.filter((who) => !SKILLS[who])).toEqual([]);
    // Six throw none; YINAN's, DORA's and DELTA's entries once taken for shots
    // are strikes of the body (turned aside only while the lance was tested
    // against hurtboxes), and are met at point blank below.
    expect(FIGHTERS.filter((who) => !SHOTS[who])).toEqual([
      'sin',
      'gigi',
      'alpha',
      'pachelo',
      'golf',
      'asura',
      'yinan',
      'dora',
      'delta',
    ]);
  });

  it('names DoraEmon’s basics as the cast’s: his HP, LK and HK', () => {
    expect([35, 38, 36].map((entry) => moveLabel('dora', entry))).toEqual([
      'PUNCH',
      'KICK',
      'HIT UP',
    ]);
    // DELTA's own Hit Up entry is called VAULT.
    expect(entriesOf('delta')[16].name).toBe('VAULT');
    expect(moveLabel('delta', 17)).toBe('HIT UP');
  });

  // A hit that lands while he is free is caught only the first time: the
  // objects and later hits of the move reach him in his riposte (not free)
  // and land as usual.
  // `holdBack` has DELTA (on the left, so back is left) hold back from the tick
  // the catch queued RIPOSTE on.
  const caughtMany = (
    who: Who,
    entry: number,
    name: string,
    holdBack = false,
  ) => {
    expect(entriesOf(who)[entry - 1].name).toBe(name);
    const a = arena(who, 100);
    for (let n = 0; n < 2; n++) a.meet({ command: entry });
    let caught = false;
    return a.meet(
      { command: entry },
      {
        mine: () => {
          const { pending } = a.f;
          caught ||= !!pending && 'key' in pending && pending.key === RIPOSTE;
          return holdBack && caught ? { left: true } : {};
        },
      },
    );
  };
  it.each([
    ['times', 6, 'DASH'],
    ['dora', 33, 'SP2 6LK'],
    ['kiki', 4, "K'"],
  ] as [Who, number, string][])(
    'catches the first of %s’s many-hit %s #%i',
    (who, entry, name) => {
      const caught = caughtMany(who, entry, name);
      expect(caught.riposte).toBe(true);
      expect(caught.atRiposte).toBe(caught.start);
      expect(caught.sounds[0]).toBe(MEMORY.clang);
    },
  );

  // TIMES's DASH has a later hit that reaches him (6 life, 50 ticks in, while he
  // ripostes). DORA's SP2 6LK and KIKI's K' have none in this setup: met
  // unlearned they take 12 or 30 and 20 from one hit, nothing after, so the
  // catch leaves nothing to land. He is acting in the riposte (a catch marks
  // him so), so holding back through it does not guard: the hit is a real one
  // (6 and the hit reaction, not the guard's chip).
  it.each([false, true])(
    'lets the later hit of TIMES’s DASH land in his riposte, holding back %s',
    (holdBack) => {
      const caught = caughtMany('times', 6, 'DASH', holdBack);
      expect(caught.riposte).toBe(true);
      expect(caught.atRiposte).toBe(caught.start);
      expect(caught.lost).toBe(6);
      expect(caught.played).toContain('hitRapid');
      expect(caught.played).not.toContain('blockRapid');
    },
  );

  // The objects of a move are the move's (Effect.entry), also the two that are
  // not made as its other objects are: a fuse's columns, which burn out a
  // second after the cast, and the bit that sticks in him, whose spawner is
  // the victim.
  describe('TOPPA’s FIRE IN THE HOLE and DRILL', () => {
    const FIRE = 2;
    const DRILL = 4;
    const BIT = 16070;
    // The back rim of her hole, which draws it until its mark closes.
    const HOLE = 16010;

    it('learns FIRE IN THE HOLE from its column, which carries the cast’s entry, and cuts it the third time', () => {
      expect(entriesOf('toppa')[FIRE - 1].name).toBe('FIRE IN THE HOLE');
      const a = arena('toppa', 100);
      // A hole under him, with its drawing (the closing script of which ends
      // it): the fuse burns a column out of every hole she has. A column closes
      // its hole as it ends, so after each cast, whether the column was cut
      // (the third) or played out, the hole is gone, and no pick finds it.
      const cast = () => {
        a.settle();
        const mark = { x: a.f.x };
        a.o.marks = [mark];
        spawn(a.match, 1, HOLE, { x: mark.x, y: 0 }).mark = mark;
        const met = a.meet({ command: FIRE }, { ticks: 220 });
        return {
          ...met,
          holeDrawn: a.match.effects.some((e) => e.mark === mark),
          marks: a.o.marks.length,
          pick: markPick(a.o, NEAREST, a.f.x, marksClosing(a.match.effects, 1)),
        };
      };
      const [first, second] = [cast(), cast()];
      for (const played of [first, second])
        expect([played.holeDrawn, played.marks, played.pick]).toEqual([
          false,
          0,
          undefined,
        ]);
      expect(first.lost).toBeGreaterThan(0);
      expect(first.riposte).toBe(false);
      expect(filled(a.f)).toEqual([
        { state: 'learned', label: moveLabel('toppa', FIRE) },
      ]);
      expect(second.sounds).toContain(MEMORY.chime);
      expect(first.sounds).not.toContain(MEMORY.chime);
      const third = cast();
      expect([third.lost, third.riposte]).toEqual([0, false]);
      expect(third.effects).toEqual(new Set([CUT]));
      expect(third.sounds).toContain(MEMORY.cut);
      expect([third.holeDrawn, third.marks, third.pick]).toEqual([
        false,
        0,
        undefined,
      ]);
    });

    it('gives the bit that sticks in him the attacker’s entry, not his own', () => {
      const a = arena('toppa', 100);
      a.settle();
      a.f.entry = 7;
      a.meet({ command: DRILL }, { ticks: 60 });
      const bit = a.match.effects.find((e) => e.clip === BIT);
      expect(bit).toBeDefined();
      expect(bit!.entry).toBe(DRILL);
    });
  });

  // A counter stance strikes back when it is struck: while DELTA attacks him
  // he is not free, so the counter-strike lands as usual however well he
  // knows it, and the riposte, which only answers a move that reaches him
  // free, never starts: nothing loops. DELTA's punch is pressed at tick 12,
  // while the stance is up: all but GIANT's and SWW's strike back at it (theirs
  // answers nothing of his, and is met all the same). Where the counter-strike
  // carries the stance's entry (KAY's, ALEX's, HISO's, KATE's and ERUS's) it
  // is noted and learned like any move; SAKUYA's and GON's are grabs, which
  // are never noted.
  it.each([
    ['giant', 6, false, false],
    ['kay', 6, true, true],
    ['sakuya', 7, true, false],
    ['alex', 12, true, true],
    ['hiso', 9, true, true],
    ['erus', 9, true, true],
    ['gon', 9, true, false],
    ['kate', 9, true, true],
    ['sww', 5, false, false],
  ] as [Who, number, boolean, boolean][])(
    'lets %s’s counter stance (#%i) strike back as it does against any fighter, with no loop',
    (who, entry, strikes, noted) => {
      expect(entriesOf(who)[entry - 1].name).toMatch(/counter/i);
      const a = arena(who, 100);
      for (let n = 0; n < 4; n++) {
        const m = a.meet(
          { command: entry },
          { mine: (t) => (t === 12 ? PUNCH : {}), ticks: 260 },
        );
        // The stance is struck and strikes back, whatever DELTA knows of it
        // by the third and fourth time, and he never answers.
        expect(m.lost > 0, `${who} ${n} strikes back`).toBe(strikes);
        expect(m.riposte, `${who} ${n}`).toBe(false);
        expect(m.effects.size, `${who} ${n}`).toBe(0);
      }
      expect(filled(a.f).some((s) => s.state === 'learned')).toBe(noted);
    },
  );
});
