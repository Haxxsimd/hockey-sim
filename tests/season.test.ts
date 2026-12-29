import { describe, expect, it } from "vitest";
import testLeagueRaw from "../data/leagues/test-league.json";
import { generateTeamRoster } from "../src/engine/league/generateRoster.js";
import { createTeamsFromLeague, parseLeagueDefinition } from "../src/engine/league/loadLeague.js";
import { generateSchedule } from "../src/engine/league/schedule.js";
import { simulateSeason } from "../src/engine/league/standings.js";
import { createRng } from "../src/engine/rng.js";
import type { Player } from "../src/engine/types.js";

function buildSeasonInputs(seed: number) {
  const league = parseLeagueDefinition(testLeagueRaw);
  const rng = createRng(seed);
  const baseTeams = createTeamsFromLeague(league);
  const playersByTeamId: Record<string, Player[]> = {};
  const teams = baseTeams.map((team) => {
    const generated = generateTeamRoster(team, rng);
    playersByTeamId[team.id] = generated.players;
    return generated.team;
  });
  return { league, teams, playersByTeamId, rng };
}

describe("schedule & full season standings", () => {
  it("generates balanced home/away round-robin schedules for even and odd team counts", () => {
    const evenSchedule = generateSchedule(["A", "B", "C", "D", "E", "F", "G", "H"], 4);
    expect(evenSchedule).toHaveLength(112); // (8/2) * 7 * 4

    const homeCount = new Map<string, number>();
    const awayCount = new Map<string, number>();
    for (const f of evenSchedule) {
      expect(f.homeTeamId).not.toBe(f.awayTeamId);
      homeCount.set(f.homeTeamId, (homeCount.get(f.homeTeamId) ?? 0) + 1);
      awayCount.set(f.awayTeamId, (awayCount.get(f.awayTeamId) ?? 0) + 1);
    }
    for (const id of ["A", "B", "C", "D", "E", "F", "G", "H"]) {
      expect(homeCount.get(id)).toBe(14);
      expect(awayCount.get(id)).toBe(14);
    }

    const oddSchedule = generateSchedule(["A", "B", "C", "D", "E"], 2);
    expect(oddSchedule).toHaveLength(20); // 5 teams * 4 opponents * 2 rounds / 2
    for (const f of oddSchedule) {
      expect(f.homeTeamId).not.toBe(f.awayTeamId);
      expect(f.homeTeamId).not.toBe("__BYE__");
      expect(f.awayTeamId).not.toBe("__BYE__");
    }
  });

  it("simulates a full season deterministically", () => {
    const runA = buildSeasonInputs(3333);
    const seasonA = simulateSeason(runA.league, runA.teams, runA.playersByTeamId, runA.rng);

    const runB = buildSeasonInputs(3333);
    const seasonB = simulateSeason(runB.league, runB.teams, runB.playersByTeamId, runB.rng);

    expect(seasonA).toEqual(seasonB);
  });

  it("computes valid standings and sorting for test-league.json", () => {
    const { league, teams, playersByTeamId, rng } = buildSeasonInputs(2026);
    const season = simulateSeason(league, teams, playersByTeamId, rng);

    expect(season.standings).toHaveLength(8);
    expect(season.results).toHaveLength(112);

    let totalGF = 0;
    let totalGA = 0;
    let totalRegWins = 0;
    let totalRegLosses = 0;
    let totalOtWins = 0;
    let totalOtLosses = 0;

    for (const row of season.standings) {
      expect(row.played).toBe(28);
      expect(row.wins + row.otWins + row.otLosses + row.losses).toBe(28);
      expect(row.goalDifference).toBe(row.goalsFor - row.goalsAgainst);

      const expectedPoints =
        row.wins * league.points.win +
        row.otWins * league.points.otWin +
        row.otLosses * league.points.otLoss +
        row.losses * league.points.loss;
      expect(row.points).toBe(expectedPoints);

      totalGF += row.goalsFor;
      totalGA += row.goalsAgainst;
      totalRegWins += row.wins;
      totalRegLosses += row.losses;
      totalOtWins += row.otWins;
      totalOtLosses += row.otLosses;
    }

    expect(totalGF).toBe(totalGA);
    expect(totalRegWins).toBe(totalRegLosses);
    expect(totalOtWins).toBe(totalOtLosses);
    expect(totalRegWins + totalOtWins).toBe(112);

    // Verify standings sort order: points -> goalDifference -> goalsFor -> totalWins
    for (let i = 0; i < season.standings.length - 1; i++) {
      const a = season.standings[i]!;
      const b = season.standings[i + 1]!;
      const aW = a.wins + a.otWins;
      const bW = b.wins + b.otWins;

      const validOrder =
        a.points > b.points ||
        (a.points === b.points && a.goalDifference > b.goalDifference) ||
        (a.points === b.points && a.goalDifference === b.goalDifference && a.goalsFor > b.goalsFor) ||
        (a.points === b.points &&
          a.goalDifference === b.goalDifference &&
          a.goalsFor === b.goalsFor &&
          aW >= bW);
      expect(validOrder).toBe(true);
    }
  });
});
