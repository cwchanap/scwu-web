import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ProfileUser } from './auth/api';
import { AUTHORED_SETTINGS } from './game/authored';
import { DEFAULT_CHEATS, normalizeCheats } from './game/cheats';
import { CHARACTERS } from './game/characters';
import type { Who } from './game/characters';
import type { CheatOptions } from './game/cheats';
import { DUMMY_BEHAVIORS } from './game/dummy';
import type { PadDirection, RawPadEdge } from './game/input';
import { STAGE_ORDER } from './game/stages';
import { setLanguage, t } from './i18n';
import { en } from './i18n/en';
import { cellOf } from './game/grid';
import { ROSTER } from './instructions/fighters';
import {
  applyMe,
  CHEATS_KEY,
  CHEAT_GROUPS,
  CHEAT_ROWS,
  identityRefresher,
  loadCheats,
  MENU_TABS,
  loadWind,
  opponentChoiceOf,
  OPPONENT_CHOICES,
  opponentStep,
  PARTNERS,
  profileConfigured,
  resetCheats,
  resetModeOf,
  resolvePadMenu,
  saveCheats,
  saveWind,
  stageStep,
  stepCheat,
  tabStep,
  SUMMON_COLUMNS,
  summonStep,
  summonables,
  tileOf,
  tileStyle,
  toggleSide,
  windNoteArgs,
  windStep,
  WIND_KEY,
  type MenuIdentity,
} from './menu';
import { WIND, WIND_SETTINGS } from './game/wind';
describe('opponent select', () => {
  it('maps the match mode and partner to its value', () => {
    expect(opponentChoiceOf('practice', 'guard')).toBe('guard');
    expect(opponentChoiceOf('cpu', 'stand')).toBe('vsCpu');
    expect(opponentChoiceOf('story', 'stand')).toBe('story');
  });

  it('reads a joined local VS as its own placeholder (HPA-1219)', () => {
    expect(opponentChoiceOf('practice', 'guard', true)).toBe('versus');
    expect(opponentChoiceOf('cpu', 'stand', true)).toBe('versus');
    expect(opponentChoiceOf('story', 'stand', true)).toBe('versus');
  });

  it('resets to the picked mode, live partner changes aside', () => {
    expect(resetModeOf('vsCpu', 'practice')).toBe('cpu');
    expect(resetModeOf('vsCpu', 'story')).toBe('cpu');
    expect(resetModeOf('guard', 'cpu')).toBe('practice');
    expect(resetModeOf('guard', 'story')).toBe('practice');
    expect(resetModeOf('guard', 'practice')).toBeNull();
    expect(resetModeOf('story', 'practice')).toBeNull();
  });

  it('exits a joined VS on any pick, the live practice partner included', () => {
    // Placed in the list with null: neither restarts anything.
    expect(resetModeOf('versus', 'practice', true)).toBeNull();
    expect(resetModeOf('story', 'practice', true)).toBeNull();
    // Both practice partners and Vs. CPU end the seat.
    expect(resetModeOf('guard', 'practice', true)).toBe('practice');
    expect(resetModeOf('guard', 'cpu', true)).toBe('practice');
    expect(resetModeOf('vsCpu', 'cpu', true)).toBe('cpu');
    // An ordinary practice pick still leaves the live match alone.
    expect(resetModeOf('guard', 'practice', false)).toBeNull();
  });
});

describe('opponent stepper (HPA-1220)', () => {
  it('cycles the partners in dummy order, then Vs. CPU, with wraparound', () => {
    // The runtime dummy order is pinned here (test-only import) so menu.ts
    // stays type-only for the profile bundle.
    expect(PARTNERS).toEqual([...DUMMY_BEHAVIORS]);
    expect(OPPONENT_CHOICES).toEqual([...DUMMY_BEHAVIORS, 'vsCpu']);
    for (let i = 0; i < OPPONENT_CHOICES.length; i++) {
      const current = OPPONENT_CHOICES[i]!;
      expect(opponentStep(current, 1)).toBe(
        OPPONENT_CHOICES[(i + 1) % OPPONENT_CHOICES.length],
      );
      expect(opponentStep(current, -1)).toBe(
        OPPONENT_CHOICES[
          (i - 1 + OPPONENT_CHOICES.length) % OPPONENT_CHOICES.length
        ],
      );
    }
  });

  it('never steps into a special state from an ordinary one', () => {
    for (const choice of OPPONENT_CHOICES) {
      expect(opponentStep(choice, 1)).not.toBe('story');
      expect(opponentStep(choice, 1)).not.toBe('versus');
      expect(opponentStep(choice, -1)).not.toBe('story');
      expect(opponentStep(choice, -1)).not.toBe('versus');
    }
    expect(OPPONENT_CHOICES).not.toContain('story');
    expect(OPPONENT_CHOICES).not.toContain('versus');
  });

  it('steps off joined VS to the nearest ordinary end, deterministically', () => {
    expect(opponentStep('versus', 1)).toBe(OPPONENT_CHOICES[0]);
    expect(opponentStep('versus', -1)).toBe(
      OPPONENT_CHOICES[OPPONENT_CHOICES.length - 1],
    );
    expect(opponentStep('versus', 1)).toBe('stand');
    expect(opponentStep('versus', -1)).toBe('vsCpu');
  });

  it('keeps Story fixed and a disabled row still', () => {
    expect(opponentStep('story', 1)).toBeNull();
    expect(opponentStep('story', -1)).toBeNull();
    expect(opponentStep('stand', 1, false)).toBeNull();
    expect(opponentStep('vsCpu', -1, false)).toBeNull();
    expect(opponentStep('versus', 1, false)).toBeNull();
  });
});

