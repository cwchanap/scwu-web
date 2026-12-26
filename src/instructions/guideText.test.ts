import { beforeAll, describe, expect, it, vi } from 'vitest';
import { LANGUAGES } from '../i18n';
import {
  GUIDE_TEXTS,
  guideIn,
  loadGuideText,
  preloadGuideText,
  type GuideText,
} from './guideText';
import { GUIDES_DATA, SHARED, type FighterGuide } from './moves';

const GUIDES: Record<string, FighterGuide> = GUIDES_DATA;

it.each(LANGUAGES.map(({ id }) => id))(
  'shows only the direct Delta commands available in this build (%s)',
  async (language) => {
    const text = await loadGuideText(language);
    const specials = (actions?: number[]) =>
      guideIn(text, 'delta', GUIDES_DATA.delta, [], actions)
        .sections.find((s) => s.key === 'Specials')!
        .rows.map((row) => row.key);
    expect(specials()).toEqual(expect.arrayContaining(['REAP', 'ROUND']));
    // A preview on main's earlier export still has the PASS finisher.
    expect(specials([])).toContain('PASS · BACK · ROUND');
    expect(specials([])).not.toContain('REAP');
    expect(specials([])).not.toContain('ROUND');
    expect(specials([17016])).toContain('REAP');
    expect(specials([17016])).not.toContain('ROUND');
  },
);

const SECTIONS = [
  ...SHARED,
  ...Object.values(GUIDES).flatMap((guide) => guide.sections),
];

// The shared how-to-play sections and each fighter's, beside the translation's.
const pagesOf = (text: GuideText) => [
  { who: 'shared', sections: SHARED, own: text.shared },
  ...Object.entries(GUIDES).map(([who, guide]) => ({
    who,
    sections: guide.sections,
    own: text.fighters[who]?.sections ?? {},
  })),
];

// Both ways: what English has and the translation lacks, and the reverse.
const mismatches = (
  where: string,
  english: string[],
  translated: Record<string, unknown>,
) => [
  ...english
    .filter((key) => !Object.hasOwn(translated, key))
    .map((key) => `${where} > ${key}: missing`),
  ...Object.keys(translated)
    .filter((key) => !english.includes(key))
    .map((key) => `${where} > ${key}: not in the English guide`),
];

// An input with words to translate: a letter outside its key caps.
const hasWords = (html: string) =>
  /[a-z]/i.test(html.replace(/<kbd>.*?<\/kbd>|<[^>]+>/g, ''));

// Key caps and motions are compared whole, being the same in every language;
// any other tag by itself. Sorted, as a translation may reorder them.
const tagsOf = (html: string) =>
  (
    html.match(/<kbd>.*?<\/kbd>|<span class="motion">.*?<\/span>|<[^>]+>/g) ??
    []
  )
    .sort()
    .join('');

