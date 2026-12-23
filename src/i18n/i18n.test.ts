import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from './en';
import {
  chooseLanguage,
  dateLocale,
  detectLanguage,
  googleLocale,
  initLanguage,
  languageStep,
  LANGUAGE_KEY,
  LANGUAGES,
  loadLanguage,
  saveLanguage,
  setLanguage,
  t,
  textOf,
} from './index';
import { ja } from './ja';
import { zhHant } from './zh-hant';

describe('detectLanguage', () => {
  it.each([
    [['ja'], 'ja'],
    [['ja-JP'], 'ja'],
    [['zh'], 'zh-Hant'],
    [['zh-CN'], 'zh-Hant'],
    [['zh-TW'], 'zh-Hant'],
    [['zh-Hant-HK'], 'zh-Hant'],
    [['en-US'], 'en'],
    [['fr'], 'en'],
    [[], 'en'],
    [[''], 'en'],
  ] as const)('maps %j to %s', (languages, expected) => {
    expect(detectLanguage(languages)).toBe(expected);
  });

  it('lets the first supported entry decide, skipping unsupported ones', () => {
    expect(detectLanguage(['ja', 'en-US'])).toBe('ja');
    expect(detectLanguage(['en-US', 'ja'])).toBe('en');
    expect(detectLanguage(['zh-TW', 'ja'])).toBe('zh-Hant');
    expect(detectLanguage(['fr-FR', 'de', 'ja-JP', 'zh'])).toBe('ja');
    expect(detectLanguage(['fr', 'de'])).toBe('en');
  });

  it('reads the tag case-insensitively', () => {
    expect(detectLanguage(['JA-jp'])).toBe('ja');
    expect(detectLanguage(['ZH-hant'])).toBe('zh-Hant');
  });
});

describe('the saved language', () => {
  it('reads a saved choice before the browser’s language', () => {
    const read = (key: string) => (key === LANGUAGE_KEY ? 'zh-Hant' : null);
    expect(loadLanguage(read, ['ja'])).toBe('zh-Hant');
    expect(loadLanguage(() => 'en', ['ja'])).toBe('en');
  });

  it('detects the browser’s language on a first visit', () => {
    expect(loadLanguage(() => null, ['ja-JP'])).toBe('ja');
    expect(loadLanguage(() => null, ['de'])).toBe('en');
  });

  it('falls back to detection on an unknown or garbage value', () => {
    for (const saved of ['', 'fr', 'JA', '{"language":"ja"}', 'undefined'])
      expect(
        loadLanguage(() => saved, ['zh-TW']),
        saved,
      ).toBe('zh-Hant');
  });

  it('reads a throwing storage as never saved', () => {
    const read = () => {
      throw new Error('denied');
    };
    expect(loadLanguage(read, ['ja'])).toBe('ja');
  });

  it('writes the plain id under one key and swallows a failed write', () => {
    const written: [string, string][] = [];
    saveLanguage((key, value) => written.push([key, value]), 'ja');
    expect(written).toEqual([['scwu.language', 'ja']]);
    expect(() =>
      saveLanguage(() => {
        throw new Error('full');
      }, 'en'),
    ).not.toThrow();
    // What was written reads back.
    expect(loadLanguage(() => written[0]![1], [])).toBe('ja');
  });

  it('steps the Language row through every language, wrapping', () => {
    expect(languageStep('en', 1)).toBe('ja');
    expect(languageStep('ja', 1)).toBe('zh-Hant');
    expect(languageStep('zh-Hant', 1)).toBe('en');
    expect(languageStep('en', -1)).toBe('zh-Hant');
    expect(languageStep('ja', -1)).toBe('en');
  });
});

