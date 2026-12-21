// The UI's text outside the canvas (HPA-901). No library: one typed dictionary
// per language (en.ts is the source), a lookup with {name} placeholders, and
// the current language as one value every t() call reads, so a switch
// re-renders whatever was looked up while rendering. Keep the game's and the
// Worker's code out of this module; achievements/rules.ts, which the Worker
// imports, holds ids only.
import { createSubscriber } from 'svelte/reactivity';
import { en, type Key } from './en';
import { ja } from './ja';
import { zhHant } from './zh-hant';

export type Language = 'en' | 'ja' | 'zh-Hant';

// Each language named in its own script, in the Menu's stepper order; `short`
// is the guide and profile pages' picker button, `date` the BCP-47 tag Intl
// formats dates with, `google` the locale Google's sign-in button takes.
export const LANGUAGES: readonly {
  id: Language;
  name: string;
  short: string;
  date: string;
  google: string;
}[] = [
  { id: 'en', name: 'English', short: 'EN', date: 'en', google: 'en' },
  { id: 'ja', name: '日本語', short: '日本語', date: 'ja-JP', google: 'ja' },
  {
    id: 'zh-Hant',
    name: '繁體中文',
    short: '繁中',
    date: 'zh-TW',
    google: 'zh_TW',
  },
];

const info = (lang: Language) => LANGUAGES.find(({ id }) => id === lang)!;
export const dateLocale = (lang: Language) => info(lang).date;
export const googleLocale = (lang: Language) => info(lang).google;

const DICTIONARIES = { en, ja, 'zh-Hant': zhHant };

// The browser's choice, navigator.languages in preference order: the first
// entry in a language this UI has decides (ja* Japanese, any zh* Traditional
// Chinese, en* English), so a visitor listing English first reads English; an
// unsupported language is skipped and an empty list reads English.
export const detectLanguage = (languages: readonly string[]): Language => {
  for (const tag of languages) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'en') return 'en';
    if (base === 'ja') return 'ja';
    if (base === 'zh') return 'zh-Hant';
  }
  return 'en';
};

// One ◀/▶ press on the Menu's Language stepper, wrapping at both ends.
export const languageStep = (current: Language, delta: 1 | -1): Language => {
  const at = LANGUAGES.findIndex(({ id }) => id === current);
  return LANGUAGES[(at + delta + LANGUAGES.length) % LANGUAGES.length]!.id;
};

// The choice persists on the device alone, one key for the game, guide and
// profile pages.
export const LANGUAGE_KEY = 'scwu.language';

const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.some(({ id }) => id === value);

// The saved choice through an injected storage read (the loadCheats
// pattern); nothing saved, something unknown or a throwing read falls back to
// the browser's language.
export const loadLanguage = (
  read: (key: string) => string | null,
  languages: readonly string[],
): Language => {
  try {
    const saved = read(LANGUAGE_KEY);
    if (isLanguage(saved)) return saved;
  } catch {
    // Unreadable storage reads as never saved.
  }
  return detectLanguage(languages);
};

// A failed write is swallowed: the choice stays for this visit.
export const saveLanguage = (
  write: (key: string, value: string) => void,
  language: Language,
) => {
  try {
    write(LANGUAGE_KEY, language);
  } catch {
    // Nothing more can be done without storage.
  }
};

// The current language, kept where plain modules and components alike can
// read it. createSubscriber ties a read made inside an effect, a $derived or
// a template to setLanguage's change; anywhere else a read is just the value.
let current: Language = 'en';
let changed = () => {};
const subscribe = createSubscriber((update) => {
  changed = update;
  return () => {
    changed = () => {};
  };
});

export const language = (): Language => {
  subscribe();
  return current;
};

// Applies a language to the page: every t() re-renders and <html lang> picks
// the Japanese or Chinese Han shapes and the font stack (arcade.css).
// A pick of the language already shown redraws nothing (Profile's Google
// button would be torn down and rebuilt for no change).
export const setLanguage = (next: Language) => {
  const same = next === current;
  current = next;
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  if (!same) changed();
};

// A pick made in another tab (the guide or profile opened from the Menu)
// reaches this one: the browser fires 'storage' only in the other tabs. One
// stable listener, so every initLanguage() call adds it once.
const onStorage = (event: StorageEvent) => {
  if (event.key === LANGUAGE_KEY && isLanguage(event.newValue))
    setLanguage(event.newValue);
};

// Each page's entry point: the saved language, else the browser's, and then
// follows a pick made in another tab.
export const initLanguage = () => {
  setLanguage(
    loadLanguage((key) => localStorage.getItem(key), navigator.languages),
  );
  window.addEventListener('storage', onStorage);
};

// A pick in the UI: applied at once and saved for the next visit.
export const chooseLanguage = (next: Language) => {
  setLanguage(next);
  saveLanguage((key, value) => localStorage.setItem(key, value), next);
};

export type Params = Record<string, string | number>;

// A text in a given language with its {name} placeholders filled; one left
// without a value stays as written.
export const textOf = (lang: Language, key: Key, params?: Params): string => {
  let node: unknown = DICTIONARIES[lang];
  for (const part of key.split('.'))
    node = (node as Record<string, unknown>)[part];
  const text = node as string;
  return params
    ? text.replace(/\{(\w+)\}/g, (hole, name: string) =>
        String(params[name] ?? hole),
      )
    : text;
};

// A text in the current language, looked up where it renders.
export const t = (key: Key, params?: Params): string =>
  textOf(language(), key, params);
