import { readFileSync } from 'node:fs';

// The summon grid offers every fighter but TRAINING: the 44 other originals
// and each authored fighter, one key each in the exported authored.json (read
// as a file, since Playwright's loader takes no JSON import). The next
// fighter changes no spec.
export const SUMMONABLE =
  44 +
  Object.keys(
    JSON.parse(
      readFileSync('src/game/generated/authored.json', 'utf8'),
    ) as Record<string, unknown>,
  ).length;
