// Pure domain types for Hockey-Sim v2 (see docs/ARCHITECTURE.md).
// Strict boundary: pure TypeScript only — zero UI, DOM, or rendering dependencies.

export type Position = "G" | "LD" | "RD" | "C" | "LW" | "RW";
export type ManagedBy = "player" | "assistant";

export interface PlayerAttributes {
  // Skating & physicality (1–20)
  skating: number;
  stamina: number;
  strength: number;
  // Offense (1–20)
  shooting: number;
  passing: number;
  puckControl: number;
  // Defense & mentality (1–20)
  checking: number;
  positioning: number;
  hockeySense: number;
  // Goaltending (1–20, used for position "G")
  reflexes?: number;
  reboundControl?: number;
}

export interface AttributeRange {
  min: number;
  max: number;
}

export interface PlayerContract {
  salaryPerYear: number;
  yearsLeft: number;
}

export interface Player {
  id: string;
  name: string;
  age: number;
  nationality: string;
  position: Position;
  teamId: string | null;
  trueAttributes: PlayerAttributes; // Hidden from UI
  potential: number; // 1–20, hidden from UI
  staminaCurrent: number; // 0–100 during match/season
  morale: number; // 0–100
  contract: PlayerContract;
}

export interface ScoutingReport {
  playerId: string;
  knowledge: number; // 0–100
  estimatedAttributes: Record<keyof PlayerAttributes, AttributeRange>;
  lastUpdatedDay: number;
}

export interface DelegationSettings {
  lineups: ManagedBy;
  training: ManagedBy;
  scouting: ManagedBy;
  contracts: ManagedBy;
  matchCoaching: ManagedBy;
}

// ---------- Data-driven leagues & teams ----------

export interface LeaguePointsConfig {
  win: number;
  otWin: number;
  otLoss: number;
  loss: number;
}

export interface LeagueMovementConfig {
  directSpots: number;
  playoffSpots: number;
  targetLeagueId: string | null;
}

export interface LeagueBudgetRange {
  min: number;
  max: number;
}

export interface LeagueTeamConfig {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  reputation: number;
  budget: number;
  arenaCapacity: number;
}

export interface LeagueDefinition {
  schemaVersion: number;
  id: string;
  name: string;
  country: string;
  tier: number;
  reputation: number;
  regularSeasonRounds: number;
  points: LeaguePointsConfig;
  promotion: LeagueMovementConfig;
  relegation: LeagueMovementConfig;
  budgetRange: LeagueBudgetRange;
  teams: LeagueTeamConfig[];
}

export interface Team {
  id: string;
  leagueId: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  reputation: number;
  budget: number;
  arenaCapacity: number;
  playerIds: string[];
}

// ---------- Match & UI playback contract ----------

export type MatchSide = "home" | "away";

export type StrengthState =
  | "5v5"
  | "5v4"
  | "4v5"
  | "5v3"
  | "3v5"
  | "4v4"
  | "3v3"
  | "6v5"
  | "5v6";

export type MatchEventType =
  | "GOAL"
  | "SHOT"
  | "SAVE"
  | "PENALTY"
  | "FACEOFF"
  | "HIT"
  | "LINE_CHANGE";

export interface TickPlayerState {
  id: string;
  team: MatchSide;
  slot: Position;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hasPuck: boolean;
  stamina: number;
}

export interface TickFrame {
  tick: number;
  period: number;
  clockSeconds: number;
  homeScore: number;
  awayScore: number;
  strength: StrengthState;
  homeAttacksRight: boolean;
  puck: {
    x: number;
    y: number;
  };
  players: TickPlayerState[];
}

export interface HighlightClip {
  startTick: number;
  endTick: number;
  importance: 1 | 2 | 3 | 4 | 5;
  label: string;
  eventType: MatchEventType;
}

export interface MatchEvent {
  tick: number;
  period: number;
  clockSeconds: number;
  type: MatchEventType;
  team: MatchSide;
  playerId: string;
  secondaryPlayerId?: string;
  x: number;
  y: number;
  importance: 1 | 2 | 3 | 4 | 5;
  description: string;
}

export type MatchDecision = "REG" | "OT" | "SO";

export interface MatchTeamStats {
  goals: number;
  shots: number;
  saves: number;
  penalties: number;
  ppOpportunities: number;
  ppGoals: number;
  fiveOnFiveSeconds: number;
  fiveOnFiveShots: number;
  ppSeconds: number;
  ppShots: number;
}

export interface MatchResult {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  decidedBy: MatchDecision;
  winnerSide: MatchSide;
  stats: Record<MatchSide, MatchTeamStats>;
  events: MatchEvent[];
}

export interface MatchReplayResult extends MatchResult {
  tickRate: number;
  frames: TickFrame[];
  highlights: HighlightClip[];
}

export interface ScheduledFixture {
  round: number;
  homeTeamId: string;
  awayTeamId: string;
}

export interface StandingsRow {
  teamId: string;
  played: number;
  wins: number;
  otWins: number;
  otLosses: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
}

// ---------- Root serializable game state ----------

export interface GameState {
  schemaVersion: number;
  seed: number;
  season: number;
  day: number;
  userTeamId: string | null;
  delegation: DelegationSettings;
  leagues: Record<string, LeagueDefinition>;
  teams: Record<string, Team>;
  players: Record<string, Player>;
  scoutingReports: Record<string, ScoutingReport>;
}
