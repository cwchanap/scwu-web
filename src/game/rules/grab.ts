import { exported, script } from '../animations';
import type { ObjectKey } from '../animations';
import { responsesOf, twinOf } from '../characters';
import type { Container } from '../characters';
import type { Effect, Fighter } from '../matchTypes';
import { RESPONSE_REACTIONS, ownTimeline } from '../matchReactions';

// Authored (B.R. CHAOS multi-catch): a grab catches one fighter, the nearest it
// reaches, and its owner's body touches only him until the move ends. The
// original's hit test gives a box every fighter it reaches that tick
// (0x40f0d0), and its hold ops keep only the one met last (+0xdef9, `Fighter.caught`), which a one-on-one
// never shows; in B.R. CHAOS a grab meets several. docs/evidence.md ("A grab
// meets one fighter") has the why, and what the rule costs.
//
// The contacts that stand: a move that has caught a victim (`grabbed`, the
// fighter its owner first caught with a grab of his own body) meets no one else
// until it ends, but for the `splash` of its objects: an explosion, a beam or a
// missile strikes every fighter it reaches (ALPHA's SCC, GON's KUREN), unless
// it grabs, or shocks a bystander who would wait on the move for good. Of the rest, every contact of a source with no
// grab contact (`grabs`: its box would grab the fighter it meets if he did not
// guard) stands, and a source that grabs keeps the one on the victim, or the
// one with the shortest `distance` (a tie goes to the later: a source's
// contacts are in seat order).
// The dropped contacts meet nothing, so no reaction, mark, damage or handler of
// theirs is ever read.
export function oneGrab<
  C extends {
    source: object;
    target: object;
    grabs: boolean;
    grabbed: object | null;
    splash: boolean;
  },
>(contacts: readonly C[], distance: (contact: C) => number): C[] {
  const kept = contacts.filter(
    (contact) =>
      !contact.grabbed ||
      contact.target === contact.grabbed ||
      (contact.splash && !contact.grabs),
  );
  const grabbing = new Set<object>();
  for (const contact of kept) if (contact.grabs) grabbing.add(contact.source);
  const nearest = new Map<object, { contact: C; far: number }>();
  for (const contact of kept) {
    if (!grabbing.has(contact.source)) continue;
    const far = contact.target === contact.grabbed ? -1 : distance(contact);
    const chosen = nearest.get(contact.source);
    if (!chosen || far <= chosen.far)
      nearest.set(contact.source, { contact, far });
  }
  return kept.filter(
    (contact) =>
      !grabbing.has(contact.source) ||
      nearest.get(contact.source)?.contact === contact,
  );
}

// Authored: whether an object is of the move its owner holds a victim with now,
// not a projectile an earlier move left in flight.
export const ofGrab = (e: Effect, owner: Fighter | undefined) =>
  Boolean(owner?.grabbed) && e.entry === owner?.entry;

// Authored (B.R. CHAOS multi-catch): a move whose hit handler (op 0x02 slot 2)
// holds whom it met, by op 0x07 or 0x14 on +0xdef9: SUNEO's 311 strikes with
// a shock (response 33, no grab) and its handler 316 applies the hold (30) to
// the fighter met last; HISO's 304 into 305 alike. Its strike opens a hold, so
// it is a grab to `oneGrab`, which lets it meet only the nearest. An op 0x07
// always holds; an op 0x14 holds when its reaction leaves the victim waiting on
// the holder (`leavesHeld`), and not when it only plays a reaction that ends by
// itself: Ryuko's Air Drill handler (209 + 12) applies the drill's fall (56)
// to every fighter the drill hits.
export function opensHold(handler: ObjectKey | 0 | undefined, who: Container) {
  if (!handler || !exported(handler, who)) return false;
  const { events } = script(handler, who);
  let found = holding.get(events);
  if (found === undefined) {
    found = events.some(
      (e) => e.op === 'hold' || (e.op === 'apply' && leavesHeld(e.response)),
    );
    holding.set(events, found);
  }
  return found;
}

// Whether a response applied by op 0x14 leaves its victim waiting on the
// holder: the hold (`superHeld`), the shock a hold super keeps him in, or a
// victim's own timeline (a throw like Chuck OGI BALL, 62), read on Ryuko's
// table as the hit test reads every fighter's.
export function leavesHeld(response: number) {
  const own = responsesOf('ryuko')[response];
  const action = RESPONSE_REACTIONS[twinOf('ryuko', own ?? 0) ?? 0]?.action;
  return (
    action === 'superHeld' ||
    action === 'shock' ||
    ownTimeline('ryuko', response) !== undefined
  );
}
const holding = new WeakMap<object, boolean>();
