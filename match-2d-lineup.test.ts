import { describe, expect, it } from "vitest";
import { generateTeamRoster } from "../src/engine/league/generateRoster.js";
import { simulateMatch2D } from "../src/engine/match/simulateMatch2D.js";
import { createRng } from "../src/engine/rng.js";
import type {
  Lineup,
  LineupSlot,
  MatchReplayResult,
  MatchSide,
  Team,
  TickFrame,
} from "../src/engine/types.js";
import { buildReversedLineup } from "./helpers/lineup.js";

const MINOR_PENALTY_TICKS = 600;

function makeSide(id: string, seed: number, withLineup: boolean) {
  const base: Team = {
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
  const { team, players } = generateTeamRoster(base, createRng(seed));
  return withLineup
    ? { team: { ...team, lineup: buildReversedLineup(players) }, players }
    : { team, players };
}

function play(seed: number, lineups: Record<MatchSide, boolean>) {
  const home = makeSide("home", seed, lineups.home);
  const away = makeSide("away", seed + 100, lineups.away);
  const run = () =>
    simulateMatch2D({
      homeTeam: home.team,
      awayTeam: away.team,
      homePlayers: home.players,
      awayPlayers: away.players,
      rng: createRng(seed + 200),
    });
  return { home, away, run };
}

const skaters = (frame: TickFrame, side: MatchSide) =>
  frame.players.filter((p) => p.team === side && p.slot !== "G");
const key = (slot: string, id: string | null) => `${slot}:${id}`;
const slotKeys = (slots: readonly LineupSlot[]) => slots.map((s) => key(s.position, s.playerId));
const frameKeys = (frame: TickFrame, side: MatchSide) =>
  skaters(frame, side).map((p) => key(p.slot, p.id));
const missing = (expected: string[], actual: string[]) =>
  expected.filter((k) => !actual.includes(k));

/** Count frames where the skaters on the ice do not come from the lineup. */
function countViolations(replay: MatchReplayResult, side: MatchSide, lineup: Lineup) {
  const other: MatchSide = side === "home" ? "away" : "home";
  const lines = lineup.forwardLines.map((l) => slotKeys(l.slots));
  const pairs = lineup.defensePairs.map((p) => slotKeys(p.slots));
  const pp = [slotKeys(lineup.pp1.slots), slotKeys(lineup.pp2.slots)];
  const pk = [slotKeys(lineup.pk1.slots), slotKeys(lineup.pk2.slots)];
  const recentlyPenalized = (id: string, tick: number) =>
    replay.events.some(
      (e) =>
        e.type === "PENALTY" &&
        e.playerId === id &&
        e.tick <= tick &&
        e.tick > tick - MINOR_PENALTY_TICKS - 5,
    );

  const checked = { even: 0, pp: 0, pk: 0 };
  let violations = 0;
  for (const frame of replay.frames) {
    const actual = frameKeys(frame, side);
    const own = actual.length;
    const opp = skaters(frame, other).length;
    if (own === 5 && opp === 5) {
      checked.even++;
      const ok =
        lines.some((l) => missing(l, actual).length === 0) &&
        pairs.some((p) => missing(p, actual).length === 0);
      if (!ok) violations++;
    } else if (own === 5 && opp < 5) {
      checked.pp++;
      if (!pp.some((u) => missing(u, actual).length === 0)) violations++;
    } else if (own === 4 && opp === 5) {
      checked.pk++;
      const ok = pk.some((u) =>
        missing(u, actual).every((k) => recentlyPenalized(k.split(":")[1]!, frame.tick)),
      );
      if (!ok) violations++;
    }
  }
  return { violations, checked };
}

describe("2D match with Team.lineup", () => {
  it.each<Record<MatchSide, boolean>>([
    { home: true, away: true },
    { home: true, away: false },
    { home: false, away: true },
  ])("ices only the chosen lines, pairs, PP and PK units (home $home, away $away)", (lineups) => {
    const { home, away, run } = play(7, lineups);
    const replay = run();

    for (const [side, setup] of [["home", home], ["away", away]] as const) {
      const lineup = (setup.team as Team).lineup;
      if (!lineup) continue;

      const { violations, checked } = countViolations(replay, side, lineup);
      expect(violations).toBe(0);
      expect(checked.even).toBeGreaterThan(0);
      expect(checked.pp).toBeGreaterThan(0);
      expect(checked.pk).toBeGreaterThan(0);

      const dressed = new Set(
        [...lineup.forwardLines, ...lineup.defensePairs]
          .flatMap((u): LineupSlot[] => [...u.slots])
          .map((s) => s.playerId),
      );
      const seen = new Set(replay.frames.flatMap((f) => skaters(f, side).map((p) => p.id)));
      expect([...seen].filter((id) => !dressed.has(id))).toEqual([]);
      expect(seen.size).toBe(18); // everyone dressed gets ice time

      const goalies = new Set(
        replay.frames.flatMap((f) =>
          f.players.filter((p) => p.team === side && p.slot === "G").map((p) => p.id),
        ),
      );
      expect([...goalies]).toEqual([lineup.starterId]);
    }
  });

  it("opens every powerplay with PP1 against PK1", () => {
    let powerplays = 0;
    for (const seed of [7, 8, 9]) {
      const { home, away, run } = play(seed, { home: true, away: true });
      const replay = run();
      const lineups = { home: home.team as Team, away: away.team as Team };
      for (const e of replay.events.filter((ev) => ev.type === "PENALTY")) {
        const frame = replay.frames[e.tick]!;
        const pkSide = e.team;
        const ppSide: MatchSide = pkSide === "home" ? "away" : "home";
        if (skaters(frame, ppSide).length !== 5 || skaters(frame, pkSide).length !== 4) continue;
        powerplays++;
        const pp1 = slotKeys(lineups[ppSide].lineup!.pp1.slots);
        const pk1 = slotKeys(lineups[pkSide].lineup!.pk1.slots);
        expect(missing(pp1, frameKeys(frame, ppSide))).toEqual([]);
        expect(
          missing(pk1, frameKeys(frame, pkSide)).filter((k) => !k.endsWith(`:${e.playerId}`)),
        ).toEqual([]);
      }
    }
    expect(powerplays).toBeGreaterThan(5);
  });

  it("is deterministic and does not mutate the teams", () => {
    const { home, away, run } = play(7, { home: true, away: true });
    const before = JSON.stringify([home, away]);
    const first = JSON.stringify(run());
    expect(JSON.stringify(run()) === first).toBe(true);
    expect(JSON.stringify([home, away])).toBe(before);
  });
});