describe('tabStep (HPA-1220)', () => {
  it('cycles the three tabs with wraparound', () => {
    expect(MENU_TABS).toEqual(['match', 'cheats', 'controls']);
    expect(tabStep('match', 1)).toBe('cheats');
    expect(tabStep('cheats', 1)).toBe('controls');
    expect(tabStep('controls', 1)).toBe('match');
    expect(tabStep('match', -1)).toBe('controls');
    expect(tabStep('controls', -1)).toBe('cheats');
    expect(tabStep('cheats', -1)).toBe('match');
  });
});

describe('stageStep (HPA-1227)', () => {
  // The original export/story order, pinned so the catalog's shared order
  // never drifts under the Menu's steppers.
  const ORDER = [
    'court',
    'train',
    'sakuranight',
    'trainnight',
    'dojin',
    'japan',
    'park',
    'parknight',
    'sakura',
    'greek',
    'space',
    'boss',
    'office',
    'office2',
    'brboss',
    'gi',
    'spacenight',
    'streetnight',
  ] as const;

  it('keeps the original entries as a prefix of the catalog order', () => {
    // Appended stages (HPA-1236) extend the order without editing this test.
    expect(STAGE_ORDER.slice(0, ORDER.length)).toEqual([...ORDER]);
  });

  it('steps next and previous through every stage, wrapping at both ends', () => {
    for (let i = 0; i < STAGE_ORDER.length; i++) {
      expect(stageStep(STAGE_ORDER[i]!, 1)).toBe(
        STAGE_ORDER[(i + 1) % STAGE_ORDER.length],
      );
      expect(stageStep(STAGE_ORDER[i]!, -1)).toBe(
        STAGE_ORDER[(i - 1 + STAGE_ORDER.length) % STAGE_ORDER.length],
      );
    }
    expect(stageStep(STAGE_ORDER.at(-1)!, 1)).toBe(STAGE_ORDER[0]);
    expect(stageStep(STAGE_ORDER[0]!, -1)).toBe(STAGE_ORDER.at(-1));
  });

  it('steps between adjacent original entries', () => {
    expect(stageStep('court', 1)).toBe('train');
    expect(stageStep('train', -1)).toBe('court');
    expect(stageStep('spacenight', 1)).toBe('streetnight');
    expect(stageStep('streetnight', -1)).toBe('spacenight');
  });
});

