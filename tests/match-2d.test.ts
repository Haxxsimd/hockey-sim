import { describe, expect, it } from "vitest";
import { generateTeamRoster } from "../src/engine/league/generateRoster.js";
import { getSkaterAnchors } from "../src/engine/match/formations.js";
import { isInsideRink } from "../src/engine/match/rink.js";
import { TICK_RATE_HZ, simulateMatch2D } from "../src/engine/match/simulateMatch2D.js";
import { createRng } from "../src/engine/rng.js";
import type { Team } from "../src/engine/types.js";

function makeTeam(id: string, shortName: string, reputation = 50): Team {
  return {
    id,
    leagueId: "test",
    name: `Team ${shortName}`,
    shortName,
    primaryColor: "#111111",
    secondaryColor: "#FFFFFF",
    reputation,
    budget: 750000,
    arenaCapacity: 3000,
    playerIds: [],
  };
}

describe("2D 5 Hz match engine (Phase 2A)", () => {
  it("is deterministic for identical seeds (frames, events, highlights, score)", () => {
    const home = generateTeamRoster(makeTeam("home", "HOM"), createRng(11));
    const away = generateTeamRoster(makeTeam("away", "AWY"), createRng(22));

    const runA = simulateMatch2D({
      homeTeam: home.team,
      awayTeam: away.team,
      homePlayers: home.players,
      awayPlayers: away.players,
      rng: createRng(777),
      periods: 1,
      periodSeconds: 180,
    });

    const runB = simulateMatch2D({
      homeTeam: home.team,
      awayTeam: away.team,
      homePlayers: home.players,
      awayPlayers: away.players,
      rng: createRng(777),
      periods: 1,
      periodSeconds: 180,
    });

    expect(runA).toEqual(runB);
    expect(runA.tickRate).toBe(TICK_RATE_HZ);
    expect(runA.frames.length).toBeGreaterThanOrEqual(180 * TICK_RATE_HZ);
  });

  it("keeps all players and puck strictly inside 60x30m rounded rink across 100 runs with contiguous ticks", () => {
    let violations = 0;

    for (let i = 0; i < 100; i++) {
      const home = generateTeamRoster(makeTeam("home", "HOM"), createRng(100 + i));
      const away = generateTeamRoster(makeTeam("away", "AWY"), createRng(200 + i));

      const replay = simulateMatch2D({
        homeTeam: home.team,
        awayTeam: away.team,
        homePlayers: home.players,
        awayPlayers: away.players,
        rng: createRng(300 + i),
        periods: 1,
        periodSeconds: 180,
      });

      for (let f = 0; f < replay.frames.length; f++) {
        const frame = replay.frames[f]!;
        if (
          frame.tick !== f ||
          frame.homeAttacksRight !== true ||
          !Number.isFinite(frame.puck.x) ||
          !Number.isFinite(frame.puck.y) ||
          !isInsideRink(frame.puck.x, frame.puck.y, 1e-4)
        ) {
          violations++;
        }

        for (const p of frame.players) {
          if (
            !Number.isFinite(p.x) ||
            !Number.isFinite(p.y) ||
            !Number.isFinite(p.vx) ||
            !Number.isFinite(p.vy) ||
            !isInsideRink(p.x, p.y, 1e-4)
          ) {
            violations++;
          }
        }
      }
    }

    expect(violations).toBe(0);
    // 100 matches take ~2 s locally but over 5 s (Vitest's default limit) on a slow CI runner.
  }, 30_000);

  it("positions 5v4 powerplay in a 1-3-1 offensive-zone shape against a shifting 4-player boxplay", () => {
    // 1) Direct formation anchor check
    const ppAnchors = getSkaterAnchors({
      side: "home",
      homeAttacksRight: true,
      phase: "OFFENSE",
      manpower: "PP",
      puck: { x: 46, y: 8 },
      faceoffDot: { x: 30, y: 15 },
      skaterSlots: ["LD", "LW", "RW", "C", "RD"],
    });

    expect(ppAnchors).toHaveLength(5);
    // All 5 PP skaters in offensive zone (x >= 39)
    expect(ppAnchors.every((pt) => pt.x >= 39)).toBe(true);
    // Blue-line QB (index 0) near blue line, Net-front (index 4) near goal crease
    expect(ppAnchors[0]!.x).toBeLessThan(43);
    expect(ppAnchors[4]!.x).toBeGreaterThan(52);
    // Two flanks on opposite sides of center line y = 15
    expect(ppAnchors[1]!.y).toBeLessThan(10);
    expect(ppAnchors[2]!.y).toBeGreaterThan(20);
    // Bumper in slot near middle y
    expect(Math.abs(ppAnchors[3]!.y - 15)).toBeLessThan(2);

    // 2) Boxplay box shifts toward puck side (y = 6 vs y = 24)
    const pkTopPuck = getSkaterAnchors({
      side: "away",
      homeAttacksRight: true,
      phase: "DEFENSE",
      manpower: "PK",
      puck: { x: 46, y: 6 },
      faceoffDot: { x: 30, y: 15 },
      skaterSlots: ["LD", "RD", "C", "LW"],
    });
    const pkBottomPuck = getSkaterAnchors({
      side: "away",
      homeAttacksRight: true,
      phase: "DEFENSE",
      manpower: "PK",
      puck: { x: 46, y: 24 },
      faceoffDot: { x: 30, y: 15 },
      skaterSlots: ["LD", "RD", "C", "LW"],
    });

    expect(pkTopPuck).toHaveLength(4);
    expect(pkTopPuck.every((pt) => pt.x >= 43 && pt.x <= 54)).toBe(true);
    const avgYTop = pkTopPuck.reduce((s, p) => s + p.y, 0) / 4;
    const avgYBottom = pkBottomPuck.reduce((s, p) => s + p.y, 0) / 4;
    expect(avgYBottom).toBeGreaterThan(avgYTop + 2);

    // 3) Live 2D match check: verify 5v4 frames occur and place PP/PK players in OZ
    const home = generateTeamRoster(makeTeam("home", "HOM"), createRng(401));
    const away = generateTeamRoster(makeTeam("away", "AWY"), createRng(402));
    const replay = simulateMatch2D({
      homeTeam: home.team,
      awayTeam: away.team,
      homePlayers: home.players,
      awayPlayers: away.players,
      rng: createRng(403),
    });

    const settled5v4 = replay.frames.find(
      (f) => f.strength === "5v4" && f.puck.x >= 41 && f.players.filter((p) => p.team === "home" && p.slot !== "G" && p.x >= 38).length >= 4,
    );
    expect(settled5v4).toBeDefined();
    if (settled5v4) {
      const homeSkaters = settled5v4.players.filter((p) => p.team === "home" && p.slot !== "G");
      const awaySkaters = settled5v4.players.filter((p) => p.team === "away" && p.slot !== "G");
      expect(homeSkaters).toHaveLength(5);
      expect(awaySkaters).toHaveLength(4);
    }
  });

  it.each([
    { slots: ["LD", "RD", "C", "LW"] as const },
    { slots: ["C", "LW", "LD", "RD"] as const },
  ])("puts forwards high and defensemen low in the boxplay box for slot order $slots", ({ slots }) => {
    const anchors = getSkaterAnchors({
      side: "home",
      homeAttacksRight: true,
      phase: "DEFENSE",
      manpower: "PK",
      puck: { x: 12, y: 15 },
      faceoffDot: { x: 30, y: 15 },
      skaterSlots: slots,
    });
    const at = (slot: (typeof slots)[number]) => anchors[slots.indexOf(slot as never)]!;

    // Home defends x = 4, so a higher x is further from its own net.
    expect(Math.min(at("C").x, at("LW").x)).toBeGreaterThan(Math.max(at("LD").x, at("RD").x) + 4);
    // One player on each side of the box, both high and low.
    expect(at("LW").y).toBeLessThan(15);
    expect(at("C").y).toBeGreaterThan(15);
    expect(at("LD").y).toBeLessThan(15);
    expect(at("RD").y).toBeGreaterThan(15);
  });

  it.each([
    { slots: ["LD", "LW", "RW", "C", "RD"] as const },
    { slots: ["C", "LW", "RW", "LD", "RD"] as const },
  ])("keeps powerplay roles during the breakout for slot order $slots", ({ slots }) => {
    const anchors = getSkaterAnchors({
      side: "home",
      homeAttacksRight: true,
      phase: "TRANSITION",
      manpower: "PP",
      puck: { x: 20, y: 15 },
      faceoffDot: { x: 30, y: 15 },
      skaterSlots: slots,
    });
    const at = (slot: (typeof slots)[number]) => anchors[slots.indexOf(slot as never)]!;

    // Point (LD) trails everyone, net-front (RD) leads the entry, bumper (C) is in between.
    for (const slot of ["LW", "RW", "C", "RD"] as const) {
      expect(at("LD").x).toBeLessThan(at(slot).x);
    }
    for (const slot of ["LW", "RW", "C", "LD"] as const) {
      expect(at("RD").x).toBeGreaterThan(at(slot).x);
    }
    expect(at("LW").y).toBeLessThan(10);
    expect(at("RW").y).toBeGreaterThan(20);
  });

  it("generates chronologically sorted, non-overlapping HighlightClip[] mapped directly to frames", () => {
    const home = generateTeamRoster(makeTeam("home", "HOM"), createRng(51));
    const away = generateTeamRoster(makeTeam("away", "AWY"), createRng(52));

    const replay = simulateMatch2D({
      homeTeam: home.team,
      awayTeam: away.team,
      homePlayers: home.players,
      awayPlayers: away.players,
      rng: createRng(53),
    });

    const importantEvents = replay.events.filter(
      (e) => (e.type === "GOAL" || e.type === "PENALTY") && e.importance >= 3,
    );
    expect(importantEvents.length).toBeGreaterThan(0);
    expect(replay.highlights.length).toBeGreaterThan(0);

    for (let i = 0; i < replay.highlights.length; i++) {
      const clip = replay.highlights[i]!;
      expect(clip.startTick).toBeGreaterThanOrEqual(0);
      expect(clip.endTick).toBeGreaterThanOrEqual(clip.startTick);
      expect(clip.endTick).toBeLessThan(replay.frames.length);
      expect(replay.frames[clip.startTick]?.tick).toBe(clip.startTick);
      expect(replay.frames[clip.endTick]?.tick).toBe(clip.endTick);

      if (i > 0) {
        const prev = replay.highlights[i - 1]!;
        expect(clip.startTick).toBeGreaterThan(prev.endTick);
      }
    }

    // Every goal event tick must be covered by some highlight clip with importance >= 4.
    const goals = replay.events.filter((e) => e.type === "GOAL");
    for (const goal of goals) {
      const covering = replay.highlights.find(
        (c) => goal.tick >= c.startTick && goal.tick <= c.endTick,
      );
      expect(covering).toBeDefined();
      expect(covering!.importance).toBeGreaterThanOrEqual(4);
    }
  });

  it("sanity-checks a full 60-minute 2D match within realistic hockey ranges", () => {
    const home = generateTeamRoster(makeTeam("home", "HOM", 50), createRng(801));
    const away = generateTeamRoster(makeTeam("away", "AWY", 50), createRng(802));

    const replay = simulateMatch2D({
      homeTeam: home.team,
      awayTeam: away.team,
      homePlayers: home.players,
      awayPlayers: away.players,
      rng: createRng(803),
    });

    expect(replay.frames.length).toBeGreaterThanOrEqual(18000);
    expect(replay.homeScore).not.toBe(replay.awayScore);
    expect(replay.stats.home.shots).toBeGreaterThanOrEqual(15);
    expect(replay.stats.home.shots).toBeLessThanOrEqual(55);
    expect(replay.stats.away.shots).toBeGreaterThanOrEqual(15);
    expect(replay.stats.away.shots).toBeLessThanOrEqual(55);
    expect(replay.homeScore).toBeLessThanOrEqual(9);
    expect(replay.awayScore).toBeLessThanOrEqual(9);
  });
});
