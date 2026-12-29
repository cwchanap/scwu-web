import type { Who } from './characters';

// HPA-1035 §7 — the owner-approved B.R. lineups (16 Nov 2026), converted
// mechanically from the ticket table (one static table; no runtime solver).
// Each pair is [leader, second] as approved. Stage 3 keeps the order of the
// first five bosses, with 5-TIMES and SAIBA inserted so each boss takes each
// place five or six times. The last sets the arena. Ordinary B.R. LONG
// seats its twelve enemies as six ordered pairs, seeding which member of
// each pair enters first.
export type LineupPair = readonly [Who, Who];

// ANOTHER's seeded stage lineups, one row per eligible fighter.
export interface BrAnotherLineup {
  stage1: readonly [LineupPair, LineupPair, LineupPair];
  stage2: readonly [LineupPair, LineupPair, LineupPair];
  stage3: readonly [Who, Who, Who, Who, Who, Who, Who];
}

export const BR_ANOTHER_LINEUPS: Partial<Record<Who, BrAnotherLineup>> = {
  // Authored (HPA-1072): the seventeenth pair's own rows, drawn apart from
  // the 34 approved ones, which stay as they were.
  shuwa: {
    stage1: [
      ['sou', 'alex'],
      ['rear', 'remu'],
      ['yo', 'sin'],
    ],
    stage2: [
      ['sww', 'gigi'],
      ['masa', 'times'],
      ['ziro', 'ogi'],
    ],
    stage3: ['delta', 'zenka', 'dora', 'alpha', 'shinz', 'saiba', 'fivetimes'],
  },
  toppa: {
    stage1: [
      ['zoma', 'ryuko'],
      ['amiro', 'anmc'],
      ['erus', 'hiso'],
    ],
    stage2: [
      ['masa', 'times'],
      ['sww', 'gigi'],
      ['yinan', 'aya'],
    ],
    stage3: ['saiba', 'delta', 'dora', 'fivetimes', 'alpha', 'shinz', 'zenka'],
  },
  ryuko: {
    stage1: [
      ['suneo', 'giant'],
      ['lizard', 'kay'],
      ['erus', 'hiso'],
    ],
    stage2: [
      ['ogi', 'ziro'],
      ['gigi', 'sww'],
      ['yinan', 'aya'],
    ],
    stage3: ['shinz', 'fivetimes', 'alpha', 'dora', 'zenka', 'delta', 'saiba'],
  },
  zoma: {
    stage1: [
      ['kate', 'gon'],
      ['sakuya', 'dido'],
      ['sean', 'feng'],
    ],
    stage2: [
      ['times', 'masa'],
      ['yinan', 'aya'],
      ['ogi', 'ziro'],
    ],
    stage3: ['alpha', 'dora', 'shinz', 'delta', 'saiba', 'fivetimes', 'zenka'],
  },
  kiki: {
    stage1: [
      ['anmc', 'amiro'],
      ['erus', 'hiso'],
      ['sou', 'alex'],
    ],
    stage2: [
      ['times', 'masa'],
      ['gigi', 'sww'],
      ['aya', 'yinan'],
    ],
    stage3: ['shinz', 'zenka', 'alpha', 'dora', 'saiba', 'delta', 'fivetimes'],
  },
  chung: {
    stage1: [
      ['feng', 'sean'],
      ['lizard', 'kay'],
      ['amiro', 'anmc'],
    ],
    stage2: [
      ['ziro', 'ogi'],
      ['sww', 'gigi'],
      ['masa', 'times'],
    ],
    stage3: ['dora', 'alpha', 'saiba', 'shinz', 'zenka', 'fivetimes', 'delta'],
  },
  amiro: {
    stage1: [
      ['kay', 'lizard'],
      ['sakuya', 'dido'],
      ['gon', 'kate'],
    ],
    stage2: [
      ['yinan', 'aya'],
      ['times', 'masa'],
      ['ogi', 'ziro'],
    ],
    stage3: ['alpha', 'delta', 'zenka', 'saiba', 'dora', 'shinz', 'fivetimes'],
  },
  anmc: {
    stage1: [
      ['kiki', 'chung'],
      ['hiso', 'erus'],
      ['lizard', 'kay'],
    ],
    stage2: [
      ['gigi', 'sww'],
      ['yinan', 'aya'],
      ['masa', 'times'],
    ],
    stage3: ['fivetimes', 'saiba', 'zenka', 'delta', 'shinz', 'dora', 'alpha'],
  },
  giant: {
    stage1: [
      ['feng', 'sean'],
      ['yo', 'sin'],
      ['remu', 'rear'],
    ],
    stage2: [
      ['aya', 'yinan'],
      ['masa', 'times'],
      ['gigi', 'sww'],
    ],
    stage3: ['alpha', 'fivetimes', 'shinz', 'delta', 'zenka', 'dora', 'saiba'],
  },
  suneo: {
    stage1: [
      ['alex', 'sou'],
      ['kiki', 'chung'],
      ['feng', 'sean'],
    ],
    stage2: [
      ['sww', 'gigi'],
      ['times', 'masa'],
      ['yinan', 'aya'],
    ],
    stage3: ['zenka', 'fivetimes', 'shinz', 'saiba', 'dora', 'delta', 'alpha'],
  },
  yo: {
    stage1: [
      ['zoma', 'ryuko'],
      ['chung', 'kiki'],
      ['sakuya', 'dido'],
    ],
    stage2: [
      ['gigi', 'sww'],
      ['ogi', 'ziro'],
      ['aya', 'yinan'],
    ],
    stage3: ['saiba', 'alpha', 'zenka', 'delta', 'fivetimes', 'dora', 'shinz'],
  },
  sin: {
    stage1: [
      ['giant', 'suneo'],
      ['remu', 'rear'],
      ['chung', 'kiki'],
    ],
    stage2: [
      ['aya', 'yinan'],
      ['ogi', 'ziro'],
      ['sww', 'gigi'],
    ],
    stage3: ['dora', 'shinz', 'saiba', 'fivetimes', 'delta', 'alpha', 'zenka'],
  },
  lizard: {
    stage1: [
      ['chung', 'kiki'],
      ['zoma', 'ryuko'],
      ['rear', 'remu'],
    ],
    stage2: [
      ['masa', 'times'],
      ['aya', 'yinan'],
      ['ziro', 'ogi'],
    ],
    stage3: ['delta', 'alpha', 'dora', 'shinz', 'zenka', 'saiba', 'fivetimes'],
  },
  kay: {
    stage1: [
      ['sou', 'alex'],
      ['hiso', 'erus'],
      ['ryuko', 'zoma'],
    ],
    stage2: [
      ['gigi', 'sww'],
      ['yinan', 'aya'],
      ['ziro', 'ogi'],
    ],
    stage3: ['saiba', 'fivetimes', 'delta', 'zenka', 'alpha', 'shinz', 'dora'],
  },
  dido: {
    stage1: [
      ['remu', 'rear'],
      ['amiro', 'anmc'],
      ['suneo', 'giant'],
    ],
    stage2: [
      ['gigi', 'sww'],
      ['times', 'masa'],
      ['ogi', 'ziro'],
    ],
    stage3: ['zenka', 'dora', 'saiba', 'fivetimes', 'alpha', 'shinz', 'delta'],
  },
  sakuya: {
    stage1: [
      ['kiki', 'chung'],
      ['kay', 'lizard'],
      ['kate', 'gon'],
    ],
    stage2: [
      ['ziro', 'ogi'],
      ['aya', 'yinan'],
      ['sww', 'gigi'],
    ],
    stage3: ['shinz', 'fivetimes', 'delta', 'zenka', 'dora', 'saiba', 'alpha'],
  },
  alex: {
    stage1: [
      ['sin', 'yo'],
      ['gon', 'kate'],
      ['rear', 'remu'],
    ],
    stage2: [
      ['times', 'masa'],
      ['ziro', 'ogi'],
      ['gigi', 'sww'],
    ],
    stage3: ['delta', 'zenka', 'saiba', 'alpha', 'dora', 'shinz', 'fivetimes'],
  },
  sou: {
    stage1: [
      ['amiro', 'anmc'],
      ['giant', 'suneo'],
      ['kay', 'lizard'],
    ],
    stage2: [
      ['ogi', 'ziro'],
      ['aya', 'yinan'],
      ['times', 'masa'],
    ],
    stage3: ['dora', 'saiba', 'fivetimes', 'alpha', 'delta', 'zenka', 'shinz'],
  },
  hiso: {
    stage1: [
      ['ryuko', 'zoma'],
      ['alex', 'sou'],
      ['kiki', 'chung'],
    ],
    stage2: [
      ['ziro', 'ogi'],
      ['sww', 'gigi'],
      ['aya', 'yinan'],
    ],
    stage3: ['shinz', 'dora', 'fivetimes', 'saiba', 'delta', 'alpha', 'zenka'],
  },
  erus: {
    stage1: [
      ['sean', 'feng'],
      ['sou', 'alex'],
      ['dido', 'sakuya'],
    ],
    stage2: [
      ['aya', 'yinan'],
      ['ogi', 'ziro'],
      ['times', 'masa'],
    ],
    stage3: ['zenka', 'shinz', 'delta', 'alpha', 'fivetimes', 'dora', 'saiba'],
  },
  feng: {
    stage1: [
      ['dido', 'sakuya'],
      ['giant', 'suneo'],
      ['zoma', 'ryuko'],
    ],
    stage2: [
      ['yinan', 'aya'],
      ['gigi', 'sww'],
      ['masa', 'times'],
    ],
    stage3: ['fivetimes', 'shinz', 'zenka', 'saiba', 'dora', 'alpha', 'delta'],
  },
  sean: {
    stage1: [
      ['rear', 'remu'],
      ['zoma', 'ryuko'],
      ['amiro', 'anmc'],
    ],
    stage2: [
      ['aya', 'yinan'],
      ['masa', 'times'],
      ['ziro', 'ogi'],
    ],
    stage3: ['dora', 'zenka', 'alpha', 'delta', 'saiba', 'fivetimes', 'shinz'],
  },
  gon: {
    stage1: [
      ['lizard', 'kay'],
      ['rear', 'remu'],
      ['sean', 'feng'],
    ],
    stage2: [
      ['masa', 'times'],
      ['ogi', 'ziro'],
      ['sww', 'gigi'],
    ],
    stage3: ['saiba', 'shinz', 'alpha', 'zenka', 'fivetimes', 'delta', 'dora'],
  },
  kate: {
    stage1: [
      ['erus', 'hiso'],
      ['ryuko', 'zoma'],
      ['suneo', 'giant'],
    ],
    stage2: [
      ['ogi', 'ziro'],
      ['masa', 'times'],
      ['sww', 'gigi'],
    ],
    stage3: ['dora', 'delta', 'zenka', 'fivetimes', 'shinz', 'alpha', 'saiba'],
  },
  remu: {
    stage1: [
      ['kate', 'gon'],
      ['chung', 'kiki'],
      ['giant', 'suneo'],
    ],
    stage2: [
      ['aya', 'yinan'],
      ['sww', 'gigi'],
      ['times', 'masa'],
    ],
    stage3: ['zenka', 'delta', 'dora', 'fivetimes', 'shinz', 'saiba', 'alpha'],
  },
  rear: {
    stage1: [
      ['hiso', 'erus'],
      ['gon', 'kate'],
      ['sou', 'alex'],
    ],
    stage2: [
      ['ogi', 'ziro'],
      ['masa', 'times'],
      ['yinan', 'aya'],
    ],
    stage3: ['saiba', 'delta', 'shinz', 'dora', 'fivetimes', 'zenka', 'alpha'],
  },
  gigi: {
    stage1: [
      ['yo', 'sin'],
      ['anmc', 'amiro'],
      ['gon', 'kate'],
    ],
    stage2: [
      ['masa', 'times'],
      ['ogi', 'ziro'],
      ['aya', 'yinan'],
    ],
    stage3: ['saiba', 'shinz', 'delta', 'alpha', 'fivetimes', 'zenka', 'dora'],
  },
  sww: {
    stage1: [
      ['lizard', 'kay'],
      ['anmc', 'amiro'],
      ['alex', 'sou'],
    ],
    stage2: [
      ['ziro', 'ogi'],
      ['yinan', 'aya'],
      ['masa', 'times'],
    ],
    stage3: ['alpha', 'saiba', 'fivetimes', 'dora', 'delta', 'zenka', 'shinz'],
  },
  ogi: {
    stage1: [
      ['giant', 'suneo'],
      ['feng', 'sean'],
      ['dido', 'sakuya'],
    ],
    stage2: [
      ['masa', 'times'],
      ['yinan', 'aya'],
      ['gigi', 'sww'],
    ],
    stage3: ['fivetimes', 'dora', 'shinz', 'zenka', 'delta', 'alpha', 'saiba'],
  },
  ziro: {
    stage1: [
      ['alex', 'sou'],
      ['suneo', 'giant'],
      ['hiso', 'erus'],
    ],
    stage2: [
      ['sww', 'gigi'],
      ['aya', 'yinan'],
      ['times', 'masa'],
    ],
    stage3: ['shinz', 'saiba', 'dora', 'fivetimes', 'zenka', 'alpha', 'delta'],
  },
  masa: {
    stage1: [
      ['yo', 'sin'],
      ['dido', 'sakuya'],
      ['kiki', 'chung'],
    ],
    stage2: [
      ['sww', 'gigi'],
      ['ziro', 'ogi'],
      ['yinan', 'aya'],
    ],
    stage3: ['fivetimes', 'dora', 'saiba', 'shinz', 'alpha', 'delta', 'zenka'],
  },
  times: {
    stage1: [
      ['sakuya', 'dido'],
      ['kate', 'gon'],
      ['anmc', 'amiro'],
    ],
    stage2: [
      ['yinan', 'aya'],
      ['gigi', 'sww'],
      ['ogi', 'ziro'],
    ],
    stage3: ['delta', 'alpha', 'shinz', 'dora', 'saiba', 'fivetimes', 'zenka'],
  },
  yinan: {
    stage1: [
      ['sakuya', 'dido'],
      ['sean', 'feng'],
      ['yo', 'sin'],
    ],
    stage2: [
      ['sww', 'gigi'],
      ['ziro', 'ogi'],
      ['times', 'masa'],
    ],
    stage3: ['alpha', 'zenka', 'fivetimes', 'saiba', 'shinz', 'dora', 'delta'],
  },
  aya: {
    stage1: [
      ['gon', 'kate'],
      ['sin', 'yo'],
      ['kay', 'lizard'],
    ],
    stage2: [
      ['ziro', 'ogi'],
      ['times', 'masa'],
      ['gigi', 'sww'],
    ],
    stage3: ['fivetimes', 'dora', 'delta', 'zenka', 'alpha', 'saiba', 'shinz'],
  },
  zmega: {
    stage1: [
      ['remu', 'rear'],
      ['sin', 'yo'],
      ['ryuko', 'zoma'],
    ],
    stage2: [
      ['times', 'masa'],
      ['sww', 'gigi'],
      ['ziro', 'ogi'],
    ],
    stage3: ['delta', 'alpha', 'fivetimes', 'shinz', 'saiba', 'zenka', 'dora'],
  },
  rario: {
    stage1: [
      ['erus', 'hiso'],
      ['sean', 'feng'],
      ['sin', 'yo'],
    ],
    stage2: [
      ['yinan', 'aya'],
      ['ziro', 'ogi'],
      ['gigi', 'sww'],
    ],
    stage3: ['zenka', 'saiba', 'alpha', 'shinz', 'delta', 'fivetimes', 'dora'],
  },
};