describe('resolvePadMenu (HPA-1220)', () => {
  const b = (slot: 0 | 1, button: number): RawPadEdge => ({
    slot,
    kind: 'button',
    button,
  });
  const d = (slot: 0 | 1, direction: PadDirection): RawPadEdge => ({
    slot,
    kind: 'direction',
    direction,
  });
  const none = { capture: null } as const;
  const keyboard = { capture: { device: 'keyboard', slot: null } } as const;
  const pad = (slot: 0 | 1 | null) =>
    ({ capture: { device: 'pad', slot } }) as const;

  it('takes Start, then View/B, then shoulders, then A, then directions', () => {
    expect(resolvePadMenu([], none)).toBeNull();
    // Start beats everything else in the batch, from either pad.
    expect(
      resolvePadMenu([d(0, 'left'), b(1, 0), b(0, 8), b(1, 9)], none),
    ).toEqual({ type: 'close' });
    // View and B both close, ahead of tabs and activation.
    expect(resolvePadMenu([b(0, 5), b(1, 8)], none)).toEqual({
      type: 'close',
    });
    expect(resolvePadMenu([b(0, 4), b(0, 1)], none)).toEqual({
      type: 'close',
    });
    // Shoulders beat A and directions; RB is next, LB previous.
    expect(resolvePadMenu([d(0, 'down'), b(1, 0), b(0, 5)], none)).toEqual({
      type: 'tab',
      delta: 1,
    });
    expect(resolvePadMenu([b(0, 0), b(0, 4)], none)).toEqual({
      type: 'tab',
      delta: -1,
    });
    // A beats a direction, whatever the slot.
    expect(resolvePadMenu([d(0, 'right'), b(1, 0)], none)).toEqual({
      type: 'activate',
    });
    expect(resolvePadMenu([d(1, 'up')], none)).toEqual({
      type: 'dir',
      direction: 'up',
    });
    // Other buttons are no command at all.
    expect(
      resolvePadMenu([b(0, 2), b(1, 3), b(0, 6), b(1, 10)], none),
    ).toBeNull();
  });

  it('breaks same-priority ties by slot, then fixed button/direction order', () => {
    // Both shoulders on one pad: LB (the lower button) decides, any order.
    expect(resolvePadMenu([b(0, 5), b(0, 4)], none)).toEqual({
      type: 'tab',
      delta: -1,
    });
    // Shoulders on two pads: the native slot order decides first.
    expect(resolvePadMenu([b(1, 4), b(0, 5)], none)).toEqual({
      type: 'tab',
      delta: 1,
    });
    // Directions: slot first, then left/right/up/down.
    expect(resolvePadMenu([d(1, 'left'), d(0, 'down')], none)).toEqual({
      type: 'dir',
      direction: 'down',
    });
    expect(resolvePadMenu([d(0, 'down'), d(0, 'left')], none)).toEqual({
      type: 'dir',
      direction: 'left',
    });
    expect(resolvePadMenu([d(0, 'up'), d(0, 'right')], none)).toEqual({
      type: 'dir',
      direction: 'right',
    });
  });

  it('lets only View escape a keyboard capture, from any pad', () => {
    expect(resolvePadMenu([b(1, 8)], keyboard)).toEqual({
      type: 'captureCancel',
    });
    // Everything else is ignored while listening, Start included.
    expect(
      resolvePadMenu([b(0, 9), b(0, 0), b(1, 4), d(0, 'left')], keyboard),
    ).toBeNull();
    expect(resolvePadMenu([b(0, 9), b(1, 8)], keyboard)).toEqual({
      type: 'captureCancel',
    });
  });

  it('filters a controller capture to the assigned slot', () => {
    // The other pad cannot swallow or cancel the capture.
    expect(resolvePadMenu([b(0, 2), d(0, 'right')], pad(1))).toBeNull();
    expect(resolvePadMenu([b(0, 8)], pad(1))).toBeNull();
    expect(resolvePadMenu([b(0, 8), b(1, 3)], pad(1))).toEqual({
      type: 'captureAssign',
      button: 3,
    });
    // No assigned pad listens nowhere.
    expect(resolvePadMenu([b(0, 8), b(0, 0)], pad(null))).toBeNull();
  });

  it('cancels a controller capture before assigning or refusing', () => {
    expect(resolvePadMenu([b(0, 0), b(0, 8)], pad(0))).toEqual({
      type: 'captureCancel',
    });
    expect(resolvePadMenu([d(0, 'left'), b(0, 8)], pad(0))).toEqual({
      type: 'captureCancel',
    });
  });

  it('assigns assignable buttons and refuses the rest in fixed order', () => {
    // Buttons ascend; a button beats a direction in the same batch.
    expect(resolvePadMenu([b(0, 3), b(0, 1)], pad(0))).toEqual({
      type: 'captureAssign',
      button: 1,
    });
    expect(resolvePadMenu([d(0, 'down'), b(0, 7)], pad(0))).toEqual({
      type: 'captureAssign',
      button: 7,
    });
    // Reserved buttons and directions refuse, naming the heard edge.
    expect(resolvePadMenu([b(0, 12)], pad(0))).toEqual({
      type: 'captureRefuse',
      edge: b(0, 12),
    });
    expect(resolvePadMenu([b(0, 9)], pad(0))).toEqual({
      type: 'captureRefuse',
      edge: b(0, 9),
    });
    expect(resolvePadMenu([d(0, 'up')], pad(0))).toEqual({
      type: 'captureRefuse',
      edge: d(0, 'up'),
    });
    // A reserved button ahead of a direction in fixed order refuses first.
    expect(resolvePadMenu([d(0, 'left'), b(0, 15)], pad(0))).toEqual({
      type: 'captureRefuse',
      edge: b(0, 15),
    });
  });
});

