import { describe, expect, it } from 'vitest';
import type { Who } from './characters';
import type { Match } from './match';
import { seatsOf } from './matchSeats';

// A plain match: only the fighters and the hostility the seat rows read.
const matchOf = (
  rows: {
    who: Who;
    hp: number;
    maxHp: number;
    present: boolean;
    downed: boolean;
    hostile?: boolean;
  }[],
) => {
  const fighters = rows.map((row) => ({
    who: row.who,
    hp: row.hp,
    maxHp: row.maxHp,
    present: row.present,
    downed: row.downed,
    enemies: 0,
  }));
  rows.forEach((row, i) => {
    if (row.hostile) fighters[0]!.enemies |= 2 ** i;
  });
  return {
    fighters,
    hostile: (_owner: number, other: number) =>
      Boolean(fighters[0]!.enemies & (2 ** other)),
  } as unknown as Match;
};

describe('seatsOf', () => {
  it('rows every fighter in order with only its key, side, life and state', () => {
    const match = matchOf([
      { who: 'ryuko', hp: 400, maxHp: 510, present: true, downed: false },
      { who: 'kiki', hp: 0, maxHp: 490, present: true, downed: true },
      {
        who: 'chung',
        hp: 300,
        maxHp: 300,
        present: true,
        downed: false,
        hostile: true,
      },
      // A repeated key keeps its own row, distinguishable by position.
      {
        who: 'chung',
        hp: 300,
        maxHp: 300,
        present: false,
        downed: false,
        hostile: true,
      },
      // A retired body is one 'out' row, never a second row.
      {
        who: 'pachelo',
        hp: 0,
        maxHp: 1020,
        present: false,
        downed: true,
        hostile: true,
      },
      // A summon past the natives keeps its seat, on the player's side.
      { who: 'zoma', hp: 120, maxHp: 490, present: true, downed: false },
    ]);
    expect(seatsOf(match)).toEqual([
      { key: 'ryuko', side: 'player', hp: 400, maxHp: 510, state: 'present' },
      { key: 'kiki', side: 'ally', hp: 0, maxHp: 490, state: 'down' },
      { key: 'chung', side: 'hostile', hp: 300, maxHp: 300, state: 'present' },
      { key: 'chung', side: 'hostile', hp: 300, maxHp: 300, state: 'pending' },
      { key: 'pachelo', side: 'hostile', hp: 0, maxHp: 1020, state: 'out' },
      { key: 'zoma', side: 'ally', hp: 120, maxHp: 490, state: 'present' },
    ]);
  });

  it('reads the first two CHAOS rows after 1P as the pair-lane seats', () => {
    const match = matchOf([
      { who: 'ryuko', hp: 510, maxHp: 510, present: true, downed: false },
      {
        who: 'kiki',
        hp: 490,
        maxHp: 490,
        present: true,
        downed: false,
        hostile: true,
      },
      {
        who: 'chung',
        hp: 300,
        maxHp: 300,
        present: false,
        downed: false,
        hostile: true,
      },
    ]);
    expect(
      seatsOf(match)
        .slice(1)
        .map((seat) => seat.key),
    ).toEqual(['kiki', 'chung']);
    expect(seatsOf(match).map((seat) => seat.state)).toEqual([
      'present',
      'present',
      'pending',
    ]);
  });
});