// B.R. LONG's twelve enemies by ordered pair for each mode-select fighter.
export const BR_LONG_LINEUPS: Partial<Record<Who, readonly LineupPair[]>> = {
  // Authored (HPA-1072): the seventeenth pair's own rows.
  shuwa: [
    ['erus', 'hiso'],
    ['sakuya', 'dido'],
    ['giant', 'suneo'],
    ['times', 'masa'],
    ['feng', 'sean'],
    ['aya', 'yinan'],
  ],
  toppa: [
    ['kiki', 'chung'],
    ['lizard', 'kay'],
    ['masa', 'times'],
    ['ryuko', 'zoma'],
    ['kate', 'gon'],
    ['alex', 'sou'],
  ],
  ryuko: [
    ['sww', 'gigi'],
    ['feng', 'sean'],
    ['kay', 'lizard'],
    ['kate', 'gon'],
    ['times', 'masa'],
    ['dido', 'sakuya'],
  ],
  zoma: [
    ['giant', 'suneo'],
    ['sin', 'yo'],
    ['sakuya', 'dido'],
    ['ogi', 'ziro'],
    ['chung', 'kiki'],
    ['kay', 'lizard'],
  ],
  kiki: [
    ['rear', 'remu'],
    ['masa', 'times'],
    ['sou', 'alex'],
    ['amiro', 'anmc'],
    ['yo', 'sin'],
    ['hiso', 'erus'],
  ],
  chung: [
    ['ziro', 'ogi'],
    ['amiro', 'anmc'],
    ['dido', 'sakuya'],
    ['zoma', 'ryuko'],
    ['gon', 'kate'],
    ['suneo', 'giant'],
  ],
  amiro: [
    ['gigi', 'sww'],
    ['chung', 'kiki'],
    ['hiso', 'erus'],
    ['sakuya', 'dido'],
    ['ogi', 'ziro'],
    ['rear', 'remu'],
  ],
  anmc: [
    ['sin', 'yo'],
    ['kate', 'gon'],
    ['ryuko', 'zoma'],
    ['yinan', 'aya'],
    ['sean', 'feng'],
    ['kay', 'lizard'],
  ],
  giant: [
    ['dido', 'sakuya'],
    ['sww', 'gigi'],
    ['kiki', 'chung'],
    ['kay', 'lizard'],
    ['sin', 'yo'],
    ['erus', 'hiso'],
  ],
  suneo: [
    ['yinan', 'aya'],
    ['dido', 'sakuya'],
    ['gigi', 'sww'],
    ['alex', 'sou'],
    ['amiro', 'anmc'],
    ['sean', 'feng'],
  ],
  yo: [
    ['chung', 'kiki'],
    ['anmc', 'amiro'],
    ['sakuya', 'dido'],
    ['giant', 'suneo'],
    ['remu', 'rear'],
    ['yinan', 'aya'],
  ],
  sin: [
    ['suneo', 'giant'],
    ['sou', 'alex'],
    ['times', 'masa'],
    ['erus', 'hiso'],
    ['zoma', 'ryuko'],
    ['kate', 'gon'],
  ],
  lizard: [
    ['anmc', 'amiro'],
    ['ogi', 'ziro'],
    ['suneo', 'giant'],
    ['remu', 'rear'],
    ['aya', 'yinan'],
    ['yo', 'sin'],
  ],
  kay: [
    ['zoma', 'ryuko'],
    ['remu', 'rear'],
    ['yinan', 'aya'],
    ['masa', 'times'],
    ['gon', 'kate'],
    ['sin', 'yo'],
  ],
  dido: [
    ['feng', 'sean'],
    ['gigi', 'sww'],
    ['ziro', 'ogi'],
    ['yinan', 'aya'],
    ['hiso', 'erus'],
    ['sou', 'alex'],
  ],
  sakuya: [
    ['hiso', 'erus'],
    ['ryuko', 'zoma'],
    ['alex', 'sou'],
    ['anmc', 'amiro'],
    ['yinan', 'aya'],
    ['feng', 'sean'],
  ],
  alex: [
    ['aya', 'yinan'],
    ['zoma', 'ryuko'],
    ['anmc', 'amiro'],
    ['suneo', 'giant'],
    ['dido', 'sakuya'],
    ['ogi', 'ziro'],
  ],
  sou: [
    ['yo', 'sin'],
    ['hiso', 'erus'],
    ['chung', 'kiki'],
    ['gon', 'kate'],
    ['rear', 'remu'],
    ['ziro', 'ogi'],
  ],
  hiso: [
    ['masa', 'times'],
    ['aya', 'yinan'],
    ['kate', 'gon'],
    ['feng', 'sean'],
    ['kay', 'lizard'],
    ['kiki', 'chung'],
  ],
  erus: [
    ['times', 'masa'],
    ['kay', 'lizard'],
    ['amiro', 'anmc'],
    ['ryuko', 'zoma'],
    ['sean', 'feng'],
    ['gigi', 'sww'],
  ],
  feng: [
    ['alex', 'sou'],
    ['dido', 'sakuya'],
    ['sww', 'gigi'],
    ['kiki', 'chung'],
    ['giant', 'suneo'],
    ['sin', 'yo'],
  ],
  sean: [
    ['suneo', 'giant'],
    ['rear', 'remu'],
    ['chung', 'kiki'],
    ['masa', 'times'],
    ['lizard', 'kay'],
    ['ryuko', 'zoma'],
  ],
  gon: [
    ['ogi', 'ziro'],
    ['amiro', 'anmc'],
    ['erus', 'hiso'],
    ['rear', 'remu'],
    ['sakuya', 'dido'],
    ['lizard', 'kay'],
  ],
  kate: [
    ['remu', 'rear'],
    ['ziro', 'ogi'],
    ['sin', 'yo'],
    ['dido', 'sakuya'],
    ['erus', 'hiso'],
    ['times', 'masa'],
  ],
  remu: [
    ['kate', 'gon'],
    ['erus', 'hiso'],
    ['yo', 'sin'],
    ['aya', 'yinan'],
    ['gigi', 'sww'],
    ['amiro', 'anmc'],
  ],
  rear: [
    ['feng', 'sean'],
    ['ogi', 'ziro'],
    ['lizard', 'kay'],
    ['sou', 'alex'],
    ['erus', 'hiso'],
    ['giant', 'suneo'],
  ],
  gigi: [
    ['anmc', 'amiro'],
    ['kiki', 'chung'],
    ['ogi', 'ziro'],
    ['hiso', 'erus'],
    ['sou', 'alex'],
    ['remu', 'rear'],
  ],
  sww: [
    ['gon', 'kate'],
    ['yinan', 'aya'],
    ['sean', 'feng'],
    ['ziro', 'ogi'],
    ['masa', 'times'],
    ['sakuya', 'dido'],
  ],
  ogi: [
    ['sean', 'feng'],
    ['alex', 'sou'],
    ['giant', 'suneo'],
    ['chung', 'kiki'],
    ['rear', 'remu'],
    ['zoma', 'ryuko'],
  ],
  ziro: [
    ['ryuko', 'zoma'],
    ['sean', 'feng'],
    ['aya', 'yinan'],
    ['gigi', 'sww'],
    ['alex', 'sou'],
    ['gon', 'kate'],
  ],
  masa: [
    ['kay', 'lizard'],
    ['giant', 'suneo'],
    ['remu', 'rear'],
    ['sin', 'yo'],
    ['ryuko', 'zoma'],
    ['sww', 'gigi'],
  ],
  times: [
    ['kate', 'gon'],
    ['lizard', 'kay'],
    ['feng', 'sean'],
    ['yo', 'sin'],
    ['anmc', 'amiro'],
    ['alex', 'sou'],
  ],
  yinan: [
    ['lizard', 'kay'],
    ['gon', 'kate'],
    ['zoma', 'ryuko'],
    ['sean', 'feng'],
    ['ziro', 'ogi'],
    ['sww', 'gigi'],
  ],
  aya: [
    ['sakuya', 'dido'],
    ['times', 'masa'],
    ['gon', 'kate'],
    ['lizard', 'kay'],
    ['suneo', 'giant'],
    ['chung', 'kiki'],
  ],
  zmega: [
    ['sou', 'alex'],
    ['suneo', 'giant'],
    ['rear', 'remu'],
    ['sww', 'gigi'],
    ['kiki', 'chung'],
    ['anmc', 'amiro'],
  ],
  rario: [
    ['amiro', 'anmc'],
    ['yo', 'sin'],
    ['sou', 'alex'],
    ['chung', 'kiki'],
    ['sww', 'gigi'],
    ['masa', 'times'],
  ],
};
