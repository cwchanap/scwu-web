import { CHARACTERS } from './characters';
import type { Who } from './characters';

export { bytesOf, parsePack } from './packData';
export type { Pack, PackRange } from './packData';

// The boards the mode select's Chii signs show (docs/evidence.md, Globals):
// shipped in their own on-demand `mode-select` pack, loaded when ModeSelect
// opens and unloaded when it leaves. ZAKU's authored violet 8007 rides
// along as B.R. CHAOS's sign (HPA-770) and PAC-HELO's blank 8004 as the
// temporary B.R. LONG sign (HPA-1251) until HPA-1034's lettered sign
// replaces it; ZAKU's blank 8004 stays with his fighter pack.
export const MODE_SELECT_SIGNS: Partial<Record<Who, readonly number[]>> = {
  zaku: [8001, 8005, 8006, 8007],
  pachelo: [8001, 8004, 8005, 8006],
};
export const MODE_SELECT_SIGN_KEYS = Object.entries(MODE_SELECT_SIGNS).flatMap(
  ([who, images]) => (images ?? []).map((index) => `${who}-${index}`),
);

// The images and sounds each player's select-screen programs show and play
// (ops 0x0c and 0x03, select.ts), which load at start and stay; the rest of
// a player's load with the matches that seat it (whenReady).
export const selectAssets = Object.fromEntries(
  (Object.keys(CHARACTERS) as Who[]).map((who) => {
    const records = Object.values(
      CHARACTERS[who].select.actions as Record<string, number[][]>,
    ).flat();
    const used = (op: number, read: (r: number[]) => number) =>
      new Set(records.filter((r) => r[0] === op).map(read));
    return [
      who,
      {
        images: used(0x0c, (r) => (r[3] | (r[4] << 8)) & 8191),
        sounds: used(0x03, (r) => r[2] | (r[3] << 8)),
      },
    ];
  }),
) as Record<Who, { images: Set<number>; sounds: Set<number> }>;
