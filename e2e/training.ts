import { expect, type Locator, type Page } from '@playwright/test';

// HPA-771's acceptance journey, driven only by the shipped Menu: TRAINING as
// 1P (one roster step back from Ryuko), the default Zoma in 2P, Vs. CPU and
// cheats off. No debug hook and no injected achievement event.
export interface TrainingArena {
  health: Locator;
  player: Locator;
  opponent: Locator;
}

// The Opponent stepper (HPA-1220): the ◀/▶ row on the Match tab, showing
// the current choice's label. Its buttons are named for screen readers.
export const opponentValue = (dialog: Locator) => dialog.locator('.oppvalue');

// The ordinary values in cycle order (menu.ts's OPPONENT_CHOICES labels).
const OPPONENT_LABELS = [
  'Stand',
  'Guard',
  'Crouch guard',
  'Air guard',
  'Attack',
  'Jump in',
  'CPU partner',
  'Vs. CPU',
] as const;

// Step the Opponent row to a label in the shorter direction (Previous when
// that is fewer presses, Next otherwise; from Vs. 2P either button first
// lands on an ordinary end value): the ordinary values cycle Stand →
// Guard → … → Vs. CPU → Stand, and a step that changes the mode (Vs. 2P,
// or into/out of Vs. CPU) restarts the match, so each press waits for the
// displayed value to actually change before the next — a press racing the
// restart would step past the pick.
export const setOpponent = async (
  dialog: Locator,
  target: string,
): Promise<void> => {
  const value = opponentValue(dialog);
  const shown = async () => (await value.textContent())?.trim();
  const at = OPPONENT_LABELS.indexOf(
    target as (typeof OPPONENT_LABELS)[number],
  );
  const first = await shown();
  if (first === target) return;
  const from = OPPONENT_LABELS.indexOf(
    first as (typeof OPPONENT_LABELS)[number],
  );
  const count = OPPONENT_LABELS.length;
  // Distances along the cycle; from Vs. 2P (not ordinary), Next reaches
  // index 0 in one press and Previous the last index in one.
  const nextSteps = from < 0 ? at + 1 : (at - from + count) % count;
  const prevSteps = from < 0 ? count - at : (from - at + count) % count;
  const usePrevious = at >= 0 && prevSteps < nextSteps;
  const total = at < 0 ? 9 : usePrevious ? prevSteps : nextSteps;
  const button = usePrevious ? 'Previous opponent' : 'Next opponent';
  for (let steps = 0; steps < total; steps++) {
    const before = await shown();
    if (before === target) return;
    await dialog.getByRole('button', { name: button }).click();
    await expect.poll(shown, { timeout: 30_000 }).not.toBe(before);
  }
  if ((await shown()) !== target)
    throw new Error(
      `Opponent stepper never showed ${target} (last: ${await shown()})`,
    );
};

export const startTrainingVsCpu = async (
  page: Page,
): Promise<TrainingArena> => {
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu' });
  const failed = page.getByText('Couldn’t enter the arena.');
  await expect(menu.and(page.locator(':enabled')).or(failed)).toBeVisible({
    timeout: 60_000,
  });
  await expect(failed).toBeHidden();
  await menu.click();
  const dialog = page.getByRole('dialog', { name: 'Menu' });
  await expect(dialog).toBeVisible();
  // The boot screen is still the title, where the fighter cards are
  // disabled. Picking Vs. CPU leaves it for the match, and the cards then
  // enable; the fighter pick keeps that requested mode.
  await setOpponent(dialog, 'Vs. CPU');
  await expect(opponentValue(dialog)).toHaveText('Vs. CPU');
  const previous = dialog.getByRole('button', { name: 'Previous 1P fighter' });
  await expect(previous).toBeEnabled({ timeout: 90_000 });
  await previous.click();
  const seats = dialog.locator('.card .pickname');
  await expect(seats.nth(0)).toHaveText('TRAINING');
  await expect(seats.nth(1)).toHaveText('Zoma');
  await expect(opponentValue(dialog)).toHaveText('Vs. CPU');
  await dialog.getByRole('button', { name: 'Cheats', exact: true }).click();
  await expect(dialog.getByLabel('Cheat mode')).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Match', exact: true }).click();
  await dialog.getByRole('button', { name: '◂ Back to game' }).click();
  await expect(dialog).toBeHidden();

  const health = page.locator('[aria-label="Match health"]');
  const player = page.getByLabel('Player health');
  const opponent = page.getByLabel('Opponent health');
  await expect(player).toHaveText('500', { timeout: 30_000 });
  await expect(opponent).toHaveText('490');
  // Practice reports an unlimited clock; the Vs. CPU reset's own round has
  // a counted one, and only then is its intro the one being stepped.
  await expect(health).not.toContainText('Time: Unlimited');
  await expect(health).toContainText(/Time: \d+/);
  return { health, player, opponent };
};

