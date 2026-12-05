import type { AchievementFact, AchievementUnlock } from './rules';

export type SubmitFacts = (
  facts: readonly AchievementFact[],
) => Promise<readonly AchievementUnlock[]>;

export interface AchievementToasts {
  /** POST one clean batch; resolves the rows it queued (a failure is []). */
  dispatch(
    facts: readonly AchievementFact[],
  ): Promise<readonly AchievementUnlock[]>;
  /** The queue, oldest first: index 0 is the badge on screen. */
  queue(): readonly AchievementUnlock[];
  /** Drop the badge on screen and move to the next. */
  advance(): readonly AchievementUnlock[];
  /** Drop every queued badge. */
  clear(): void;
}

// Dispatch and FIFO order live here, away from Svelte and the DOM, so App
// owns only the timer and rendering. Concurrent responses need no
// serialization: each one appends its own rows in arrival order, and the
// server's unique inserts already hand an unlock to exactly one response.
export const createAchievementToasts = (
  enabled: () => boolean,
  submit: SubmitFacts,
): AchievementToasts => {
  let pending: AchievementUnlock[] = [];
  return {
    async dispatch(facts) {
      // A disabled build makes no achievement request, and an empty batch has
      // nothing to earn. The credentialed POST owns signed-in state.
      if (!enabled() || facts.length === 0) return [];
      let unlocks: readonly AchievementUnlock[];
      try {
        unlocks = await submit(facts);
      } catch {
        // A rejected transport is the same discard as a 401 or bad body.
        return [];
      }
      pending = [...pending, ...unlocks];
      return unlocks;
    },
    queue: () => pending,
    advance: () => (pending = pending.slice(1)),
    clear: () => {
      pending = [];
    },
  };
};
