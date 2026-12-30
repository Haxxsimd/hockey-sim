import type { LineInstruction, Lineup, LineupSlot, Player, SkaterPosition } from "../types.js";

export type LineupIssueCode =
  | "FORWARD_LINE_COUNT"
  | "DEFENSE_PAIR_COUNT"
  | "DEFENSEMAN_COUNT"
  | "UNIT_SLOTS_MISMATCH"
  | "SLOT_NOT_SET"
  | "SPECIAL_TEAMS_SLOT_EMPTY"
  | "PLAYER_NOT_IN_ROSTER"
  | "GOALIE_IN_SKATER_SLOT"
  | "DUPLICATE_IN_UNIT"
  | "DUPLICATE_EVEN_STRENGTH"
  | "GOALIE_NOT_SET"
  | "NOT_A_GOALIE"
  | "DUPLICATE_GOALIE"
  | "INVALID_SHIFT_LENGTH";

export interface LineupIssue {
  code: LineupIssueCode;
  /** Location in the lineup, e.g. "forwardLines[2].slots[0]", "pp1.slots[4]" or "starterId". */
  path: string;
  playerId?: string;
}

export interface LineupValidationResult {
  valid: boolean;
  issues: LineupIssue[];
}

const FORWARD_LINE_COUNT = 4;
const MIN_DEFENSE_PAIRS = 3;
const MAX_DEFENSE_PAIRS = 4;
const MIN_DEFENSEMEN = 6;
const MAX_DEFENSEMEN = 7;
const MIN_SHIFT_SECONDS = 20;
const MAX_SHIFT_SECONDS = 90;

const FORWARD_LINE_SLOTS: readonly SkaterPosition[] = ["C", "LW", "RW"];
const DEFENSE_PAIR_SLOTS: readonly SkaterPosition[] = ["LD", "RD"];
const POWER_PLAY_SLOTS: readonly SkaterPosition[] = ["LD", "LW", "RW", "C", "RD"];
const PENALTY_KILL_SLOTS: readonly SkaterPosition[] = ["C", "LW", "LD", "RD"];

/**
 * Check a lineup against a team's roster and report every violated invariant at once.
 * A player's natural position is not checked beyond goalie/skater, and only forward
 * slots may be empty in a valid lineup.
 */
export function validateLineup(
  lineup: Lineup,
  roster: readonly Player[],
): LineupValidationResult {
  const issues: LineupIssue[] = [];
  const playersById = new Map(roster.map((p) => [p.id, p]));

  /** Check slot shape and players. Ids already in `seen` are reported as duplicates. */
  const checkSlots = (
    unitPath: string,
    slots: readonly LineupSlot[],
    expected: readonly SkaterPosition[],
    seen: Set<string>,
    duplicateCode: "DUPLICATE_IN_UNIT" | "DUPLICATE_EVEN_STRENGTH",
  ) => {
    if (
      slots.length !== expected.length ||
      slots.some((slot, idx) => slot.position !== expected[idx])
    ) {
      issues.push({ code: "UNIT_SLOTS_MISMATCH", path: unitPath });
    }

    slots.forEach(({ playerId }, idx) => {
      const path = `${unitPath}.slots[${idx}]`;
      if (playerId === null) return;
      if (typeof playerId !== "string") {
        // Unreachable for typed callers, but possible for lineups restored from JSON.
        issues.push({ code: "SLOT_NOT_SET", path });
        return;
      }

      const player = playersById.get(playerId);
      if (!player) {
        issues.push({ code: "PLAYER_NOT_IN_ROSTER", path, playerId });
      } else if (player.position === "G") {
        issues.push({ code: "GOALIE_IN_SKATER_SLOT", path, playerId });
      }

      if (seen.has(playerId)) {
        issues.push({ code: duplicateCode, path, playerId });
      }
      seen.add(playerId);
    });
  };

  const checkInstruction = (unitPath: string, instruction: LineInstruction) => {
    const seconds = instruction.shiftLengthTargetSeconds;
    if (
      !Number.isInteger(seconds) ||
      seconds < MIN_SHIFT_SECONDS ||
      seconds > MAX_SHIFT_SECONDS
    ) {
      issues.push({ code: "INVALID_SHIFT_LENGTH", path: `${unitPath}.instruction` });
    }
  };

  // Even strength: a player holds at most one slot across all lines and pairs.
  const evenStrengthIds = new Set<string>();

  if (lineup.forwardLines.length !== FORWARD_LINE_COUNT) {
    issues.push({ code: "FORWARD_LINE_COUNT", path: "forwardLines" });
  }
  lineup.forwardLines.forEach((line, idx) => {
    const path = `forwardLines[${idx}]`;
    checkSlots(path, line.slots, FORWARD_LINE_SLOTS, evenStrengthIds, "DUPLICATE_EVEN_STRENGTH");
    checkInstruction(path, line.instruction);
  });

  const pairCount = lineup.defensePairs.length;
  if (pairCount < MIN_DEFENSE_PAIRS || pairCount > MAX_DEFENSE_PAIRS) {
    issues.push({ code: "DEFENSE_PAIR_COUNT", path: "defensePairs" });
  }
  lineup.defensePairs.forEach((pair, idx) => {
    const path = `defensePairs[${idx}]`;
    checkSlots(path, pair.slots, DEFENSE_PAIR_SLOTS, evenStrengthIds, "DUPLICATE_EVEN_STRENGTH");
    checkInstruction(path, pair.instruction);
  });
  const defensemanCount = lineup.defensePairs
    .flatMap((pair): LineupSlot[] => [...pair.slots])
    .filter((slot) => typeof slot.playerId === "string").length;
  if (defensemanCount < MIN_DEFENSEMEN || defensemanCount > MAX_DEFENSEMEN) {
    issues.push({ code: "DEFENSEMAN_COUNT", path: "defensePairs" });
  }

  // Special teams: full units, and players may be reused between units but not within one.
  const checkSpecialTeams = (
    unitPath: "pp1" | "pp2" | "pk1" | "pk2",
    expected: readonly SkaterPosition[],
  ) => {
    const slots: readonly LineupSlot[] = lineup[unitPath].slots;
    checkSlots(unitPath, slots, expected, new Set(), "DUPLICATE_IN_UNIT");
    slots.forEach((slot, idx) => {
      if (slot.playerId === null) {
        issues.push({ code: "SPECIAL_TEAMS_SLOT_EMPTY", path: `${unitPath}.slots[${idx}]` });
      }
    });
  };
  checkSpecialTeams("pp1", POWER_PLAY_SLOTS);
  checkSpecialTeams("pp2", POWER_PLAY_SLOTS);
  checkSpecialTeams("pk1", PENALTY_KILL_SLOTS);
  checkSpecialTeams("pk2", PENALTY_KILL_SLOTS);

  for (const path of ["starterId", "backupId"] as const) {
    const playerId = lineup[path];
    if (typeof playerId !== "string") {
      issues.push({ code: "GOALIE_NOT_SET", path });
      continue;
    }
    const player = playersById.get(playerId);
    if (!player) {
      issues.push({ code: "PLAYER_NOT_IN_ROSTER", path, playerId });
    } else if (player.position !== "G") {
      issues.push({ code: "NOT_A_GOALIE", path, playerId });
    }
  }
  if (typeof lineup.backupId === "string" && lineup.backupId === lineup.starterId) {
    issues.push({ code: "DUPLICATE_GOALIE", path: "backupId", playerId: lineup.backupId });
  }

  return { valid: issues.length === 0, issues };
}
