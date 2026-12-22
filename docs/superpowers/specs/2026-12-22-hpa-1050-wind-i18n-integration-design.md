# HPA-1050 follow-up — the Wind row in three languages, on top of `main`

- **Linear:** [HPA-1050](https://linear.app/cwchanap/issue/HPA-1050/saibas-wind-a-rule-for-the-whole-stage-a-hud-arrow-and-a-practice) · **PR:** https://github.com/cwchanap/scwu-web/pull/123 (draft, stays open; no new ticket)
- **Parent spec:** [2026-12-20-hpa-1050-saiba-wind-design.md](2026-12-20-hpa-1050-saiba-wind-design.md) (the wind rule; unchanged by this follow-up)
- **Implementation plan:** [2026-12-22-hpa-1050-wind-i18n-integration.md](../plans/2026-12-22-hpa-1050-wind-i18n-integration.md)

## Intent and why

The wind is implemented, reviewed and validated on the PR at `3a1ab8c5`, on top of `main` as of `c48d0bc3`. `main` then gained the i18n work (HPA-901: the language module, the translated shell and Menu, the Language row, `8d95298a` … `3513e4cc`), so the PR now conflicts in `src/Menu.svelte`, and `main`'s `AGENTS.md` requires every new UI text in all three dictionaries. This follow-up puts the branch on the latest `main` with a linear history and makes the Wind row read correctly in English, 日本語 and 繁體中文. It also closes the two small items the first run parked.

## Goals, non-goals, anti-goals

- **Goals:** the PR merges cleanly against the latest `main`; the Wind row (label, five values, the two button names, the five notes, the help line) comes from the dictionaries and follows a language switch while the Menu is open; the two parked minors are closed; the first plan's agent-run checkboxes are ticked; everything re-validated and reviewed at the new head.
- **Non-goals:** no change to the wind rule, its numbers or the HUD (the `WIND ▶` tag is inside the canvas, which `main`'s i18n does not cover); no new ticket; no device save for the other practice options; no change to `main`'s i18n code.
- **Anti-goals:** English left in the Japanese or Traditional Chinese Menu; text hardcoded in `menu.ts`; a test weakened to get green; a commit of the first run lost in the rebase.

## Constraints (verbatim from `main`'s `AGENTS.md`)

- "**New UI text goes into all three dictionaries in the same PR.**"
- "Look text up where it renders with `t()`", "never in a module constant, so a switch updates what is open."
- "`en.ts` is the source dictionary, `ja.ts` and `zh-hant.ts` must match its shape (a missing key fails `bun run check`)"; "`{name}` marks a placeholder every language keeps"; the dictionary module "imports types only".
- Where text sits in an id-keyed table the dictionary is typed over the same id union.

## Approaches

**History.** A merge of `main` (one more merge commit, no history rewrite) or a rebase onto the latest `main` with a force-push. The owner chose the rebase: a linear history for the PR. The earlier merge commit `1c4d0c2f` disappears (its content is `main` itself, now the base), and the other commits replay; the four that touch `App.svelte`, `Menu.svelte`, `menu.ts` or `menu.test.ts` stop on conflicts, each resolved by keeping `main`'s structure and the commit's own intent, still in English. A backup ref (`refs/backup/hpa-1050-pre-rebase`) and `git range-diff` prove nothing else changed. GitHub's two design reviews will show as outdated comments, since the docs commits get new hashes.

**The note.** One sentence with a spliced direction word, or five full sentences per dictionary. Japanese and Chinese put the direction elsewhere in the sentence, so each setting gets its own sentence; the numbers stay `{placeholders}` filled from `WIND`, so retuning the table needs no text change.

**The absence check.** The `wind.spec.ts` check that the arrow is absent in Vs. CPU flaked once under load because the CPU fighter's near-white effects pass the gale colour's tolerance. Longer waits break again under load and a count threshold contradicts the "none" rule, so `sampleScene` gains an `arrow` count over the normal arrow colour alone (`#7fe3ff`), which a near-white effect cannot match, and the absence check reads that.

## Decisions

- **Dictionary**, `match` section of `src/i18n/en.ts`, mirrored in `ja.ts` and `zh-hant.ts`: `wind`, `previousWind`, `nextWind`, `windHelp`, `windValues: Record<WindSetting, string>`, `windNotes: Record<WindSetting, string>`. The dictionaries import `WindSetting` as a type (`src/game/wind.ts` has no runtime imports).
- **`src/menu.ts`:** `windLabel` and the sentences go. `windNoteArgs(setting): Params` returns the note's numbers as `windNum` strings: `off` → `{}`; `right` / `left` → `{ walk, drift, withIt, intoIt }`; `galeRight` / `galeLeft` → `{ walk, drift, withIt, stall }`. `windStep`, `loadWind`, `saveWind` stay.
- **`src/Menu.svelte`:** the card's texts become `t('match.wind')`, ``t(`match.windValues.${practice.wind}`)``, ``t(`match.windNotes.${practice.wind}`, windNoteArgs(practice.wind))``, `t('match.previousWind')`, `t('match.nextWind')`, `t('match.windHelp')`. The glyphs stay `aria-hidden`.
- **E2E:** `wind.spec.ts` keeps its English cases (a fresh browser context is English) and gains one: switch the Language row to 日本語 with the Menu open and read the Wind value and label in Japanese; its phone case also runs in 日本語 to show the translated note still fits. The absence check reads `arrow`; the Right case also asserts `arrow > 0`, so the new count is proven live.
- **Parked minors:** the `evidence.md` HUD sentence names the stroke guard; the absence check above.
- **Plan checkboxes:** the 34 agent-run items of the first plan are ticked; the owner playtest stays open.
- **Wording** in Japanese and Traditional Chinese follows the register `main`'s dictionaries use (noun phrases; ダッシュ / 衝刺, ガード / 防禦, 練習). The controller's call; the owner corrects it on the PR.
- **Process:** the force-push is `--force-with-lease` on the expected remote head, after `bun run validate`, the full `bun run e2e` and both final reviewers. HPA-1050 returns to In Progress now and to In Review at the end, with a comment naming what was integrated.

## What is left to the builder

The exact conflict hunks of the rebase (resolved by the rule above), and the final wording polish of the two translations, which the owner reviews on the PR.
