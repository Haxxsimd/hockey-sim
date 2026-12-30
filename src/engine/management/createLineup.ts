import type {
  DefensePair,
  ForwardLine,
  LineInstruction,
  Lineup,
  LineupSlot,
  PenaltyKillUnit,
  PowerPlayUnit,
  SkaterPosition,
} from "../types.js";

const FORWARD_LINE_COUNT = 4;
const DEFAULT_DEFENSE_PAIR_COUNT = 3;

export const DEFAULT_LINE_INSTRUCTION: Readonly<LineInstruction> = {
  style: "TwoWay",
  matchup: "Any",
  shiftLengthTargetSeconds: 45,
  physicality: "Medium",
};

function emptySlot<P extends SkaterPosition>(position: P): LineupSlot<P> {
  return { position, playerId: null };
}

function emptyForwardLine(): ForwardLine {
  return {
    slots: [emptySlot("C"), emptySlot("LW"), emptySlot("RW")],
    instruction: { ...DEFAULT_LINE_INSTRUCTION },
  };
}

function emptyDefensePair(): DefensePair {
  return {
    slots: [emptySlot("LD"), emptySlot("RD")],
    instruction: { ...DEFAULT_LINE_INSTRUCTION },
  };
}

function emptyPowerPlayUnit(): PowerPlayUnit {
  return {
    slots: [emptySlot("LD"), emptySlot("LW"), emptySlot("RW"), emptySlot("C"), emptySlot("RD")],
  };
}

function emptyPenaltyKillUnit(): PenaltyKillUnit {
  return { slots: [emptySlot("C"), emptySlot("LW"), emptySlot("LD"), emptySlot("RD")] };
}

/** Create a lineup with 4 lines, 3 pairs, PP/PK units and every slot explicitly empty. */
export function createEmptyLineup(): Lineup {
  return {
    forwardLines: Array.from({ length: FORWARD_LINE_COUNT }, emptyForwardLine),
    defensePairs: Array.from({ length: DEFAULT_DEFENSE_PAIR_COUNT }, emptyDefensePair),
    pp1: emptyPowerPlayUnit(),
    pp2: emptyPowerPlayUnit(),
    pk1: emptyPenaltyKillUnit(),
    pk2: emptyPenaltyKillUnit(),
    starterId: null,
    backupId: null,
  };
}
