import type { Player, Position, Team } from "../types.js";

/** A team's playing groups and rotation state during a 2D match. */
export interface SimUnit {
  goalie: Player;
  forwardLines: Player[][];
  defensePairs: Player[][];
  forwardLineIdx: number;
  defensePairIdx: number;
  shiftTicks: number;
}

function playerOverall(p: Player): number {
  const a = p.trueAttributes;
  if (p.position === "G") {
    return ((a.reflexes ?? 10) * 1.4 + (a.reboundControl ?? 10) + a.positioning * 1.2) / 3.6;
  }
  return (
    (a.skating + a.shooting + a.passing + a.puckControl + a.checking + a.positioning + a.hockeySense) /
    7
  );
}

export function buildTeamUnit(team: Team, players: Player[]): SimUnit {
  const goalies = players.filter((p) => p.position === "G");
  const defense = players.filter((p) => p.position === "LD" || p.position === "RD");
  const forwards = players.filter(
    (p) => p.position === "C" || p.position === "LW" || p.position === "RW",
  );

  if (goalies.length === 0 || defense.length < 2 || forwards.length < 3) {
    throw new Error(`Team "${team.id}" requires at least 1 G, 2 D, and 3 F for 2D match simulation`);
  }

  const sortedG = [...goalies].sort((a, b) => playerOverall(b) - playerOverall(a));
  const sortedD = [...defense].sort((a, b) => playerOverall(b) - playerOverall(a));
  const sortedF = [...forwards].sort((a, b) => playerOverall(b) - playerOverall(a));

  const forwardLines: Player[][] = [];
  for (let i = 0; i < 4; i++) {
    forwardLines.push([
      sortedF[(i * 3) % sortedF.length]!,
      sortedF[(i * 3 + 1) % sortedF.length]!,
      sortedF[(i * 3 + 2) % sortedF.length]!,
    ]);
  }

  const defensePairs: Player[][] = [];
  for (let i = 0; i < 3; i++) {
    defensePairs.push([
      sortedD[(i * 2) % sortedD.length]!,
      sortedD[(i * 2 + 1) % sortedD.length]!,
    ]);
  }

  return {
    goalie: sortedG[0]!,
    forwardLines,
    defensePairs,
    forwardLineIdx: 0,
    defensePairIdx: 0,
    shiftTicks: 0,
  };
}

function getLineSlots(skaterCount: number): Position[] {
  if (skaterCount >= 5) return ["C", "LW", "RW", "LD", "RD"];
  if (skaterCount === 4) return ["LD", "RD", "C", "LW"];
  return ["C", "LD", "RD"];
}

function getPowerPlaySlots(): Position[] {
  // Ordered cleanly for 1-3-1 Umbrella: QB, Left Flank, Right Flank, Bumper, Net-Front.
  return ["LD", "LW", "RW", "C", "RD"];
}

export function selectActiveSkaters(
  unit: SimUnit,
  skaterCount: number,
  isPp: boolean,
): Array<{ player: Player; slot: Position }> {
  const fLine = unit.forwardLines[unit.forwardLineIdx]!;
  const dPair = unit.defensePairs[unit.defensePairIdx]!;
  const slots = isPp && skaterCount === 5 ? getPowerPlaySlots() : getLineSlots(skaterCount);

  if (skaterCount >= 5) {
    if (isPp) {
      return [
        { player: dPair[0]!, slot: slots[0]! },
        { player: fLine[1]!, slot: slots[1]! },
        { player: fLine[2]!, slot: slots[2]! },
        { player: fLine[0]!, slot: slots[3]! },
        { player: dPair[1]!, slot: slots[4]! },
      ];
    }
    return [
      { player: fLine[0]!, slot: slots[0]! },
      { player: fLine[1]!, slot: slots[1]! },
      { player: fLine[2]!, slot: slots[2]! },
      { player: dPair[0]!, slot: slots[3]! },
      { player: dPair[1]!, slot: slots[4]! },
    ];
  }

  if (skaterCount === 4) {
    return [
      { player: dPair[0]!, slot: slots[0]! },
      { player: dPair[1]!, slot: slots[1]! },
      { player: fLine[0]!, slot: slots[2]! },
      { player: fLine[1]!, slot: slots[3]! },
    ];
  }

  return [
    { player: fLine[0]!, slot: slots[0]! },
    { player: dPair[0]!, slot: slots[1]! },
    { player: dPair[1]!, slot: slots[2]! },
  ];
}