// HPA-902. A changed English description under the same row name is not caught
// here: a PR that changes English guide text updates both translations.
describe.each(LANGUAGES.flatMap(({ id }) => (id === 'en' ? [] : [id])))(
  'the guide in %s',
  (language) => {
    // Loaded per language, so one file's failure leaves the other's results.
    let text: GuideText;
    beforeAll(async () => {
      text = (await GUIDE_TEXTS[language]()).default;
    });

    it('has exactly the English fighters, section titles and row names', () => {
      const problems = mismatches(
        `${language} > fighters`,
        Object.keys(GUIDES),
        text.fighters,
      );
      for (const { who, sections, own } of pagesOf(text)) {
        const page = `${language} > ${who}`;
        problems.push(
          ...mismatches(
            page,
            sections.map((section) => section.title),
            own,
          ),
          ...sections.flatMap((section) =>
            mismatches(
              `${page} > ${section.title}`,
              section.rows.map((row) => row.name),
              own[section.title] ?? {},
            ),
          ),
        );
      }
      expect(problems).toEqual([]);
    });

    it('has every title, note and input with words, and no other', () => {
      const inputs = SECTIONS.flatMap((section) =>
        section.rows.map((row) => row.input),
      ).filter(hasWords);
      const problems = [
        ...mismatches(
          `${language} > titles`,
          [...new Set(SECTIONS.map((section) => section.title))],
          text.titles,
        ),
        ...mismatches(
          `${language} > notes`,
          [...new Set(SECTIONS.map((section) => section.note))].filter(Boolean),
          text.notes,
        ),
        ...Object.keys(text.inputs)
          .filter((input) => !inputs.includes(input))
          .map((input) => `${language} > inputs > ${input}: not such an input`),
      ];
      for (const { who, sections } of pagesOf(text))
        for (const section of sections)
          for (const row of section.rows)
            if (
              hasWords(row.input) &&
              (!Object.hasOwn(text.inputs, row.input) ||
                text.inputs[row.input] === row.input)
            )
              problems.push(
                `${language} > ${who} > ${section.title} > ${row.name}: input missing: ${row.input}`,
              );
      expect(problems).toEqual([]);
    });

    it('keeps each English string’s inline tags, and leaves none empty', () => {
      const problems: string[] = [];
      const check = (where: string, english: string, translated?: string) => {
        // What is missing is the coverage tests' to report.
        if (translated === undefined) return;
        if (!translated.trim()) problems.push(`${where}: empty`);
        else if (tagsOf(translated) !== tagsOf(english))
          problems.push(
            `${where}: tags "${tagsOf(translated)}", English "${tagsOf(english)}"`,
          );
      };
      for (const [who, guide] of Object.entries(GUIDES)) {
        const own = text.fighters[who];
        check(`${language} > ${who} > role`, guide.role, own?.role);
        check(`${language} > ${who} > tag`, guide.tag, own?.tag);
      }
      for (const { who, sections, own } of pagesOf(text))
        for (const { title, note, rows } of sections) {
          const at = `${language} > ${who} > ${title}`;
          check(`${at} > title`, title, text.titles[title]);
          check(`${at} > note`, note, text.notes[note]);
          for (const row of rows) {
            const entry = own[title]?.[row.name];
            check(`${at} > ${row.name} > name`, row.name, entry?.name);
            check(`${at} > ${row.name} > desc`, row.desc, entry?.desc);
            check(
              `${at} > ${row.name} > input`,
              row.input,
              text.inputs[row.input],
            );
          }
        }
      expect(problems).toEqual([]);
    });
  },
);

describe('the guide without its translation', () => {
  const row = (name: string, input: string) => ({
    name,
    input,
    desc: `${name}.`,
    cost: 0,
  });
  const guide: FighterGuide = {
    art: '',
    nameplate: '',
    role: 'Pilot',
    tag: 'Hero.',
    ex: false,
    sections: [
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [row('Drill', 'hold away'), row('Axe', '<kbd>G</kbd>')],
      },
    ],
  };
  const empty: GuideText = {
    titles: {},
    notes: {},
    inputs: {},
    shared: {},
    fighters: {},
  };

  it('has nothing to load for English, and takes a failed load as none', async () => {
    expect(await loadGuideText('en')).toBeUndefined();
    const load = vi
      .spyOn(GUIDE_TEXTS, 'ja')
      .mockRejectedValueOnce(new Error('offline'));
    expect(await loadGuideText('ja')).toBeUndefined();
    expect(load).toHaveBeenCalledOnce();
    load.mockRestore();
  });

  it('opens with the chosen text, but does not wait on a stalled load', async () => {
    vi.useFakeTimers();
    expect((await preloadGuideText('ja')).ja).toBeDefined();
    expect(await preloadGuideText('en')).toEqual({});
    expect(vi.getTimerCount()).toBe(0);
    const stalled = vi
      .spyOn(GUIDE_TEXTS, 'ja')
      .mockReturnValue(new Promise(() => {}));
    const opened = preloadGuideText('ja');
    await vi.advanceTimersByTimeAsync(3000);
    expect(await opened).toEqual({});
    stalled.mockRestore();
    vi.useRealTimers();
  });

  it('reads English with no text, or none for the fighter', () => {
    for (const text of [undefined, empty]) {
      const shown = guideIn(text, 'ryuko', guide, []);
      expect(shown).toMatchObject({ role: 'Pilot', tag: 'Hero.' });
      expect(shown.sections).toMatchObject(guide.sections);
    }
  });

  it('swaps what a text has, found by name, and keys by the English', () => {
    const [section] = guideIn(
      {
        ...empty,
        inputs: { 'hold away': 'away' },
        fighters: {
          ryuko: {
            role: 'R',
            tag: 'T',
            // Only the second row, under the first one's English name.
            sections: { Specials: { Axe: { name: 'Drill', desc: 'D' } } },
          },
        },
      },
      'ryuko',
      guide,
      [],
    ).sections;
    expect(section).toMatchObject({ key: 'Specials', title: 'Specials' });
    expect(section!.rows).toMatchObject([
      { key: 'Drill', name: 'Drill', desc: 'Drill.', input: 'away' },
      { key: 'Axe', name: 'Drill', desc: 'D', input: '<kbd>G</kbd>' },
    ]);
  });
});
