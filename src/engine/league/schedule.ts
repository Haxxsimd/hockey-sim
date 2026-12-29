import type { ScheduledFixture } from "../types.js";

/**
 * Generate a balanced home/away round-robin schedule using the circle (Berger) method
 * for any team count >= 2 and any positive number of rounds.
 * Supports odd team counts via an internal bye slot without emitting bye fixtures.
 */
export function generateSchedule(
  teamIds: readonly string[],
  regularSeasonRounds: number,
): ScheduledFixture[] {
  if (teamIds.length < 2) {
    throw new RangeError(`generateSchedule requires at least 2 teams, got ${teamIds.length}`);
  }
  if (!Number.isInteger(regularSeasonRounds) || regularSeasonRounds < 1) {
    throw new RangeError(
      `generateSchedule requires integer regularSeasonRounds >= 1, got ${regularSeasonRounds}`,
    );
  }

  const BYE = "__BYE__";
  const slots: string[] = [...teamIds];
  if (slots.length % 2 === 1) {
    slots.push(BYE);
  }

  const n = slots.length;
  const matchesPerCycleRound = n / 2;
  const singleCycleRounds = n - 1;

  // Build one complete single round-robin cycle with alternating home/away balance.
  const baseCycle: Array<Array<{ home: string; away: string }>> = [];
  const rotating = slots.slice(1);
  const fixed = slots[0]!;

  for (let r = 0; r < singleCycleRounds; r++) {
    const circle = [fixed, ...rotating];
    const roundPairs: Array<{ home: string; away: string }> = [];

    for (let i = 0; i < matchesPerCycleRound; i++) {
      const t1 = circle[i]!;
      const t2 = circle[n - 1 - i]!;
      if (t1 === BYE || t2 === BYE) continue;

      // Alternate fixed team's home/away each round, and alternate remaining pairs by parity.
      const swap = i === 0 ? r % 2 === 1 : (r + i) % 2 === 1;
      roundPairs.push(swap ? { home: t2, away: t1 } : { home: t1, away: t2 });
    }

    baseCycle.push(roundPairs);
    // Rotate clockwise: move last element to front of rotating slice.
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  const fixtures: ScheduledFixture[] = [];
  let globalRound = 1;

  for (let cycle = 0; cycle < regularSeasonRounds; cycle++) {
    const flipHomeAway = cycle % 2 === 1;
    for (const cycleRound of baseCycle) {
      for (const pair of cycleRound) {
        fixtures.push({
          round: globalRound,
          homeTeamId: flipHomeAway ? pair.away : pair.home,
          awayTeamId: flipHomeAway ? pair.home : pair.away,
        });
      }
      globalRound++;
    }
  }

  return fixtures;
}
