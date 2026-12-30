import { createEmptyLineup } from "../../src/engine/management/createLineup.js";
import type { Lineup, LineupSlot, Player } from "../../src/engine/types.js";

export function fillSlots(slots: readonly LineupSlot[], playerIds: string[]): void {
  slots.forEach((slot, idx) => {
    slot.playerId = playerIds[idx]!;
  });
}

/**
 * Valid lineup built in reverse roster order, so it never matches the engine's automatic
 * grouping by rating. Scratches forward 0 and defenseman 0 and starts the second goalie.
 */
export function buildReversedLineup(players: readonly Player[]): Lineup {
  const ids = (positions: string[]) =>
    players
      .filter((p) => positions.includes(p.position))
      .map((p) => p.id)
      .reverse();
  const forwards = ids(["C", "LW", "RW"]);
  const defense = ids(["LD", "RD"]);
  const goalies = ids(["G"]);

  const lineup = createEmptyLineup();
  lineup.forwardLines.forEach((line, i) => fillSlots(line.slots, forwards.slice(i * 3, i * 3 + 3)));
  lineup.defensePairs.forEach((pair, i) => fillSlots(pair.slots, defense.slice(i * 2, i * 2 + 2)));
  fillSlots(lineup.pp1.slots, [defense[0]!, ...forwards.slice(0, 4)]);
  fillSlots(lineup.pp2.slots, [defense[1]!, ...forwards.slice(4, 8)]);
  fillSlots(lineup.pk1.slots, [forwards[8]!, forwards[9]!, defense[2]!, defense[3]!]);
  fillSlots(lineup.pk2.slots, [forwards[10]!, forwards[11]!, defense[4]!, defense[5]!]);
  lineup.starterId = goalies[0]!;
  lineup.backupId = goalies[1]!;
  return lineup;
}
