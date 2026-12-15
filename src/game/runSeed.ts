// HPA-1223: the run seed `?seed=` carries, parsed once when the game is
// created (App.svelte) and stored nowhere. Only a plain decimal uint32 —
// digits alone, 0 through 4294967295 — seeds the run; a missing, blank,
// signed, fractional, exponential, malformed or overflowing value leaves
// it unseeded, exactly as if the parameter were absent.
export function parseSeed(search: string): number | undefined {
  const value = new URLSearchParams(search).get('seed');
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const seed = Number(value);
  return seed <= 4294967295 ? seed : undefined;
}
