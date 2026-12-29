import { pickOne, type Rng } from "../rng.js";
import type {
  HighlightClip,
  MatchDecision,
  MatchEvent,
  MatchReplayResult,
  MatchSide,
  MatchTeamStats,
  Player,
  Position,
  StrengthState,
  Team,
  TickFrame,
  TickPlayerState,
} from "../types.js";
import {
  getDefendingGoalX,
  getGoalieAnchor,
  getSkaterAnchors,
  getTargetGoalX,
  isInOffensiveZone,
  type TeamManpowerRole,
} from "./formations.js";
import {
  AWAY_GOAL_LINE_X,
  CENTER_LINE_X,
  FACEOFF_DOTS,
  GOAL_CENTER_Y,
  HOME_GOAL_LINE_X,
  bounceInRink,
  clampToRink,
  distance,
  type Point2D,
} from "./rink.js";

export const TICK_RATE_HZ = 5;
const DT = 1 / TICK_RATE_HZ; // 0.2 s
const DEFAULT_PERIODS = 3;
const DEFAULT_PERIOD_SECONDS = 20 * 60;
const OT_SECONDS = 5 * 60;
const MINOR_PENALTY_SECONDS = 2 * 60;
const PRE_HIGHLIGHT_TICKS = 6 * TICK_RATE_HZ; // 30 ticks (6 s)
const POST_HIGHLIGHT_TICKS = 2 * TICK_RATE_HZ; // 10 ticks (2 s)

export interface SimulateMatch2DInput {
  homeTeam: Team;
  awayTeam: Team;
  homePlayers: Player[];
  awayPlayers: Player[];
  rng: Rng;
  /** Optional override for period count (default 3). */
  periods?: number;
  /** Optional override for period duration in seconds (default 1200). */
  periodSeconds?: number;
  /** Whether home attacks toward x = 56 (default true). */
  homeAttacksRight?: boolean;
}

interface ActivePenalty {
  remainingSeconds: number;
}

interface SimUnit {
  goalie: Player;
  forwardLines: Player[][];
  defensePairs: Player[][];
  forwardLineIdx: number;
  defensePairIdx: number;
  shiftTicks: number;
}

interface ActiveEntity {
  player: Player;
  side: MatchSide;
  slot: Position;
  x: number;
  y: number;
  vx: number;
  vy: number;
  stamina: number;
}

interface PuckState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  carrierId: string | null;
  lastTouchSide: MatchSide;
  isShot: boolean;
  shotByPp: boolean;
  shooterId: string | null;
  pickupLockTicks: number;
}

function emptyStats(): MatchTeamStats {
  return {
    goals: 0,
    shots: 0,
    saves: 0,
    penalties: 0,
    ppOpportunities: 0,
    ppGoals: 0,
    fiveOnFiveSeconds: 0,
    fiveOnFiveShots: 0,
    ppSeconds: 0,
    ppShots: 0,
  };
}

