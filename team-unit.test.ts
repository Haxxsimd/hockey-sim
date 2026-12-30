import { describe, expect, it } from "vitest";
import { generateTeamRoster } from "../src/engine/league/generateRoster.js";
import { simulateMatch2D } from "../src/engine/match/simulateMatch2D.js";
import { createEmptyLineup } from "../src/engine/management/createLineup.js";
import {
  buildTeamUnit,
  rotateUnit,
  selectActiveSkaters,
  startSpecialTeams,
} from "../src/engine/match/teamUnit.js";
import { createRng } from "../src/engine/rng.js";
import type { Lineup, LineupSlot, Player, Team } from "../src/engine/types.js";
import { buildReversedLineup } from "./helpers/lineup.js";

function makeTeam(id: string): Team {
  return {
    id,
    leagueId: "test",
    name: id,
    shortName: id,
    primaryColor: "#111111",
    secondaryColor: "#FFFFFF",
    reputation: 50,
    budget: 750000,
    arenaCapacity: 3000,
    playerIds: [],
  };
}

const isDefenseman = (p: Player) => p.position === "LD" || p.position === "RD";

describe("selectActiveSkaters with penalized players", () => {
  const { team, players } = generateTeamRoster(makeTeam("home"), createRng(11));
  const none: ReadonlySet<string> = new Set();

  it.each([
    { skaters: 5, manpower: "EVEN" as const },
    { skaters: 5, manpower: "PP" as const },
    { skaters: 4, manpower: "PK" as const },
    { skaters: 3, manpower: "PK" as const },
  ])("replaces each penalized player with the same kind ($skaters skaters, $manpower)", ({ skaters, manpower }) => {
    const unit = buildTeamUnit(team, players);
    const normal = selectActiveSkaters(unit, skaters, manpower, none);

    normal.forEach((penalized, idx) => {
      const selected = selectActiveSkaters(unit, skaters, manpower, new Set([penalized.player.id]));

      expect(selected.map((s) => s.slot)).toEqual(normal.map((s) => s.slot));
      expect(new Set(selected.map((s) => s.player.id)).size).toBe(skaters);
      expect(selected.some((s) => s.player.id === penalized.player.id)).toBe(false);
      expect(isDefenseman(selected[idx]!.player)).toBe(isDefenseman(penalized.player));
      // Everyone else keeps their slot.
      selected.forEach((s, i) => {
        if (i !== idx) expect(s.player.id).toBe(normal[i]!.player.id);
      });
    });
  });

  it("takes the replacement from the next line or pair", () => {
    const unit = buildTeamUnit(team, players);
    const out = new Set([unit.forwardLines[0]![0]!.id, unit.defensePairs[0]![1]!.id]);
    const ids = selectActiveSkaters(unit, 4, "PK", out).map((s) => s.player.id);

    expect(ids).toHaveLength(4);
    expect(ids).toContain(unit.forwardLines[1]![0]!.id);
    expect(ids).toContain(unit.defensePairs[1]![0]!.id);
    for (const id of out) expect(ids).not.toContain(id);
  });

  it("replaces two penalized players of the same kind without duplicates", () => {
    const unit = buildTeamUnit(team, players);
    const out = new Set(unit.defensePairs[0]!.map((p) => p.id));
    const ids = selectActiveSkaters(unit, 3, "PK", out).map((s) => s.player.id);

    expect(new Set(ids).size).toBe(3);
    for (const id of out) expect(ids).not.toContain(id);
  });
});

describe("penalties in a full 2D match", () => {
  it.each([1, 2, 3])("keeps the penalized player off the ice (seed %i)", (seed) => {
    const home = generateTeamRoster(makeTeam("home"), createRng(seed));
    const away = generateTeamRoster(makeTeam("away"), createRng(seed + 100));
    const replay = simulateMatch2D({
      homeTeam: home.team,
      awayTeam: away.team,
      homePlayers: home.players,
      awayPlayers: away.players,
      rng: createRng(seed + 200),
    });

    const penalties = replay.events.filter((e) => e.type === "PENALTY");
    expect(penalties.length).toBeGreaterThan(0);

    for (const penalty of penalties) {
      // A goal against ends the oldest penalty early, so only check up to that point.
      const goalAgainst = replay.events.find(
        (e) => e.type === "GOAL" && e.team !== penalty.team && e.tick >= penalty.tick,
      );
      // 2 minutes is 600 ticks; leave one second of slack for the penalty clock's phase.
      const end = Math.min(
        penalty.tick + 595,
        goalAgainst?.tick ?? Infinity,
        replay.frames.length,
      );
      const seen = replay.frames
        .slice(penalty.tick, end)
        .filter((f) => f.players.some((p) => p.id === penalty.playerId));
      expect(seen).toHaveLength(0);
    }
  });
});

