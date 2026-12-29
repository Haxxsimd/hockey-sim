import { pickOne, randomInt, type Rng } from "../rng.js";
import type { Player, PlayerAttributes, Position, Team } from "../types.js";

export interface GenerateRosterOptions {
  /** Uniform rating shift applied when generating test/custom rosters. */
  attributeOffset?: number;
}

export interface GeneratedTeamRoster {
  team: Team;
  players: Player[];
}

const FIRST_NAMES = [
  "Erik",
  "Lukas",
  "Oscar",
  "Viktor",
  "Filip",
  "Anton",
  "Emil",
  "Gustav",
  "Henrik",
  "Johan",
  "Linus",
  "Marcus",
  "Niklas",
  "Oskar",
  "Patrik",
  "Rasmus",
  "Sebastian",
  "Tobias",
  "William",
  "Mikko",
  "Joonas",
  "Kasper",
  "Elias",
  "Noah",
] as const;

const LAST_NAMES = [
  "Andersson",
  "Bergström",
  "Carlsson",
  "Dahlberg",
  "Ekström",
  "Forsberg",
  "Granqvist",
  "Holm",
  "Isaksson",
  "Johansson",
  "Karlsson",
  "Lindqvist",
  "Marklund",
  "Nyström",
  "Olofsson",
  "Pettersson",
  "Qvist",
  "Rydberg",
  "Sandberg",
  "Söderberg",
  "Viklund",
  "Wallin",
  "Åkerman",
  "Öberg",
] as const;

const NATIONALITIES = ["SE", "SE", "SE", "SE", "FI", "NO", "DK", "CZ"] as const;

interface SlotSpec {
  position: Position;
  tierOffset: number;
}

function buildSquadSlots(rng: Rng): SlotSpec[] {
  const extraLeftD = rng() < 0.5;
  const extraWingLeft = rng() < 0.5;

  const goalies: SlotSpec[] = [
    { position: "G", tierOffset: 1.5 },
    { position: "G", tierOffset: -1.0 },
  ];

  const defense: SlotSpec[] = [
    { position: "LD", tierOffset: 1.5 },
    { position: "RD", tierOffset: 1.5 },
    { position: "LD", tierOffset: 0.5 },
    { position: "RD", tierOffset: 0.5 },
    { position: "LD", tierOffset: -0.5 },
    { position: "RD", tierOffset: -0.5 },
    { position: extraLeftD ? "LD" : "RD", tierOffset: -1.5 },
  ];

  const forwards: SlotSpec[] = [
    { position: "C", tierOffset: 1.8 },
    { position: "LW", tierOffset: 1.8 },
    { position: "RW", tierOffset: 1.8 },
    { position: "C", tierOffset: 0.8 },
    { position: "LW", tierOffset: 0.8 },
    { position: "RW", tierOffset: 0.8 },
    { position: "C", tierOffset: -0.2 },
    { position: "LW", tierOffset: -0.2 },
    { position: "RW", tierOffset: -0.2 },
    { position: "C", tierOffset: -1.2 },
    { position: "LW", tierOffset: -1.2 },
    { position: "RW", tierOffset: -1.2 },
    { position: extraWingLeft ? "LW" : "RW", tierOffset: -1.5 },
  ];

  return [...goalies, ...defense, ...forwards];
}

function clampAttr(value: number): number {
  return Math.max(1, Math.min(20, Math.round(value)));
}

function rollAttr(rng: Rng, center: number, spread = 2): number {
  return clampAttr(center + randomInt(rng, -spread, spread));
}

