// English is the source dictionary: ja.ts and zh-hant.ts must match its shape,
// so a text added here and missing there fails `bun run check`. Where text
// already sits in an id-keyed table (achievements, cheat rows and groups,
// practice partners, bindable controls) the table is typed over the same id
// union, so a new id cannot land without its three texts. `{name}` marks a
// placeholder every language keeps.
//
// This module imports types only, never the game's or the Worker's code.
import type { AchievementId } from '../achievements/rules';
import type { DummyBehavior } from '../game/dummy';
import type { BindableControl } from '../game/input';
import type { WindSetting } from '../game/wind';
import type { CheatGroupId, CheatRow } from '../menu';

// The dictionary's own shape, which the other languages must match, and the
// dotted path of every text in it, which t() takes as its key.
export type Dictionary = Shape<typeof en>;
export type Key = Leaves<typeof en>;
type Shape<T> = {
  [K in keyof T]: T[K] extends string ? string : Shape<T[K]>;
};
type Leaves<T, Path extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Path}${K}`
    : Leaves<T[K], `${Path}${K}.`>;
}[keyof T & string];

const achievements: Record<AchievementId, { name: string; criterion: string }> =
  {
    'first-win': {
      name: 'First Blood',
      criterion: 'Win a non-practice VS/TEAM VS match or story battle',
    },
    'cpu-win': {
      name: 'CPU Slayer',
      criterion: 'Win a non-team Vs. CPU match',
    },
    'team-win': {
      name: 'Team Player',
      criterion: 'Win a whole TEAM VS match',
    },
    perfect: {
      name: 'Perfect',
      criterion: 'Win a round without taking damage',
    },
    'story-easy': {
      name: 'Story Clear',
      criterion: 'Clear STORY on Easy',
    },
    'story-hard': {
      name: 'Hard Road',
      criterion: 'Clear STORY on Hard',
    },
    'br-zero': {
      name: 'Zero Hour',
      criterion: 'Clear B.R. ZERO',
    },
    'br-another': {
      name: 'Another Way',
      criterion: 'Clear B.R. ANOTHER',
    },
    'dora-down': {
      name: 'Pocket Emptied',
      criterion: 'Defeat DoraEmon in a won ANOTHER battle',
    },
    'br-chaos': {
      name: 'Last One Standing',
      criterion: 'Clear B.R. CHAOS',
    },
    'roster-10': {
      name: 'Regular',
      criterion: 'Clear a qualifying route with ten distinct fighters',
    },
    'all-routes': {
      name: 'Completionist',
      criterion: 'Clear all five routes with one fighter',
    },
  };

const partners: Record<DummyBehavior, string> = {
  stand: 'Stand',
  guard: 'Guard',
  crouchGuard: 'Crouch guard',
  airGuard: 'Air guard',
  attack: 'Attack',
  jumpIn: 'Jump in',
  cpu: 'CPU partner',
};

// The Controls tab's action names.
const actions: Record<BindableControl, string> = {
  left: 'Left',
  right: 'Right',
  jump: 'Up',
  crouch: 'Down',
  punch: 'Punch',
  kick: 'Kick',
  throw: 'Throw',
  hitUp: 'Hit Up',
  iori: 'Special',
  ex: 'EX mode',
  dash: 'Dash',
};

// The touch buttons' text. Left and right read as just the direction on the
// button and as touch.move for assistive tech.
const touch: Record<BindableControl, string> = {
  left: 'left',
  right: 'right',
  jump: 'Jump',
  crouch: 'Crouch',
  punch: 'Punch',
  kick: 'Kick',
  throw: 'Throw',
  hitUp: 'Hit Up',
  iori: 'IORI',
  ex: 'EX mode',
  dash: 'Dash',
};

const cheatGroups: Record<CheatGroupId, string> = {
  player: 'You · 1P',
  lowHp: 'Low HP',
  partners: 'Partners & enemies',
  br: 'B.R. modes',
};

const cheatRows: Record<CheatRow['field'], { label: string; help: string }> = {
  playerHpMultiplier: {
    label: 'HP ×',
    help: 'Multiplies 1P’s maximum and starting life, 1–100.',
  },
  playerDamageMultiplier: {
    label: 'Damage ×',
    help: 'Multiplies 1P’s attack damage to hostiles only, 1–100.',
  },
  playerMaxEn: {
    label: 'Max EN',
    help: '1P’s EN cap in hundreds: 1–10 stocks. The gauge shows the game’s own digit.',
  },
  unlimitedEn: {
    label: 'Unlimited EN',
    help: 'Refills 1P’s EN to the cap every tick.',
  },
  lowHpLine: {
    label: 'Low HP line',
    help: 'The share of max HP where every fighter’s low-HP state starts.',
  },
  playerDamageCutMultiplier: {
    label: 'Player damage cut ×',
    help: 'Scales the low-HP damage reduction of 1P and player-side partners, including a B.R. partner, 0–5; ×0 removes it.',
  },
  playerDamageCutCap: {
    label: 'Player damage cut cap',
    help: 'Caps the low-HP damage cut of 1P and player-side partners, 0–99.9%. The arrows step 1%; typed values round to 0.1%. Even the maximum keeps the 1-HP hit damage floor.',
  },
  enemyDamageCutMultiplier: {
    label: 'Enemy damage cut ×',
    help: 'Scales hostiles’ low-HP damage reduction, 0–5; ×0 removes it.',
  },
  enemyDamageCutCap: {
    label: 'Enemy damage cut cap',
    help: 'Caps hostiles’ low-HP damage cut, 0–99.9%. The arrows step 1%; typed values round to 0.1%. Even the maximum keeps the 1-HP hit damage floor.',
  },
  lowHpSupers: {
    label: 'Supers at any HP · 1P only',
    help: 'Lets 1P cast the supers whose source gates them behind low HP at any HP.',
  },
  partnerHpMultiplier: {
    label: 'Partner HP ×',
    help: 'Multiplies every ally’s life: story, B.R. and summoned partners.',
  },
  enemyHpMultiplier: {
    label: 'Enemy HP ×',
    help: 'Multiplies every hostile CPU’s life, summoned enemies included.',
  },
  enemyStocksMultiplier: {
    label: 'Enemy EN stocks ×',
    help: 'Multiplies hostiles’ EN stock cap, up to 10 stocks.',
  },
  brNoPartner: {
    label: 'No partner',
    help: 'B.R. runs seat no native ally, from the next battle on.',
  },
  brHpPerKill: {
    label: 'HP per kill',
    help: 'Replaces the life a B.R. kill awards 1P, 0–1000; blank keeps the game’s own.',
  },
  brEnPerKill: {
    label: 'EN per kill',
    help: 'Replaces the EN a B.R. kill awards 1P, 0–1000; blank keeps the game’s own.',
  },
};

const windValues: Record<WindSetting, string> = {
  off: 'Off',
  right: 'Right',
  left: 'Left',
  galeRight: 'Gale right',
  galeLeft: 'Gale left',
};
const windNotes: Record<WindSetting, string> = {
  off: 'No wind, unless one of the two fighters brings it.',
  right:
    'Blows right. Walking and dashing ±{walk}%, bodies in the air drift {drift}\u00a0px/s, shots ×{withIt} with it and ×{intoIt} into it.',
  left: 'Blows left. Walking and dashing ±{walk}%, bodies in the air drift {drift}\u00a0px/s, shots ×{withIt} with it and ×{intoIt} into it.',
  galeRight:
    'Gale right. Walking and dashing ±{walk}%, bodies in the air drift {drift}\u00a0px/s, shots ×{withIt} with it; a shot fired into it stalls after {stall}\u00a0px.',
  galeLeft:
    'Gale left. Walking and dashing ±{walk}%, bodies in the air drift {drift}\u00a0px/s, shots ×{withIt} with it; a shot fired into it stalls after {stall}\u00a0px.',
};

export const en = {
  app: {
    title: 'SCWU — Training',
    cabinet: 'SCWU training match',
    roleDescription: 'fighting game',
    touchControls: 'Touch controls',
    menuButton: 'Menu',
    // The touch button that flips a two-form cell on a select screen.
    touchForm: 'Form',
    loadingTitle: 'Loading SCWU…',
    loadingStage: 'Opening {stage}.',
    errorTitle: 'Couldn’t enter the arena.',
    retry: 'Try again',
    pause: 'Pause',
    resume: 'Resume match',
    achievementUnlocked: 'Achievement unlocked',
    // The sr-only block next to the canvas.
    status: {
      matchHealth: 'Match health',
      playerHealth: 'Player health',
      opponentHealth: 'Opponent health',
      time: 'Time: {value}',
      unlimited: 'Unlimited',
      round: 'Round: {state}',
      roundOver: 'over',
      roundLive: 'live',
      roundIdle: 'not started',
      action: 'Action: {action}',
      versus: 'Versus: 2P',
      cheated: 'Cheat mode is on for this run.',
      enemiesLeft: 'Enemies left: {count}',
    },
    result: {
      draw: 'Draw.',
      player1: 'Player 1 wins.',
      player2: 'Player 2 wins.',
      timeUp: 'Time up.',
      ko: 'KO.',
      matchOver: 'Match over: {result}',
    },
  },
  // The arena's description of the live keys; {left}… are key names.
  arena: {
    // A key the arena description reads out when the action has none.
    unbound: 'unbound',
    solo: 'Training arena. {keys} P to pause.',
    versus: '{solo} Player 2 uses {keys}',
    fivetimes:
      '{left} and {right} to move, {jump} to jump, {crouch} to crouch, hold back to guard, {dash} or double-tap left or right to dash, {punch} for a dashing axe swing, {kick} for a grenade, {throw} for a heavy axe swing, {hitUp} for SKY CLEAVER, {jump} to follow on hit, {iori} for RED WAKE, {ex} for CATCH UP to recall afterimages. Use motion commands for specials and supers.',
    keys: '{left} and {right} to move, {jump} to jump or double jump, {crouch} to crouch, hold back to guard, {punch} to punch, {kick} to kick, {hitUp} for Hit Up then {jump} to chase on hit, {iori} for IORI, tap again for each follow-up, {dash} to dash, double-tap left or right to dash on the ground or in the air, {throw} to grab and throw, {ex} to switch EX mode, motion commands for specials and supers.',
    // Player 2's sentence ends the description, so it reads "…, and motion…".
    keysLast:
      '{left} and {right} to move, {jump} to jump or double jump, {crouch} to crouch, hold back to guard, {punch} to punch, {kick} to kick, {hitUp} for Hit Up then {jump} to chase on hit, {iori} for IORI, tap again for each follow-up, {dash} to dash, double-tap left or right to dash on the ground or in the air, {throw} to grab and throw, {ex} to switch EX mode, and motion commands for specials and supers.',
  },
  touchMove: 'Move {direction}',
  touch,
  achievements,
  partners,
  actions,
  menu: {
    dialog: 'Menu',
    title: 'MENU',
    back: '◂ Back to game',
    sections: 'Menu sections',
    tabs: {
      match: 'Match',
      cheats: 'Cheats',
      controls: 'Controls',
      moves: 'Move list ↗',
      profile: 'Profile ↗',
    },
    identity: {
      checking: 'Checking…',
      failed: "Couldn't check sign-in",
      signedOut: 'Not signed in',
      achievements: '{count} / {total} achievements',
    },
    legend:
      'Q / E tabs · ↑ ↓ focus · ← → adjust · Enter select · Esc close · Pad: LB / RB tabs · A select · B back',
    summonLegend:
      'WASD / arrows move · Tab enemy / partner · G or Enter summon · Esc close',
  },
  match: {
    heading: 'MATCH',
    opponent: 'Opponent',
    previousOpponent: 'Previous opponent',
    nextOpponent: 'Next opponent',
    story: 'Story mode',
    versus: 'Vs. 2P',
    vsCpu: 'Vs. CPU',
    openSelect: '{seat} {name} — open character select',
    previousFighter: 'Previous {seat} fighter',
    nextFighter: 'Next {seat} fighter',
    stage: 'Stage',
    previousStage: 'Previous stage',
    nextStage: 'Next stage',
    music: 'Music',
    language: 'Language',
    previousLanguage: 'Previous language',
    nextLanguage: 'Next language',
    enemyBars: 'Enemy HP bars',
    maxStock: 'Max stock',
    lowHealth: 'Low health',
    wind: 'Wind',
    previousWind: 'Previous wind',
    nextWind: 'Next wind',
    windHelp:
      'This setting works in free practice only, Off by default. If one of the two fighters brings the wind, each round starts with it blowing from behind them (from behind 1P if both do), in Vs. CPU, in Vs. 2P and in free practice while this is Off; story has none. In the match an arrow on the HUD shows the wind and streaks drift across the stage.',
    windValues,
    windNotes,
    select: 'Character select',
  },
  cheats: {
    heading: 'CHEATS',
    changed: '{count} changed',
    master: 'Cheat mode',
    reset: 'Reset all',
    decrease: 'Decrease {label}',
    increase: 'Increase {label}',
    blank: 'Game',
    stocks: 'stocks',
    hint: 'Changes apply from the next match or battle. A summon joins a fighter right now (Ctrl+` in a running match).',
    groups: cheatGroups,
    rows: cheatRows,
  },
  summon: {
    heading: 'SUMMON',
    section: 'Summon a fighter',
    side: 'Summon side',
    enemy: 'Enemy',
    partner: 'Partner',
    fighters: 'Fighters',
    pickEnemy: 'Pick a fighter to join the enemy side.',
    pickPartner: 'Pick a fighter to fight beside 1P.',
    loading: 'Loading {name}…',
    joined: '{name} joined the fight.',
  },
  controls: {
    heading: 'CONTROLS',
    player: 'Player',
    reset: 'Reset {player} to defaults',
    controller: 'Controller',
    none: 'None',
    pad: 'Pad {slot}',
    notConnected: 'Not connected',
    standardGamepad: 'Standard gamepad',
    previousPad: 'Previous pad',
    nextPad: 'Next pad',
    padNone: 'No pad drives {player}. ◀ ▶ picks Pad 1, Pad 2 or None.',
    padConnected: 'Pad {slot} and the keyboard both drive {player}.',
    padWakeFirst:
      'Press any button on the first pad to wake it. ◀ ▶ picks Pad 1, Pad 2 or None.',
    padWakeSecond:
      'Press any button on the second pad to wake it. ◀ ▶ picks Pad 1, Pad 2 or None.',
    action: 'Action',
    keyboard: 'Keyboard',
    move: 'MOVE',
    attack: 'ATTACK',
    padMove: 'D-pad · L stick',
    pressKey: 'Press a key…',
    pressButton: 'Press a button…',
    notSet: 'Not set',
    cellPressKey: '{player} {action} keyboard: press a key',
    cellKeyNotSet: '{player} {action} keyboard: not set',
    cellKey: '{player} {action} keyboard: {key}',
    cellPressButton: '{player} {action} controller: press a button',
    cellButtonNotSet: '{player} {action} controller: not set',
    cellButton: '{player} {action} controller: {button}',
    hint: "Keyboard and pad both drive the player at once, and a pad belongs to one player at a time. On a pad the D-pad and left stick always move; Start opens and closes this Menu, and View does what Esc does. In the Menu: A selects, B closes, LB / RB switch tabs. Esc, Enter, Tab, P, R, Backquote, Ctrl+`, Backspace, Delete and the bare Ctrl/Alt/Meta modifiers stay system keys and can't be bound. Until 2P joins, 2P's keys and assigned pad drive 1P too. On the VS character select, 2P joins by pressing a 2P attack button on its keys or assigned pad. Saved on this device.",
    // What an action row adds under its name (only some rows have one).
    actionHints: {
      jump: 'Jump · double jump',
      crouch: 'Crouch · guard low',
      hitUp: 'COUNTER HIT in a block',
      iori: 'IORI and each fighter’s own',
      dash: 'Hold back for backdash',
    },
    // The live notes after a capture or a reset.
    notes: {
      noPad:
        'No pad is assigned to {player}; {action} controller capture cancelled.',
      padGone:
        'Pad {slot} disconnected; {player} {action} controller capture cancelled.',
      unknownKey: "That key can't be bound.",
      cantBind: "{name} can't be bound.",
      cantBindAttack: "{name} can't be bound to an attack.",
      systemKey: "{key} is a system key and can't be bound.",
      keyMoved:
        '“{value}” moved to {dest} from {player} {action}. {player} {action} has no key now.',
      buttonMoved:
        '“{value}” moved to {dest} from {player} {action}. {player} {action} has no button now.',
      padMoved: "Pad {slot} is now {to}'s. {player} has no pad now.",
      lostKey: '{player} {action} has no key now.',
      lostButton: '{player} {action} has no button now.',
      lostPad: '{player} has no pad now.',
      keyIs: '{player} {action} keyboard is now {key}.',
      keyCleared: '{player} {action} keyboard is cleared.',
      buttonIs: '{player} {action} controller is now {button}.',
      slotIs: '{player} controller is now {slot}.',
      resetDone: 'Reset {player} to defaults.',
      resetLost: 'Reset {player} to defaults. {lost}',
    },
  },
  // The guide and profile pages' top bar.
  page: {
    back: '◂ Back to game',
  },
  // The guide page's chrome. The move tables' own text (section titles, row
  // names, descriptions) is in src/instructions/ (moves.ts and its
  // translations, guideText.ts).
  guide: {
    title: 'SCWU — How to Play',
    fighter: 'Fighter: {name}',
    fighters: 'Fighters',
    exMode: 'EX Mode',
    // The switch between a two-form cell's pages (HPA-1082).
    form: 'Form',
    motionNote:
      'Motions are read toward the opponent; hold the last direction a moment before the button.',
    columns: {
      move: 'Move',
      input: 'Input',
      cost: 'Cost',
      description: 'Description',
    },
    // A cost over one stock is plural; the pips' label names the cap.
    stock: '{count} stock',
    stocks: '{count} stocks',
    damage: 'Damage',
    halfStock: '½ stock',
    halfStockLabel: 'Half a stock',
    stockOf: '{cost} of {cap} stocks',
    gauge: 'Power gauge: {stocks}',
    footnote: 'Original SCWU art · Web training rules',
  },
  profile: {
    title: 'SCWU — Profile',
    profile: 'Profile',
    achievements: 'Achievements',
    notSignedIn: 'Not signed in',
    signedInWithGoogle: 'Signed in with Google',
    unavailable: 'Sign-in unavailable',
    checking: 'Checking sign-in…',
    signOut: 'Sign out',
    signOutFailed: 'Sign-out failed — try again.',
    gisFailed: "Google sign-in couldn't load.",
    signInFailed: 'Sign-in failed — try again.',
    refreshFailed: "Couldn't refresh your sign-in — try again.",
    cheatBanner:
      'Cheat mode is on. Runs begun with cheats on don’t earn achievements.',
    rows: {
      name: 'Name',
      signedInWith: 'Signed in with',
      playingSince: 'Playing since',
    },
    earned: '{count} of {total} earned',
    unlocked: '{count} of {total} unlocked',
    earnedLabel: 'Achievements earned',
    locked: 'Locked',
    firstAchievement:
      'Win a match or story battle to earn your first achievement.',
    seeAll: 'See all achievements',
    signInPrompt:
      'Sign in with Google to see your name, sign-in provider and the day you started playing.',
    notConfigured:
      'Sign-in unavailable — this deployment has no Google sign-in configured.',
    signInToEarn: 'sign in to earn',
    signInToStart: 'Sign in to start earning achievements.',
    appearWhenConfigured:
      'Achievements appear here once sign-in is configured.',
  },
};
