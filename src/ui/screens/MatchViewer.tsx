import { useCallback, useMemo, useState } from "react";
import testLeagueRaw from "../../../data/leagues/test-league.json";
import { generateTeamRoster } from "../../engine/league/generateRoster.js";
import { createTeamsFromLeague, parseLeagueDefinition } from "../../engine/league/loadLeague.js";
import { simulateMatch2D } from "../../engine/match/simulateMatch2D.js";
import { createRng } from "../../engine/rng.js";
import type {
  HighlightClip,
  LeagueTeamConfig,
  MatchEvent,
  MatchReplayResult,
  StrengthState,
} from "../../engine/types.js";
import { RinkCanvas, type PlaybackMode, type PlaybackSpeed } from "../rink/RinkCanvas.js";

function formatClock(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatPeriodLabel(period: number, isEnd: boolean, decidedBy: MatchReplayResult["decidedBy"]): string {
  if (isEnd && decidedBy === "SO") return "SO";
  if (period > 3) return "OT";
  return `P${period}`;
}

function strengthBadgeInfo(
  strength: StrengthState,
  homeShort: string,
  awayShort: string,
): { label: string; kind: "even" | "pp-home" | "pp-away" } {
  if (strength === "5v4" || strength === "5v3" || strength === "6v5") {
    return { label: `${strength} PP (${homeShort})`, kind: "pp-home" };
  }
  if (strength === "4v5" || strength === "3v5" || strength === "5v6") {
    return { label: `${strength} PP (${awayShort})`, kind: "pp-away" };
  }
  return { label: strength, kind: "even" };
}

function isPowerplayStrength(strength: StrengthState): boolean {
  return strength === "5v4" || strength === "4v5" || strength === "5v3" || strength === "3v5";
}

function simulateReplay(
  homeConfig: LeagueTeamConfig,
  awayConfig: LeagueTeamConfig,
  baseTeams: ReturnType<typeof createTeamsFromLeague>,
  seed: number,
): MatchReplayResult {
  const homeBase = baseTeams.find((t) => t.id === homeConfig.id) ?? baseTeams[0]!;
  const awayBase = baseTeams.find((t) => t.id === awayConfig.id) ?? baseTeams[1]!;

  const homeGenerated = generateTeamRoster(homeBase, createRng(seed * 31 + 17));
  const awayGenerated = generateTeamRoster(awayBase, createRng(seed * 31 + 53));

  return simulateMatch2D({
    homeTeam: homeGenerated.team,
    awayTeam: awayGenerated.team,
    homePlayers: homeGenerated.players,
    awayPlayers: awayGenerated.players,
    rng: createRng(seed),
  });
}

export function MatchViewer() {
  const league = useMemo(() => parseLeagueDefinition(testLeagueRaw), []);
  const runtimeTeams = useMemo(() => createTeamsFromLeague(league), [league]);
  const teamConfigs = league.teams;

  const [homeTeamId, setHomeTeamId] = useState<string>(() => teamConfigs[0]?.id ?? "");
  const [awayTeamId, setAwayTeamId] = useState<string>(() => teamConfigs[1]?.id ?? "");
  const [seedInput, setSeedInput] = useState<number>(2026);
  const [activeSeed, setActiveSeed] = useState<number>(2026);

  const [replay, setReplay] = useState<MatchReplayResult>(() =>
    simulateReplay(teamConfigs[0]!, teamConfigs[1]!, runtimeTeams, 2026),
  );

  const [currentTick, setCurrentTick] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(2);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>("full");
  const [seekRequest, setSeekRequest] = useState<{ tick: number; nonce: number } | null>({
    tick: 0,
    nonce: 0,
  });

  const homeConfig = useMemo(
    () => teamConfigs.find((t) => t.id === replay.homeTeamId) ?? teamConfigs[0]!,
    [teamConfigs, replay.homeTeamId],
  );
  const awayConfig = useMemo(
    () => teamConfigs.find((t) => t.id === replay.awayTeamId) ?? teamConfigs[1]!,
    [teamConfigs, replay.awayTeamId],
  );

  const activeClips = useMemo<readonly HighlightClip[]>(() => {
    if (playbackMode === "key") {
      return replay.highlights.filter((c) => c.importance >= 4);
    }
    if (playbackMode === "extended") {
      return replay.highlights.filter((c) => c.importance >= 3);
    }
    return [];
  }, [replay.highlights, playbackMode]);

  const logEvents = useMemo(
    () =>
      replay.events.filter(
        (ev) => ev.type === "GOAL" || ev.type === "PENALTY" || (ev.type === "SAVE" && ev.importance >= 3),
      ),
    [replay.events],
  );

  const triggerSeek = useCallback(
    (tick: number) => {
      const maxTick = Math.max(0, replay.frames.length - 1);
      const clamped = Math.max(0, Math.min(maxTick, tick));
      setCurrentTick(clamped);
      setSeekRequest((prev) => ({ tick: clamped, nonce: (prev?.nonce ?? 0) + 1 }));
    },
    [replay.frames.length],
  );

  const runSimulation = (nextHomeId: string, nextAwayId: string, nextSeed: number) => {
    const homeCfg = teamConfigs.find((t) => t.id === nextHomeId) ?? teamConfigs[0]!;
    const awayCfg = teamConfigs.find((t) => t.id === nextAwayId) ?? teamConfigs[1]!;
    const nextReplay = simulateReplay(homeCfg, awayCfg, runtimeTeams, nextSeed);
    setReplay(nextReplay);
    setActiveSeed(nextSeed);
    setIsPlaying(false);
    setCurrentTick(0);
    setSeekRequest((prev) => ({ tick: 0, nonce: (prev?.nonce ?? 0) + 1 }));
  };

  const handleSimulateClick = () => {
    const safeSeed = Number.isFinite(seedInput) ? Math.trunc(seedInput) : 1;
    runSimulation(homeTeamId, awayTeamId, safeSeed);
  };

  const handleRandomSeed = () => {
    const nextSeed = Math.floor(1000 + Math.random() * 90000);
    setSeedInput(nextSeed);
    runSimulation(homeTeamId, awayTeamId, nextSeed);
  };

  const handleHomeChange = (newId: string) => {
    if (newId === awayTeamId) {
      setAwayTeamId(homeTeamId);
    }
    setHomeTeamId(newId);
  };

  const handleAwayChange = (newId: string) => {
    if (newId === homeTeamId) {
      setHomeTeamId(awayTeamId);
    }
    setAwayTeamId(newId);
  };

  const handleModeChange = (mode: PlaybackMode) => {
    setPlaybackMode(mode);
    if (mode !== "full") {
      const targetClips =
        mode === "key"
          ? replay.highlights.filter((c) => c.importance >= 4)
          : replay.highlights.filter((c) => c.importance >= 3);
      if (targetClips.length > 0) {
        const currentOrNext =
          targetClips.find((c) => c.endTick >= currentTick) ?? targetClips[0]!;
        if (currentTick < currentOrNext.startTick || currentTick > currentOrNext.endTick) {
          triggerSeek(currentOrNext.startTick);
        }
      }
    }
  };

  const handlePlayToggle = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }

    const maxTick = Math.max(0, replay.frames.length - 1);
    if (playbackMode === "full") {
      if (currentTick >= maxTick) {
        triggerSeek(0);
      }
    } else if (activeClips.length > 0) {
      const lastEnd = activeClips[activeClips.length - 1]!.endTick;
      if (currentTick >= lastEnd) {
        triggerSeek(activeClips[0]!.startTick);
      }
    }
    setIsPlaying(true);
  };

  const handleJumpNextHighlight = () => {
    const pool = activeClips.length > 0 ? activeClips : replay.highlights;
    if (pool.length === 0) return;
    const next = pool.find((c) => c.startTick > currentTick + 5) ?? pool[0]!;
    triggerSeek(next.startTick);
  };

  const handleJumpNextPowerplay = () => {
    const frames = replay.frames;
    if (frames.length === 0) return;
    let idx = currentTick;
    // Skip past current PP sequence if already inside one.
    while (idx < frames.length && isPowerplayStrength(frames[idx]!.strength)) {
      idx++;
    }
    while (idx < frames.length && !isPowerplayStrength(frames[idx]!.strength)) {
      idx++;
    }
    if (idx >= frames.length) {
      // Wrap around from tick 0.
      idx = frames.findIndex((f) => isPowerplayStrength(f.strength));
    }
    if (idx >= 0) {
      triggerSeek(idx);
    }
  };

  const handleEventClick = (ev: MatchEvent) => {
    const preRollTick = Math.max(0, ev.tick - 3 * replay.tickRate);
    triggerSeek(preRollTick);
  };

  const handleTickChange = useCallback((tick: number) => {
    setCurrentTick(tick);
  }, []);

  const handlePlaybackEnd = useCallback(() => {
    setIsPlaying(false);
  }, []);

  const maxTick = Math.max(0, replay.frames.length - 1);
  const currentFrame = replay.frames[Math.min(currentTick, maxTick)] ?? replay.frames[0];

  // Count shots accumulated up to currentTick for realistic live scoreboard display.
  const liveShots = useMemo(() => {
    let home = 0;
    let away = 0;
    for (const ev of replay.events) {
      if (ev.tick > currentTick) break;
      if (ev.type === "SHOT") {
        if (ev.team === "home") home++;
        else away++;
      }
    }
    return { home, away };
  }, [replay.events, currentTick]);

  const strengthInfo = currentFrame
    ? strengthBadgeInfo(currentFrame.strength, homeConfig.shortName, awayConfig.shortName)
    : { label: "5v5", kind: "even" as const };

  const activeLogIndex = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < logEvents.length; i++) {
      if (logEvents[i]!.tick <= currentTick) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [logEvents, currentTick]);

  return (
    <div className="match-viewer">
      <header className="setup-bar">
        <div className="brand-title">
          <strong>Hockey-Sim v2</strong>
          <span className="league-tag">{league.name}</span>
        </div>

        <div className="setup-controls">
          <label className="field-inline">
            <span>Hemma</span>
            <select value={homeTeamId} onChange={(e) => handleHomeChange(e.target.value)}>
              {teamConfigs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field-inline">
            <span>Borta</span>
            <select value={awayTeamId} onChange={(e) => handleAwayChange(e.target.value)}>
              {teamConfigs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field-inline">
            <span>Seed</span>
            <input
              type="number"
              value={seedInput}
              onChange={(e) => setSeedInput(Number(e.target.value))}
            />
          </label>

          <button type="button" className="btn-secondary" onClick={handleRandomSeed}>
            Slumpa seed
          </button>
          <button type="button" className="btn-primary" onClick={handleSimulateClick}>
            Simulera match
          </button>
        </div>
      </header>

      <section className="scoreboard" aria-label="Resultattavla">
        <div className="team-block team-home">
          <span
            className="jersey-swatch"
            style={{
              backgroundColor: homeConfig.primaryColor,
              borderColor: homeConfig.secondaryColor,
            }}
          />
          <div className="team-meta">
            <span className="team-name">{homeConfig.name}</span>
            <span className="team-shots">Skott: {liveShots.home}</span>
          </div>
          <span className="team-score">{currentFrame?.homeScore ?? 0}</span>
        </div>

        <div className="clock-block">
          <div className="clock-top">
            <span className="period-pill">
              {currentFrame
                ? formatPeriodLabel(currentFrame.period, currentTick >= maxTick, replay.decidedBy)
                : "P1"}
            </span>
            <span className="clock-time">
              {currentFrame ? formatClock(currentFrame.clockSeconds) : "20:00"}
            </span>
          </div>
          <span className={`strength-badge strength-${strengthInfo.kind}`}>
            {strengthInfo.label}
          </span>
          <span className="seed-meta">Seed #{activeSeed}</span>
        </div>

        <div className="team-block team-away">
          <span className="team-score">{currentFrame?.awayScore ?? 0}</span>
          <div className="team-meta team-meta-right">
            <span className="team-name">{awayConfig.name}</span>
            <span className="team-shots">Skott: {liveShots.away}</span>
          </div>
          <span
            className="jersey-swatch jersey-swatch-away"
            style={{
              borderColor: awayConfig.primaryColor,
            }}
          />
        </div>
      </section>

      <main className="viewer-layout">
        <section className="rink-column">
          <RinkCanvas
            frames={replay.frames}
            tickRate={replay.tickRate}
            isPlaying={isPlaying}
            speed={speed}
            playbackMode={playbackMode}
            activeClips={activeClips}
            seekRequest={seekRequest}
            homeTeam={homeConfig}
            awayTeam={awayConfig}
            onTickChange={handleTickChange}
            onPlaybackEnd={handlePlaybackEnd}
          />

          <div className="controls-panel">
            <div className="controls-row">
              <button type="button" className="btn-primary" onClick={handlePlayToggle}>
                {isPlaying ? "Paus" : "Spela"}
              </button>

              <div className="segmented-group" role="group" aria-label="Uppspelningshastighet">
                {([1, 2, 4, 8] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={speed === s ? "seg-btn active" : "seg-btn"}
                    onClick={() => setSpeed(s)}
                  >
                    {s}x
                  </button>
                ))}
              </div>

              <button type="button" className="btn-secondary" onClick={handleJumpNextHighlight}>
                Nästa höjdpunkt
              </button>
              <button type="button" className="btn-secondary" onClick={handleJumpNextPowerplay}>
                Nästa Powerplay
              </button>
            </div>

            <div className="controls-row">
              <input
                type="range"
                className="scrubber"
                min={0}
                max={maxTick}
                value={currentTick}
                aria-label="Tidslinje"
                onChange={(e) => triggerSeek(Number(e.target.value))}
              />
              <span className="tick-readout">
                Tick {currentTick} / {maxTick}
              </span>
            </div>

            <div className="controls-row mode-row">
              <span className="mode-label">Visningsläge:</span>
              <div className="segmented-group" role="group" aria-label="Visningsläge">
                <button
                  type="button"
                  className={playbackMode === "key" ? "seg-btn active" : "seg-btn"}
                  onClick={() => handleModeChange("key")}
                >
                  Endast viktiga händelser
                </button>
                <button
                  type="button"
                  className={playbackMode === "extended" ? "seg-btn active" : "seg-btn"}
                  onClick={() => handleModeChange("extended")}
                >
                  Utökade höjdpunkter
                </button>
                <button
                  type="button"
                  className={playbackMode === "full" ? "seg-btn active" : "seg-btn"}
                  onClick={() => handleModeChange("full")}
                >
                  Hel match
                </button>
              </div>
              {playbackMode !== "full" && (
                <span className="clip-count">{activeClips.length} klipp</span>
              )}
            </div>
          </div>
        </section>

        <aside className="events-sidebar" aria-label="Händelselogg">
          <div className="events-header">
            <h2>Händelselogg</h2>
            <span>{logEvents.length} händelser</span>
          </div>
          <ul className="events-list">
            {logEvents.map((ev, index) => {
              const teamShort = ev.team === "home" ? homeConfig.shortName : awayConfig.shortName;
              const isActive = index === activeLogIndex;
              return (
                <li key={`${ev.tick}-${ev.type}-${index}`}>
                  <button
                    type="button"
                    className={`event-item event-${ev.type.toLowerCase()} ${isActive ? "is-active" : ""}`}
                    onClick={() => handleEventClick(ev)}
                  >
                    <span className="event-meta">
                      <span>
                        {ev.period > 3 ? "OT" : `P${ev.period}`} {formatClock(ev.clockSeconds)}
                      </span>
                      <span className="event-team-pill">{teamShort}</span>
                    </span>
                    <span className="event-desc">{ev.description}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      </main>
    </div>
  );
}
