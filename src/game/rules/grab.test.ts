import { expect, it } from 'vitest';
import { leavesHeld, oneGrab, opensHold } from './grab';

// Authored (B.R. CHAOS multi-catch): a source that grabs meets one fighter, the
// nearest, grab or not; a move that has caught a victim meets only him, but for
// the splash of its objects.
const a = {};
const b = {};
type Fighter = object;
const contact = (
  source: object,
  at: number,
  grab: boolean,
  // The fighter hit, and the victim of the move the contact is of.
  { target = {}, grabbed = null as Fighter | null, splash = false } = {},
) => ({ source, target, at, grabs: grab, grabbed, splash });
const near = ({ at }: { at: number }) => Math.abs(at);

it('keeps the nearest of the contacts of a source that grabs, and drops the others', () => {
  const [one, two, three] = [
    contact(a, 130, true),
    contact(a, -90, true),
    contact(a, 200, true),
  ] as const;
  expect(oneGrab([one, two, three], near)).toEqual([two]);
  expect(oneGrab([three, two, one], near)).toEqual([two]);
});

it('keeps the later contact of a tie', () => {
  const [earlier, later] = [contact(a, 100, true), contact(a, -100, true)];
  expect(oneGrab([earlier!, later!], near)).toEqual([later]);
  const [first, second] = [contact(a, 100, true), contact(a, -100, false)];
  expect(oneGrab([first!, second!], near)).toEqual([second]);
  expect(oneGrab([second!, first!], near)).toEqual([first]);
});

it('meets the nearest contact of any kind: a guard half of no hold takes the grab as the hold does', () => {
  // A grab's guard half names a guard or 0, a contact that is not a grab: the
  // fighter that guards it is the one it meets when he stands nearest.
  const [guarding, free] = [contact(a, 100, false), contact(a, 130, true)];
  expect(oneGrab([guarding!, free!], near)).toEqual([guarding]);
  expect(oneGrab([free!, guarding!], near)).toEqual([guarding]);
  // And the free fighter, when he stands nearest, takes it with the one behind.
  const [behind, held] = [contact(a, 130, false), contact(a, 100, true)];
  expect(oneGrab([behind!, held!], near)).toEqual([held]);
  expect(oneGrab([held!, behind!], near)).toEqual([held]);
});

it('leaves every contact of a source with no grab contact', () => {
  const list = [
    contact(a, 50, false),
    contact(a, 130, false),
    contact(a, 60, false),
  ];
  expect(oneGrab(list, near)).toEqual(list);
});

it('keeps each source its own catch, and a source with no grab every contact', () => {
  const list = [
    contact(a, 50, false),
    contact(a, 130, true),
    contact(b, 160, true),
    contact(a, 60, true),
    contact(b, 40, false),
    contact(b, 150, true),
    contact(a, 70, false),
  ];
  // a's nearest is its 50, b's its 40: each source's other contacts go.
  expect(oneGrab(list, near)).toEqual([list[0], list[4]]);
  const strikes = [
    contact(a, 50, false),
    contact(b, 160, false),
    contact(a, 60, true),
    contact(b, 40, false),
    contact(a, 70, false),
  ];
  // Only a grabs: b's strikes all stand, a keeps its nearest, its 50.
  expect(oneGrab(strikes, near)).toEqual([strikes[0], strikes[1], strikes[3]]);
});

it('returns what it is given when each source meets one fighter', () => {
  const list = [contact(a, 10, true), contact(b, 20, true)];
  expect(oneGrab(list, near)).toEqual(list);
  expect(oneGrab([contact(a, 5, false)], near)).toEqual([contact(a, 5, false)]);
  expect(oneGrab([], near)).toEqual([]);
});

// A move that has caught a victim meets only him: its fighter's contacts carry
// him, as `grabbed`.
const victim = {};
const other = {};

it('drops a grab of a move on another fighter than the victim it has caught', () => {
  // OGI's 277 into 280: the re-armed grab box reaches both, the other nearer.
  const [him, bystander] = [
    contact(a, 15, true, { target: victim, grabbed: victim }),
    contact(a, 5, true, { target: other, grabbed: victim }),
  ];
  expect(oneGrab([him, bystander], near)).toEqual([him]);
  expect(oneGrab([bystander, him], near)).toEqual([him]);
  // Reaching only the other fighter, it meets nobody: the move keeps its one.
  expect(oneGrab([bystander], near)).toEqual([]);
});

it('a move with a victim meets nobody else, from any source, but for a splash', () => {
  // A throw's ending (KAY's 225 strike, Musashi's finishing box) on the
  // fighter beside the victim, held or let go, and an object's blow that is no
  // splash (a shock).
  const blow = contact(a, 65, false, { target: other, grabbed: victim });
  expect(oneGrab([blow], near)).toEqual([]);
  const shot = contact({}, 65, false, { target: other, grabbed: victim });
  expect(oneGrab([shot], near)).toEqual([]);
  const grab = contact({}, 65, true, {
    target: other,
    grabbed: victim,
    splash: true,
  });
  expect(oneGrab([grab], near)).toEqual([]);
  // His own contacts on the victim stand, a blow or a grab, whatever lies behind.
  const him = contact(a, 130, false, { target: victim, grabbed: victim });
  const again = contact(b, 130, true, { target: victim, grabbed: victim });
  expect(oneGrab([blow, him, shot, again, grab], near)).toEqual([him, again]);
});

it('keeps the splash of a move with a victim on everyone, him first where it grabs', () => {
  // ALPHA's SCC explosion, GON's KUREN blast: the bystander stands nearer.
  const near5 = contact(b, 5, false, {
    target: other,
    grabbed: victim,
    splash: true,
  });
  const him = contact(b, 60, false, {
    target: victim,
    grabbed: victim,
    splash: true,
  });
  expect(oneGrab([near5, him], near)).toEqual([near5, him]);
  // An object that grabs again keeps the victim, not the nearer bystander.
  const again = contact(b, 60, true, { target: victim, grabbed: victim });
  expect(oneGrab([near5, again], near)).toEqual([again]);
});

it('leaves another fighter’s move its own catch', () => {
  // `a`'s move has a victim, `b`'s has none: b's blow on the other stands.
  const mine = contact(a, 65, false, { target: other, grabbed: victim });
  const others = contact(b, 65, false, { target: other });
  expect(oneGrab([mine, others], near)).toEqual([others]);
});

it('takes a hit handler that holds whom it met for a hold opener, and one that plays a passing reaction for none', () => {
  // SUNEO's 316 and HISO's 305 apply the hold (30) to whom the shock met.
  expect(opensHold(316, 'suneo')).toBe(true);
  expect(opensHold(305, 'hiso')).toBe(true);
  // Ryuko's Air Drill handler applies the drill's fall (56), which ends by
  // itself; no handler, or one not exported, holds no one.
  expect(opensHold('209+12', 'ryuko')).toBe(false);
  expect(opensHold(0, 'ryuko')).toBe(false);
  expect(opensHold(undefined, 'suneo')).toBe(false);
});

it('reads an applied response as a hold when it leaves the victim waiting on the holder', () => {
  // The hold, the shock of a hold super, and a throw the victim plays from
  // his own timeline (Chuck OGI BALL, 62).
  expect([30, 33, 62].map(leavesHeld)).toEqual([true, true, true]);
  // The drill's fall and a plain hit end by themselves.
  expect([56, 1].map(leavesHeld)).toEqual([false, false]);
});
