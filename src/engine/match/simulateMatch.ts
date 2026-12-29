import { pickOne, type Rng } from "../rng.js";
import type {
  MatchEvent,
  MatchResult,
  MatchSide,
  MatchTeamStats,
  Player,
  Team,
} from "../types.js";

const SEGMENT_SECONDS = 15;
const TICKS_PER_SECOND = 5;
const PERIOD_SECONDS = 20 * 60; // 1200 s
const OT_SECONDS = 5 * 60; // 300 s
const MINOR_PENALTY_SECONDS = 2 * 60; // 120 s

const PENALTY_RATE_PER_SEGMENT = 0.0155;
const BASE_SHOT_PROB_5V5 = 0.115;
const BASE_SHOT_PROB_PP = 0.285;
const BASE_SHOT_PROB_SH = 0.032;
const BASE_SHOT_PROB_4V4 = 0.135;

const BASE_GOAL_PROB_ES = 0.088;
const BASE_GOAL_PROB_PP = 0.106;

interface TeamRatings {
  offense: number;
  defense: number;
  goaltending: number;
  discipline: number;
  skaters: Player[];
  goalie: Player;
}

interface ActivePenalty {
  remainingSeconds: number;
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

function mean(values: number[]): number {
  if (values.length === 0) return 10;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function computeTeamRatings(team: Team, players: Player[]): TeamRatings {
  const goalies = players.filter((p) => p.position === "G");
  const skaters = players.filter((p) => p.position !== "G");

  if (goalies.length === 0 || skaters.length === 0) {
    throw new Error(`Team "${team.id}" requires at least 1 goalie and 1 skater`);
  }

  // Pick highest-rated goalie as starter.
  const starterGoalie = [...goalies].sort((a, b) => {
    const scoreA =
      (a.trueAttributes.reflexes ?? 10) +
      (a.trueAttributes.reboundControl ?? 10) +
      a.trueAttributes.positioning;
    const scoreB =
      (b.trueAttributes.reflexes ?? 10) +
      (b.trueAttributes.reboundControl ?? 10) +
      b.trueAttributes.positioning;
    return scoreB - scoreA;
  })[0]!;

  const offense = mean(
    skaters.map(
      (p) =>
        (p.trueAttributes.shooting +
          p.trueAttributes.passing +
          p.trueAttributes.puckControl +
          p.trueAttributes.hockeySense +
          p.trueAttributes.skating) /
        5,
    ),
  );

  const defense = mean(
    skaters.map(
      (p) =>
        (p.trueAttributes.checking +
          p.trueAttributes.positioning +
          p.trueAttributes.strength +
          p.trueAttributes.hockeySense +
          p.trueAttributes.skating) /
        5,
    ),
  );

  const goaltending =
    ((starterGoalie.trueAttributes.reflexes ?? 10) * 1.3 +
      (starterGoalie.trueAttributes.reboundControl ?? 10) * 0.9 +
      starterGoalie.trueAttributes.positioning * 1.1 +
      starterGoalie.trueAttributes.hockeySense * 0.7) /
    4;

  const discipline = mean(
    skaters.map((p) => (p.trueAttributes.positioning + p.trueAttributes.hockeySense) / 2),
  );

  return {
    offense,
    defense,
    goaltending,
    discipline,
    skaters,
    goalie: starterGoalie,
  };
}

function advancePenalties(penalties: ActivePenalty[], seconds: number): void {
  let activeSlots = 2;
  for (const penalty of penalties) {
    if (activeSlots <= 0) break;
    penalty.remainingSeconds -= seconds;
    activeSlots--;
  }
  while (penalties.length > 0 && penalties[0]!.remainingSeconds <= 0) {
    penalties.shift();
  }
}

function pickShooter(rng: Rng, skaters: Player[]): Player {
  // Weight forwards slightly higher than defensemen for shot volume.
  const forwards = skaters.filter((p) => p.position === "C" || p.position === "LW" || p.position === "RW");
  if (forwards.length > 0 && rng() < 0.72) {
    return pickOne(rng, forwards);
  }
  return pickOne(rng, skaters);
}

function shotCoordinates(rng: Rng, attackingSide: MatchSide): { x: number; y: number } {
  // Home attacks +x toward x = 56; away attacks -x toward x = 4.
  const slotX = attackingSide === "home" ? 46 + rng() * 8 : 14 - rng() * 8;
  const slotY = 10 + rng() * 10;
  return {
    x: Number(slotX.toFixed(1)),
    y: Number(slotY.toFixed(1)),
  };
}

function clampProb(value: number, min = 0.005, max = 0.95): number {
  return Math.max(min, Math.min(max, value));
}

function otherSide(side: MatchSide): MatchSide {
  return side === "home" ? "away" : "home";
}

function runShootout(
  rng: Rng,
  homeRatings: TeamRatings,
  awayRatings: TeamRatings,
): MatchSide {
  const homeShotSkill = clampProb(
    0.31 + (homeRatings.offense - awayRatings.goaltending) * 0.015,
    0.18,
    0.48,
  );
  const awayShotSkill = clampProb(
    0.31 + (awayRatings.offense - homeRatings.goaltending) * 0.015,
    0.18,
    0.48,
  );

  let homeSO = 0;
  let awaySO = 0;

  // Best-of-3 rounds, then sudden death rounds until decided.
  for (let round = 1; round <= 3; round++) {
    if (rng() < homeShotSkill) homeSO++;
    if (Math.abs(homeSO - awaySO) > 3 - round + (round === 3 ? 0 : 1)) {
      if (homeSO !== awaySO) return homeSO > awaySO ? "home" : "away";
    }
    if (rng() < awayShotSkill) awaySO++;
    const remaining = 3 - round;
    if (homeSO - awaySO > remaining) return "home";
    if (awaySO - homeSO > remaining) return "away";
  }

  while (homeSO === awaySO) {
    const h = rng() < homeShotSkill ? 1 : 0;
    const a = rng() < awayShotSkill ? 1 : 0;
    homeSO += h;
    awaySO += a;
  }

  return homeSO > awaySO ? "home" : "away";
}

export interface SimulateMatchInput {
  homeTeam: Team;
  awayTeam: Team;
  homePlayers: Player[];
  awayPlayers: Player[];
  rng: Rng;
}

/**
 * Simulate a complete 3x20-minute hockey game (+ 5 min sudden-death OT and shootout if tied).
 * Tracks 5v5 and powerplay time/shots separately and keeps 4v4 simultaneous penalties out of both.
 */
export function simulateMatch(input: SimulateMatchInput): MatchResult {
  const { homeTeam, awayTeam, homePlayers, awayPlayers, rng } = input;
  const ratings: Record<MatchSide, TeamRatings> = {
    home: computeTeamRatings(homeTeam, homePlayers),
    away: computeTeamRatings(awayTeam, awayPlayers),
  };

  const stats: Record<MatchSide, MatchTeamStats> = {
    home: emptyStats(),
    away: emptyStats(),
  };
  const events: MatchEvent[] = [];
  const penalties: Record<MatchSide, ActivePenalty[]> = {
    home: [],
    away: [],
  };

  let totalElapsedSeconds = 0;

  const pushEvent = (
    period: number,
    clockSeconds: number,
    type: MatchEvent["type"],
    side: MatchSide,
    playerId: string,
    x: number,
    y: number,
    importance: MatchEvent["importance"],
    description: string,
    secondaryPlayerId?: string,
  ) => {
    events.push({
      tick: totalElapsedSeconds * TICKS_PER_SECOND,
      period,
      clockSeconds,
      type,
      team: side,
      playerId,
      secondaryPlayerId,
      x,
      y,
      importance,
      description,
    });
  };

  const simulateSegment = (period: number, clockSeconds: number, baseSkaters: number): boolean => {
    // Check penalties during segment (skip if team already has 2 queued minors).
    for (const side of ["home", "away"] as const) {
      if (penalties[side].length >= 2) continue;
      const opp = otherSide(side);
      const prevSelf = Math.max(3, baseSkaters - Math.min(2, penalties[side].length));
      const prevOpp = Math.max(3, baseSkaters - Math.min(2, penalties[opp].length));

      const disciplineEdge = (ratings[side].discipline - 10) * 0.0005;
      const penProb = clampProb(PENALTY_RATE_PER_SEGMENT - disciplineEdge, 0.006, 0.03);
      if (rng() < penProb) {
        const offender = pickOne(rng, ratings[side].skaters);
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
          30,
          15,
          3,
          `Utvisning 2 min: ${offender.name}`,
        );
      }
    }

    // Determine effective manpower for this segment (minimum 3 skaters per side).
    const curHomeSkaters = Math.max(3, baseSkaters - Math.min(2, penalties.home.length));
    const curAwaySkaters = Math.max(3, baseSkaters - Math.min(2, penalties.away.length));
    const curIs5v5 = curHomeSkaters === 5 && curAwaySkaters === 5;
    const curIsEqualShort = curHomeSkaters === curAwaySkaters && curHomeSkaters < 5;
    const curPpSide: MatchSide | null =
      curHomeSkaters > curAwaySkaters ? "home" : curAwaySkaters > curHomeSkaters ? "away" : null;

    if (curIs5v5) {
      stats.home.fiveOnFiveSeconds += SEGMENT_SECONDS;
      stats.away.fiveOnFiveSeconds += SEGMENT_SECONDS;
    } else if (curPpSide !== null) {
      stats[curPpSide].ppSeconds += SEGMENT_SECONDS;
    }
    // Simultaneous penalties (4v4 / 3v3) intentionally excluded from fiveOnFiveSeconds and ppSeconds.

    // Resolve shot attempts for each side in this segment.
    const sidesOrder: MatchSide[] = rng() < 0.5 ? ["home", "away"] : ["away", "home"];
    let goalScoredInSegment = false;

    for (const attSide of sidesOrder) {
      const defSide = otherSide(attSide);
      const attRating = ratings[attSide];
      const defRating = ratings[defSide];

      const offenseEdge = (attRating.offense - defRating.defense) * 0.026;
      let baseShotProb: number;
      if (curIs5v5) {
        baseShotProb = BASE_SHOT_PROB_5V5;
      } else if (curIsEqualShort) {
        baseShotProb = BASE_SHOT_PROB_4V4;
      } else if (curPpSide === attSide) {
        baseShotProb = BASE_SHOT_PROB_PP;
      } else {
        baseShotProb = BASE_SHOT_PROB_SH;
      }

      const shotProb = clampProb(baseShotProb * (1 + offenseEdge), 0.01, 0.75);
      if (rng() >= shotProb) continue;

      const shooter = pickShooter(rng, attRating.skaters);
      const coords = shotCoordinates(rng, attSide);
      const shooterBonus =
        (shooter.trueAttributes.shooting + shooter.trueAttributes.hockeySense - 20) * 0.0018;
      const goaliePenalty = (defRating.goaltending - 10) * 0.0045;
      const teamFinishEdge = (attRating.offense - defRating.defense) * 0.002;

      const isPpShot = curPpSide === attSide;
      const baseGoalProb = isPpShot ? BASE_GOAL_PROB_PP : BASE_GOAL_PROB_ES;
      const goalProb = clampProb(
        baseGoalProb + shooterBonus + teamFinishEdge - goaliePenalty,
        0.02,
        0.35,
      );

      stats[attSide].shots += 1;
      if (curIs5v5) {
        stats[attSide].fiveOnFiveShots += 1;
      } else if (isPpShot) {
        stats[attSide].ppShots += 1;
      }

      if (rng() < goalProb) {
        stats[attSide].goals += 1;
        if (isPpShot) {
          stats[attSide].ppGoals += 1;
          // Minor penalty ends on a powerplay goal (only oldest active penalty).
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
          coords.x,
          coords.y,
          5,
          `Mål! ${shooter.name} sätter pucken bakom ${defRating.goalie.name}${isPpShot ? " (PP)" : ""}`,
          defRating.goalie.id,
        );
        goalScoredInSegment = true;
        if (period === 4) {
          return true; // Sudden death OT ends immediately.
        }
      } else {
        stats[defSide].saves += 1;
        pushEvent(
          period,
          clockSeconds,
          "SAVE",
          attSide,
          shooter.id,
          coords.x,
          coords.y,
          2,
          `Räddning av ${defRating.goalie.name} på skott från ${shooter.name}`,
          defRating.goalie.id,
        );
      }
    }

    advancePenalties(penalties.home, SEGMENT_SECONDS);
    advancePenalties(penalties.away, SEGMENT_SECONDS);
    return goalScoredInSegment;
  };

  // Regulation: 3 x 20 minutes
  for (let period = 1; period <= 3; period++) {
    const faceoffPlayer = pickOne(rng, ratings.home.skaters);
    pushEvent(period, PERIOD_SECONDS, "FACEOFF", "home", faceoffPlayer.id, 30, 15, 1, `Nedsläpp period ${period}`);

    for (let clock = PERIOD_SECONDS; clock > 0; clock -= SEGMENT_SECONDS) {
      simulateSegment(period, clock, 5);
      totalElapsedSeconds += SEGMENT_SECONDS;
    }
  }

  let decidedBy: MatchResult["decidedBy"] = "REG";

  // 5-minute 4v4 sudden-death overtime if tied
  if (stats.home.goals === stats.away.goals) {
    // Carryover penalties in 4v4 OT: cap remaining active count cleanly at 1 if needed,
    // using baseSkaters = 4 so 4v3 PP still works and 4v4 stays out of 5v5/PP.
    const faceoffPlayer = pickOne(rng, ratings.home.skaters);
    pushEvent(4, OT_SECONDS, "FACEOFF", "home", faceoffPlayer.id, 30, 15, 3, "Nedsläpp förlängning");

    let otDecided = false;
    for (let clock = OT_SECONDS; clock > 0; clock -= SEGMENT_SECONDS) {
      const scored = simulateSegment(4, clock, 4);
      totalElapsedSeconds += SEGMENT_SECONDS;
      if (scored) {
        decidedBy = "OT";
        otDecided = true;
        break;
      }
    }

    // Shootout if still tied after OT: +1 goal to winner, NO shots/saves added.
    if (!otDecided && stats.home.goals === stats.away.goals) {
      const soWinner = runShootout(rng, ratings.home, ratings.away);
      stats[soWinner].goals += 1;
      decidedBy = "SO";
      const winnerSkater = pickOne(rng, ratings[soWinner].skaters);
      pushEvent(
        4,
        0,
        "GOAL",
        soWinner,
        winnerSkater.id,
        soWinner === "home" ? 54 : 6,
        15,
        5,
        `Straffavgörande: ${winnerSkater.name} skjuter segern till ${soWinner === "home" ? homeTeam.shortName : awayTeam.shortName}`,
      );
    }
  }

  const winnerSide: MatchSide = stats.home.goals > stats.away.goals ? "home" : "away";

  return {
    homeTeamId: homeTeam.id,
    awayTeamId: awayTeam.id,
    homeScore: stats.home.goals,
    awayScore: stats.away.goals,
    decidedBy,
    winnerSide,
    stats,
    events,
  };
}