describe("team unit built from Team.lineup", () => {
  const { team, players } = generateTeamRoster(makeTeam("home"), createRng(11));
  const none: ReadonlySet<string> = new Set();
  const toPairs = (slots: readonly LineupSlot[]) => slots.map((s) => [s.position, s.playerId]);
  const bySlot = (a: readonly unknown[], b: readonly unknown[]) =>
    String(a[0]).localeCompare(String(b[0]));

  function setup(mutate: (lineup: Lineup) => void = () => {}) {
    const lineup = buildReversedLineup(players);
    mutate(lineup);
    const unit = buildTeamUnit({ ...team, lineup }, players);
    const onIce = (skaters: number, manpower: "EVEN" | "PP" | "PK", out = none) =>
      selectActiveSkaters(unit, skaters, manpower, out)
        .map((s) => [s.slot, s.player.id])
        .sort(bySlot);
    return { lineup, unit, onIce };
  }

  it("rotates through the lineup's lines and pairs at even strength", () => {
    const { lineup, unit, onIce } = setup();
    for (let shift = 0; shift < 12; shift++) {
      const expected = [
        ...toPairs(lineup.forwardLines[shift % 4]!.slots),
        ...toPairs(lineup.defensePairs[shift % 3]!.slots),
      ].sort(bySlot);
      expect(onIce(5, "EVEN")).toEqual(expected);
      rotateUnit(unit, "EVEN");
    }
  });

  it("alternates the special teams units and restarts with the first one", () => {
    const { lineup, unit, onIce } = setup();
    const units = (pp: "pp1" | "pp2", pk: "pk1" | "pk2") => {
      expect(onIce(5, "PP")).toEqual(toPairs(lineup[pp].slots).sort(bySlot));
      expect(onIce(4, "PK")).toEqual(toPairs(lineup[pk].slots).sort(bySlot));
    };
    units("pp1", "pk1");
    rotateUnit(unit, "PP");
    units("pp2", "pk2");
    rotateUnit(unit, "PK");
    units("pp1", "pk1");
    rotateUnit(unit, "PP");
    startSpecialTeams(unit);
    units("pp1", "pk1");
    // Special teams shifts do not consume an even-strength shift.
    expect(unit.forwardLineIdx).toBe(0);
    expect(unit.defensePairIdx).toBe(0);
  });

  it("drops the right slot when fewer skaters are allowed", () => {
    const { lineup, onIce } = setup();
    const without = (slots: readonly LineupSlot[], position: string) =>
      toPairs(slots.filter((s) => s.position !== position)).sort(bySlot);

    expect(onIce(4, "PP")).toEqual(without(lineup.pp1.slots, "RD")); // 4v3: no net-front
    expect(onIce(3, "PK")).toEqual(without(lineup.pk1.slots, "LW")); // 3v5 and 3v4
    const line = lineup.forwardLines[0]!.slots;
    const pair = lineup.defensePairs[0]!.slots;
    expect(onIce(4, "EVEN")).toEqual(toPairs([line[0], line[1], ...pair]).sort(bySlot));
    expect(onIce(3, "EVEN")).toEqual(toPairs([line[0], ...pair]).sort(bySlot));
  });

  it("replaces a penalized penalty killer from the even-strength lines", () => {
    const { lineup, onIce } = setup();
    const penalized = lineup.pk1.slots[0].playerId!;
    const selected = onIce(4, "PK", new Set([penalized]));
    const ids = selected.map(([, id]) => id);

    expect(new Set(ids).size).toBe(4);
    expect(ids).not.toContain(penalized);
    expect(ids).toEqual(
      expect.arrayContaining(lineup.pk1.slots.slice(1).map((s) => s.playerId)),
    );
  });

  it("starts the chosen goalie even when the backup is better", () => {
    const starter = players.find((p) => p.position === "G")!;
    const weaker: Player = {
      ...starter,
      trueAttributes: { ...starter.trueAttributes, reflexes: 1, reboundControl: 1, positioning: 1 },
    };
    const roster = players.map((p) => (p.id === starter.id ? weaker : p));
    const lineup = buildReversedLineup(roster);
    [lineup.starterId, lineup.backupId] = [weaker.id, lineup.starterId];

    expect(buildTeamUnit({ ...team, lineup }, roster).goalie.id).toBe(weaker.id);
    expect(buildTeamUnit(team, roster).goalie.id).not.toBe(weaker.id);
  });

  it("double-shifts empty slots with 11 forwards and 7 defensemen", () => {
    const { lineup, unit } = setup((l) => {
      l.forwardLines[3]!.slots[2].playerId = null;
      l.defensePairs.push(createEmptyLineup().defensePairs[0]!);
      l.defensePairs[3]!.slots[0].playerId = players.find(isDefenseman)!.id;
    });
    expect(unit.forwardLines[3]!.map((p) => p.id)).toEqual([
      lineup.forwardLines[3]!.slots[0].playerId,
      lineup.forwardLines[3]!.slots[1].playerId,
      lineup.forwardLines[0]!.slots[2].playerId,
    ]);
    expect(unit.defensePairs[3]!.map((p) => p.id)).toEqual([
      lineup.defensePairs[3]!.slots[0].playerId,
      lineup.defensePairs[0]!.slots[1].playerId,
    ]);
  });

  it("skips completely empty lines and pairs", () => {
    const { unit } = setup((l) => {
      l.forwardLines[1]!.slots.forEach((s) => (s.playerId = null));
      l.defensePairs.push(createEmptyLineup().defensePairs[0]!);
    });
    expect(unit.forwardLines).toHaveLength(3);
    expect(unit.defensePairs).toHaveLength(3);
  });

  it("rejects an invalid lineup and lists every issue", () => {
    expect(() =>
      setup((l) => {
        l.starterId = null;
        l.pp1.slots[2].playerId = "ghost";
      }),
    ).toThrow(
      'Invalid lineup for team "home": PLAYER_NOT_IN_ROSTER at pp1.slots[2], GOALIE_NOT_SET at starterId',
    );
  });

  it("rejects a lineup without any player for a position", () => {
    expect(() =>
      setup((l) => l.forwardLines.forEach((line) => (line.slots[0].playerId = null))),
    ).toThrow('Lineup for team "home" has no player for C');
  });
});
