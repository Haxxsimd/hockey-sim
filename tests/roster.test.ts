import { describe, expect, it } from "vitest";
import testLeagueRaw from "../data/leagues/test-league.json";
import { generateTeamRoster } from "../src/engine/league/generateRoster.js";
import { createTeamsFromLeague, parseLeagueDefinition } from "../src/engine/league/loadLeague.js";
import { createRng } from "../src/engine/rng.js";
import type { PlayerAttributes } from "../src/engine/types.js";

const ATTRIBUTE_KEYS: Array<keyof PlayerAttributes> = [
  "skating",
  "stamina",
  "strength",
  "shooting",
  "passing",
  "puckControl",
  "checking",
  "positioning",
  "hockeySense",
];

describe("roster generator", () => {
  const league = parseLeagueDefinition(testLeagueRaw);
  const teams = createTeamsFromLeague(league);

  it("generates deterministic 22-player squads (2 G, 7 D, 13 F)", () => {
    const team = teams[0]!;
    const a = generateTeamRoster(team, createRng(12345));
    const b = generateTeamRoster(team, createRng(12345));

    expect(a).toEqual(b);
    expect(a.players).toHaveLength(22);
    expect(a.team.playerIds).toHaveLength(22);

    const goalies = a.players.filter((p) => p.position === "G");
    const defense = a.players.filter((p) => p.position === "LD" || p.position === "RD");
    const forwards = a.players.filter(
      (p) => p.position === "C" || p.position === "LW" || p.position === "RW",
    );

    expect(goalies).toHaveLength(2);
    expect(defense).toHaveLength(7);
    expect(forwards).toHaveLength(13);

    for (const p of a.players) {
      expect(p.age).toBeGreaterThanOrEqual(18);
      expect(p.age).toBeLessThanOrEqual(35);
      expect(p.potential).toBeGreaterThanOrEqual(1);
      expect(p.potential).toBeLessThanOrEqual(20);
      expect(p.contract.salaryPerYear).toBeGreaterThan(0);

      for (const key of ATTRIBUTE_KEYS) {
        const val = p.trueAttributes[key]!;
        expect(val).toBeGreaterThanOrEqual(1);
        expect(val).toBeLessThanOrEqual(20);
      }

      if (p.position === "G") {
        expect(p.trueAttributes.reflexes).toBeGreaterThanOrEqual(1);
        expect(p.trueAttributes.reflexes).toBeLessThanOrEqual(20);
        expect(p.trueAttributes.reboundControl).toBeGreaterThanOrEqual(1);
        expect(p.trueAttributes.reboundControl).toBeLessThanOrEqual(20);
      }
    }
  });

  it("scales attributes with reputation/offset and payroll with budget", () => {
    const richTeam = teams[0]!; // Dalecarlia: rep 52, budget 950k
    const poorTeam = teams[7]!; // Västerled: rep 38, budget 460k

    const richRoster = generateTeamRoster(richTeam, createRng(10));
    const poorRoster = generateTeamRoster(poorTeam, createRng(10));

    const richPayroll = richRoster.players.reduce((s, p) => s + p.contract.salaryPerYear, 0);
    const poorPayroll = poorRoster.players.reduce((s, p) => s + p.contract.salaryPerYear, 0);

    expect(richPayroll).toBeGreaterThan(poorPayroll);
    expect(richPayroll).toBeLessThanOrEqual(richTeam.budget);
    expect(poorPayroll).toBeLessThanOrEqual(poorTeam.budget);

    const avgSkaterRating = (roster: ReturnType<typeof generateTeamRoster>) => {
      const skaters = roster.players.filter((p) => p.position !== "G");
      const total = skaters.reduce(
        (sum, p) => sum + ATTRIBUTE_KEYS.reduce((a, k) => a + (p.trueAttributes[k] ?? 0), 0),
        0,
      );
      return total / (skaters.length * ATTRIBUTE_KEYS.length);
    };

    const boosted = generateTeamRoster(poorTeam, createRng(10), { attributeOffset: 3 });
    expect(avgSkaterRating(boosted) - avgSkaterRating(poorRoster)).toBeCloseTo(3, 0);
  });
});
