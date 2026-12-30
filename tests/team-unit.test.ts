import { describe, expect, it } from "vitest";
import { generateTeamRoster } from "../src/engine/league/generateRoster.js";
import { simulateMatch2D } from "../src/engine/match/simulateMatch2D.js";
import { buildTeamUnit, selectActiveSkaters } from "../src/engine/match/teamUnit.js";
import { createRng } from "../src/engine/rng.js";
import type { Player, Team } from "../src/engine/types.js";

function makeTeam(id: string): Team {
  return {
    id,
    leagueId: "test",
    name: id,
    shortName: id,
    primaryColor: "#111111",
    secondaryColor: "#FFFFFF",
    reputation: 50,
    budget: 750000,
    arenaCapacity: 3000,
    playerIds: [],
  };
}

const isDefenseman = (p: Player) => p.position === "LD" || p.position === "RD";

describe("selectActiveSkaters with penalized players", () => {
  const { team, players } = generateTeamRoster(makeTeam("home"), createRng(11));
  const none: ReadonlySet<string> = new Set();

  it.each([
    { skaters: 5, manpower: "EVEN" as const },
    { skaters: 5, manpower: "PP" as const },
    { skaters: 4, manpower: "PK" as const },
    { skaters: 3, manpower: "PK" as const },
  ])("replaces each penalized player with the same kind ($skaters skaters, $manpower)", ({ skaters, manpower }) => {
    const unit = buildTeamUnit(team, players);
    const normal = selectActiveSkaters(unit, skaters, manpower, none);

    normal.forEach((penalized, idx) => {
      const selected = selectActiveSkaters(unit, skaters, manpower, new Set([penalized.player.id]));

      expect(selected.map((s) => s.slot)).toEqual(normal.map((s) => s.slot));
      expect(new Set(selected.map((s) => s.player.id)).size).toBe(skaters);
      expect(selected.some((s) => s.player.id === penalized.player.id)).toBe(false);
      expect(isDefenseman(selected[idx]!.player)).toBe(isDefenseman(penalized.player));
      // Everyone else keeps their slot.
      selected.forEach((s, i) => {
        if (i !== idx) expect(s.player.id).toBe(normal[i]!.player.id);
      });
    });
  });

  it("takes the replacement from the next line or pair", () => {
    const unit = buildTeamUnit(team, players);
    const out = new Set([unit.forwardLines[0]![0]!.id, unit.defensePairs[0]![1]!.id]);
    const ids = selectActiveSkaters(unit, 4, "PK", out).map((s) => s.player.id);

    expect(ids).toHaveLength(4);
    expect(ids).toContain(unit.forwardLines[1]![0]!.id);
    expect(ids).toContain(unit.defensePairs[1]![0]!.id);
    for (const id of out) expect(ids).not.toContain(id);
  });

  it("replaces two penalized players of the same kind without duplicates", () => {
    const unit = buildTeamUnit(team, players);
    const out = new Set(unit.defensePairs[0]!.map((p) => p.id));
    const ids = selectActiveSkaters(unit, 3, "PK", out).map((s) => s.player.id);

    expect(new Set(ids).size).toBe(3);
    for (const id of out) expect(ids).not.toContain(id);
  });
});

describe("penalties in a full 2D match", () => {
  it.each([1, 2, 3])("keeps the penalized player off the ice (seed %i)", (seed) => {
    const home = generateTeamRoster(makeTeam("home"), createRng(seed));
    const away = generateTeamRoster(makeTeam("away"), createRng(seed + 100));
    const replay = simulateMatch2D({
      homeTeam: home.team,
      awayTeam: away.team,
      homePlayers: home.players,
      awayPlayers: away.players,
      rng: createRng(seed + 200),
    });

    const penalties = replay.events.filter((e) => e.type === "PENALTY");
    expect(penalties.length).toBeGreaterThan(0);

    for (const penalty of penalties) {
      // A goal against ends the oldest penalty early, so only check up to that point.
      const goalAgainst = replay.events.find(
        (e) => e.type === "GOAL" && e.team !== penalty.team && e.tick >= penalty.tick,
      );
      // 2 minutes is 600 ticks; leave one second of slack for the penalty clock's phase.
      const end = Math.min(
        penalty.tick + 595,
        goalAgainst?.tick ?? Infinity,
        replay.frames.length,
      );
      const seen = replay.frames
        .slice(penalty.tick, end)
        .filter((f) => f.players.some((p) => p.id === penalty.playerId));
      expect(seen).toHaveLength(0);
    }
  });
});