// The unit environment is node (vite.config test.environment), so the
// Menu's DOM journeys run in Task 5's browser suite. These source
// contracts pin the three fix-round regressions at the seam they broke:
// the panel's data attribute vs the dataset property navigation reads,
// the close guard's capture clear, and the link suppression guard.
describe('Menu/ControlsPanel source contracts (fix round 1)', () => {
  const menu = readFileSync(new URL('./Menu.svelte', import.meta.url), 'utf8');
  const panel = readFileSync(
    new URL('./ControlsPanel.svelte', import.meta.url),
    'utf8',
  );

  it('reads the bind-cell dataset property the panel actually declares', () => {
    expect(panel).toContain('data-bind-cell="keyboard"');
    expect(panel).toContain('data-bind-cell="pad"');
    // data-bind-cell surfaces as dataset.bindCell; dataset.device was the
    // absent property that kept the Controller preference from recording.
    expect(menu).not.toContain('dataset.device');
    expect(menu.match(/dataset\??\.bindCell/g)?.length).toBeGreaterThanOrEqual(
      5,
    );
  });

  it('clears capture only inside the stale-close guard', () => {
    const closeHandler = menu.slice(
      menu.indexOf('onclose={() => {'),
      menu.indexOf('oncancel='),
    );
    const guard = closeHandler.indexOf('if (!dialog?.open)');
    const clear = closeHandler.indexOf('capture = null', guard);
    expect(guard).toBeGreaterThanOrEqual(0);
    expect(clear).toBeGreaterThan(guard);
    expect(closeHandler.indexOf('capture = null')).toBe(clear);
  });

  it('suppresses both external links while a capture listens', () => {
    expect(menu.match(/onclick=\{onLinkClick\}/g)).toHaveLength(2);
    // A middle-click activates through auxclick, not click: both links
    // suppress that path too, or the href still opens while listening.
    expect(menu.match(/onauxclick=\{onLinkClick\}/g)).toHaveLength(2);
    expect(menu).toContain('if (capture) event.preventDefault();');
  });
});

describe('profileConfigured', () => {
  it('holds only with a build-time Google client ID', () => {
    expect(profileConfigured('google-client-id')).toBe(true);
    expect(profileConfigured('')).toBe(false);
    expect(profileConfigured(undefined)).toBe(false);
  });
});

describe('applyMe', () => {
  const blank: MenuIdentity = { user: null, loaded: false, failed: false };
  const user: ProfileUser = {
    name: 'Ryuko',
    avatarUrl: null,
    createdAt: '2026-11-06T05:53:34Z',
    unlocks: [],
  };

  it('loads the verified identity', () => {
    expect(applyMe(blank, { ok: true, user })).toEqual({
      user,
      loaded: true,
      failed: false,
    });
  });

  it('keeps it through a failed read, then recovers on the next answer', () => {
    const signedIn = applyMe(blank, { ok: true, user });
    const failed = applyMe(signedIn, { ok: false, user: null });
    expect(failed).toEqual({ user, loaded: true, failed: true });
    expect(applyMe(failed, { ok: true, user })).toEqual(signedIn);
  });

  it('signs out only on an authoritative answer', () => {
    const signedIn = applyMe(blank, { ok: true, user });
    expect(applyMe(signedIn, { ok: true, user: null })).toEqual({
      user: null,
      loaded: true,
      failed: false,
    });
  });

  it('fails rather than posing as signed out before the first answer', () => {
    expect(applyMe(blank, { ok: false, user: null })).toEqual({
      user: null,
      loaded: true,
      failed: true,
    });
  });
});

