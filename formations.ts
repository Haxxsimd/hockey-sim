import type { MatchSide, Position } from "../types.js";
import {
  AWAY_GOAL_LINE_X,
  CENTER_LINE_X,
  GOAL_CENTER_Y,
  HOME_GOAL_LINE_X,
  RINK_LENGTH,
  clampToRink,
  type Point2D,
} from "./rink.js";

export type TacticalPhase = "FACEOFF" | "OFFENSE" | "DEFENSE" | "TRANSITION";
export type TeamManpowerRole = "EVEN" | "PP" | "PK";

export interface AnchorInput {
  side: MatchSide;
  homeAttacksRight: boolean;
  phase: TacticalPhase;
  manpower: TeamManpowerRole;
  puck: Point2D;
  faceoffDot: Point2D;
  skaterSlots: readonly Position[];
}

function attacksRight(side: MatchSide, homeAttacksRight: boolean): boolean {
  return side === "home" ? homeAttacksRight : !homeAttacksRight;
}

function toWorldPoint(
  attackingRelX: number,
  relY: number,
  sideAttacksRight: boolean,
): Point2D {
  const worldX = sideAttacksRight ? attackingRelX : RINK_LENGTH - attackingRelX;
  const worldY = sideAttacksRight ? relY : 30 - relY;
  return clampToRink(worldX, worldY, 0.7);
}

function toRelativePoint(point: Point2D, sideAttacksRight: boolean): Point2D {
  return {
    x: sideAttacksRight ? point.x : RINK_LENGTH - point.x,
    y: sideAttacksRight ? point.y : 30 - point.y,
  };
}

/**
 * Compute goalie crease anchor cutting the angle toward the puck.
 */
export function getGoalieAnchor(
  side: MatchSide,
  puck: Point2D,
  homeAttacksRight: boolean,
): Point2D {
  const sideAttacksRight = attacksRight(side, homeAttacksRight);
  // Goalie defends their own goal line (x = 4 if attacking right, x = 56 if attacking left).
  const goalX = sideAttacksRight ? HOME_GOAL_LINE_X : AWAY_GOAL_LINE_X;
  const outDir = sideAttacksRight ? 1 : -1;
  const creaseX = goalX + outDir * 1.3;

  const dy = puck.y - GOAL_CENTER_Y;
  const dx = Math.max(1.5, Math.abs(puck.x - goalX));
  const angleOffset = Math.max(-1.2, Math.min(1.2, (dy / dx) * 2.2));

  return clampToRink(creaseX, GOAL_CENTER_Y + angleOffset, 0.5);
}

function getFaceoffAnchors(
  slots: readonly Position[],
  relDot: Point2D,
  sideAttacksRight: boolean,
): Point2D[] {
  // Place C at circle, wings on sides, defensemen behind.
  const offsets: Array<{ dx: number; dy: number }> = [
    { dx: -1.2, dy: 0 }, // 0: C
    { dx: -2.2, dy: -4.2 }, // 1: LW
    { dx: -2.2, dy: 4.2 }, // 2: RW
    { dx: -6.5, dy: -3.2 }, // 3: LD
    { dx: -6.5, dy: 3.2 }, // 4: RD
  ];

  return slots.map((slot, idx) => {
    const slotOrder =
      slot === "C"
        ? 0
        : slot === "LW"
          ? 1
          : slot === "RW"
            ? 2
            : slot === "LD"
              ? 3
              : slot === "RD"
                ? 4
                : idx;
    const off = offsets[slotOrder % offsets.length]!;
    return toWorldPoint(relDot.x + off.dx, relDot.y + off.dy, sideAttacksRight);
  });
}

