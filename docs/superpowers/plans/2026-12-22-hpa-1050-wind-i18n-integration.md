# HPA-1050 Wind row i18n integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put PR #123 on the latest `main` by rebase, make the Menu's Wind row read from the three i18n dictionaries, close the two parked minors and tick the first plan's agent-run checkboxes.

**Architecture:** `main`'s i18n (HPA-901) owns every UI text outside the canvas: `src/i18n/en.ts` is the source dictionary, `ja.ts` and `zh-hant.ts` must match its shape, and components look text up with `t()` where it renders. The Wind row's texts move from `menu.ts` and `Menu.svelte` into the dictionaries; `menu.ts` keeps only the note's numbers. The history is rewritten once, onto the latest `main`, and pushed with a lease.

**Tech Stack:** Git, TypeScript, Svelte 5, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-hpa-1050-wind-i18n-integration-design.md`

## Global Constraints

- From `main`'s `AGENTS.md`: "**New UI text goes into all three dictionaries in the same PR.**"
- "Look text up where it renders with `t()`", "never in a module constant, so a switch updates what is open."
- "`en.ts` is the source dictionary, `ja.ts` and `zh-hant.ts` must match its shape (a missing key fails `bun run check`)"; "`{name}` marks a placeholder every language keeps"; the dictionary module "imports types only, never the game's or the Worker's code."
- Where text sits in an id-keyed table the dictionary is typed over the same id union: `Record<WindSetting, string>`.
- `src/game/wind.ts` keeps no runtime imports (the Menu and `profile.html` read it).
- The wind rule, its `WIND` numbers and the HUD are not touched (the `WIND ▶` tag is inside the canvas).
- No existing assertion is weakened; the English `wind.spec.ts` cases keep their strings (a fresh browser context is English).
- Nothing is pushed until the controller's acceptance: `git push --force-with-lease=<branch>:<the remote head the controller names>`.
- Pre-commit runs `format:check`, `lint` and `test:fast`: `bunx prettier --write` on changed files first; never `--no-verify`.

## Review Focus

1. A language switch while the Menu is open must update the Wind row at once (the `AGENTS.md` rule's stated reason). Test: Task 2, e2e "the Wind row follows a language switch while the Menu is open".
2. The Japanese and Traditional Chinese notes must fit the phone card without clipping the steppers. Test: Task 2, the phone case run in 日本語.
3. The rebase must change no commit except at its conflict stops. Test: Task 1's `git range-diff` check.
4. The new `arrow` count must still see a shown arrow, or the absence check would pass vacuously. Test: Task 3, the Right case asserts `arrow > 0`.
5. A `{placeholder}` missing from one language prints raw braces in that language. Test: Task 2 runs `main`'s `src/i18n/i18n.test.ts` ("keep every placeholder of the English text, and add none") and adds the Wind dictionary test.

---

### Task 1: Rebase onto the latest `main`

**Files:**

- History only. Conflict stops are expected in the commits by subject `feat(menu): the practice-only Wind row, saved on the device`, `fix(menu): the wind note keeps the table's numbers and only gales look like gales`, `fix(menu): the wind note prints the table's numbers without rounding` and `fix(menu): phone Wind card note on a second row, glyph aria-hidden, gale note drops unused share`, in `src/App.svelte`, `src/Menu.svelte`, `src/menu.ts` and `src/menu.test.ts`.

**Interfaces:**

- Consumes: `refs/backup/hpa-1050-pre-rebase` (a ref to the branch's top before the rebase).
- Produces: a branch whose first parent line is `origin/main`; every commit of the first run replayed; the Wind row still in English (Task 2 translates it).

- [x] **Step 1: Record the starting point**

Run:

```bash
git fetch origin
git update-ref refs/backup/hpa-1050-pre-rebase HEAD
git rev-parse --short origin/main
git rev-parse --short refs/backup/hpa-1050-pre-rebase
```

Expected: two hashes printed; the working tree clean (`git status --porcelain` empty).

- [x] **Step 2: Rebase and resolve each stop**

Run `git rebase origin/main`. At each stop read the conflict hunks and resolve them by one rule: keep `main`'s structure (its `t()` lookups, the Language row, the Moves tab, its rewritten `menu.ts`) and add the replayed commit's own Wind change on top of it, in English, exactly as that commit wrote it. Then `git add` the resolved files and `git rebase --continue`. Never pass `-X ours` or `-X theirs`, never drop or squash a commit. If a hunk's right resolution is not clear, `git rebase --abort` and report BLOCKED with the hunk.

- [x] **Step 3: Prove the replay**

`git range-diff` omits merge commits, so the dropped merge is shown structurally and the replay is proven in two pieces around it. Run:

```bash
git range-diff 7192d105..5edb995b origin/main..HEAD~28 > /tmp/hpa-1050-range-diff-a.txt
git range-diff refs/backup/hpa-1050-pre-rebase~28..refs/backup/hpa-1050-pre-rebase HEAD~28..HEAD > /tmp/hpa-1050-range-diff-b.txt
git rev-list --merges --count origin/main..HEAD
git log --first-parent --oneline 5edb995b..refs/backup/hpa-1050-pre-rebase | tail -1
```

Expected: (a) 3 pairs, all `=`; (b) 28 pairs, 27 `=` and as `!` exactly the commits that stopped on a conflict (one in this run: the Wind row's first commit), each `!` pair's diff of diffs touching only the Wind hunks and the import block; no merge in the new history (`0`); the old first-parent chain ending at `1c4d0c2f Merge …`.

- [x] **Step 4: Gates on the replayed head**

Run `bun run check` (expected: 0 errors), `bunx vitest run src/menu.test.ts src/i18n/i18n.test.ts` (expected: all passing) and `bun run test:fast`.

- [x] **Step 5: Report**

No commit and no push: the rebase carries the history. Report each stop and its resolution, the two counts from Step 3, and the gates' summary lines.

### Task 2: The Wind row from the dictionaries (test first)

**Files:**

- Modify: `src/i18n/en.ts`, `src/i18n/ja.ts`, `src/i18n/zh-hant.ts` (the `match` section; a `windValues` and a `windNotes` const above `en`/`ja`/`zhHant`, as `partners` is)
- Modify: `src/menu.ts` (remove `windLabel`, `windNote`; add `windNoteArgs`)
- Modify: `src/Menu.svelte` (the Wind card's texts)
- Modify: `src/menu.test.ts`, `src/i18n/i18n.test.ts`, `e2e/unconfigured/wind.spec.ts`

**Interfaces:**

- Consumes: `t(key: Key, params?: Params): string` and `type Params = Record<string, string | number>` from `src/i18n/index.ts`; `WindSetting` and `WIND` from `src/game/wind.ts`.
- Produces: dictionary keys `match.wind`, `match.previousWind`, `match.nextWind`, `match.windHelp`, `match.windValues.<setting>`, `match.windNotes.<setting>` for each of the five settings; `windNoteArgs(setting: WindSetting): Record<string, string>` in `src/menu.ts`.

- [x] **Step 1: Write the failing unit tests**

In `src/menu.test.ts`: drop `windLabel` from the import and delete its test (the dictionary's type now guarantees the five labels). Replace the `windNote` tests with:

```ts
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
```

and re-point the retune case at the args: with `WIND.shot = 0.25; WIND.walk = 0.25` (restored in `finally`) `windNoteArgs('right')` gives `walk: '25'`, `withIt: '1.25'`, `intoIt: '0.75'` and `windNoteArgs('galeRight')` gives `withIt: '1.5'`; with `WIND.shot = 0.1234`, `withIt: '1.1234'` and `intoIt: '0.8766'`; with `WIND.drift = 0.7`, `drift: '70'`.

In `src/i18n/i18n.test.ts` add:

```ts
it('words the Wind row in every language, its notes with their placeholders', () => {
  expect(en.match.windValues.right).toBe('Right');
  expect(ja.match.windValues.galeLeft).toBe('左の強風');
  expect(zhHant.match.windValues.off).toBe('關閉');
  expect(en.match.windNotes.galeRight).toContain('{stall}');
  expect(ja.match.windNotes.left).toContain('{intoIt}');
  expect(zhHant.match.windHelp).toContain('僅限練習');
});
```

- [x] **Step 2: Run them and see RED**

Run `bunx vitest run src/menu.test.ts src/i18n/i18n.test.ts`.
Expected: FAIL — `windNoteArgs` is not exported, `match.windValues` does not exist.

- [x] **Step 3: Add the dictionaries**

Each of `en.ts`, `ja.ts`, `zh-hant.ts` gains `import type { WindSetting } from '../game/wind';` beside its other type imports, two consts in the style of `partners`, and the keys in its `match` section after `lowHealth`. English (the source):

```ts
const windValues: Record<WindSetting, string> = {
  off: 'Off',
  right: 'Right',
  left: 'Left',
  galeRight: 'Gale right',
  galeLeft: 'Gale left',
};
const windNotes: Record<WindSetting, string> = {
  off: 'The wind is off.',
  right:
    'Blows right. Walking and dashing ±{walk}%, bodies in the air drift {drift}\u00a0px/s, shots ×{withIt} with it and ×{intoIt} into it.',
  left: 'Blows left. Walking and dashing ±{walk}%, bodies in the air drift {drift}\u00a0px/s, shots ×{withIt} with it and ×{intoIt} into it.',
  galeRight:
    'Gale right. Walking and dashing ±{walk}%, bodies in the air drift {drift}\u00a0px/s, shots ×{withIt} with it; a shot fired into it stalls after {stall}\u00a0px.',
  galeLeft:
    'Gale left. Walking and dashing ±{walk}%, bodies in the air drift {drift}\u00a0px/s, shots ×{withIt} with it; a shot fired into it stalls after {stall}\u00a0px.',
};
```

and in `match`:

```ts
    wind: 'Wind',
    previousWind: 'Previous wind',
    nextWind: 'Next wind',
    windHelp:
      'Free practice only. Off by default. In the match an arrow on the HUD shows it and wind streaks drift across the stage; VS and story keep no wind.',
    windValues,
    windNotes,