describe('cheats storage', () => {
  const saved: CheatOptions = {
    enabled: true,
    playerHpMultiplier: 2,
    playerMaxEn: 600,
    unlimitedEn: true,
    enemyHpMultiplier: 5,
    playerDamageMultiplier: 10,
    partnerHpMultiplier: 100,
    enemyStocksMultiplier: 5,
    lowHpLine: 0,
    playerDamageCutMultiplier: 5,
    playerDamageCutCap: 80,
    enemyDamageCutMultiplier: 2,
    enemyDamageCutCap: 40,
    lowHpSupers: true,
    brNoPartner: true,
    brHpPerKill: 1000,
    brEnPerKill: 0,
  };

  it('reads the saved settings as one JSON object under one key', () => {
    const keys: string[] = [];
    expect(
      loadCheats((key) => {
        keys.push(key);
        return JSON.stringify(saved);
      }),
    ).toEqual(saved);
    expect(keys).toEqual([CHEATS_KEY]);
  });

  it('reads the defaults for absent or malformed storage', () => {
    expect(loadCheats(() => null)).toEqual(DEFAULT_CHEATS);
    expect(loadCheats(() => '')).toEqual(DEFAULT_CHEATS);
    expect(loadCheats(() => 'not json')).toEqual(DEFAULT_CHEATS);
  });

  it('reads the defaults when the storage throws', () => {
    expect(
      loadCheats(() => {
        throw new Error('denied');
      }),
    ).toEqual(DEFAULT_CHEATS);
  });

  it('saves the whole object, and a reload restores it', () => {
    const writes: [string, string][] = [];
    saveCheats((key, value) => void writes.push([key, value]), saved);
    expect(writes).toEqual([[CHEATS_KEY, JSON.stringify(saved)]]);
    let stored: string | null = null;
    saveCheats((_key, value) => (stored = value), saved);
    expect(loadCheats(() => stored)).toEqual(saved);
  });

  it('swallows a failed write, leaving the setting usable', () => {
    expect(() =>
      saveCheats(() => {
        throw new Error('quota exceeded');
      }, saved),
    ).not.toThrow();
  });
});

describe('wind option (HPA-1050)', () => {
  it('steps through the five settings, wrapping both ways', () => {
    for (let i = 0; i < WIND_SETTINGS.length; i++) {
      expect(windStep(WIND_SETTINGS[i]!, 1)).toBe(
        WIND_SETTINGS[(i + 1) % WIND_SETTINGS.length],
      );
      expect(windStep(WIND_SETTINGS[i]!, -1)).toBe(
        WIND_SETTINGS[(i + WIND_SETTINGS.length - 1) % WIND_SETTINGS.length],
      );
    }
    expect(windStep('galeLeft', 1)).toBe('off');
    expect(windStep('off', -1)).toBe('galeLeft');
  });

  it("windNoteArgs reads the note's numbers from WIND", () => {
    expect(windNoteArgs('off')).toEqual({});
    expect(windNoteArgs('right')).toEqual({
      walk: '20',
      drift: '60',
      withIt: '1.5',
      intoIt: '0.5',
    });
    expect(windNoteArgs('left')).toEqual(windNoteArgs('right'));
    expect(windNoteArgs('galeRight')).toEqual({
      walk: '40',
      drift: '120',
      withIt: '2',
      stall: '150',
    });
    expect(windNoteArgs('galeLeft')).toEqual(windNoteArgs('galeRight'));
  });

  // The exact English sentences, rendered the way the Menu renders them:
  // t() with the note's own args, each word asserted.
  it('renders each setting’s English note exactly, through t()', () => {
    setLanguage('en');
    expect(t('match.windNotes.off', windNoteArgs('off'))).toBe(
      'No wind, unless one of the two fighters brings it.',
    );
    expect(t('match.windNotes.right', windNoteArgs('right'))).toBe(
      'Blows right. Walking and dashing ±20%, bodies in the air drift 60\u00a0px/s, shots ×1.5 with it and ×0.5 into it.',
    );
    expect(t('match.windNotes.left', windNoteArgs('left'))).toBe(
      'Blows left. Walking and dashing ±20%, bodies in the air drift 60\u00a0px/s, shots ×1.5 with it and ×0.5 into it.',
    );
    expect(t('match.windNotes.galeRight', windNoteArgs('galeRight'))).toBe(
      'Gale right. Walking and dashing ±40%, bodies in the air drift 120\u00a0px/s, shots ×2 with it; a shot fired into it stalls after 150\u00a0px.',
    );
    expect(t('match.windNotes.galeLeft', windNoteArgs('galeLeft'))).toBe(
      'Gale left. Walking and dashing ±40%, bodies in the air drift 120\u00a0px/s, shots ×2 with it; a shot fired into it stalls after 150\u00a0px.',
    );
  });

  it('formats a retuned table losslessly, never rounded to one decimal', () => {
    const { walk, shot } = WIND;
    try {
      WIND.walk = 0.25;
      WIND.shot = 0.25;
      expect(windNoteArgs('right')).toEqual({
        walk: '25',
        drift: '60',
        withIt: '1.25',
        intoIt: '0.75',
      });
      expect(windNoteArgs('galeRight').withIt).toBe('1.5');
    } finally {
      WIND.walk = walk;
      WIND.shot = shot;
    }
  });

  // 12 significant digits: a fine table value survives whole, and the
  // binary artefact of ×100 (0.7 × 100 = 70.00000000000001) never prints.
  it('formats a finer retuned table digit for digit, artefacts removed', () => {
    const { shot, drift } = WIND;
    try {
      WIND.shot = 0.1234;
      expect(windNoteArgs('right').withIt).toBe('1.1234');
      expect(windNoteArgs('right').intoIt).toBe('0.8766');
      expect(windNoteArgs('galeRight').withIt).toBe('1.2468');
      WIND.drift = 0.7;
      expect(windNoteArgs('right').drift).toBe('70');
    } finally {
      WIND.shot = shot;
      WIND.drift = drift;
    }
  });

  it('reads the saved setting, defaulting to off', () => {
    const keys: string[] = [];
    expect(
      loadWind((key) => {
        keys.push(key);
        return 'galeRight';
      }),
    ).toBe('galeRight');
    expect(keys).toEqual([WIND_KEY]);
    expect(loadWind(() => 'off')).toBe('off');
    expect(loadWind(() => null)).toBe('off');
    expect(loadWind(() => '')).toBe('off');
    expect(loadWind(() => 'gale')).toBe('off');
    expect(
      loadWind(() => {
        throw new Error('denied');
      }),
    ).toBe('off');
  });

  it('saves the plain setting under one key, and a reload restores it', () => {
    const writes: [string, string][] = [];
    saveWind((key, value) => void writes.push([key, value]), 'galeLeft');
    expect(writes).toEqual([[WIND_KEY, 'galeLeft']]);
    let stored: string | null = null;
    saveWind((_key, value) => (stored = value), 'left');
    expect(loadWind(() => stored)).toBe('left');
  });

  it('swallows a failed write', () => {
    expect(() =>
      saveWind(() => {
        throw new Error('quota exceeded');
      }, 'right'),
    ).not.toThrow();
  });
});

