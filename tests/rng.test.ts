import { describe, expect, it } from "vitest";
import { createRng, pickOne, randomInt, randomRange, shuffle } from "../src/engine/rng.js";

describe("rng determinism and helpers", () => {
  it("produces identical sequences for identical seeds", () => {
    const rngA = createRng(20261229);
    const rngB = createRng(20261229);

    const seqA = Array.from({ length: 50 }, () => rngA());
    const seqB = Array.from({ length: 50 }, () => rngB());

    expect(seqA).toEqual(seqB);
    expect(seqA.every((n) => n >= 0 && n < 1)).toBe(true);
  });

  it("produces different sequences for different seeds", () => {
    const rngA = createRng(1);
    const rngB = createRng(2);

    const seqA = Array.from({ length: 10 }, () => rngA());
    const seqB = Array.from({ length: 10 }, () => rngB());

    expect(seqA).not.toEqual(seqB);
  });

  it("randomInt generates inclusive bounds deterministically", () => {
    const rngA = createRng(42);
    const rngB = createRng(42);

    const rollsA = Array.from({ length: 200 }, () => randomInt(rngA, 1, 20));
    const rollsB = Array.from({ length: 200 }, () => randomInt(rngB, 1, 20));

    expect(rollsA).toEqual(rollsB);
    expect(Math.min(...rollsA)).toBe(1);
    expect(Math.max(...rollsA)).toBe(20);
    expect(rollsA.every((n) => Number.isInteger(n) && n >= 1 && n <= 20)).toBe(true);
  });

  it("randomRange stays within [min, max)", () => {
    const rng = createRng(99);
    const values = Array.from({ length: 100 }, () => randomRange(rng, 2.5, 5.5));
    expect(values.every((v) => v >= 2.5 && v < 5.5)).toBe(true);
  });

  it("pickOne and shuffle are deterministic and non-mutating", () => {
    const source = ["C", "LW", "RW", "LD", "RD", "G"] as const;

    const picksA = Array.from({ length: 12 }, (_, i) => pickOne(createRng(100 + i), source));
    const picksB = Array.from({ length: 12 }, (_, i) => pickOne(createRng(100 + i), source));
    expect(picksA).toEqual(picksB);

    const shuffledA = shuffle(createRng(777), source);
    const shuffledB = shuffle(createRng(777), source);
    expect(shuffledA).toEqual(shuffledB);
    expect([...shuffledA].sort()).toEqual([...source].sort());
    expect(source).toEqual(["C", "LW", "RW", "LD", "RD", "G"]);
  });

  it("throws RangeError on invalid inputs", () => {
    const rng = createRng(5);
    expect(() => randomInt(rng, 10, 5)).toThrow(RangeError);
    expect(() => randomInt(rng, 1.5, 5)).toThrow(RangeError);
    expect(() => randomRange(rng, 5, 2)).toThrow(RangeError);
    expect(() => pickOne(rng, [])).toThrow(RangeError);
  });
});