```

日本語:

```ts
const windValues: Record<WindSetting, string> = {
  off: 'なし',
  right: '右',
  left: '左',
  galeRight: '右の強風',
  galeLeft: '左の強風',
};
const windNotes: Record<WindSetting, string> = {
  off: '風はなし。',
  right:
    '右へ吹く。歩きとダッシュは ±{walk}%、空中のキャラクターは毎秒 {drift}\u00a0px 流され、飛び道具は追い風で ×{withIt}、向かい風で ×{intoIt}。',
  left: '左へ吹く。歩きとダッシュは ±{walk}%、空中のキャラクターは毎秒 {drift}\u00a0px 流され、飛び道具は追い風で ×{withIt}、向かい風で ×{intoIt}。',
  galeRight:
    '右の強風。歩きとダッシュは ±{walk}%、空中のキャラクターは毎秒 {drift}\u00a0px 流され、飛び道具は追い風で ×{withIt}。向かい風に放った飛び道具は {stall}\u00a0px 先で失速する。',
  galeLeft:
    '左の強風。歩きとダッシュは ±{walk}%、空中のキャラクターは毎秒 {drift}\u00a0px 流され、飛び道具は追い風で ×{withIt}。向かい風に放った飛び道具は {stall}\u00a0px 先で失速する。',
};
```

and in `match`:

```ts
    wind: '風',
    previousWind: '前の風',
    nextWind: '次の風',
    windHelp:
      '練習のみ。初期状態はなし。試合中は HUD の矢印で表示され、風の筋がステージを流れる。VS と STORY には風がない。',
    windValues,
    windNotes,