function getPowerPlay131Anchors(
  slots: readonly Position[],
  relPuck: Point2D,
  sideAttacksRight: boolean,
): Point2D[] {
  const shiftY = Math.max(-2.5, Math.min(2.5, (relPuck.y - GOAL_CENTER_Y) * 0.2));
  const inOz = relPuck.x >= 35;

  if (!inOz) {
    // Breakout / entry push toward offensive zone.
    const pushX = Math.max(20, Math.min(40, relPuck.x + 5));
    const entryBySlot: Record<string, Point2D> = {
      C: { x: pushX + 5, y: 15 + shiftY }, // Bumper
      LW: { x: pushX + 6, y: 6.5 }, // Left flank
      RW: { x: pushX + 6, y: 23.5 }, // Right flank
      LD: { x: pushX - 5, y: 15 + shiftY * 0.5 }, // Point QB
      RD: { x: pushX + 8, y: 15 }, // Net-front
    };
    const fallback = Object.values(entryBySlot);
    return slots.map((slot, idx) => {
      const pt = entryBySlot[slot] ?? fallback[idx % fallback.length]!;
      return toWorldPoint(pt.x, pt.y, sideAttacksRight);
    });
  }

  // Canonical 1-3-1 Powerplay in Offensive Zone (attacking x = 56):
  // 1 point QB at blue line, 2 wide flanks, 1 bumper in slot, 1 net-front screen.
  const umbrellaBySlot: Record<string, Point2D> = {
    LD: { x: 40.5, y: 15 + shiftY * 0.6 }, // 1: Blue-line QB
    LW: { x: 46.5, y: 6.5 }, // 2: Left flank
    RW: { x: 46.5, y: 23.5 }, // 3: Right flank
    C: { x: 47.8, y: 15.0 + shiftY * 0.25 }, // 4: High-slot bumper
    RD: { x: 53.5, y: 15.0 + shiftY * 0.2 }, // 5: Net-front screen
  };
  const fallbackOrder: Point2D[] = [
    umbrellaBySlot["LD"]!,
    umbrellaBySlot["LW"]!,
    umbrellaBySlot["RW"]!,
    umbrellaBySlot["C"]!,
    umbrellaBySlot["RD"]!,
  ];

  return slots.map((slot, idx) => {
    const pt = umbrellaBySlot[slot] ?? fallbackOrder[idx % fallbackOrder.length]!;
    return toWorldPoint(pt.x, pt.y, sideAttacksRight);
  });
}

function getBoxplayAnchors(
  slots: readonly Position[],
  relPuck: Point2D,
  sideAttacksRight: boolean,
): Point2D[] {
  // Compact 4-player Box in front of own slot (x = 4..18) shifting laterally toward puck.
  const shiftY = Math.max(-3.2, Math.min(3.2, (relPuck.y - GOAL_CENTER_Y) * 0.3));
  // Forwards pressure the points up high; defensemen protect the net down low.
  const boxBySlot: Record<string, Point2D> = {
    LW: { x: 14.5, y: 11.2 + shiftY }, // High left
    C: { x: 14.5, y: 18.8 + shiftY }, // High right
    LD: { x: 8.6, y: 11.8 + shiftY }, // Low left
    RD: { x: 8.6, y: 18.2 + shiftY }, // Low right
  };
  const fallback = Object.values(boxBySlot);

  return slots.map((slot, idx) => {
    const pt = boxBySlot[slot] ?? fallback[idx % fallback.length]!;
    return toWorldPoint(pt.x, pt.y, sideAttacksRight);
  });
}

