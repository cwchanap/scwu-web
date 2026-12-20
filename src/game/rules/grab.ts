// Authored (B.R. CHAOS multi-catch): a grab catches one fighter, the nearest it
// reaches, and the move touches only him until it ends. The original's hit test
// gives a box every fighter it reaches that tick (0x40f0d0), and its hold ops
// keep only the one met last (+0xdef9, `Fighter.caught`), which a one-on-one
// never shows; in B.R. CHAOS a grab meets several. docs/evidence.md ("A grab
// meets one fighter") has the why, and what the rule costs.
//
// The contacts that stand: a move that has caught a victim (`grabbed`, the
// fighter its owner first caught with a grab of his own body) meets no one else
// until it ends, whatever its source (the body or an object) and whether the
// contact is a grab or a blow. Of the rest, every contact of a source with no
// grab contact (`grabs`: its box would grab the fighter it meets if he did not
// guard) stands, and a source that grabs keeps the one with the shortest
// `distance` (a tie goes to the later: a source's contacts are in seat order).
// The dropped contacts meet nothing, so no reaction, mark, damage or handler of
// theirs is ever read.
export function oneGrab<
  C extends {
    source: object;
    target: object;
    grabs: boolean;
    grabbed: object | null;
  },
>(contacts: readonly C[], distance: (contact: C) => number): C[] {
  const kept = contacts.filter(
    (contact) => !contact.grabbed || contact.target === contact.grabbed,
  );
  const grabbing = new Set<object>();
  for (const contact of kept) if (contact.grabs) grabbing.add(contact.source);
  const nearest = new Map<object, { contact: C; far: number }>();
  for (const contact of kept) {
    if (!grabbing.has(contact.source)) continue;
    const far = distance(contact);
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
