import { describe, expect, it } from "vitest";
import { createEmptyLineup } from "../src/engine/management/createLineup.js";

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