function getEvenStrengthAnchors(
  slots: readonly Position[],
  phase: TacticalPhase,
  relPuck: Point2D,
  sideAttacksRight: boolean,
): Point2D[] {
  const shiftY = Math.max(-3.5, Math.min(3.5, (relPuck.y - GOAL_CENTER_Y) * 0.3));

  if (phase === "OFFENSE") {
    const ozBySlot: Record<string, Point2D> = {
      C: { x: 47.5, y: 15 + shiftY * 0.5 },
      LW: { x: 50.5, y: 7.5 + shiftY * 0.3 },
      RW: { x: 50.5, y: 22.5 + shiftY * 0.3 },
      LD: { x: 40.5, y: 9.5 + shiftY * 0.25 },
      RD: { x: 40.5, y: 20.5 + shiftY * 0.25 },
    };
    const fallback = Object.values(ozBySlot);
    return slots.map((slot, idx) => {
      const pt = ozBySlot[slot] ?? fallback[idx % fallback.length]!;
      return toWorldPoint(pt.x, pt.y, sideAttacksRight);
    });
  }

  if (phase === "DEFENSE") {
    const dzBySlot: Record<string, Point2D> = {
      C: { x: 12.0, y: 15 + shiftY * 0.5 },
      LW: { x: 17.5, y: 7.5 + shiftY * 0.3 },
      RW: { x: 17.5, y: 22.5 + shiftY * 0.3 },
      LD: { x: 8.5, y: 11.8 + shiftY * 0.4 },
      RD: { x: 8.5, y: 18.2 + shiftY * 0.4 },
    };
    const fallback = Object.values(dzBySlot);
    return slots.map((slot, idx) => {
      const pt = dzBySlot[slot] ?? fallback[idx % fallback.length]!;
      return toWorldPoint(pt.x, pt.y, sideAttacksRight);
    });
  }

  // TRANSITION: spread dynamically around puck's X coordinate.
  const baseX = Math.max(16, Math.min(44, relPuck.x));
  const trBySlot: Record<string, Point2D> = {
    C: { x: baseX + 2.5, y: 15 + shiftY * 0.4 },
    LW: { x: baseX + 5.5, y: 7.0 + shiftY * 0.2 },
    RW: { x: baseX + 5.5, y: 23.0 + shiftY * 0.2 },
    LD: { x: baseX - 7.5, y: 10.5 + shiftY * 0.25 },
    RD: { x: baseX - 7.5, y: 19.5 + shiftY * 0.25 },
  };
  const fallback = Object.values(trBySlot);
  return slots.map((slot, idx) => {
    const pt = trBySlot[slot] ?? fallback[idx % fallback.length]!;
    return toWorldPoint(pt.x, pt.y, sideAttacksRight);
  });
}

/**
 * Compute world-space target anchors for each active skater on a team.
 */
export function getSkaterAnchors(input: AnchorInput): Point2D[] {
  const sideAttacksRight = attacksRight(input.side, input.homeAttacksRight);
  const relPuck = toRelativePoint(input.puck, sideAttacksRight);
  const relDot = toRelativePoint(input.faceoffDot, sideAttacksRight);

  if (input.phase === "FACEOFF") {
    return getFaceoffAnchors(input.skaterSlots, relDot, sideAttacksRight);
  }

  if (input.manpower === "PP") {
    return getPowerPlay131Anchors(input.skaterSlots, relPuck, sideAttacksRight);
  }

  if (input.manpower === "PK") {
    return getBoxplayAnchors(input.skaterSlots, relPuck, sideAttacksRight);
  }

  return getEvenStrengthAnchors(input.skaterSlots, input.phase, relPuck, sideAttacksRight);
}

/** Determine whether a point lies inside the attacking offensive zone for a given side. */
export function isInOffensiveZone(
  side: MatchSide,
  x: number,
  homeAttacksRight: boolean,
): boolean {
  const sideAttacksRight = attacksRight(side, homeAttacksRight);
  return sideAttacksRight ? x >= 39 : x <= 21;
}

/** Return the target goal X coordinate (56 or 4) that a team attacks. */
export function getTargetGoalX(side: MatchSide, homeAttacksRight: boolean): number {
  return attacksRight(side, homeAttacksRight) ? AWAY_GOAL_LINE_X : HOME_GOAL_LINE_X;
}

/** Return the own goal X coordinate (4 or 56) that a team defends. */
export function getDefendingGoalX(side: MatchSide, homeAttacksRight: boolean): number {
  return attacksRight(side, homeAttacksRight) ? HOME_GOAL_LINE_X : AWAY_GOAL_LINE_X;
}

export { CENTER_LINE_X };
