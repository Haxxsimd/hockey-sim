import { describe, expect, it } from "vitest";
import testLeagueRaw from "../data/leagues/test-league.json";
import {
  LeagueValidationError,
  createTeamsFromLeague,
  parseLeagueDefinition,
  parseLeagueJson,
} from "../src/engine/league/loadLeague.js";

function cloneTestLeague() {
  return JSON.parse(JSON.stringify(testLeagueRaw)) as typeof testLeagueRaw;
}

describe("data-driven league loader", () => {
  it("loads and validates data/leagues/test-league.json", () => {
    const league = parseLeagueDefinition(testLeagueRaw);

    expect(league.schemaVersion).toBe(1);
    expect(league.id).toBe("nordic-div-2");
    expect(league.name).toBe("Nordic Hockey League Div 2");
    expect(league.country).toBe("SE");
    expect(league.tier).toBe(2);
    expect(league.regularSeasonRounds).toBe(4);
    expect(league.points).toEqual({ win: 3, otWin: 2, otLoss: 1, loss: 0 });
    expect(league.promotion).toEqual({
      directSpots: 1,
      playoffSpots: 2,
      targetLeagueId: "nordic-div-1",
    });
    expect(league.relegation).toEqual({
      directSpots: 1,
      playoffSpots: 1,
      targetLeagueId: "nordic-div-3",
    });
    expect(league.budgetRange).toEqual({ min: 400000, max: 1200000 });
    expect(league.teams).toHaveLength(8);
    expect(league.teams[0]?.id).toBe("dalecarlia-hc");
    expect(league.teams[7]?.id).toBe("vasterled-is");
  });

  it("parses equivalent JSON string and builds runtime Team entities", () => {
    const league = parseLeagueJson(JSON.stringify(testLeagueRaw));
    const teams = createTeamsFromLeague(league);

    expect(teams).toHaveLength(8);
    expect(teams[0]).toEqual({
      id: "dalecarlia-hc",
      leagueId: "nordic-div-2",
      name: "Dalecarlia HC",
      shortName: "DAL",
      primaryColor: "#C8102E",
      secondaryColor: "#FFFFFF",
      reputation: 52,
      budget: 950000,
      arenaCapacity: 4500,
      playerIds: [],
    });
  });

  it("rejects duplicate team ids or shortNames", () => {
    const clone = cloneTestLeague();
    clone.teams[1]!.id = clone.teams[0]!.id;
    expect(() => parseLeagueDefinition(clone)).toThrow(LeagueValidationError);

    const cloneShort = cloneTestLeague();
    cloneShort.teams[1]!.shortName = cloneShort.teams[0]!.shortName;
    expect(() => parseLeagueDefinition(cloneShort)).toThrow(LeagueValidationError);
  });

  it("rejects invalid budget ranges, colors, movement counts, and malformed JSON", () => {
    const badBudget = cloneTestLeague();
    badBudget.budgetRange = { min: 900000, max: 500000 };
    expect(() => parseLeagueDefinition(badBudget)).toThrow(LeagueValidationError);

    const badColor = cloneTestLeague();
    badColor.teams[0]!.primaryColor = "red";
    expect(() => parseLeagueDefinition(badColor)).toThrow(LeagueValidationError);

    const tooManySpots = cloneTestLeague();
    tooManySpots.promotion.directSpots = 6;
    tooManySpots.relegation.directSpots = 4;
    expect(() => parseLeagueDefinition(tooManySpots)).toThrow(LeagueValidationError);

    expect(() => parseLeagueJson("{not-valid-json")).toThrow(LeagueValidationError);
  });
});
