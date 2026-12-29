/** Deterministic pseudo-random generator returning a float in [0, 1). */
export type Rng = () => number;

/**
 * Seedable PRNG (Mulberry32). Identical seeds always yield identical sequences,
 * ensuring deterministic match simulations, world generation, and tests.
 */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Return a float in [min, max). Throws if min > max. */
export function randomRange(rng: Rng, min: number, max: number): number {
  if (min > max) {
    throw new RangeError(`randomRange expected min <= max, got ${min} > ${max}`);
  }
  return min + rng() * (max - min);
}

/** Return an inclusive integer in [min, max]. Throws if bounds are invalid. */
export function randomInt(rng: Rng, min: number, max: number): number {
  if (!Number.isInteger(min) || !Number.isInteger(max)) {
    throw new RangeError(`randomInt expected integer bounds, got [${min}, ${max}]`);
  }
  if (min > max) {
    throw new RangeError(`randomInt expected min <= max, got ${min} > ${max}`);
  }
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick a deterministic element from a non-empty array. */
export function pickOne<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) {
    throw new RangeError("pickOne cannot select from an empty array");
  }
  const index = Math.floor(rng() * items.length);
  const item = items[index];
  if (item === undefined) {
    throw new RangeError(`pickOne index out of bounds: ${index}`);
  }
  return item;
}

/** Return a new array shuffled deterministically using Fisher-Yates. */
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const current = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = current;
  }
  return copy;
}