describe('the language table', () => {
  it('names each language in its own script and gives the picker a short label', () => {
    expect(LANGUAGES.map(({ id, name, short }) => [id, name, short])).toEqual([
      ['en', 'English', 'EN'],
      ['ja', '日本語', '日本語'],
      ['zh-Hant', '繁體中文', '繁中'],
    ]);
  });

  it('maps each language to the tags Intl and Google’s sign-in button take', () => {
    expect(
      LANGUAGES.map(({ id }) => [dateLocale(id), googleLocale(id)]),
    ).toEqual([
      ['en', 'en'],
      ['ja-JP', 'ja'],
      ['zh-TW', 'zh_TW'],
    ]);
  });

  it('formats a profile date in the chosen language', () => {
    const day = new Date('2026-12-02T02:30:00Z');
    const format = (id: (typeof LANGUAGES)[number]['id']) =>
      day.toLocaleDateString(dateLocale(id), {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      });
    expect(format('en')).toBe('December 2, 2026');
    expect(format('ja')).toBe('2026年12月2日');
    expect(format('zh-Hant')).toBe('2026年12月2日');
  });
});

// Every text of a dictionary with its dotted path, the keys t() takes.
const texts = (node: object, path = ''): [string, string][] =>
  Object.entries(node).flatMap(([name, value]) =>
    typeof value === 'string'
      ? [[`${path}${name}`, value] as [string, string]]
      : texts(value as object, `${path}${name}.`),
  );
const holes = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!).sort();

describe('the dictionaries', () => {
  const source = texts(en);
  const others = { ja: texts(ja), 'zh-Hant': texts(zhHant) };

  it('hold the same keys in every language, id-keyed tables included', () => {
    // The types already make a missing key fail the check; this reads what
    // actually ships.
    for (const [language, list] of Object.entries(others))
      expect(
        list.map(([key]) => key),
        language,
      ).toEqual(source.map(([key]) => key));
    // The tables the ids of the game decide the rows of.
    for (const table of [
      'achievements',
      'partners',
      'actions',
      'touch',
      'cheats.groups',
      'cheats.rows',
    ])
      expect(
        source.filter(([key]) => key.startsWith(`${table}.`)).length,
        table,
      ).toBeGreaterThan(0);
  });

  it('hold no empty text', () => {
    for (const [language, list] of [
      ['en', source],
      ...Object.entries(others),
    ] as [string, [string, string][]][])
      for (const [key, text] of list)
        expect(text.trim(), `${language} ${key}`).not.toBe('');
  });

  it('keep every placeholder of the English text, and add none', () => {
    for (const [language, list] of Object.entries(others))
      list.forEach(([key, text], i) =>
        expect(holes(text), `${language} ${key}`).toEqual(holes(source[i]![1])),
      );
  });

  it('words the Wind row in every language, its notes with their placeholders', () => {
    expect(en.match.windValues.right).toBe('Right');
    expect(ja.match.windValues.galeLeft).toBe('左の強風');
    expect(zhHant.match.windValues.off).toBe('關閉');
    expect(en.match.windNotes.galeRight).toContain('{stall}');
    expect(ja.match.windNotes.left).toContain('{intoIt}');
    expect(zhHant.match.windHelp).toContain('僅限練習');
  });

  it('keeps every Wind note number and px unit together', () => {
    for (const dictionary of [en, ja, zhHant]) {
      for (const key of ['right', 'left', 'galeRight', 'galeLeft'] as const)
        expect(dictionary.match.windNotes[key]).toContain('{drift}\u00a0px');
      for (const key of ['galeRight', 'galeLeft'] as const)
        expect(dictionary.match.windNotes[key]).toContain('{stall}\u00a0px');
    }
  });
});

