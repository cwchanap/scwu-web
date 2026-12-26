// An authored fighter's settings: what the game's code reads of a fighter that
// has no original file besides its data (commands.ts keys, hud.ts lettering,
// select.ts cell ...), kept in the fighter's own spec (art/<key>/game/spec.json
// `game`, art/README.md) and written by the exporter to generated/authored.json
// (authored.py game_settings, which checks every setting and names the one a
// spec lacks), the one file read here, as it is. It is small, and
// vite.config.ts keeps it out of the data chunk, so the Menu and the
// instructions page read it (src/instructions/fighters.ts) without any
// fighter's data: this module imports no code at runtime, and must stay so.
import type { Authored, Original } from './characters';
import type { Control } from './matchTypes';
import type { Stage } from './stages';
import light from './generated/authored.json';

// The select screens a fighter opens in (select.ts selectable): VS single, and
// story mode when the spec names the route it runs (the export's scenario,
// game_settings). TEAM VS needs a card and a tile of the fighter's, which the
// export does not make.
export type SeatMode = 'single' | 'story';

export interface AuthoredSettings {
  // Its name as the Menu and the guide show it.
  name: string;
  // Its cell on the CHAR SELECT grid (grid.ts: its own, or the original's
  // whose second form it is), and the screens it opens in there.
  seat: number;
  // Its player number, 50 up: what story and B.R. data hold (select.ts
  // ROSTER), whatever cell it stands in.
  player: number;
  modes: SeatMode[];
  // The original fighter its body is built on. It plays that fighter's
  // reactions, so match.ts looks its shared styles up as this fighter's
  // (styleOf): guard slides, launch speeds, reaction power and KO shapes.
  donor: Original;
  // The image of its name lettering, which the exporter finds in the donor's
  // select programs (the HUD, the Menu and the guide show it).
  nameImage: number;
  // The command keys, in the order one is taken when several are pressed
  // together: the control and the command entry it enters (commands.ts).
  keys: [Control, number][];
  // Actions reachable directly from the exported command table. Workers
  // previews can still be serving an earlier export without this list.
  commandActions?: number[];
  // The command entry of its back dash.
  backDash: number;
  // The touch buttons' labels where they differ from the control's own.
  labels: Partial<Record<Control, string>>;
  // The scripts of its supers whose op 0x11 jumps into the desperation form at
  // its desperation mark (characters.ts SUPER_GATES).
  lowLifeSupers: string[];
  // Its home stage (HPA-1011): the stage a select-screen pick of it opens on
  // (not a story's or TEAM VS's), where it has one (spec.json `game.stage`; the exporter checks it is a stage
  // of the catalog).
  stage?: Stage;
  // Whether the fighter brings the wind to a match it is in (HPA-1051,
  // rules/wind.ts roundWind).
  wind?: boolean;
}

// Every authored fighter's settings. A fighter missing here, or here without
// a roster line (characters.ts AUTHORED), fails authored.test.ts.
export const AUTHORED_SETTINGS = light as Record<Authored, AuthoredSettings>;

export const authoredOf = (who: string): AuthoredSettings | undefined =>
  Object.hasOwn(AUTHORED_SETTINGS, who)
    ? AUTHORED_SETTINGS[who as Authored]
    : undefined;

// The stage a select-screen pick of the fighter opens on, if it has a home.
export const homeStageOf = (who: string): Stage | undefined =>
  authoredOf(who)?.stage;

// One thing of each authored fighter's, by its key, to merge with the
// originals' own table.
export const fromAuthored = <T>(
  pick: (settings: AuthoredSettings, who: Authored) => T,
) =>
  Object.fromEntries(
    Object.entries(AUTHORED_SETTINGS).map(([who, settings]) => [
      who,
      pick(settings, who as Authored),
    ]),
  ) as Record<Authored, T>;

// The originals' player numbers (null where none plays) with each authored
// fighter at its own.
export const numberAuthored = (
  players: readonly (Original | null)[],
): (Original | Authored | null)[] => {
  const out: (Original | Authored | null)[] = [...players];
  for (const [who, { player }] of Object.entries(AUTHORED_SETTINGS))
    out[player] = who as Authored;
  return out;
};
