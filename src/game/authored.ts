// An authored fighter's settings: what the game's code reads of a fighter that
// has no original file besides its data (commands.ts keys, hud.ts lettering,
// select.ts seat ...), kept in the fighter's own spec (art/<key>/game/spec.json
// `game`, art/README.md) and written by the exporter to generated/authored.json
// (authored.py game_settings), the one file read here. It is small, and
// vite.config.ts keeps it out of the data chunk, so the Menu and the
// instructions page read it (src/instructions/fighters.ts) without any
// fighter's data: this module imports no code at runtime, and must stay so.
import type { Authored, Original } from './characters';
import type { Control } from './match';
import light from './generated/authored.json';

// The select screens a seat opens in (select.ts selectable): VS single (the
// select's bit 2), story mode (bit 1) and TEAM VS.
export const SEAT_MODES = ['single', 'story', 'team'] as const;
export type SeatMode = (typeof SEAT_MODES)[number];

export interface AuthoredSettings {
  // Its name as the Menu and the guide show it.
  name: string;
  // Its cell on the CHAR SELECT grid, and the screens that cell opens in.
  seat: number;
  modes: SeatMode[];
  // The original fighter its body is built on. It plays that fighter's
  // reactions, so it follows that fighter's shared styles (match.ts).
  donor: Original;
  // The image of its name lettering, which the exporter finds in the donor's
  // select programs (the HUD, the Menu and the guide show it).
  nameImage: number;
  // The command keys, in the order one is taken when several are pressed
  // together: the control and the command entry it enters (commands.ts).
  keys: [Control, number][];
  // The command entry of its back dash.
  backDash: number;
  // The touch buttons' labels where they differ from the control's own.
  labels: Partial<Record<Control, string>>;
  // The scripts of its supers whose op 0x11 jumps into the desperation form at
  // its desperation mark (characters.ts SUPER_GATES).
  lowLifeSupers: string[];
}

const isStrings = (value: unknown) =>
  Array.isArray(value) && value.every((one) => typeof one === 'string');
const VALID: Record<keyof AuthoredSettings, (value: unknown) => boolean> = {
  name: (value) => typeof value === 'string' && value !== '',
  seat: Number.isInteger,
  modes: (value) =>
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((mode) => SEAT_MODES.includes(mode)),
  donor: (value) => typeof value === 'string',
  nameImage: Number.isInteger,
  keys: (value) =>
    Array.isArray(value) &&
    value.every(
      (key) =>
        Array.isArray(key) &&
        key.length === 2 &&
        typeof key[0] === 'string' &&
        Number.isInteger(key[1]),
    ),
  backDash: Number.isInteger,
  labels: (value) =>
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every((label) => typeof label === 'string'),
  lowLifeSupers: isStrings,
};
// One entry of authored.json, checked: every setting must be there and well
// formed, or the error names the fighter and the setting.
export function settingsOf(who: string, entry: unknown): AuthoredSettings {
  const given = (entry ?? {}) as Record<string, unknown>;
  for (const [setting, valid] of Object.entries(VALID)) {
    if (!(setting in given))
      throw new Error(
        `Authored fighter ${who} lacks the setting ${setting} (art/${who}/game/spec.json, then bun run assets)`,
      );
    if (!valid(given[setting]))
      throw new Error(
        `Authored fighter ${who}'s setting ${setting} is not valid: ${JSON.stringify(given[setting])}`,
      );
  }
  return given as unknown as AuthoredSettings;
}

// Every authored fighter's settings. A fighter missing here, or here without
// a roster line (characters.ts AUTHORED), fails authored.test.ts.
export const AUTHORED_SETTINGS = Object.fromEntries(
  Object.entries(light).map(([who, entry]) => [who, settingsOf(who, entry)]),
) as Record<Authored, AuthoredSettings>;

export const authoredOf = (who: string): AuthoredSettings | undefined =>
  Object.hasOwn(AUTHORED_SETTINGS, who)
    ? AUTHORED_SETTINGS[who as Authored]
    : undefined;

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

// The originals' seats (null where none sits) with each authored fighter in
// its own.
export function seatAuthored(
  seats: readonly (Original | null)[],
): (Original | Authored | null)[] {
  const out: (Original | Authored | null)[] = [...seats];
  for (const [who, { seat }] of Object.entries(AUTHORED_SETTINGS))
    if (out[seat] === null) out[seat] = who as Authored;
    else throw new Error(`Authored fighter ${who}'s seat ${seat} is not free`);
  return out;
}
