import { describe, expect, it, vi } from 'vitest';
import type { AchievementFact, AchievementUnlock } from './rules';
import { createAchievementToasts } from './toast';

const fact: AchievementFact = { type: 'match-won', mode: 'cpu' };
const row = (id: AchievementUnlock['id']): AchievementUnlock => ({
  id,
  unlockedAt: '2026-12-02T10:00:00Z',
});
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

describe('createAchievementToasts', () => {
  it('sends nothing for an empty batch or an unconfigured build', async () => {
    const submit = vi.fn(async () => [row('first-win')]);
    const unconfigured = createAchievementToasts(() => false, submit);
    expect(await unconfigured.dispatch([fact])).toEqual([]);
    expect(unconfigured.queue()).toEqual([]);

    const configured = createAchievementToasts(() => true, submit);
    expect(await configured.dispatch([])).toEqual([]);
    expect(configured.queue()).toEqual([]);
    expect(submit).not.toHaveBeenCalled();
  });

  it('re-reads the enabled predicate on every dispatch', async () => {
    let enabled = false;
    const submit = vi.fn(async () => [row('first-win')]);
    const toasts = createAchievementToasts(() => enabled, submit);
    expect(await toasts.dispatch([fact])).toEqual([]);
    expect(submit).not.toHaveBeenCalled();

    enabled = true;
    expect(await toasts.dispatch([fact])).toEqual([row('first-win')]);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('discards a failed response and keeps earlier unlocks', async () => {
    const submit = vi
      .fn<() => Promise<readonly AchievementUnlock[]>>()
      .mockResolvedValueOnce([row('first-win')])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('offline'));
    const toasts = createAchievementToasts(() => true, submit);
    await toasts.dispatch([fact]);
    expect(await toasts.dispatch([fact])).toEqual([]);
    expect(await toasts.dispatch([fact])).toEqual([]);
    expect(toasts.queue()).toEqual([row('first-win')]);
  });

  it('runs concurrent requests without serializing them', async () => {
    const first = deferred<readonly AchievementUnlock[]>();
    const second = deferred<readonly AchievementUnlock[]>();
    const submit = vi
      .fn<() => Promise<readonly AchievementUnlock[]>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const toasts = createAchievementToasts(() => true, submit);
    const one = toasts.dispatch([fact]);
    const two = toasts.dispatch([fact]);
    expect(submit).toHaveBeenCalledTimes(2);

    // Arrival order, not request order: the second response lands first.
    second.resolve([row('team-win')]);
    await two;
    expect(toasts.queue()).toEqual([row('team-win')]);
    first.resolve([row('first-win')]);
    await one;
    expect(toasts.queue()).toEqual([row('team-win'), row('first-win')]);
  });

  it('queues a response’s badges in FIFO order and advances one at a time', async () => {
    const toasts = createAchievementToasts(
      () => true,
      async () => [row('perfect'), row('cpu-win'), row('first-win')],
    );
    expect(await toasts.dispatch([fact])).toEqual([
      row('perfect'),
      row('cpu-win'),
      row('first-win'),
    ]);
    expect(toasts.queue()).toEqual([
      row('perfect'),
      row('cpu-win'),
      row('first-win'),
    ]);
    expect(toasts.advance()).toEqual([row('cpu-win'), row('first-win')]);
    expect(toasts.advance()).toEqual([row('first-win')]);
    expect(toasts.advance()).toEqual([]);
    toasts.clear();
    expect(toasts.queue()).toEqual([]);
  });

  it('clears every pending badge', async () => {
    const toasts = createAchievementToasts(
      () => true,
      async () => [row('first-win'), row('perfect')],
    );
    await toasts.dispatch([fact]);
    toasts.clear();
    expect(toasts.queue()).toEqual([]);
  });
});