```

繁體中文:

```ts
const windValues: Record<WindSetting, string> = {
  off: '關閉',
  right: '右',
  left: '左',
  galeRight: '右強風',
  galeLeft: '左強風',
};
const windNotes: Record<WindSetting, string> = {
  off: '沒有風。',
  right:
    '吹向右邊。步行與衝刺 ±{walk}%，空中的角色每秒飄移 {drift}\u00a0px，飛行道具順風 ×{withIt}、逆風 ×{intoIt}。',
  left: '吹向左邊。步行與衝刺 ±{walk}%，空中的角色每秒飄移 {drift}\u00a0px，飛行道具順風 ×{withIt}、逆風 ×{intoIt}。',
  galeRight:
    '右強風。步行與衝刺 ±{walk}%，空中的角色每秒飄移 {drift}\u00a0px，飛行道具順風 ×{withIt}；逆風發射的飛行道具在 {stall}\u00a0px 後失速。',
  galeLeft:
    '左強風。步行與衝刺 ±{walk}%，空中的角色每秒飄移 {drift}\u00a0px，飛行道具順風 ×{withIt}；逆風發射的飛行道具在 {stall}\u00a0px 後失速。',
};
```

and in `match`:

```ts
    wind: '風',
    previousWind: '上一個風向',
    nextWind: '下一個風向',
    windHelp:
      '僅限練習。預設關閉。對局中以 HUD 箭頭顯示，風的線條會飄過場景；VS 與 STORY 沒有風。',
    windValues,
    windNotes,
