import type {
  LeagueBudgetRange,
  LeagueDefinition,
  LeagueMovementConfig,
  LeaguePointsConfig,
  LeagueTeamConfig,
  Team,
} from "../types.js";

/** Error thrown when a league JSON definition fails structural or domain validation. */
export class LeagueValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LeagueValidationError";
  }
}

type JsonRecord = Record<string, unknown>;

function assertRecord(value: unknown, path: string): JsonRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new LeagueValidationError(`Expected object at ${path}`);
  }
  return value as JsonRecord;
}

function readNonEmptyString(obj: JsonRecord, key: string, path: string): string {
  const value = obj[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new LeagueValidationError(`Expected non-empty string at ${path}.${key}`);
  }
  return value;
}

function readInt(
  obj: JsonRecord,
  key: string,
  path: string,
  min: number,
  max = Number.MAX_SAFE_INTEGER,
): number {
  const value = obj[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new LeagueValidationError(
      `Expected integer in [${min}, ${max}] at ${path}.${key}, got ${String(value)}`,
    );
  }
  return value;
}

function readHexColor(obj: JsonRecord, key: string, path: string): string {
  const value = readNonEmptyString(obj, key, path);
  if (!/^#[0-9A-Fa-f]{6}$/.test(value)) {
    throw new LeagueValidationError(`Expected #RRGGBB hex color at ${path}.${key}, got "${value}"`);
  }
  return value;
}

function parsePoints(raw: unknown, path: string): LeaguePointsConfig {
  const obj = assertRecord(raw, path);
  return {
    win: readInt(obj, "win", path, 0),
    otWin: readInt(obj, "otWin", path, 0),
    otLoss: readInt(obj, "otLoss", path, 0),
    loss: readInt(obj, "loss", path, 0),
  };
}

function parseMovement(raw: unknown, path: string): LeagueMovementConfig {
  const obj = assertRecord(raw, path);
  const directSpots = readInt(obj, "directSpots", path, 0);
  const playoffSpots = readInt(obj, "playoffSpots", path, 0);
  const targetRaw = obj["targetLeagueId"];
  let targetLeagueId: string | null;
  if (targetRaw === null) {
    targetLeagueId = null;
  } else if (typeof targetRaw === "string" && targetRaw.trim().length > 0) {
    targetLeagueId = targetRaw;
  } else {
    throw new LeagueValidationError(
      `Expected non-empty string or null at ${path}.targetLeagueId`,
    );
  }

  if (directSpots + playoffSpots > 0 && targetLeagueId === null) {
    throw new LeagueValidationError(
      `${path}.targetLeagueId must be set when promotion/relegation spots > 0`,
    );
  }

  return { directSpots, playoffSpots, targetLeagueId };
}

function parseBudgetRange(raw: unknown, path: string): LeagueBudgetRange {
  const obj = assertRecord(raw, path);
  const min = readInt(obj, "min", path, 0);
  const max = readInt(obj, "max", path, min);
  return { min, max };
}

function parseTeamConfig(raw: unknown, path: string): LeagueTeamConfig {
  const obj = assertRecord(raw, path);
  return {
    id: readNonEmptyString(obj, "id", path),
    name: readNonEmptyString(obj, "name", path),
    shortName: readNonEmptyString(obj, "shortName", path),
    primaryColor: readHexColor(obj, "primaryColor", path),
    secondaryColor: readHexColor(obj, "secondaryColor", path),
    reputation: readInt(obj, "reputation", path, 1, 100),
    budget: readInt(obj, "budget", path, 0),
    arenaCapacity: readInt(obj, "arenaCapacity", path, 100),
  };
}

/**
 * Parse and validate an unknown JSON payload into a typed LeagueDefinition.
 * Keeps league rules 100% data-driven without hardcoding any specific league.
 */
export function parseLeagueDefinition(raw: unknown): LeagueDefinition {
  const root = assertRecord(raw, "league");

  const schemaVersion = readInt(root, "schemaVersion", "league", 1);
  const id = readNonEmptyString(root, "id", "league");
  const name = readNonEmptyString(root, "name", "league");
  const country = readNonEmptyString(root, "country", "league");
  const tier = readInt(root, "tier", "league", 1);
  const reputation = readInt(root, "reputation", "league", 1, 100);
  const regularSeasonRounds = readInt(root, "regularSeasonRounds", "league", 1);

  const points = parsePoints(root["points"], "league.points");
  const promotion = parseMovement(root["promotion"], "league.promotion");
  const relegation = parseMovement(root["relegation"], "league.relegation");
  const budgetRange = parseBudgetRange(root["budgetRange"], "league.budgetRange");

  const rawTeams = root["teams"];
  if (!Array.isArray(rawTeams) || rawTeams.length < 2) {
    throw new LeagueValidationError("Expected at least 2 teams in league.teams");
  }

  const teams = rawTeams.map((entry, idx) => parseTeamConfig(entry, `league.teams[${idx}]`));

  const seenIds = new Set<string>();
  const seenShortNames = new Set<string>();
  for (const team of teams) {
    if (seenIds.has(team.id)) {
      throw new LeagueValidationError(`Duplicate team id "${team.id}" in league "${id}"`);
    }
    if (seenShortNames.has(team.shortName)) {
      throw new LeagueValidationError(
        `Duplicate team shortName "${team.shortName}" in league "${id}"`,
      );
    }
    seenIds.add(team.id);
    seenShortNames.add(team.shortName);
  }

  const totalMovementSpots =
    promotion.directSpots +
    promotion.playoffSpots +
    relegation.directSpots +
    relegation.playoffSpots;

  if (totalMovementSpots > teams.length) {
    throw new LeagueValidationError(
      `Combined promotion/relegation spots (${totalMovementSpots}) exceed team count (${teams.length})`,
    );
  }

  return {
    schemaVersion,
    id,
    name,
    country,
    tier,
    reputation,
    regularSeasonRounds,
    points,
    promotion,
    relegation,
    budgetRange,
    teams,
  };
}

/** Parse a raw JSON string into a validated LeagueDefinition. */
export function parseLeagueJson(jsonText: string): LeagueDefinition {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new LeagueValidationError(
      `Invalid league JSON: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  return parseLeagueDefinition(parsed);
}

/** Build initial runtime Team entities from a validated LeagueDefinition. */
export function createTeamsFromLeague(league: LeagueDefinition): Team[] {
  return league.teams.map((t) => ({
    id: t.id,
    leagueId: league.id,
    name: t.name,
    shortName: t.shortName,
    primaryColor: t.primaryColor,
    secondaryColor: t.secondaryColor,
    reputation: t.reputation,
    budget: t.budget,
    arenaCapacity: t.arenaCapacity,
    playerIds: [],
  }));
}