describe('identityRefresher', () => {
  const user: ProfileUser = {
    name: 'Ryuko',
    avatarUrl: null,
    createdAt: '2026-11-06T05:53:34Z',
    unlocks: [],
  };
  const deferred = <T>() => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => {
      resolve = res;
    });
    return { promise, resolve };
  };

  it('applies the resolved identity', async () => {
    const applied: (ProfileUser | null)[] = [];
    const refresh = identityRefresher(
      () => Promise.resolve(user),
      (next) => applied.push(next),
    );
    await refresh();
    expect(applied).toEqual([user]);
  });

  it('applies null for a signed-out or failed read', async () => {
    const applied: (ProfileUser | null)[] = [];
    const refresh = identityRefresher(
      () => Promise.resolve(null),
      (next) => applied.push(next),
    );
    await refresh();
    expect(applied).toEqual([null]);
  });

  it('keeps only the newest open when reads race', async () => {
    const first = deferred<ProfileUser | null>();
    const second = deferred<ProfileUser | null>();
    const reads = [first.promise, second.promise];
    const applied: (ProfileUser | null)[] = [];
    const refresh = identityRefresher(
      () => reads.shift() ?? Promise.resolve(null),
      (next) => applied.push(next),
    );
    const stale = refresh();
    const fresh = refresh();
    second.resolve(user);
    await fresh;
    first.resolve(null);
    await stale;
    expect(applied).toEqual([user]);
  });

  it('drops in-flight reads when invalidated', async () => {
    const pending = deferred<ProfileUser | null>();
    const applied: (ProfileUser | null)[] = [];
    const refresh = identityRefresher(
      () => pending.promise,
      (next) => applied.push(next),
    );
    const read = refresh();
    refresh.invalidate();
    pending.resolve(user);
    await read;
    expect(applied).toEqual([]);
  });
});