describe('lookup', () => {
  it('fills {name} placeholders and leaves an unfilled one as written', () => {
    expect(textOf('en', 'app.loadingStage', { stage: 'Sport Court' })).toBe(
      'Opening Sport Court.',
    );
    expect(textOf('en', 'app.loadingStage')).toBe('Opening {stage}.');
    expect(textOf('en', 'app.status.time', { value: 99 })).toBe('Time: 99');
    // A value is inserted as it is, "$&" and the like included.
    expect(textOf('en', 'summon.joined', { name: '$& $1' })).toBe(
      '$& $1 joined the fight.',
    );
  });

  it('words the guide’s stock texts with their counts', () => {
    expect(textOf('en', 'guide.stock', { count: 1 })).toBe('1 stock');
    expect(textOf('en', 'guide.stocks', { count: 2 })).toBe('2 stocks');
    expect(textOf('en', 'guide.stockOf', { cost: 2, cap: 3 })).toBe(
      '2 of 3 stocks',
    );
    expect(textOf('ja', 'guide.gauge', { stocks: '3 ストック' })).toBe(
      'パワーゲージ: 3 ストック',
    );
    expect(textOf('en', 'profile.earned', { count: 4, total: 12 })).toBe(
      '4 of 12 earned',
    );
  });

  it('reads each language from its own dictionary', () => {
    expect(textOf('en', 'menu.tabs.match')).toBe('Match');
    expect(textOf('ja', 'menu.tabs.match')).toBe('対戦');
    expect(textOf('zh-Hant', 'menu.tabs.cheats')).toBe('作弊');
    expect(textOf('ja', 'achievements.perfect.name')).toBe('パーフェクト');
    expect(textOf('en', 'cheats.rows.brHpPerKill.label')).toBe('HP per kill');
  });

  it('follows the current language, English before any is chosen', () => {
    expect(t('menu.tabs.match')).toBe('Match');
    setLanguage('ja');
    try {
      expect(t('menu.tabs.match')).toBe('対戦');
    } finally {
      setLanguage('en');
    }
    expect(t('menu.tabs.match')).toBe('Match');
  });
});

// What each page's entry point and the Menu's stepper do in a browser, with the
// browser's globals stubbed. isolate is off, so each test puts back English.
describe('the browser entry points', () => {
  const browser = (languages: string[], saved?: string) => {
    const root = { lang: '' };
    const store = new Map<string, string>();
    if (saved) store.set(LANGUAGE_KEY, saved);
    const listeners: Array<(event: StorageEvent) => void> = [];
    vi.stubGlobal('document', { documentElement: root });
    vi.stubGlobal('navigator', { languages });
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    });
    vi.stubGlobal('window', {
      addEventListener: (
        type: string,
        listener: (event: StorageEvent) => void,
      ) => {
        if (type === 'storage' && !listeners.includes(listener))
          listeners.push(listener);
      },
    });
    // What another tab's write looks like to this one.
    const otherTab = (key: string, newValue: string | null) =>
      listeners.forEach((listener) =>
        listener({ key, newValue } as StorageEvent),
      );
    return { root, store, listeners, otherTab };
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    setLanguage('en');
  });

  it('opens a first visit in the browser’s language and sets <html lang>', () => {
    const { root } = browser(['ja-JP']);
    initLanguage();
    expect(root.lang).toBe('ja');
    expect(t('menu.tabs.match')).toBe('対戦');
  });

  it('opens a later visit in the saved language, whatever the browser says', () => {
    const { root } = browser(['ja-JP'], 'zh-Hant');
    initLanguage();
    expect(root.lang).toBe('zh-Hant');
    expect(t('menu.tabs.match')).toBe(textOf('zh-Hant', 'menu.tabs.match'));
  });

  it('applies a pick at once and saves it for the other pages', () => {
    const { root, store } = browser(['en-US']);
    initLanguage();
    expect(root.lang).toBe('en');
    chooseLanguage('ja');
    expect(root.lang).toBe('ja');
    expect(t('menu.tabs.match')).toBe('対戦');
    expect(store.get(LANGUAGE_KEY)).toBe('ja');
    initLanguage();
    expect(root.lang).toBe('ja');
  });

  it('follows a pick made in another tab, and only a real language', () => {
    const { root, listeners, otherTab } = browser(['en-US']);
    initLanguage();
    initLanguage();
    expect(listeners).toHaveLength(1);
    otherTab(LANGUAGE_KEY, 'zh-Hant');
    expect(root.lang).toBe('zh-Hant');
    expect(t('menu.tabs.match')).toBe(textOf('zh-Hant', 'menu.tabs.match'));
    otherTab(LANGUAGE_KEY, 'fr');
    otherTab(LANGUAGE_KEY, null);
    otherTab('scwu.cheats', 'ja');
    expect(root.lang).toBe('zh-Hant');
  });
});
