import { expect, type Page } from '@playwright/test';

// HPA-1219/HPA-1220: a test-side standard-pad snapshot, installed before boot
// in the page's own navigator.getGamepads, so the scene polls it like a real
// pad. No production test hook: the stub is page-side only, and every press
// is synchronized on the app's own sample counters, never a blind delay.

export interface PadState {
  buttons: number[];
  axes: number[];
}
interface FakePads {
  __fakePads: (PadState | null)[];
  __fakePadSamples: number[];
}

export const installPads = (page: Page) =>
  page.addInitScript(() => {
    const slots: ({ buttons: number[]; axes: number[] } | null)[] = [
      null,
      null,
    ];
    const samples = [0, 0];
    (
      window as unknown as {
        __fakePads: ({ buttons: number[]; axes: number[] } | null)[];
        __fakePadSamples: number[];
      }
    ).__fakePads = slots;
    (window as unknown as { __fakePadSamples: number[] }).__fakePadSamples =
      samples;
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => {
        samples[0]++;
        samples[1]++;
        return slots.map((pad, index) =>
          pad
            ? {
                index,
                id: `fake-pad-${index}`,
                connected: true,
                mapping: 'standard',
                buttons: Array.from({ length: 17 }, (_, button) => ({
                  pressed: pad.buttons.includes(button),
                  touched: pad.buttons.includes(button),
                  value: pad.buttons.includes(button) ? 1 : 0,
                })),
                axes: pad.axes,
              }
            : null,
        );
      },
    });
  });

export const setPad = (
  page: Page,
  slot: number,
  state: { buttons?: number[]; axes?: number[] } | null,
) =>
  page.evaluate(
    ({ slot, state }) => {
      const fake = window as unknown as FakePads;
      fake.__fakePads[slot] = state
        ? { buttons: state.buttons ?? [], axes: state.axes ?? [0, 0] }
        : null;
      return fake.__fakePadSamples[slot]!;
    },
    { slot, state },
  );

export const padSamples = (page: Page, slot: number) =>
  page.evaluate(
    (slot) => (window as unknown as FakePads).__fakePadSamples[slot],
    slot,
  );
const samplesOf = padSamples;

// Connect a slot neutral and wait for the app to sample it: a pad first
// sampled with a button held seeds that level blocked, so every journey
// starts from a polled neutral.
export const connectNeutral = async (page: Page, slot: number) => {
  const seen = await setPad(page, slot, { buttons: [] });
  await expect
    .poll(() => samplesOf(page, slot), { timeout: 10_000 })
    .toBeGreaterThan(seen);
};

// Wait for the app to sample the pressed level, then the released one, so a
// skipped frame cannot swallow the tap or merge it into the next press.
export const tapPad = async (page: Page, slot: number, buttons: number[]) => {
  const pressed = await setPad(page, slot, { buttons });
  await expect
    .poll(() => samplesOf(page, slot), { timeout: 10_000 })
    .toBeGreaterThan(pressed);
  const released = await setPad(page, slot, { buttons: [] });
  await expect
    .poll(() => samplesOf(page, slot), { timeout: 10_000 })
    .toBeGreaterThan(released);
};

// Hold a pad's buttons (and stick axes, when given) until the app's own
// frame samples them and the given condition sees the effect, then release:
// a whole 300 ms tap can fall between two frames at this VM's low frame
// rate and never be polled. The neutral write runs on both success and
// timeout so a timed-out hold cannot leak into the next step.
export const holdUntil = async (
  page: Page,
  slot: number,
  buttons: number[],
  until: () => Promise<boolean>,
  axes?: number[],
) => {
  await setPad(page, slot, { buttons, ...(axes ? { axes } : {}) });
  try {
    await expect.poll(until, { timeout: 10_000 }).toBe(true);
  } finally {
    await setPad(page, slot, { buttons: [] });
  }
};

// Two of the app's own frames: the select spends a direction pressed in the
// tick right after a held horizontal (0x414770), so a pad arrow following key
// presses in the same frame would read as the same held axis and do nothing.
// The character select likewise reports its screen before its first tick
// rests a cursor (select.ts), so a press in that gap would rest instead of
// choose.
export const settleFrames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