describe('cheat groups (HPA-972)', () => {
  it('groups every parameter row once, under the design table’s four groups', () => {
    // The names are the English dictionary's, keyed by the groups' ids.
    expect(CHEAT_GROUPS.map((group) => en.cheats.groups[group.id])).toEqual([
      'You · 1P',
      'Low HP',
      'Partners & enemies',
      'B.R. modes',
    ]);
    expect(CHEAT_ROWS.map((row) => row.field)).toEqual([
      'playerHpMultiplier',
      'playerDamageMultiplier',
      'playerMaxEn',
      'unlimitedEn',
      'lowHpLine',
      'playerDamageCutMultiplier',
      'playerDamageCutCap',
      'enemyDamageCutMultiplier',
      'enemyDamageCutCap',
      'lowHpSupers',
      'partnerHpMultiplier',
      'enemyHpMultiplier',
      'enemyStocksMultiplier',
      'brNoPartner',
      'brHpPerKill',
      'brEnPerKill',
    ]);
  });

  it('bounds each stepper to the normalization range at its step', () => {
    for (const row of CHEAT_ROWS) {
      if (row.kind !== 'stepper') continue;
      let value = normalizeCheats({
        ...DEFAULT_CHEATS,
        [row.field]: row.max!,
      })[row.field];
      expect(value, `${row.field} max`).toBe(row.max);
      // One step past the top clamps back to it.
      value = stepCheat(
        normalizeCheats({ ...DEFAULT_CHEATS, [row.field]: row.max! }),
        row.field,
        1,
      )[row.field];
      expect(value, `${row.field} over max`).toBe(row.max);
      value = stepCheat(
        normalizeCheats({ ...DEFAULT_CHEATS, [row.field]: row.min! }),
        row.field,
        -1,
      )[row.field];
      expect(value, `${row.field} under min`).toBe(row.min);
    }
  });

  it('steps each stepper by its own increment', () => {
    expect(stepCheat(DEFAULT_CHEATS, 'playerMaxEn', 1).playerMaxEn).toBe(400);
    expect(stepCheat(DEFAULT_CHEATS, 'playerMaxEn', -1).playerMaxEn).toBe(200);
    expect(
      stepCheat(DEFAULT_CHEATS, 'enemyStocksMultiplier', 1)
        .enemyStocksMultiplier,
    ).toBe(2);
    expect(stepCheat(DEFAULT_CHEATS, 'lowHpLine', -1).lowHpLine).toBe(20);
    expect(
      stepCheat(DEFAULT_CHEATS, 'playerDamageCutCap', 1).playerDamageCutCap,
    ).toBe(99.9);
    expect(
      stepCheat(DEFAULT_CHEATS, 'playerDamageCutCap', -1).playerDamageCutCap,
    ).toBe(98.9);
    expect(
      stepCheat(DEFAULT_CHEATS, 'enemyDamageCutCap', -1).enemyDamageCutCap,
    ).toBe(98.9);
    for (const field of ['playerDamageCutCap', 'enemyDamageCutCap'] as const)
      expect(CHEAT_ROWS.find((row) => row.field === field)).toMatchObject({
        step: 1,
        inputStep: 0.1,
      });
    // Switch rows only toggle, whichever way the arrows push.
    expect(stepCheat(DEFAULT_CHEATS, 'unlimitedEn', 1).unlimitedEn).toBe(true);
    expect(stepCheat(DEFAULT_CHEATS, 'unlimitedEn', -1).unlimitedEn).toBe(true);
    // The two nullable per-kill amounts are typed inputs, not steppers.
    for (const row of CHEAT_ROWS) {
      if (row.field === 'brHpPerKill' || row.field === 'brEnPerKill')
        expect(row.kind, row.field).toBe('input');
    }
  });

  it('steps the nullable B.R. awards coarsely around null (HPA-1220)', () => {
    for (const field of ['brHpPerKill', 'brEnPerKill'] as const) {
      const row = CHEAT_ROWS.find((entry) => entry.field === field);
      // Typed precise input, coarse pad step.
      expect(row, field).toMatchObject({ kind: 'input', step: 50 });
      const at = (value: number | null) => ({
        ...DEFAULT_CHEATS,
        [field]: value,
      });
      // Null is below the minimum: right enters at 0, left stays null.
      expect(stepCheat(at(null), field, 1)[field]).toBe(0);
      expect(stepCheat(at(null), field, -1)[field]).toBeNull();
      // Zero leaves back to null, and steps up coarsely.
      expect(stepCheat(at(0), field, -1)[field]).toBeNull();
      expect(stepCheat(at(0), field, 1)[field]).toBe(50);
      // Positive values clamp at 0 before they can return to null.
      expect(stepCheat(at(30), field, -1)[field]).toBe(0);
      expect(stepCheat(at(30), field, 1)[field]).toBe(80);
      // Non-multiples keep their offset.
      expect(stepCheat(at(123), field, 1)[field]).toBe(173);
      expect(stepCheat(at(123), field, -1)[field]).toBe(73);
      // The maximum holds under a further step.
      expect(stepCheat(at(1000), field, 1)[field]).toBe(1000);
      expect(stepCheat(at(1000), field, -1)[field]).toBe(950);
      expect(stepCheat(at(980), field, 1)[field]).toBe(1000);
    }
  });

  it('shows the Max EN row with the stock digit art', () => {
    const maxEn = CHEAT_ROWS.find((row) => row.field === 'playerMaxEn');
    expect(maxEn?.digits).toBe(true);
    for (const row of CHEAT_ROWS)
      if (row.field !== 'playerMaxEn')
        expect(row.digits, row.field).toBeFalsy();
  });

  it('resets every parameter to the defaults, master switch included', () => {
    expect(resetCheats()).toEqual(DEFAULT_CHEATS);
    expect(Object.keys(resetCheats()).length).toBe(
      Object.keys(DEFAULT_CHEATS).length,
    );
  });
});