// One P-HP from idle costs Zoma 100 (60 under his low-life cut). The page
// dispatches G whenever TRAINING reports idle, at a fixed input cadence,
// so the presses do not spend Playwright round trips while the CPU is
// pressuring him; the loop stops on the round's two health outcomes. These
// are the same keydown/keyup events the scene already listens for — no
// debug hook and no adaptive opponent logic.
export const winRoundWithPunch = async (page: Page) => {
  const result = await page.evaluate(
    () =>
      new Promise<{
        player: number;
        opponent: number;
        firstPressRoundActive?: boolean;
      }>((resolve, reject) => {
        const start = Date.now();
        const health = () =>
          document.querySelector('[aria-label="Match health"]')?.textContent ??
          '';
        const meter = (label: string) =>
          Number(
            document
              .querySelector(`[aria-label="${label}"]`)
              ?.textContent?.trim() ?? NaN,
          );
        // App's sr-only Match health region reports "Round: live" only from
        // the fight phase (Match.roundActive), so an idle intro that already
        // shows full meters and a numeric Time cannot arm the first press.
        const roundActive = () => /\bRound: live\b/.test(health());
        // The winner announcement must exist and be empty. A missing region
        // rejects the evaluate in tick(), so the journey names the regression
        // instead of waiting out its timeout.
        const winnerRegion = () =>
          document.querySelector(
            '[aria-label="SCWU training match"] .sr-only[aria-live="polite"]',
          );
        // A live round: both meters at the life their aria-valuemax reports,
        // the counted Vs. CPU clock, the fight phase (Round: live), and an
        // empty result announcement. The round's first press waits for this
        // and for idle, so it never lands on the previous round's frozen
        // result or on the Vs. CPU intro.
        const roundLive = (region: Element) => {
          const full = (label: string) => {
            const element = document.querySelector(`[aria-label="${label}"]`);
            return (
              !!element &&
              Number(element.textContent?.trim()) ===
                Number(element.getAttribute('aria-valuemax'))
            );
          };
          return (
            roundActive() &&
            full('Player health') &&
            full('Opponent health') &&
            /Time: \d+/.test(health()) &&
            (region.textContent ?? '').trim() === ''
          );
        };
        // Record the live phase at the first G keydown the loop dispatches;
        // the caller asserts it was already live.
        let firstPressRoundActive: boolean | undefined;
        const onKeyDown = (event: KeyboardEvent) => {
          if (event.code !== 'KeyG' || firstPressRoundActive !== undefined)
            return;
          firstPressRoundActive = roundActive();
          window.removeEventListener('keydown', onKeyDown, true);
        };
        const stopListening = () =>
          window.removeEventListener('keydown', onKeyDown, true);
        window.addEventListener('keydown', onKeyDown, true);
        const action = () =>
          /Action:\s*([^\n]*)/
            .exec(
              document.querySelector('[aria-label="Match health"]')
                ?.textContent ?? '',
            )?.[1]
            ?.trim();
        const press = () => {
          window.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'g', code: 'KeyG' }),
          );
          window.dispatchEvent(
            new KeyboardEvent('keyup', { key: 'g', code: 'KeyG' }),
          );
        };
        let pressed = false;
        const tick = () => {
          const region = winnerRegion();
          if (!region) {
            stopListening();
            reject(
              new Error('the round-result announcement region is missing'),
            );
            return;
          }
          const player = meter('Player health');
          const opponent = meter('Opponent health');
          if (opponent === 0 || player === 0 || Date.now() - start > 120_000) {
            stopListening();
            resolve({ player, opponent, firstPressRoundActive });
            return;
          }
          if (action() === 'idle' && (pressed || roundLive(region))) {
            press();
            pressed = true;
          }
          setTimeout(tick, 25);
        };
        tick();
      }),
  );
  if (result.firstPressRoundActive !== true)
    throw new Error(
      `TRAINING’s first P-HP press landed before the round was live (${String(
        result.firstPressRoundActive,
      )})`,
    );
  if (result.opponent !== 0)
    throw new Error(
      `TRAINING’s P-HP did not empty Zoma (player ${result.player}, opponent ${result.opponent})`,
    );
};

