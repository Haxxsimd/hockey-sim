import { describe, expect, it } from "vitest";
import testLeagueRaw from "../data/leagues/test-league.json";
import { generateTeamRoster } from "../src/engine/league/generateRoster.js";
import { createTeamsFromLeague, parseLeagueDefinition } from "../src/engine/league/loadLeague.js";
import { createEmptyLineup } from "../src/engine/management/createLineup.js";
import { validateLineup } from "../src/engine/management/validateLineup.js";
import { createRng } from "../src/engine/rng.js";
import type { Lineup, LineupSlot } from "../src/engine/types.js";

const team = createTeamsFromLeague(parseLeagueDefinition(testLeagueRaw))[0]!;
const roster = generateTeamRoster(team, createRng(12345)).players;
const goalies = roster.filter((p) => p.position === "G").map((p) => p.id);
const defense = roster.filter((p) => p.position === "LD" || p.position === "RD").map((p) => p.id);
const forwards = roster
  .filter((p) => p.position === "C" || p.position === "LW" || p.position === "RW")
  .map((p) => p.id);

function fill(slots: readonly LineupSlot[], playerIds: string[]): void {
  slots.forEach((slot, idx) => {
    slot.playerId = playerIds[idx]!;
  });
}

/** Fresh, valid lineup: 12 forwards, 6 defensemen, 2 goalies (1 D and 1 F scratched). */
function buildValidLineup(): Lineup {
  const lineup = createEmptyLineup();
  lineup.forwardLines.forEach((line, i) => fill(line.slots, forwards.slice(i * 3, i * 3 + 3)));
  lineup.defensePairs.forEach((pair, i) => fill(pair.slots, defense.slice(i * 2, i * 2 + 2)));
  // PP: one defenseman at the point, four forwards (net-front plays the RD slot).
  fill(lineup.pp1.slots, [defense[0]!, ...forwards.slice(0, 4)]);
  fill(lineup.pp2.slots, [defense[1]!, ...forwards.slice(4, 8)]);
  fill(lineup.pk1.slots, [forwards[6]!, forwards[7]!, defense[2]!, defense[3]!]);
  fill(lineup.pk2.slots, [forwards[8]!, forwards[9]!, defense[4]!, defense[5]!]);
  lineup.starterId = goalies[0]!;
  lineup.backupId = goalies[1]!;
  return lineup;
}

/** Validate a lineup that differs from the valid one by a single mutation. */
function issuesAfter(mutate: (lineup: Lineup) => void) {
  const lineup = buildValidLineup();
  mutate(lineup);
  const result = validateLineup(lineup, roster);
  expect(result.valid).toBe(result.issues.length === 0);
  return result.issues;
}

describe("createEmptyLineup", () => {
  it("creates 4 lines, 3 pairs, PP/PK units and goalies with every slot explicitly null", () => {
    const lineup = createEmptyLineup();

    expect(lineup.forwardLines).toHaveLength(4);
    expect(lineup.defensePairs).toHaveLength(3);
    for (const line of lineup.forwardLines) {
      expect(line.slots.map((s) => s.position)).toEqual(["C", "LW", "RW"]);
    }
    for (const pair of lineup.defensePairs) {
      expect(pair.slots.map((s) => s.position)).toEqual(["LD", "RD"]);
    }
    for (const unit of [lineup.pp1, lineup.pp2]) {
      expect(unit.slots.map((s) => s.position)).toEqual(["LD", "LW", "RW", "C", "RD"]);
    }
    for (const unit of [lineup.pk1, lineup.pk2]) {
      expect(unit.slots.map((s) => s.position)).toEqual(["C", "LW", "LD", "RD"]);
    }

    const allSlots = [
      ...lineup.forwardLines,
      ...lineup.defensePairs,
      lineup.pp1,
      lineup.pp2,
      lineup.pk1,
      lineup.pk2,
    ].flatMap((unit) => [...unit.slots]);
    expect(allSlots.every((slot) => slot.playerId === null)).toBe(true);
    expect(lineup.starterId).toBeNull();
    expect(lineup.backupId).toBeNull();
  });

  it("gives every line and pair its own instruction object", () => {
    const lineup = createEmptyLineup();
    lineup.forwardLines[2]!.instruction.style = "Shutdown";
    lineup.forwardLines[2]!.instruction.shiftLengthTargetSeconds = 30;

    const expected = {
      style: "TwoWay",
      matchup: "Any",
      shiftLengthTargetSeconds: 45,
      physicality: "Medium",
    };
    for (const idx of [0, 1, 3]) {
      expect(lineup.forwardLines[idx]!.instruction).toEqual(expected);
    }
    for (const pair of lineup.defensePairs) {
      expect(pair.instruction).toEqual(expected);
    }
    expect(createEmptyLineup().forwardLines[2]!.instruction).toEqual(expected);
  });
});

