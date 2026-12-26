// The guide's own text in 日本語 and 繁體中文 (HPA-902). moves.ts stays the
// English source and the structure (art, costs, stocks); a translation only
// swaps texts, found by the English section title and row name, never by
// position, so whatever it lacks reads in English.
import type { Language } from '../i18n';
import { authoredOf } from '../game/authored';
import type { FighterGuide } from './moves';

export interface GuideText {
  titles: Record<string, string>; // key: English section title
  notes: Record<string, string>; // key: whole English section note (non-empty ones)
  inputs: Record<string, string>; // key: whole English input HTML string; only inputs that carry English words
  shared: SectionText; // the SHARED how-to-play sections
  fighters: Record<
    string,
    { role: string; tag: string; sections: SectionText }
  >; // key: fighter id, e.g. ryuko
}
// outer key: English section title; inner key: exact English row name (may contain HTML)
export type SectionText = Record<
  string,
  Record<string, { name: string; desc: string }>
>;

// Each language is its own chunk, fetched only once it is chosen.
export const GUIDE_TEXTS: Record<
  Exclude<Language, 'en'>,
  () => Promise<{ default: GuideText }>
> = {
  ja: () => import('./moves.ja'),
  'zh-Hant': () => import('./moves.zh-hant'),
};

// Undefined, which reads as English, for English itself (nothing to fetch) and
// for a load that fails.
export const loadGuideText = async (
  language: Language,
): Promise<GuideText | undefined> => {
  if (language === 'en') return undefined;
  try {
    return (await GUIDE_TEXTS[language]()).default;
  } catch {
    return undefined;
  }
};

// The text the page opens with, so a 日本語 or 繁中 page never paints the English
// guide and then swaps. Given up on after 3 s, so a stalled download never holds
// the page back: the component loads it again and swaps it in.
export const preloadGuideText = async (
  language: Language,
): Promise<Partial<Record<Language, GuideText>>> => {
  if (language === 'en') return {};
  let stop = () => {};
  const timeout = new Promise<undefined>((resolve) => {
    const timer = setTimeout(resolve, 3000);
    stop = () => clearTimeout(timer);
  });
  const text = await Promise.race([loadGuideText(language), timeout]);
  stop(); // loadGuideText never rejects, so this always runs
  return text ? { [language]: text } : {};
};

type Sections = FighterGuide['sections'];

const sectionsIn = (
  sections: Sections,
  text: GuideText | undefined,
  own: SectionText | undefined,
  actions: readonly number[] = [],
) =>
  sections.map((section) => ({
    ...section,
    // The page keys its blocks by the English title and row name: two
    // translations may read the same, and a repeated key crashes Svelte.
    key: section.title,
    title: text?.titles[section.title] ?? section.title,
    note: text?.notes[section.note] ?? section.note,
    rows: section.rows
      .filter(
        (row) =>
          row.requiresAction === undefined ||
          actions.includes(row.requiresAction),
      )
      .map((row) => ({
        ...row,
        ...own?.[section.title]?.[row.name],
        key: row.name,
        input: text?.inputs[row.input] ?? row.input,
      })),
  }));

// A fighter's page as it reads with a language's text, the shared how-to-play
// sections first; without one (or without an entry) it reads in English.
export const guideIn = (
  text: GuideText | undefined,
  who: string,
  guide: FighterGuide,
  shared: Sections,
  actions = authoredOf(who)?.commandActions,
) => {
  const own = text?.fighters[who];
  return {
    role: own?.role ?? guide.role,
    tag: own?.tag ?? guide.tag,
    sections: [
      ...sectionsIn(shared, text, text?.shared),
      ...sectionsIn(guide.sections, text, own?.sections, actions),
    ],
  };
};