describe('summon grid (HPA-972)', () => {
  it('offers every fighter but TRAINING, in roster order', () => {
    expect(summonables.map((entry) => entry.id)).toEqual(
      ROSTER.filter((entry) => entry.id !== 'training').map(
        (entry) => entry.id,
      ),
    );
    // Every fighter in the roster but TRAINING.
    expect(summonables.length).toBe(Object.keys(CHARACTERS).length - 1);
  });

  it('places each fighter on its select-sheet tile, a second form on the forms sheet', () => {
    // An authored fighter's tile is painted in the cell its spec names
    // (HPA-1308, HPA-1265); the loop below puts every tile where its grid cell
    // is.
    for (const [who, { seat }] of Object.entries(AUTHORED_SETTINGS))
      expect(cellOf(who as Who), who).toBe(seat);
    expect(tileStyle('ryuko')).toBe('--x: 0; --y: 0');
    // SHIN-Z shares Z-MEGA's cell, its face on the forms sheet (HPA-1082).
    expect(tileOf('shinz')).toEqual({ ...tileOf('zmega'), form: true });
    expect(tileStyle('shinz')).toBe(
      `${tileStyle('zmega')}; --face-sheet: var(--form-sheet)`,
    );
    for (const entry of summonables) {
      const tile = tileOf(entry.id)!;
      const grid = cellOf(entry.id);
      expect(tile.x).toBe((grid % 8) * 26);
      expect(tile.y).toBe(
        [0, 68, 137, 206, 275, 344][Math.floor(grid / 8)] + (grid % 2 ? 7 : 0),
      );
      expect(tile.x).toBeLessThanOrEqual(206 - 24);
      expect(tile.y).toBeLessThanOrEqual(417 - 60);
    }
  });

  it('walks the grid with WASD and arrows, clamped at the edges', () => {
    // A fixed count with a partial last row, so the clamps hold however many
    // fighters the roster has (the test above checks its size): the last
    // row's first cell steps down to the last one.
    const count = SUMMON_COLUMNS * 5 + 3;
    const last = count - 1;
    const lastRow = last - (last % SUMMON_COLUMNS);
    // Down a row and back up.
    expect(summonStep(0, count, 's')).toBe(SUMMON_COLUMNS);
    expect(summonStep(SUMMON_COLUMNS, count, 'w')).toBe(0);
    expect(summonStep(lastRow, count, 's')).toBe(last);
    expect(summonStep(last, count, 's')).toBe(last);
    expect(summonStep(0, count, 'w')).toBe(0);
    // Sideways never wraps between rows.
    expect(summonStep(0, count, 'a')).toBe(0);
    expect(summonStep(8, count, 'a')).toBe(8);
    expect(summonStep(7, count, 'd')).toBe(7);
    expect(summonStep(last, count, 'd')).toBe(last);
    expect(summonStep(5, count, 'd')).toBe(6);
    // Arrow keys step the same cells; other keys change nothing.
    expect(summonStep(3, count, 'ArrowRight')).toBe(4);
    expect(summonStep(3, count, 'ArrowLeft')).toBe(2);
    expect(summonStep(3, count, 'ArrowDown')).toBe(3 + SUMMON_COLUMNS);
    expect(summonStep(3, count, 'ArrowUp')).toBe(0);
    expect(summonStep(3, count, 'Enter')).toBe(3);
  });

  it('steps by the rendered column count at phone width', () => {
    const count = summonables.length;
    // Phone width renders four columns: down from the first tile is one
    // displayed row, not two.
    const last = count - 1;
    const lastRow = last - (last % 4);
    expect(summonStep(0, count, 's', 4)).toBe(4);
    expect(summonStep(4, count, 'w', 4)).toBe(0);
    expect(summonStep(lastRow - 4, count, 's', 4)).toBe(lastRow);
    expect(summonStep(last, count, 's', 4)).toBe(last);
    expect(summonStep(0, count, 'w', 4)).toBe(0);
    // Sideways still never wraps between rows.
    expect(summonStep(0, count, 'a', 4)).toBe(0);
    expect(summonStep(4, count, 'a', 4)).toBe(4);
    expect(summonStep(3, count, 'd', 4)).toBe(3);
    expect(summonStep(5, count, 'd', 4)).toBe(6);
    expect(summonStep(3, count, 'ArrowDown', 4)).toBe(7);
  });

  it('switches the summon side', () => {
    expect(toggleSide(-1)).toBe(1);
    expect(toggleSide(1)).toBe(-1);
  });
});
