import { simulateMatch } from "../match/simulateMatch.js";
import type { Rng } from "../rng.js";
import type {
  LeagueDefinition,
  MatchResult,
  Player,
  ScheduledFixture,
  StandingsRow,
  Team,
} from "../types.js";
import { generateSchedule } from "./schedule.js";

export interface SeasonResult {
  leagueId: string;
  fixtures: ScheduledFixture[];
  results: MatchResult[];
  standings: StandingsRow[];
}

/**
 * Compute and sort league standings strictly from data-driven points rules.
 * Sort order: points -> goalDifference -> goalsFor -> total wins -> teamId.
 */
export function computeStandings(
  league: LeagueDefinition,
  results: readonly MatchResult[],
): StandingsRow[] {
  const rows = new Map<string, StandingsRow>();

  for (const team of league.teams) {
    rows.set(team.id, {
      teamId: team.id,
      played: 0,
      wins: 0,
      otWins: 0,
      otLosses: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
    });
  }

  for (const match of results) {
    const home = rows.get(match.homeTeamId);
    const away = rows.get(match.awayTeamId);
    if (!home || !away) {
      throw new Error(
        `Match references unknown team for league "${league.id}": ${match.homeTeamId} vs ${match.awayTeamId}`,
      );
    }

    home.played += 1;
    away.played += 1;
    home.goalsFor += match.homeScore;
    home.goalsAgainst += match.awayScore;
    away.goalsFor += match.awayScore;
    away.goalsAgainst += match.homeScore;
    home.goalDifference = home.goalsFor - home.goalsAgainst;
    away.goalDifference = away.goalsFor - away.goalsAgainst;

    const winner = match.winnerSide === "home" ? home : away;
    const loser = match.winnerSide === "home" ? away : home;

    if (match.decidedBy === "REG") {
      winner.wins += 1;
      winner.points += league.points.win;
      loser.losses += 1;
      loser.points += league.points.loss;
    } else {
      winner.otWins += 1;
      winner.points += league.points.otWin;
      loser.otLosses += 1;
      loser.points += league.points.otLoss;
    }
  }

  return [...rows.values()].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    const aTotalWins = a.wins + a.otWins;
    const bTotalWins = b.wins + b.otWins;
    if (bTotalWins !== aTotalWins) return bTotalWins - aTotalWins;
    return a.teamId.localeCompare(b.teamId);
  });
}

/**
 * Generate the full regular-season schedule, simulate every fixture deterministically,
 * and return the sorted league table.
 */
export function simulateSeason(
  league: LeagueDefinition,
  teams: readonly Team[],
  playersByTeamId: Record<string, Player[]>,
  rng: Rng,
): SeasonResult {
  const teamMap = new Map<string, Team>(teams.map((t) => [t.id, t]));
  const fixtures = generateSchedule(
    league.teams.map((t) => t.id),
    league.regularSeasonRounds,
  );

  const results: MatchResult[] = fixtures.map((fixture) => {
    const homeTeam = teamMap.get(fixture.homeTeamId);
    const awayTeam = teamMap.get(fixture.awayTeamId);
    if (!homeTeam || !awayTeam) {
      throw new Error(`Missing Team for fixture ${fixture.homeTeamId} vs ${fixture.awayTeamId}`);
    }
    const homePlayers = playersByTeamId[homeTeam.id] ?? [];
    const awayPlayers = playersByTeamId[awayTeam.id] ?? [];

    return simulateMatch({
      homeTeam,
      awayTeam,
      homePlayers,
      awayPlayers,
      rng,
    });
  });

  return {
    leagueId: league.id,
    fixtures,
    results,
    standings: computeStandings(league, results),
  };
}