export interface FactBody {
  events: { type: string; perfect?: boolean; mode?: string }[];
}

export const factBody = (request: { postDataJSON: () => unknown }): FactBody =>
  request.postDataJSON() as FactBody;

// A fact batch the server may earn from: a perfect round or a whole match.
// The UI tests still own only rendering, but the fixture they return must be
// attached to a request that is actually eligible.
export const qualifyingFact = (body: FactBody) =>
  body.events.some(
    ({ type, perfect }) =>
      type === 'match-won' || (type === 'round-won' && perfect === true),
  );

// Record every toast display occurrence from before the first fact request.
// The card stays mounted as the queue advances, so a run of identical labels
// has no DOM change to observe: the recorder keeps the first/last display
// timestamps too, and the test asserts the queue drains after exactly the
// two 4-second intervals rather than trusting the collapsed label list.
export const recordToasts = async (page: Page) => {
  await page.addInitScript(() => {
    const state = { labels: [] as string[], first: 0, empty: 0 };
    (
      window as unknown as { __achievementToasts?: typeof state }
    ).__achievementToasts = state;
    let shown = false;
    const read = () => {
      const toast = document.querySelector('.achievement-toast');
      const label = toast?.querySelector('strong')?.textContent?.trim();
      if (toast && label) {
        if (!shown) {
          state.labels.push(label);
          shown = true;
          if (!state.first) state.first = Date.now();
        } else if (state.labels.at(-1) !== label) {
          state.labels.push(label);
        }
      } else if (shown) {
        shown = false;
        if (state.first && !state.empty) state.empty = Date.now();
      }
    };
    const observe = () => {
      new MutationObserver(read).observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      read();
    };
    if (document.documentElement) observe();
    else addEventListener('DOMContentLoaded', observe);
  });
  return {
    labels: () =>
      page.evaluate(
        () =>
          (window as unknown as { __achievementToasts?: { labels: string[] } })
            .__achievementToasts?.labels ?? [],
      ),
    span: () =>
      page.evaluate(() => {
        const state = (
          window as unknown as {
            __achievementToasts?: { first: number; empty: number };
          }
        ).__achievementToasts;
        return state && state.first && state.empty
          ? state.empty - state.first
          : 0;
      }),
  };
};

// The scene reports match-won only when the whole required run is won; the
// request body carries it, so a listener can end the round loop without
// assuming how many rounds the CPU's damage left.
export const watchMatchWon = (page: Page) => {
  let body: FactBody | null = null;
  page.on('request', (request) => {
    if (!request.url().endsWith('/api/achievements')) return;
    try {
      const next = factBody(request);
      if (next.events.some(({ type }) => type === 'match-won')) body = next;
    } catch {
      // Not a JSON fact batch; no match result.
    }
  });
  return () => body;
};

// One round is already KO'd; play the required remaining rounds until the
// match-won batch arrives. A wait for the next round's full life also ends
// when that batch does, so a match that finished early does not wait on a
// reseat that will never happen.
export const playRemainingRounds = async (
  page: Page,
  arena: TrainingArena,
  done: () => boolean,
) => {
  while (!done()) {
    await expect
      .poll(
        async () =>
          done() || Number(await arena.opponent.textContent()) === 490,
        { timeout: 60_000 },
      )
      .toBe(true);
    if (done()) break;
    await winRoundWithPunch(page);
  }
  await expect.poll(done, { timeout: 60_000 }).toBe(true);
};