function otherSide(side: MatchSide): MatchSide {
  return side === "home" ? "away" : "home";
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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

function buildTeamUnit(team: Team, players: Player[]): SimUnit {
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

function selectActiveSkaters(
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

function toStrengthState(homeSkaters: number, awaySkaters: number): StrengthState {
  const key = `${homeSkaters}v${awaySkaters}`;
  switch (key) {
    case "5v5":
    case "5v4":
    case "4v5":
    case "5v3":
    case "3v5":
    case "4v4":
    case "3v3":
      return key;
    default:
      return homeSkaters > awaySkaters ? "5v4" : homeSkaters < awaySkaters ? "4v5" : "4v4";
  }
}

function advancePenalties(penalties: ActivePenalty[], seconds: number): void {
  let activeSlots = 2;
  for (const pen of penalties) {
    if (activeSlots <= 0) break;
    pen.remainingSeconds -= seconds;
    activeSlots--;
  }
  while (penalties.length > 0 && penalties[0]!.remainingSeconds <= 0) {
    penalties.shift();
  }
}

function mergeHighlights(
  events: readonly MatchEvent[],
  totalFrames: number,
): HighlightClip[] {
  if (totalFrames === 0) return [];
  const lastFrameIdx = totalFrames - 1;

  const rawClips: HighlightClip[] = [];
  for (const ev of events) {
    if (ev.importance < 3) continue;
    rawClips.push({
      startTick: Math.max(0, ev.tick - PRE_HIGHLIGHT_TICKS),
      endTick: Math.min(lastFrameIdx, ev.tick + POST_HIGHLIGHT_TICKS),
      importance: ev.importance,
      label: ev.description,
      eventType: ev.type,
    });
  }

  if (rawClips.length === 0) return [];

  rawClips.sort((a, b) => a.startTick - b.startTick || a.endTick - b.endTick);

  const merged: HighlightClip[] = [{ ...rawClips[0]! }];
  for (let i = 1; i < rawClips.length; i++) {
    const next = rawClips[i]!;
    const current = merged[merged.length - 1]!;

    if (next.startTick <= current.endTick) {
      current.endTick = Math.max(current.endTick, next.endTick);
      const nextWinsPriority =
        next.importance > current.importance ||
        (next.importance === current.importance &&
          next.eventType === "GOAL" &&
          current.eventType !== "GOAL");
      if (nextWinsPriority) {
        current.importance = next.importance;
        current.label = next.label;
        current.eventType = next.eventType;
      }
    } else {
      merged.push({ ...next });
    }
  }

  return merged;
}

function runShootout(
  rng: Rng,
  homeUnit: SimUnit,
  awayUnit: SimUnit,
): MatchSide {
  const homeAvg =
    homeUnit.forwardLines[0]!.reduce((s, p) => s + p.trueAttributes.shooting, 0) / 3;
  const awayAvg =
    awayUnit.forwardLines[0]!.reduce((s, p) => s + p.trueAttributes.shooting, 0) / 3;
  const homeGoalie = (homeUnit.goalie.trueAttributes.reflexes ?? 10) * 0.6 + homeUnit.goalie.trueAttributes.positioning * 0.4;
  const awayGoalie = (awayUnit.goalie.trueAttributes.reflexes ?? 10) * 0.6 + awayUnit.goalie.trueAttributes.positioning * 0.4;

  const homeChance = clamp(0.32 + (homeAvg - awayGoalie) * 0.015, 0.18, 0.48);
  const awayChance = clamp(0.32 + (awayAvg - homeGoalie) * 0.015, 0.18, 0.48);

  let h = 0;
  let a = 0;
  for (let r = 1; r <= 3; r++) {
    if (rng() < homeChance) h++;
    if (rng() < awayChance) a++;
    const rem = 3 - r;
    if (h - a > rem) return "home";
    if (a - h > rem) return "away";
  }
  while (h === a) {
    if (rng() < homeChance) h++;
    if (rng() < awayChance) a++;
  }
  return h > a ? "home" : "away";
}

/**
 * Simulate a full match at 5 Hz (dt = 0.2 s) producing contiguous TickFrame[] (frames[i].tick === i),
 * structured MatchEvent[] and chronologically merged HighlightClip[].
 */
export function simulateMatch2D(input: SimulateMatch2DInput): MatchReplayResult {
  const {
    homeTeam,
    awayTeam,
    homePlayers,
    awayPlayers,
    rng,
    periods = DEFAULT_PERIODS,
    periodSeconds = DEFAULT_PERIOD_SECONDS,
    homeAttacksRight = true,
  } = input;

  const units: Record<MatchSide, SimUnit> = {
    home: buildTeamUnit(homeTeam, homePlayers),
    away: buildTeamUnit(awayTeam, awayPlayers),
  };

  const stats: Record<MatchSide, MatchTeamStats> = {
    home: emptyStats(),
    away: emptyStats(),
  };

  const penalties: Record<MatchSide, ActivePenalty[]> = {
    home: [],
    away: [],
  };

  const staminaByPlayerId = new Map<string, number>();
  for (const p of [...homePlayers, ...awayPlayers]) {
    staminaByPlayerId.set(p.id, 100);
  }

  const frames: TickFrame[] = [];
  const events: MatchEvent[] = [];

  let activeEntities: Record<MatchSide, ActiveEntity[]> = { home: [], away: [] };
  let activeGoalies: Record<MatchSide, ActiveEntity> = {
    home: {
      player: units.home.goalie,
      side: "home",
      slot: "G",
      x: HOME_GOAL_LINE_X + 1.3,
      y: GOAL_CENTER_Y,
      vx: 0,
      vy: 0,
      stamina: 100,
    },
    away: {
      player: units.away.goalie,
      side: "away",
      slot: "G",
      x: AWAY_GOAL_LINE_X - 1.3,
      y: GOAL_CENTER_Y,
      vx: 0,
      vy: 0,
      stamina: 100,
    },
  };

  const puck: PuckState = {
    x: CENTER_LINE_X,
    y: GOAL_CENTER_Y,
    vx: 0,
    vy: 0,
    carrierId: null,
    lastTouchSide: "home",
    isShot: false,
    shotByPp: false,
    shooterId: null,
    pickupLockTicks: 0,
  };

  let faceoffDot: Point2D = { ...FACEOFF_DOTS.center };
  let faceoffFreezeTicks = 0;
  let decisionCooldownTicks = 0;
  let secondAccumulatorTicks = 0;

  const rebuildActiveLineups = (baseSkaters: number, rotateUnits: boolean) => {
    for (const side of ["home", "away"] as const) {
      const opp = otherSide(side);
      const unit = units[side];
      if (rotateUnits) {
        unit.forwardLineIdx = (unit.forwardLineIdx + 1) % unit.forwardLines.length;
        unit.defensePairIdx = (unit.defensePairIdx + 1) % unit.defensePairs.length;
        unit.shiftTicks = 0;
      }

      const selfCount = Math.max(3, baseSkaters - Math.min(2, penalties[side].length));
      const oppCount = Math.max(3, baseSkaters - Math.min(2, penalties[opp].length));
      const isPp = selfCount > oppCount;

      const selected = selectActiveSkaters(unit, selfCount, isPp);
      const manpower: TeamManpowerRole =
        selfCount > oppCount ? "PP" : selfCount < oppCount ? "PK" : "EVEN";

      const anchors = getSkaterAnchors({
        side,
        homeAttacksRight,
        phase: "FACEOFF",
        manpower,
        puck,
        faceoffDot,
        skaterSlots: selected.map((s) => s.slot),
      });

      const prevById = new Map(activeEntities[side].map((e) => [e.player.id, e]));
      activeEntities[side] = selected.map((item, idx) => {
        const prev = prevById.get(item.player.id);
        const anchor = anchors[idx]!;
        return {
          player: item.player,
          side,
          slot: item.slot,
          x: prev ? prev.x : anchor.x,
          y: prev ? prev.y : anchor.y,
          vx: prev ? prev.vx : 0,
          vy: prev ? prev.vy : 0,
          stamina: staminaByPlayerId.get(item.player.id) ?? 100,
        };
      });
    }
  };

  const resetToFaceoff = (dot: Point2D, baseSkaters: number, rotateUnits: boolean) => {
    faceoffDot = { ...dot };
    puck.x = dot.x;
    puck.y = dot.y;
    puck.vx = 0;
    puck.vy = 0;
    puck.carrierId = null;
    puck.isShot = false;
    puck.shotByPp = false;
    puck.shooterId = null;
    puck.pickupLockTicks = 0;
    faceoffFreezeTicks = 3; // brief faceoff setup before drop

    rebuildActiveLineups(baseSkaters, rotateUnits);

    for (const side of ["home", "away"] as const) {
      const opp = otherSide(side);
      const selfCount = Math.max(3, baseSkaters - Math.min(2, penalties[side].length));
      const oppCount = Math.max(3, baseSkaters - Math.min(2, penalties[opp].length));
      const manpower: TeamManpowerRole =
        selfCount > oppCount ? "PP" : selfCount < oppCount ? "PK" : "EVEN";

      const anchors = getSkaterAnchors({
        side,
        homeAttacksRight,
        phase: "FACEOFF",
        manpower,
        puck,
        faceoffDot,
        skaterSlots: activeEntities[side].map((e) => e.slot),
      });

      activeEntities[side].forEach((entity, idx) => {
        const anchor = anchors[idx]!;
        entity.x = anchor.x;
        entity.y = anchor.y;
        entity.vx = 0;
        entity.vy = 0;
      });

      const goalieAnchor = getGoalieAnchor(side, puck, homeAttacksRight);
      activeGoalies[side].x = goalieAnchor.x;
      activeGoalies[side].y = goalieAnchor.y;
      activeGoalies[side].vx = 0;
      activeGoalies[side].vy = 0;
    }
  };

  const pushEvent = (
    period: number,
    clockSeconds: number,
    type: MatchEvent["type"],
    side: MatchSide,
    playerId: string,
    importance: MatchEvent["importance"],
    description: string,
    secondaryPlayerId?: string,
  ) => {
    events.push({
      tick: frames.length,
      period,
      clockSeconds: Number(clockSeconds.toFixed(1)),
      type,
      team: side,
      playerId,
      secondaryPlayerId,
      x: Number(puck.x.toFixed(2)),
      y: Number(puck.y.toFixed(2)),
      importance,
      description,
    });
  };

  const pushFrame = (period: number, clockSeconds: number, strength: StrengthState) => {
    const players: TickPlayerState[] = [];
    for (const side of ["home", "away"] as const) {
      const g = activeGoalies[side];
      players.push({
        id: g.player.id,
        team: side,
        slot: "G",
        x: Number(g.x.toFixed(2)),
        y: Number(g.y.toFixed(2)),
        vx: Number(g.vx.toFixed(2)),
        vy: Number(g.vy.toFixed(2)),
        hasPuck: false,
        stamina: Number(g.stamina.toFixed(1)),
      });
      for (const e of activeEntities[side]) {
        players.push({
          id: e.player.id,
          team: side,
          slot: e.slot,
          x: Number(e.x.toFixed(2)),
          y: Number(e.y.toFixed(2)),
          vx: Number(e.vx.toFixed(2)),
          vy: Number(e.vy.toFixed(2)),
          hasPuck: puck.carrierId === e.player.id,
          stamina: Number(e.stamina.toFixed(1)),
        });
      }
    }

    frames.push({
      tick: frames.length,
      period,
      clockSeconds: Number(Math.max(0, clockSeconds).toFixed(1)),
      homeScore: stats.home.goals,
      awayScore: stats.away.goals,
      strength,
      homeAttacksRight,
      puck: {
        x: Number(puck.x.toFixed(2)),
        y: Number(puck.y.toFixed(2)),
      },
      players,
    });
  };

  const findNearestDot = (x: number, y: number): Point2D => {
    const dots = Object.values(FACEOFF_DOTS);
    let best: Point2D = FACEOFF_DOTS.center;
    let bestDist = Infinity;
    for (const d of dots) {
      const dist = distance(x, y, d.x, d.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return best;
  };

  const findCarrierEntity = (): ActiveEntity | null => {
    if (!puck.carrierId) return null;
    for (const side of ["home", "away"] as const) {
      for (const e of activeEntities[side]) {
        if (e.player.id === puck.carrierId) return e;
      }
    }
    return null;
  };

  const stepTick = (period: number, clockSeconds: number, baseSkaters: number): boolean => {
    const homeSkaters = Math.max(3, baseSkaters - Math.min(2, penalties.home.length));
    const awaySkaters = Math.max(3, baseSkaters - Math.min(2, penalties.away.length));
    const strength = toStrengthState(homeSkaters, awaySkaters);

    // Track 1-second intervals for penalty clocks, stamina, and 5v5/PP time stats.
    secondAccumulatorTicks++;
    let penaltyTriggered = false;
    if (secondAccumulatorTicks >= TICK_RATE_HZ) {
      secondAccumulatorTicks = 0;

      if (homeSkaters === 5 && awaySkaters === 5) {
        stats.home.fiveOnFiveSeconds += 1;
        stats.away.fiveOnFiveSeconds += 1;
      } else if (homeSkaters > awaySkaters) {
        stats.home.ppSeconds += 1;
      } else if (awaySkaters > homeSkaters) {
        stats.away.ppSeconds += 1;
      }

      advancePenalties(penalties.home, 1);
      advancePenalties(penalties.away, 1);

      // Update skater stamina & check line changes.
      for (const side of ["home", "away"] as const) {
        units[side].shiftTicks += TICK_RATE_HZ;
        for (const e of activeEntities[side]) {
          e.stamina = Math.max(15, e.stamina - 0.35);
          staminaByPlayerId.set(e.player.id, e.stamina);
        }
      }

      // ~0.00215/sec per team ≈ ~3.8-4.2 penalties/team over 60 min -> ~3.5 PP opps/team.
      for (const side of ["home", "away"] as const) {
        if (penalties[side].length >= 2) continue;
        if (rng() < 0.0021) {
          const opp = otherSide(side);
          const prevSelf = Math.max(3, baseSkaters - Math.min(2, penalties[side].length));
          const prevOpp = Math.max(3, baseSkaters - Math.min(2, penalties[opp].length));
          const offender = pickOne(rng, activeEntities[side]).player;
          penalties[side].push({ remainingSeconds: MINOR_PENALTY_SECONDS });
          stats[side].penalties += 1;

          const nextSelf = Math.max(3, baseSkaters - Math.min(2, penalties[side].length));
          if (prevOpp === prevSelf && prevOpp > nextSelf) {
            stats[opp].ppOpportunities += 1;
          }

          pushEvent(
            period,
            clockSeconds,
            "PENALTY",
            side,
            offender.id,
            4,
            `Utvisning 2 min: ${offender.name}`,
          );
          penaltyTriggered = true;
          break;
        }
      }
    }

    if (penaltyTriggered) {
      const nextHome = Math.max(3, baseSkaters - Math.min(2, penalties.home.length));
      const nextAway = Math.max(3, baseSkaters - Math.min(2, penalties.away.length));
      resetToFaceoff(findNearestDot(puck.x, puck.y), baseSkaters, false);
      pushFrame(period, clockSeconds, toStrengthState(nextHome, nextAway));
      return false;
    }

    // Re-sync active skater count if a penalty just expired.
    if (
      activeEntities.home.length !== homeSkaters ||
      activeEntities.away.length !== awaySkaters
    ) {
      rebuildActiveLineups(baseSkaters, false);
    }

    // Handle faceoff drop.
    if (faceoffFreezeTicks > 0) {
      faceoffFreezeTicks--;
      if (faceoffFreezeTicks === 0) {
        const winnerSide: MatchSide = rng() < 0.5 ? "home" : "away";
        const winnerSkater = activeEntities[winnerSide][0]!;
        puck.carrierId = winnerSkater.player.id;
        puck.lastTouchSide = winnerSide;
        decisionCooldownTicks = 3;
      }
      pushFrame(period, clockSeconds, strength);
      return false;
    }

    // Flying line change when shift >= 45s and puck is in neutral zone or attacking zone.
    for (const side of ["home", "away"] as const) {
      const unit = units[side];
      if (unit.shiftTicks >= 45 * TICK_RATE_HZ && puck.carrierId !== null) {
        const carrier = findCarrierEntity();
        if (carrier && carrier.side === side && isInOffensiveZone(side, puck.x, homeAttacksRight) === false) {
          rebuildActiveLineups(baseSkaters, true);
          pushEvent(
            period,
            clockSeconds,
            "LINE_CHANGE",
            side,
            activeEntities[side][0]!.player.id,
            1,
            `Flygande kedjebyte (${side === "home" ? homeTeam.shortName : awayTeam.shortName})`,
          );
        }
      }
    }

    if (puck.pickupLockTicks > 0) {
      puck.pickupLockTicks--;
    }

    const carrier = findCarrierEntity();
    const possessionSide: MatchSide | null = carrier ? carrier.side : null;

    // Move goalies smoothly toward crease angle anchor.
    for (const side of ["home", "away"] as const) {
      const g = activeGoalies[side];
      const anchor = getGoalieAnchor(side, puck, homeAttacksRight);
      const dx = anchor.x - g.x;
      const dy = anchor.y - g.y;
      const dist = Math.hypot(dx, dy);
      const maxSpeed = 3.5;
      if (dist > 0.05) {
        const speed = Math.min(maxSpeed, dist / DT);
        g.vx = (dx / dist) * speed;
        g.vy = (dy / dist) * speed;
      } else {
        g.vx = 0;
        g.vy = 0;
      }
      const nextPos = clampToRink(g.x + g.vx * DT, g.y + g.vy * DT, 0.4);
      g.x = nextPos.x;
      g.y = nextPos.y;
    }

    // Move all active skaters toward tactical anchors (or puck pursuit if loose).
    let nearestSkaterToPuck: ActiveEntity | null = null;
    if (!carrier && !puck.isShot) {
      let bestDist = Infinity;
      for (const side of ["home", "away"] as const) {
        for (const e of activeEntities[side]) {
          const d = distance(e.x, e.y, puck.x, puck.y);
          if (d < bestDist) {
            bestDist = d;
            nearestSkaterToPuck = e;
          }
        }
      }
    }

    for (const side of ["home", "away"] as const) {
      const opp = otherSide(side);
      const selfCount = activeEntities[side].length;
      const oppCount = activeEntities[opp].length;
      const manpower: TeamManpowerRole =
        selfCount > oppCount ? "PP" : selfCount < oppCount ? "PK" : "EVEN";

      const phase =
        possessionSide === side
          ? isInOffensiveZone(side, puck.x, homeAttacksRight)
            ? "OFFENSE"
            : "TRANSITION"
          : possessionSide === opp
            ? isInOffensiveZone(opp, puck.x, homeAttacksRight)
              ? "DEFENSE"
              : "TRANSITION"
            : "TRANSITION";

      const anchors = getSkaterAnchors({
        side,
        homeAttacksRight,
        phase,
        manpower,
        puck,
        faceoffDot,
        skaterSlots: activeEntities[side].map((e) => e.slot),
      });

      activeEntities[side].forEach((e, idx) => {
        let target = anchors[idx]!;

        // Carrier drives toward offensive zone / high slot (holding 1-3-1 structure on PP).
        if (carrier && carrier.player.id === e.player.id) {
          const goalX = getTargetGoalX(side, homeAttacksRight);
          const dir = goalX > CENTER_LINE_X ? 1 : -1;
          if (!isInOffensiveZone(side, e.x, homeAttacksRight)) {
            target = clampToRink(e.x + dir * 8, e.y + (GOAL_CENTER_Y - e.y) * 0.25, 1.0);
          } else if (manpower === "PP") {
            target = clampToRink(target.x + dir * 1.0, target.y + (GOAL_CENTER_Y - target.y) * 0.15, 1.0);
          } else {
            target = clampToRink(goalX - dir * 8.5, GOAL_CENTER_Y + (e.y - GOAL_CENTER_Y) * 0.45, 1.0);
          }
        } else if (nearestSkaterToPuck && nearestSkaterToPuck.player.id === e.player.id) {
          target = puck;
        } else if (carrier && carrier.side !== side && idx === 0 && manpower === "EVEN") {
          // Closest F1 pressures puck carrier in even strength.
          target = carrier;
        }

        const dx = target.x - e.x;
        const dy = target.y - e.y;
        const dist = Math.hypot(dx, dy);
        const staminaFactor = e.stamina < 40 ? 0.72 : 0.85 + (e.stamina / 100) * 0.15;
        const maxSpeed = (6.2 + (e.player.trueAttributes.skating / 20) * 3.2) * staminaFactor;

        if (dist > 0.15) {
          const desiredSpeed = Math.min(maxSpeed, dist / DT);
          const desiredVx = (dx / dist) * desiredSpeed;
          const desiredVy = (dy / dist) * desiredSpeed;
          // Smooth inertia steering
          e.vx = e.vx * 0.45 + desiredVx * 0.55;
          e.vy = e.vy * 0.45 + desiredVy * 0.55;
        } else {
          e.vx *= 0.5;
          e.vy *= 0.5;
        }

        const nextPos = clampToRink(e.x + e.vx * DT, e.y + e.vy * DT, 0.55);
        e.x = nextPos.x;
        e.y = nextPos.y;
      });
    }

    // Carrier decision logic: SHOOT / PASS / SKATE / DUMP.
    if (carrier) {
      const side = carrier.side;
      const opp = otherSide(side);
      const speedNorm = Math.hypot(carrier.vx, carrier.vy);
      const dirX = speedNorm > 0.2 ? carrier.vx / speedNorm : getTargetGoalX(side, homeAttacksRight) > 30 ? 1 : -1;
      const dirY = speedNorm > 0.2 ? carrier.vy / speedNorm : 0;
      const carryPos = clampToRink(carrier.x + dirX * 0.7, carrier.y + dirY * 0.7, 0.2);
      puck.x = carryPos.x;
      puck.y = carryPos.y;
      puck.vx = carrier.vx;
      puck.vy = carrier.vy;

      // Check defensive stick-check / turnover if defender closes in.
      let turnover = false;
      for (const def of activeEntities[opp]) {
        if (distance(def.x, def.y, carrier.x, carrier.y) < 1.35) {
          const stealProb = clamp(
            0.14 + (def.player.trueAttributes.checking - carrier.player.trueAttributes.puckControl) * 0.015,
            0.05,
            0.3,
          );
          if (rng() < stealProb) {
            puck.carrierId = def.player.id;
            puck.lastTouchSide = opp;
            decisionCooldownTicks = 4;
            turnover = true;
            break;
          }
        }
      }

      if (!turnover) {
        if (decisionCooldownTicks > 0) {
          decisionCooldownTicks--;
        } else {
          const goalX = getTargetGoalX(side, homeAttacksRight);
          const distToGoal = distance(carrier.x, carrier.y, goalX, GOAL_CENTER_Y);
          const inOz = isInOffensiveZone(side, carrier.x, homeAttacksRight);
          const isPp = activeEntities[side].length > activeEntities[opp].length;

          const shootRange = isPp ? 20.5 : 17.5;
          const shootProb = inOz
            ? clamp(
                (isPp ? 0.105 : 0.045) +
                  (shootRange - distToGoal) * (isPp ? 0.008 : 0.0045) +
                  (carrier.player.trueAttributes.shooting - 10) * 0.004,
                0.025,
                0.28,
              )
            : 0;

          if (inOz && distToGoal <= shootRange && rng() < shootProb) {
            // SHOOT
            const aimY = GOAL_CENTER_Y + (rng() - 0.5) * 1.6;
            const dx = goalX - puck.x;
            const dy = aimY - puck.y;
            const d = Math.max(0.5, Math.hypot(dx, dy));
            const shotSpeed = 28 + (carrier.player.trueAttributes.shooting / 20) * 8;

            puck.carrierId = null;
            puck.isShot = true;
            puck.shotByPp = isPp;
            puck.shooterId = carrier.player.id;
            puck.lastTouchSide = side;
            puck.vx = (dx / d) * shotSpeed;
            puck.vy = (dy / d) * shotSpeed;
            puck.pickupLockTicks = 4;
            decisionCooldownTicks = 12;

            stats[side].shots += 1;
            if (homeSkaters === 5 && awaySkaters === 5) {
              stats[side].fiveOnFiveShots += 1;
            } else if (isPp) {
              stats[side].ppShots += 1;
            }

            pushEvent(
              period,
              clockSeconds,
              "SHOT",
              side,
              carrier.player.id,
              isPp || distToGoal < 11 ? 3 : 2,
              `Skott på mål av ${carrier.player.name}`,
            );
          } else {
            // Evaluate PASS to best teammate ahead or in open lane
            const teammates = activeEntities[side].filter((t) => t.player.id !== carrier.player.id);
            const passProb = clamp(
              0.38 + (carrier.player.trueAttributes.passing - 10) * 0.015,
              0.2,
              0.65,
            );

            if (teammates.length > 0 && rng() < passProb) {
              // PASS toward an open teammate closer to target goal (or random PP flank/point)
              const sortedTargets = [...teammates].sort(
                (a, b) => distance(a.x, a.y, goalX, GOAL_CENTER_Y) - distance(b.x, b.y, goalX, GOAL_CENTER_Y),
              );
              const target = rng() < 0.7 ? sortedTargets[0]! : pickOne(rng, teammates);
              const dx = target.x - puck.x;
              const dy = target.y - puck.y;
              const d = Math.max(0.5, Math.hypot(dx, dy));
              const passSpeed = 16 + (carrier.player.trueAttributes.passing / 20) * 5;

              puck.carrierId = null;
              puck.isShot = false;
              puck.lastTouchSide = side;
              puck.vx = (dx / d) * passSpeed;
              puck.vy = (dy / d) * passSpeed;
              puck.pickupLockTicks = 4;
              decisionCooldownTicks = 10;
            } else if (!inOz && rng() < 0.25) {
              // DUMP deep into offensive corner
              const dumpCornerY = rng() < 0.5 ? 4 : 26;
              const dumpX = goalX > CENTER_LINE_X ? 54 : 6;
              const dx = dumpX - puck.x;
              const dy = dumpCornerY - puck.y;
              const d = Math.max(0.5, Math.hypot(dx, dy));

              puck.carrierId = null;
              puck.isShot = false;
              puck.lastTouchSide = side;
              puck.vx = (dx / d) * 20;
              puck.vy = (dy / d) * 20;
              puck.pickupLockTicks = 4;
              decisionCooldownTicks = 10;
            } else {
              // SKATE: keep possession
              decisionCooldownTicks = 10;
            }
          }
        }
      }
    } else {
      // Puck is in flight or loose: advance physics & bounce off rounded boards.
      const moved = bounceInRink(puck.x, puck.y, puck.vx, puck.vy, DT, 0.72, 0.15);
      puck.x = moved.x;
      puck.y = moved.y;
      // Ice friction slows loose/passed pucks gradually.
      puck.vx = moved.vx * (puck.isShot ? 0.98 : 0.92);
      puck.vy = moved.vy * (puck.isShot ? 0.98 : 0.92);

      if (puck.isShot) {
        const attSide = puck.lastTouchSide;
        const defSide = otherSide(attSide);
        const defGoalX = getDefendingGoalX(defSide, homeAttacksRight);
        const defGoalie = activeGoalies[defSide];

        const reachedNet =
          (defGoalX > CENTER_LINE_X && puck.x >= defGoalX - 1.2) ||
          (defGoalX < CENTER_LINE_X && puck.x <= defGoalX + 1.2) ||
          distance(puck.x, puck.y, defGoalie.x, defGoalie.y) <= 1.65;

        if (reachedNet) {
          const shooter =
            activeEntities[attSide].find((e) => e.player.id === puck.shooterId)?.player ??
            activeEntities[attSide][0]!.player;
          const goalieRating =
            ((defGoalie.player.trueAttributes.reflexes ?? 10) * 1.2 +
              (defGoalie.player.trueAttributes.reboundControl ?? 10) +
              defGoalie.player.trueAttributes.positioning) /
            3.2;

          const baseGoalProb = puck.shotByPp ? 0.115 : 0.088;
          const goalProb = clamp(
            baseGoalProb +
              (shooter.trueAttributes.shooting - 10) * 0.0035 -
              (goalieRating - 10) * 0.005,
            0.03,
            0.28,
          );

          puck.isShot = false;

          if (rng() < goalProb) {
            stats[attSide].goals += 1;
            if (puck.shotByPp) {
              stats[attSide].ppGoals += 1;
              if (penalties[defSide].length > 0) {
                penalties[defSide].shift();
              }
            }

            pushEvent(
              period,
              clockSeconds,
              "GOAL",
              attSide,
              shooter.id,
              5,
              `Mål! ${shooter.name} gör mål${puck.shotByPp ? " i powerplay" : ""}!`,
              defGoalie.player.id,
            );

            pushFrame(period, clockSeconds, strength);
            if (period > periods) {
              return true; // Sudden death OT ends immediately.
            }
            resetToFaceoff(FACEOFF_DOTS.center, baseSkaters, true);
            return false;
          } else {
            stats[defSide].saves += 1;
            const highDanger = puck.shotByPp || rng() < 0.28;
            pushEvent(
              period,
              clockSeconds,
              "SAVE",
              attSide,
              shooter.id,
              highDanger ? 3 : 2,
              `Räddning av ${defGoalie.player.name} på skott från ${shooter.name}`,
              defGoalie.player.id,
            );

            // Rebound vs goalie freeze
            const reboundChance = clamp(
              0.24 - ((defGoalie.player.trueAttributes.reboundControl ?? 10) - 10) * 0.012,
              0.12,
              0.38,
            );
            if (rng() < reboundChance) {
              const outDir = defGoalX > CENTER_LINE_X ? -1 : 1;
              puck.vx = outDir * (5 + rng() * 5);
              puck.vy = (rng() - 0.5) * 8;
              puck.pickupLockTicks = 4;
            } else {
              const dot =
                defGoalX < CENTER_LINE_X
                  ? puck.y < GOAL_CENTER_Y
                    ? FACEOFF_DOTS.homeLeft
                    : FACEOFF_DOTS.homeRight
                  : puck.y < GOAL_CENTER_Y
                    ? FACEOFF_DOTS.awayLeft
                    : FACEOFF_DOTS.awayRight;
              pushFrame(period, clockSeconds, strength);
              resetToFaceoff(dot, baseSkaters, true);
              return false;
            }
          }
        }
      } else if (puck.pickupLockTicks === 0) {
        // Loose puck / pass pickup check.
        let bestClaim: ActiveEntity | null = null;
        let bestDist = 1.45;
        for (const side of ["home", "away"] as const) {
          for (const e of activeEntities[side]) {
            const d = distance(e.x, e.y, puck.x, puck.y);
            if (d < bestDist) {
              bestDist = d;
              bestClaim = e;
            }
          }
        }
        if (bestClaim) {
          puck.carrierId = bestClaim.player.id;
          puck.lastTouchSide = bestClaim.side;
          decisionCooldownTicks = 10;
        }
      }
    }

    pushFrame(period, clockSeconds, strength);
    return false;
  };

  // Regulation periods
  for (let period = 1; period <= periods; period++) {
    resetToFaceoff(FACEOFF_DOTS.center, 5, period > 1);
    pushEvent(period, periodSeconds, "FACEOFF", "home", activeEntities.home[0]!.player.id, 1, `Nedsläpp period ${period}`);

    const totalPeriodTicks = Math.round(periodSeconds * TICK_RATE_HZ);
    for (let t = 0; t < totalPeriodTicks; t++) {
      const clockRemaining = periodSeconds - t * DT;
      stepTick(period, clockRemaining, 5);
    }
  }

  let decidedBy: MatchDecision = "REG";

  // 5-minute 4v4 sudden-death overtime if tied
  if (stats.home.goals === stats.away.goals) {
    const otPeriod = periods + 1;
    resetToFaceoff(FACEOFF_DOTS.center, 4, true);
    pushEvent(otPeriod, OT_SECONDS, "FACEOFF", "home", activeEntities.home[0]!.player.id, 3, "Nedsläpp förlängning");

    let otDecided = false;
    const otTicks = Math.round(OT_SECONDS * TICK_RATE_HZ);
    for (let t = 0; t < otTicks; t++) {
      const clockRemaining = OT_SECONDS - t * DT;
      if (stepTick(otPeriod, clockRemaining, 4)) {
        decidedBy = "OT";
        otDecided = true;
        break;
      }
    }

    if (!otDecided && stats.home.goals === stats.away.goals) {
      const soWinner = runShootout(rng, units.home, units.away);
      stats[soWinner].goals += 1;
      decidedBy = "SO";
      const winnerSkater = pickOne(rng, activeEntities[soWinner]).player;
      const lastFrameIdx = Math.max(0, frames.length - 1);
      if (frames[lastFrameIdx]) {
        frames[lastFrameIdx]!.homeScore = stats.home.goals;
        frames[lastFrameIdx]!.awayScore = stats.away.goals;
      }
      events.push({
        tick: lastFrameIdx,
        period: otPeriod,
        clockSeconds: 0,
        type: "GOAL",
        team: soWinner,
        playerId: winnerSkater.id,
        x: soWinner === "home" ? 54 : 6,
        y: GOAL_CENTER_Y,
        importance: 5,
        description: `Straffavgörande: ${winnerSkater.name} skjuter segern till ${soWinner === "home" ? homeTeam.shortName : awayTeam.shortName}`,
      });
    }
  }

  const winnerSide: MatchSide = stats.home.goals > stats.away.goals ? "home" : "away";
  const highlights = mergeHighlights(events, frames.length);

  return {
    homeTeamId: homeTeam.id,
    awayTeamId: awayTeam.id,
    homeScore: stats.home.goals,
    awayScore: stats.away.goals,
    decidedBy,
    winnerSide,
    stats,
    events,
    tickRate: TICK_RATE_HZ,
    frames,
    highlights,
  };
}
