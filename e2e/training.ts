import { expect, type Locator, type Page } from '@playwright/test';

// HPA-771's acceptance journey, driven only by the shipped Menu: TRAINING as
// 1P (one roster step back from Ryuko), the default Zoma in 2P, Vs. CPU and
// cheats off. No debug hook and no injected achievement event.
export interface TrainingArena {
  health: Locator;
  player: Locator;
  opponent: Locator;
}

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
  const choice = dialog.getByLabel('Opponent');
  await choice.selectOption('vsCpu');
  await expect(choice).toHaveValue('vsCpu');
  const previous = dialog.getByRole('button', { name: 'Previous 1P fighter' });
  await expect(previous).toBeEnabled({ timeout: 90_000 });
  await previous.click();
  const seats = dialog.locator('.card .pickname');
  await expect(seats.nth(0)).toHaveText('TRAINING');
  await expect(seats.nth(1)).toHaveText('Zoma');
  await expect(choice).toHaveValue('vsCpu');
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
      new Promise<{ player: number; opponent: number }>((resolve) => {
        const start = Date.now();
        const meter = (label: string) =>
          Number(
            document
              .querySelector(`[aria-label="${label}"]`)
              ?.textContent?.trim() ?? NaN,
          );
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
        const tick = () => {
          const player = meter('Player health');
          const opponent = meter('Opponent health');
          if (opponent === 0 || player === 0 || Date.now() - start > 120_000) {
            resolve({ player, opponent });
            return;
          }
          if (action() === 'idle') press();
          setTimeout(tick, 25);
        };
        tick();
      }),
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