```

- [x] **Step 4: Reduce `menu.ts` to the numbers and render with `t()`**

In `src/menu.ts` delete `windLabel`, `windNote` and any comment that described them; add:

```ts
// The Wind row's note is dictionary text (i18n); these are its numbers,
// read from WIND so retuning the table needs no text change.
export const windNoteArgs = (
  setting: WindSetting,
): Record<string, string> => {
```

with the body returning `{}` for `'off'`, else `{ walk, drift, withIt }` from `windNum` of `WIND.walk`, `WIND.drift` and `WIND.shot` (doubled for a gale's `walk`, `drift` and `withIt`), plus `stall: windNum(WIND.stall)` for a gale and `intoIt: windNum(1 - WIND.shot)` for a plain wind.

In `src/Menu.svelte`'s Wind card: `Wind` becomes `{t('match.wind')}`; `{windLabel(practice.wind)}` becomes ``{t(`match.windValues.${practice.wind}`)}``; `{windNote(practice.wind)}` becomes ``{t(`match.windNotes.${practice.wind}`, windNoteArgs(practice.wind))}``; the two `aria-label`s become `{t('match.previousWind')}` and `{t('match.nextWind')}`; the help paragraph's text becomes `{t('match.windHelp')}`. Drop `windLabel` from the `./menu` import.

- [x] **Step 5: GREEN and the shape check**

Run `bunx vitest run src/menu.test.ts src/i18n/i18n.test.ts` (expected: all passing) and `bun run check` (expected: 0 errors — it is what proves `ja.ts` and `zh-hant.ts` match `en.ts`).

- [x] **Step 6: E2E in two languages**

In `e2e/unconfigured/wind.spec.ts` import `en` from `../../src/i18n/en` and `ja` from `../../src/i18n/ja` (as `main`'s `language.spec.ts` does) and add one case to the desktop describe:

```ts
test('the Wind row follows a language switch while the Menu is open', async ({
  page,
}) => {
  await page.goto('/');
  const { menu, dialog } = await bootIntoBattle(page);
  await openMatchTab(menu, dialog);
  await stepWindTo(dialog, 'Right');
  await dialog.getByRole('button', { name: en.match.nextLanguage }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  const jaDialog = page.getByRole('dialog', {
    name: ja.menu.dialog,
    exact: true,
  });
  await expect(jaDialog.locator('[data-wind-value]')).toHaveText(
    ja.match.windValues.right,
  );
  await expect(
    jaDialog.getByText(ja.match.wind, { exact: true }),
  ).toBeVisible();
  await expect(jaDialog.locator('.windnote')).toContainText('±20%');
  await expect(jaDialog.locator('.windnote')).toContainText('×0.5');
  await jaDialog.getByRole('button', { name: ja.match.nextWind }).click();
  await expect(jaDialog.locator('[data-wind-value]')).toHaveText(
    ja.match.windValues.left,
  );
});
```

(`openMatchTab` and `stepWindTo` are the file's own helpers, renamed to match if the file spells them differently.) Make the existing phone case run twice, once in English and once after switching to 日本語 with `en.match.nextLanguage`, each time stepping the row with that language's `nextWind` name and asserting both steppers `toBeInViewport()` and the note on its own row as the case already does.

Run `bun run e2e -- wind.spec.ts` (one run; the webServer builds first).
Expected: all cases passing (6 before the split, 7 after).

- [x] **Step 7: Commit**

```bash
git add src/i18n/en.ts src/i18n/ja.ts src/i18n/zh-hant.ts src/menu.ts src/Menu.svelte src/menu.test.ts src/i18n/i18n.test.ts e2e/unconfigured/wind.spec.ts
git commit -m "feat(menu): the Wind row reads from the three dictionaries (HPA-1050)"
```

### Task 3: The parked minors and the first plan's checkboxes

**Files:**

- Modify: `e2e/training.ts` (`sampleScene`), `e2e/unconfigured/wind.spec.ts`
- Modify: `docs/evidence.md` (the wind entry's HUD sentence)
- Modify: `docs/superpowers/plans/2026-12-20-hpa-1050-saiba-wind.md` (checkboxes)

**Interfaces:**

- Consumes: `sampleScene`'s per-rect result from Task 6 of the first run (`{ lum, gold, cyan, cyanLeft, cyanRight }`).
- Produces: `arrow: number` on that result — pixels whose channels are each within 16 of `#7fe3ff` (127, 227, 255), the normal arrow's fill.

- [x] **Step 1: Add the `arrow` count**

In `sampleScene` count `arrow` beside `cyan` with its own test in the pixel loop (the `cyan` test's first clause, the `#7fe3ff` one, alone) and add it to the result type and to every caller's typing.

- [x] **Step 2: Read absence from it**

In `wind.spec.ts`: `arrowSample` stays; the Right presence case asserts `right.arrow` is greater than `SHOWN_MIN` too (Review Focus 4); `arrowAbsent` counts `arrow === 0` for its two consecutive reads; the Off case asserts `off.arrow` to be `0` as well as `off.cyan`. The comment above `arrowAbsent` says why: the CPU's near-white effects pass the gale colour's tolerance and never the normal fill's.

- [x] **Step 3: The evidence sentence**

In `docs/evidence.md`'s wind entry, the HUD sentence that says the arrow's colour is re-set only on a change says the stroke is too.

- [x] **Step 4: Tick the first plan**

In `docs/superpowers/plans/2026-12-20-hpa-1050-saiba-wind.md` turn every `- [ ]` into `- [x]` except the `**Owner playtest:**` line. Check: `grep -c '^- \[x\]'` prints 34 and `grep -c '^- \[ \]'` prints 1.

- [x] **Step 5: Gates and commit**

Run `bun run e2e -- wind.spec.ts` (expected: all passing) and `bunx prettier --check docs/evidence.md docs/superpowers/plans/2026-12-20-hpa-1050-saiba-wind.md`.

```bash
git add e2e/training.ts e2e/unconfigured/wind.spec.ts docs/evidence.md docs/superpowers/plans/2026-12-20-hpa-1050-saiba-wind.md
git commit -m "test(e2e): the arrow's absence reads the normal fill alone; the first plan's agent-run boxes ticked (HPA-1050)"
```

### Acceptance (the controller runs these; not a task)

- [ ] `bun run validate` and the full `bun run e2e` at the new head, each run alone.
- [ ] Both final reviewers on the branch's new commits (`origin/main..HEAD`).
- [ ] `git push --force-with-lease=jack65786656/hpa-1050-saibas-wind-a-rule-for-the-whole-stage:<the remote head before the push> origin HEAD`; the PR body's conflict note replaced by the integration summary; HPA-1050 back to In Review with a comment.
