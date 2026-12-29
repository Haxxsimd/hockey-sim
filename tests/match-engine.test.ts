import { describe, expect, it } from "vitest";
import { generateTeamRoster } from "../src/engine/league/generateRoster.js";
import { simulateMatch } from "../src/engine/match/simulateMatch.js";
import { createRng } from "../src/engine/rng.js";
import type { Team } from "../src/engine/types.js";

function makeTestTeam(id: string, shortName: string, reputation: number): Team {
  return {
    id,
    leagueId: "test",
    name: `Team ${shortName}`,
    shortName,
    primaryColor: "#111111",
    secondaryColor: "#FFFFFF",
    reputation,
    budget: 750000,
    arenaCapacity: 3000,
    playerIds: [],
  };
}

describe("statistical match engine", () => {
  it("simulates a match deterministically for the same seed", () => {
    const homeBase = makeTestTeam("home", "HOM", 50);
    const awayBase = makeTestTeam("away", "AWY", 50);
    const home = generateTeamRoster(homeBase, createRng(101));
    const away = generateTeamRoster(awayBase, createRng(202));

    const resA = simulateMatch({
      homeTeam: home.team,
      awayTeam: away.team,
      homePlayers: home.players,
      awayPlayers: away.players,
      rng: createRng(999),
    });

    const resB = simulateMatch({
      homeTeam: home.team,
      awayTeam: away.team,
      homePlayers: home.players,
      awayPlayers: away.players,
      rng: createRng(999),
    });

    expect(resA).toEqual(resB);
    expect(resA.homeScore).not.toBe(resA.awayScore);
    expect(resA.events.length).toBeGreaterThan(10);
    for (const ev of resA.events) {
      expect(ev.x).toBeGreaterThanOrEqual(0);
      expect(ev.x).toBeLessThanOrEqual(60);
      expect(ev.y).toBeGreaterThanOrEqual(0);
      expect(ev.y).toBeLessThanOrEqual(30);
    }
  });

  it("matches calibration targets over 200 matches between equal teams", () => {
    const MATCH_COUNT = 200;
    let totalGoals = 0;
    let totalShots = 0;
    let totalSaves = 0;
    let totalPpGoals = 0;
    let totalPpOpportunities = 0;
    let total5v5Seconds = 0;
    let total5v5Shots = 0;
    let totalPpSeconds = 0;
    let totalPpShots = 0;

    for (let i = 0; i < MATCH_COUNT; i++) {
      const home = generateTeamRoster(makeTestTeam("home", "HOM", 50), createRng(1000 + i));
      const away = generateTeamRoster(makeTestTeam("away", "AWY", 50), createRng(2000 + i));

      const res = simulateMatch({
        homeTeam: home.team,
        awayTeam: away.team,
        homePlayers: home.players,
        awayPlayers: away.players,
        rng: createRng(5000 + i),
      });

      // Verify shootout goals do not inflate shots/saves.
      const totalRegAndOtGoals =
        res.stats.home.goals +
        res.stats.away.goals -
        (res.decidedBy === "SO" ? 1 : 0);
      expect(res.stats.home.shots + res.stats.away.shots).toBe(
        totalRegAndOtGoals + res.stats.home.saves + res.stats.away.saves,
      );

      // 5v5 seconds are symmetric and 4v4/OT equal-strength time never leaks into 5v5 or PP.
      expect(res.stats.home.fiveOnFiveSeconds).toBe(res.stats.away.fiveOnFiveSeconds);
      const maxElapsedSeconds = res.decidedBy === "REG" ? 3600 : 3900;
      const accountedTime =
        res.stats.home.fiveOnFiveSeconds + res.stats.home.ppSeconds + res.stats.away.ppSeconds;
      expect(accountedTime).toBeLessThanOrEqual(maxElapsedSeconds);
      expect(res.stats.home.fiveOnFiveShots + res.stats.home.ppShots).toBeLessThanOrEqual(
        res.stats.home.shots,
      );

      for (const side of ["home", "away"] as const) {
        const s = res.stats[side];
        totalGoals += s.goals;
        totalShots += s.shots;
        totalSaves += s.saves;
        totalPpGoals += s.ppGoals;
        totalPpOpportunities += s.ppOpportunities;
        total5v5Seconds += s.fiveOnFiveSeconds;
        total5v5Shots += s.fiveOnFiveShots;
        totalPpSeconds += s.ppSeconds;
        totalPpShots += s.ppShots;
      }
    }

    const teamMatches = MATCH_COUNT * 2;
    const goalsPerTeam = totalGoals / teamMatches;
    const shotsPerTeam = totalShots / teamMatches;
    const savePct = totalSaves / totalShots;
    const ppEfficiency = totalPpGoals / totalPpOpportunities;
    const shotsPerMin5v5 = total5v5Shots / (total5v5Seconds / 60);
    const shotsPerMinPp = totalPpShots / (totalPpSeconds / 60);

    expect(goalsPerTeam).toBeGreaterThanOrEqual(2.3);
    expect(goalsPerTeam).toBeLessThanOrEqual(3.3);
    expect(shotsPerTeam).toBeGreaterThanOrEqual(25);
    expect(shotsPerTeam).toBeLessThanOrEqual(34);
    expect(savePct).toBeGreaterThanOrEqual(0.89);
    expect(savePct).toBeLessThanOrEqual(0.92);
    expect(ppEfficiency).toBeGreaterThanOrEqual(0.16);
    expect(ppEfficiency).toBeLessThanOrEqual(0.25);
    expect(shotsPerMinPp).toBeGreaterThan(shotsPerMin5v5 * 1.5);
  });

  it("gives a +3 average attribute team 60%–75% win rate over 200 matches", () => {
    const MATCH_COUNT = 200;
    let strongWins = 0;

    for (let i = 0; i < MATCH_COUNT; i++) {
      const baseTeam = makeTestTeam("strong", "STR", 50);
      const weakTeam = makeTestTeam("weak", "WEK", 50);
      const strongRoster = generateTeamRoster(baseTeam, createRng(7000 + i), {
        attributeOffset: 3,
      });
      const weakRoster = generateTeamRoster(weakTeam, createRng(8000 + i), {
        attributeOffset: 0,
      });

      const strongIsHome = i % 2 === 0;
      const res = simulateMatch({
        homeTeam: strongIsHome ? strongRoster.team : weakRoster.team,
        awayTeam: strongIsHome ? weakRoster.team : strongRoster.team,
        homePlayers: strongIsHome ? strongRoster.players : weakRoster.players,
        awayPlayers: strongIsHome ? weakRoster.players : strongRoster.players,
        rng: createRng(9000 + i),
      });

      const strongWon =
        (strongIsHome && res.winnerSide === "home") ||
        (!strongIsHome && res.winnerSide === "away");
      if (strongWon) strongWins += 1;
    }

    const winRate = strongWins / MATCH_COUNT;
    expect(winRate).toBeGreaterThanOrEqual(0.6);
    expect(winRate).toBeLessThanOrEqual(0.75);
  });
});
