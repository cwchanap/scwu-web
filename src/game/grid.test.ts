import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildGrid,
  cellOf,
  COLS,
  GRID,
  gridFighters,
  ORIGINAL_PLAYERS,
  ROWS,
  tileOrigin,
} from './grid';

describe('the select grid (HPA-1082)', () => {
  it('stands each original in the cell of its number, SHIN-Z on Z-MEGA’s', () => {
    const bare = buildGrid([]);
    expect(bare).toHaveLength(COLS * ROWS);
    bare.forEach((cell, i) => {
      const who = ORIGINAL_PLAYERS[i];
      if (who === 'zmega')
        expect(cell).toEqual({ base: 'zmega', form: 'shinz' });
      else if (who === null || who === 'shinz') expect(cell).toBeNull();
      else expect(cell).toEqual({ base: who });
    });
    expect(ORIGINAL_PLAYERS.indexOf('shinz')).toBe(33);
    expect(ORIGINAL_PLAYERS.indexOf('zmega')).toBe(31);
  });

  it('takes an authored seat as a free cell’s fighter, or an original’s second form', () => {
    // A seat on 3-TIMES's cell (29) is all a second form of theirs needs.
    const grid = buildGrid([
      ['shuwa', 29],
      ['toppa', 33],
    ]);
    expect(grid[29]).toEqual({ base: 'times', form: 'shuwa' });
    expect(grid[33]).toEqual({ base: 'toppa' });
    expect(gridFighters(grid).join(' ')).toContain(
      'masa times shuwa zenka zmega shinz alpha toppa zaku',
    );
  });

  it('reads nothing but authored.ts at runtime, so the Menu and the guide take no fighter data', () => {
    const source = readFileSync(new URL('./grid.ts', import.meta.url), 'utf8');
    expect(
      [...source.matchAll(/^import (?!type )[^;]*from '([^']+)'/gm)].map(
        (found) => found[1],
      ),
    ).toEqual(['./authored']);
  });

  it('finds a fighter’s cell in either form, and its tile on the sheets', () => {
    expect([cellOf('zmega'), cellOf('shinz')]).toEqual([31, 31]);
    expect(gridFighters().filter((who) => who === 'shinz')).toHaveLength(1);
    // SAIBA has taken the cell SHIN-Z left (HPA-1051).
    expect(GRID[33]).toEqual({ base: 'saiba' });
    // Odd columns sit 7 lower.
    expect([tileOrigin(0), tileOrigin(31)]).toEqual([
      [0, 0],
      [182, 213],
    ]);
  });
});