describe("validateLineup", () => {
  describe("valid lineups", () => {
    it("accepts a complete lineup with 6 defensemen", () => {
      expect(validateLineup(buildValidLineup(), roster)).toEqual({ valid: true, issues: [] });
    });

    it("accepts 4 pairs with 7 defensemen", () => {
      const issues = issuesAfter((l) => {
        l.defensePairs.push(createEmptyLineup().defensePairs[0]!);
        l.defensePairs[3]!.slots[0].playerId = defense[6]!;
      });
      expect(issues).toEqual([]);
    });

    it("accepts an explicitly empty forward slot", () => {
      expect(issuesAfter((l) => (l.forwardLines[3]!.slots[2].playerId = null))).toEqual([]);
    });

    it("accepts the same player on several special teams units", () => {
      const issues = issuesAfter((l) => {
        l.pp1.slots[1].playerId = forwards[0]!;
        l.pp2.slots[1].playerId = forwards[0]!;
        l.pk1.slots[0].playerId = forwards[0]!;
      });
      expect(issues).toEqual([]);
    });

    it("accepts a role override, survives a JSON round trip and never mutates its input", () => {
      const lineup = buildValidLineup();
      lineup.forwardLines[2]!.slots[0].role = "Grinder";
      const snapshot = JSON.stringify(lineup);
      const restored = JSON.parse(snapshot) as Lineup;

      expect(restored).toEqual(lineup);
      expect(validateLineup(restored, roster)).toEqual({ valid: true, issues: [] });
      expect(JSON.stringify(restored)).toBe(snapshot);
    });
  });

  describe("structure", () => {
    it.each([3, 5])("rejects %i forward lines", (count) => {
      const issues = issuesAfter((l) => {
        l.forwardLines = [...l.forwardLines, ...createEmptyLineup().forwardLines].slice(0, count);
      });
      expect(issues).toEqual([{ code: "FORWARD_LINE_COUNT", path: "forwardLines" }]);
    });

    it("rejects 2 defense pairs", () => {
      const issues = issuesAfter((l) => l.defensePairs.pop());
      expect(issues).toContainEqual({ code: "DEFENSE_PAIR_COUNT", path: "defensePairs" });
    });

    it("rejects 5 defense pairs", () => {
      const issues = issuesAfter((l) => {
        l.defensePairs.push(...createEmptyLineup().defensePairs.slice(0, 2));
      });
      expect(issues).toEqual([{ code: "DEFENSE_PAIR_COUNT", path: "defensePairs" }]);
    });

    it("rejects 5 defensemen", () => {
      const issues = issuesAfter((l) => (l.defensePairs[2]!.slots[1].playerId = null));
      expect(issues).toEqual([{ code: "DEFENSEMAN_COUNT", path: "defensePairs" }]);
    });

    it("rejects 8 defensemen", () => {
      const issues = issuesAfter((l) => {
        l.defensePairs.push(createEmptyLineup().defensePairs[0]!);
        fill(l.defensePairs[3]!.slots, [defense[6]!, forwards[12]!]);
      });
      expect(issues).toEqual([{ code: "DEFENSEMAN_COUNT", path: "defensePairs" }]);
    });

    it("rejects units with missing or misplaced slots", () => {
      expect(issuesAfter((l) => (l.pp1.slots as LineupSlot[]).pop())).toEqual([
        { code: "UNIT_SLOTS_MISMATCH", path: "pp1" },
      ]);
      expect(issuesAfter((l) => (l.forwardLines[1]!.slots as LineupSlot[]).reverse())).toEqual([
        { code: "UNIT_SLOTS_MISMATCH", path: "forwardLines[1]" },
      ]);
    });

    it("rejects a slot whose playerId is missing instead of null", () => {
      const issues = issuesAfter((l) => {
        delete (l.forwardLines[0]!.slots[1] as Partial<LineupSlot>).playerId;
      });
      expect(issues).toEqual([{ code: "SLOT_NOT_SET", path: "forwardLines[0].slots[1]" }]);
    });

    it.each(["pp1", "pp2", "pk1", "pk2"] as const)("rejects an empty slot in %s", (unit) => {
      expect(issuesAfter((l) => (l[unit].slots[3].playerId = null))).toEqual([
        { code: "SPECIAL_TEAMS_SLOT_EMPTY", path: `${unit}.slots[3]` },
      ]);
    });
  });

  describe("players", () => {
    const unknown = "ghost";

    it.each<[string, (l: Lineup) => void]>([
      ["forwardLines[1].slots[0]", (l) => (l.forwardLines[1]!.slots[0].playerId = unknown)],
      ["defensePairs[2].slots[1]", (l) => (l.defensePairs[2]!.slots[1].playerId = unknown)],
      ["pp2.slots[4]", (l) => (l.pp2.slots[4].playerId = unknown)],
      ["pk1.slots[0]", (l) => (l.pk1.slots[0].playerId = unknown)],
      ["starterId", (l) => (l.starterId = unknown)],
      ["backupId", (l) => (l.backupId = unknown)],
    ])("rejects a player outside the roster at %s", (path, mutate) => {
      expect(issuesAfter(mutate)).toEqual([
        { code: "PLAYER_NOT_IN_ROSTER", path, playerId: unknown },
      ]);
    });

    it.each(["pp1", "pp2", "pk1", "pk2"] as const)("rejects a duplicate within %s", (unit) => {
      const issues = issuesAfter((l) => (l[unit].slots[3].playerId = l[unit].slots[0].playerId));
      expect(issues).toEqual([
        {
          code: "DUPLICATE_IN_UNIT",
          path: `${unit}.slots[3]`,
          playerId: buildValidLineup()[unit].slots[0].playerId,
        },
      ]);
    });

    it.each<[string, string, string, (l: Lineup) => void]>([
      [
        "two forward lines",
        "forwardLines[3].slots[0]",
        forwards[0]!,
        (l) => (l.forwardLines[3]!.slots[0].playerId = forwards[0]!),
      ],
      [
        "two defense pairs",
        "defensePairs[2].slots[0]",
        defense[0]!,
        (l) => (l.defensePairs[2]!.slots[0].playerId = defense[0]!),
      ],
      [
        "a line and a pair",
        "defensePairs[1].slots[1]",
        forwards[0]!,
        (l) => (l.defensePairs[1]!.slots[1].playerId = forwards[0]!),
      ],
    ])("rejects a player in %s", (_label, path, playerId, mutate) => {
      expect(issuesAfter(mutate)).toEqual([{ code: "DUPLICATE_EVEN_STRENGTH", path, playerId }]);
    });

    it("rejects a goalie in a skater slot", () => {
      expect(
        issuesAfter((l) => (l.forwardLines[0]!.slots[0].playerId = goalies[1]!)),
      ).toEqual([
        { code: "GOALIE_IN_SKATER_SLOT", path: "forwardLines[0].slots[0]", playerId: goalies[1] },
      ]);
    });
  });

  describe("goalies", () => {
    it.each(["starterId", "backupId"] as const)("rejects a missing or non-goalie %s", (key) => {
      expect(issuesAfter((l) => (l[key] = null))).toEqual([{ code: "GOALIE_NOT_SET", path: key }]);
      expect(issuesAfter((l) => (l[key] = forwards[12]!))).toEqual([
        { code: "NOT_A_GOALIE", path: key, playerId: forwards[12] },
      ]);
    });

    it("rejects the same goalie as starter and backup", () => {
      expect(issuesAfter((l) => (l.backupId = l.starterId))).toEqual([
        { code: "DUPLICATE_GOALIE", path: "backupId", playerId: goalies[0] },
      ]);
    });
  });

  describe("instructions", () => {
    it.each([19, 91, 30.5, Number.NaN])("rejects a shift length of %d seconds", (seconds) => {
      expect(
        issuesAfter((l) => (l.forwardLines[2]!.instruction.shiftLengthTargetSeconds = seconds)),
      ).toEqual([{ code: "INVALID_SHIFT_LENGTH", path: "forwardLines[2].instruction" }]);
      expect(
        issuesAfter((l) => (l.defensePairs[0]!.instruction.shiftLengthTargetSeconds = seconds)),
      ).toEqual([{ code: "INVALID_SHIFT_LENGTH", path: "defensePairs[0].instruction" }]);
    });

    it.each([20, 30, 90])("accepts a shift length of %d seconds", (seconds) => {
      expect(
        issuesAfter((l) => (l.forwardLines[2]!.instruction.shiftLengthTargetSeconds = seconds)),
      ).toEqual([]);
    });
  });

  it("reports every issue at once", () => {
    const issues = issuesAfter((l) => {
      l.starterId = null;
      l.pp1.slots[0].playerId = null;
    });
    expect(issues.map((i) => i.code).sort()).toEqual(["GOALIE_NOT_SET", "SPECIAL_TEAMS_SLOT_EMPTY"]);
  });
});