function buildAttributes(
  rng: Rng,
  position: Position,
  base: number,
  attributeOffset: number,
): PlayerAttributes {
  const shift = (bias: number) => base + bias + attributeOffset;

  if (position === "G") {
    return {
      skating: rollAttr(rng, shift(-1.5)),
      stamina: rollAttr(rng, shift(0)),
      strength: rollAttr(rng, shift(-0.5)),
      shooting: rollAttr(rng, shift(-5.0)),
      passing: rollAttr(rng, shift(-1.5)),
      puckControl: rollAttr(rng, shift(-1.5)),
      checking: rollAttr(rng, shift(-5.0)),
      positioning: rollAttr(rng, shift(1.0)),
      hockeySense: rollAttr(rng, shift(0.5)),
      reflexes: rollAttr(rng, shift(1.0)),
      reboundControl: rollAttr(rng, shift(0.5)),
    };
  }

  if (position === "LD" || position === "RD") {
    return {
      skating: rollAttr(rng, shift(0)),
      stamina: rollAttr(rng, shift(0.5)),
      strength: rollAttr(rng, shift(1.0)),
      shooting: rollAttr(rng, shift(-0.5)),
      passing: rollAttr(rng, shift(0)),
      puckControl: rollAttr(rng, shift(-0.5)),
      checking: rollAttr(rng, shift(1.2)),
      positioning: rollAttr(rng, shift(1.2)),
      hockeySense: rollAttr(rng, shift(0.3)),
    };
  }

  if (position === "C") {
    return {
      skating: rollAttr(rng, shift(0.5)),
      stamina: rollAttr(rng, shift(0.5)),
      strength: rollAttr(rng, shift(0)),
      shooting: rollAttr(rng, shift(0.3)),
      passing: rollAttr(rng, shift(1.3)),
      puckControl: rollAttr(rng, shift(0.8)),
      checking: rollAttr(rng, shift(0)),
      positioning: rollAttr(rng, shift(0.5)),
      hockeySense: rollAttr(rng, shift(1.0)),
    };
  }

  // Wingers (LW / RW)
  return {
    skating: rollAttr(rng, shift(1.0)),
    stamina: rollAttr(rng, shift(0)),
    strength: rollAttr(rng, shift(-0.2)),
    shooting: rollAttr(rng, shift(1.3)),
    passing: rollAttr(rng, shift(0.2)),
    puckControl: rollAttr(rng, shift(0.8)),
    checking: rollAttr(rng, shift(-0.3)),
    positioning: rollAttr(rng, shift(0)),
    hockeySense: rollAttr(rng, shift(0.2)),
  };
}

function averageRating(attrs: PlayerAttributes, position: Position): number {
  if (position === "G") {
    return (
      ((attrs.reflexes ?? 10) * 2 +
        (attrs.reboundControl ?? 10) * 1.5 +
        attrs.positioning * 1.5 +
        attrs.hockeySense) /
      6
    );
  }
  const sum =
    attrs.skating +
    attrs.stamina +
    attrs.strength +
    attrs.shooting +
    attrs.passing +
    attrs.puckControl +
    attrs.checking +
    attrs.positioning +
    attrs.hockeySense;
  return sum / 9;
}

/**
 * Deterministically generate a 22-player squad (2 G, 7 D, 13 F) for a team,
 * scaling trueAttributes, age, potential, and salaries to reputation and budget.
 */
export function generateTeamRoster(
  team: Team,
  rng: Rng,
  options: GenerateRosterOptions = {},
): GeneratedTeamRoster {
  const attributeOffset = options.attributeOffset ?? 0;
  const slots = buildSquadSlots(rng);
  // Reputation 45 -> ~10.25 average rating; reputation 80 -> ~13.75 average rating.
  const reputationBase = 6.0 + (team.reputation / 100) * 9.5;

  const rawPlayers: Array<{ player: Player; rating: number }> = slots.map((slot, index) => {
    const age =
      index === 0
        ? randomInt(rng, 23, 32)
        : slot.tierOffset < -1
          ? randomInt(rng, 18, 25)
          : randomInt(rng, 19, 34);

    const trueAttributes = buildAttributes(
      rng,
      slot.position,
      reputationBase + slot.tierOffset,
      attributeOffset,
    );
    const currentAvg = averageRating(trueAttributes, slot.position);
    const youngUpside = age <= 23 ? randomInt(rng, 1, 5) : age <= 26 ? randomInt(rng, 0, 2) : 0;
    const potential = clampAttr(Math.max(currentAvg, currentAvg + youngUpside));

    const player: Player = {
      id: `${team.id}-p${String(index + 1).padStart(2, "0")}`,
      name: `${pickOne(rng, FIRST_NAMES)} ${pickOne(rng, LAST_NAMES)}`,
      age,
      nationality: pickOne(rng, NATIONALITIES),
      position: slot.position,
      teamId: team.id,
      trueAttributes,
      potential,
      staminaCurrent: 100,
      morale: randomInt(rng, 68, 86),
      contract: {
        salaryPerYear: 0,
        yearsLeft: randomInt(rng, 1, 4),
      },
    };

    return { player, rating: currentAvg };
  });

  // Scale salaries proportionally to squared rating so total payroll fits ~85% of budget.
  const targetPayroll = Math.max(22000, Math.round(team.budget * 0.85));
  const weights = rawPlayers.map((entry) => Math.pow(Math.max(1, entry.rating), 1.6));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  const players = rawPlayers.map((entry, idx) => {
    const share = (weights[idx] ?? 1) / totalWeight;
    const rawSalary = Math.round((targetPayroll * share) / 500) * 500;
    return {
      ...entry.player,
      contract: {
        ...entry.player.contract,
        salaryPerYear: Math.max(1000, rawSalary),
      },
    };
  });

  return {
    team: {
      ...team,
      playerIds: players.map((p) => p.id),
    },
    players,
  };
}
