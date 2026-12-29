import { useEffect, useRef } from "react";
import type { HighlightClip, TickFrame, TickPlayerState } from "../../engine/types.js";
import { drawRinkScene, type RenderableRinkFrame, type TeamVisualStyle } from "./drawRink.js";

export type PlaybackMode = "key" | "extended" | "full";
export type PlaybackSpeed = 1 | 2 | 4 | 8;

export interface RinkCanvasProps {
  frames: readonly TickFrame[];
  tickRate: number;
  isPlaying: boolean;
  speed: PlaybackSpeed;
  playbackMode: PlaybackMode;
  activeClips: readonly HighlightClip[];
  seekRequest: { tick: number; nonce: number } | null;
  homeTeam: TeamVisualStyle;
  awayTeam: TeamVisualStyle;
  onTickChange: (integerTick: number) => void;
  onPlaybackEnd: () => void;
}

const TELEPORT_SNAP_METERS = 6;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function interpolateFrame(
  frames: readonly TickFrame[],
  tickFloat: number,
  prevMapScratch: Map<string, TickPlayerState>,
): RenderableRinkFrame | null {
  if (frames.length === 0) return null;

  const maxIdx = frames.length - 1;
  const clamped = Math.max(0, Math.min(maxIdx, tickFloat));
  const idx = Math.floor(clamped);
  const frameA = frames[idx]!;
  const frameB = frames[Math.min(maxIdx, idx + 1)]!;
  const alpha = clamped - idx;

  if (idx === maxIdx || alpha <= 0.0001) {
    return frameA;
  }

  // Snap puck without gliding if it jumped > 6m in a single tick (e.g. faceoff reset).
  const puckJump = Math.hypot(frameB.puck.x - frameA.puck.x, frameB.puck.y - frameA.puck.y);
  const puck =
    puckJump > TELEPORT_SNAP_METERS
      ? alpha < 0.5
        ? frameA.puck
        : frameB.puck
      : {
          x: lerp(frameA.puck.x, frameB.puck.x, alpha),
          y: lerp(frameA.puck.y, frameB.puck.y, alpha),
        };

  // Key interpolation strictly by player.id so line changes never morph across different players.
  prevMapScratch.clear();
  for (const p of frameA.players) {
    prevMapScratch.set(p.id, p);
  }

  const players: TickPlayerState[] = frameB.players.map((pB) => {
    const pA = prevMapScratch.get(pB.id);
    if (!pA) {
      return pB;
    }

    const jumpDist = Math.hypot(pB.x - pA.x, pB.y - pA.y);
    if (jumpDist > TELEPORT_SNAP_METERS) {
      return alpha < 0.5 ? pA : pB;
    }

    return {
      id: pB.id,
      team: pB.team,
      slot: pB.slot,
      x: lerp(pA.x, pB.x, alpha),
      y: lerp(pA.y, pB.y, alpha),
      vx: lerp(pA.vx, pB.vx, alpha),
      vy: lerp(pA.vy, pB.vy, alpha),
      hasPuck: alpha < 0.5 ? pA.hasPuck : pB.hasPuck,
      stamina: lerp(pA.stamina, pB.stamina, alpha),
    };
  });

  return {
    puck,
    players,
    homeAttacksRight: frameA.homeAttacksRight,
  };
}

function advanceHighlightTick(
  currentFloat: number,
  deltaTicks: number,
  clips: readonly HighlightClip[],
): { nextTick: number; ended: boolean } {
  if (clips.length === 0) {
    return { nextTick: currentFloat, ended: true };
  }

  // Find active clip containing currentFloat, or the next clip ahead.
  let clipIndex = clips.findIndex(
    (c) => currentFloat >= c.startTick && currentFloat <= c.endTick,
  );
  if (clipIndex === -1) {
    clipIndex = clips.findIndex((c) => c.startTick > currentFloat);
    if (clipIndex === -1) {
      return { nextTick: clips[clips.length - 1]!.endTick, ended: true };
    }
    return { nextTick: clips[clipIndex]!.startTick, ended: false };
  }

  const clip = clips[clipIndex]!;
  const candidate = currentFloat + deltaTicks;
  if (candidate <= clip.endTick) {
    return { nextTick: candidate, ended: false };
  }

  // Jump cleanly to next highlight clip if one exists.
  const nextClip = clips[clipIndex + 1];
  if (nextClip) {
    return { nextTick: nextClip.startTick, ended: false };
  }
  return { nextTick: clip.endTick, ended: true };
}

/**
 * 60 FPS Canvas renderer driven via useRef + requestAnimationFrame.
 * React state is notified only when the integer simulation tick changes (<= 5 Hz).
 */
export function RinkCanvas(props: RinkCanvasProps) {
  const {
    frames,
    tickRate,
    isPlaying,
    speed,
    playbackMode,
    activeClips,
    seekRequest,
    homeTeam,
    awayTeam,
    onTickChange,
    onPlaybackEnd,
  } = props;

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const tickFloatRef = useRef<number>(0);
  const lastEmittedIntTickRef = useRef<number>(-1);
  const prevPlayerMapRef = useRef<Map<string, TickPlayerState>>(new Map());

  // Latest props mirrored into refs so rAF loop runs continuously without React re-renders.
  const stateRef = useRef({
    frames,
    tickRate,
    isPlaying,
    speed,
    playbackMode,
    activeClips,
    homeTeam,
    awayTeam,
    onTickChange,
    onPlaybackEnd,
  });
  stateRef.current = {
    frames,
    tickRate,
    isPlaying,
    speed,
    playbackMode,
    activeClips,
    homeTeam,
    awayTeam,
    onTickChange,
    onPlaybackEnd,
  };

  const renderCurrentFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = sizeRef.current;
    const { frames: f, homeTeam: h, awayTeam: a } = stateRef.current;
    const interpolated = interpolateFrame(f, tickFloatRef.current, prevPlayerMapRef.current);
    if (!interpolated) return;

    drawRinkScene(ctx, width, height, interpolated, h, a);
  };

  // Handle imperative seeks (scrubber, event click, mode switch, Next PP/Highlight, new match).
  useEffect(() => {
    if (!seekRequest) return;
    const maxIdx = Math.max(0, frames.length - 1);
    const clamped = Math.max(0, Math.min(maxIdx, seekRequest.tick));
    tickFloatRef.current = clamped;
    lastEmittedIntTickRef.current = Math.floor(clamped);
    renderCurrentFrame();
  }, [seekRequest, frames]);

  // Keep canvas crisp on HiDPI/Retina displays via ResizeObserver.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const updateCanvasSize = () => {
      const rect = wrapper.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const cssW = Math.max(1, Math.floor(rect.width));
      const cssH = Math.max(1, Math.floor(rect.height));

      sizeRef.current = { width: cssW, height: cssH };
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      renderCurrentFrame();
    };

    updateCanvasSize();
    const observer = new ResizeObserver(updateCanvasSize);
    observer.observe(wrapper);

    return () => observer.disconnect();
  }, []);

  // Re-draw immediately when paused and frames or team colors change.
  useEffect(() => {
    renderCurrentFrame();
  }, [frames, homeTeam, awayTeam]);

  // 60 FPS animation loop via requestAnimationFrame.
  useEffect(() => {
    if (!isPlaying) return;

    let rafId = 0;
    let lastTimestamp: number | null = null;

    const loop = (timestamp: number) => {
      if (lastTimestamp === null) {
        lastTimestamp = timestamp;
      }
      const dtSeconds = Math.min(0.1, (timestamp - lastTimestamp) / 1000);
      lastTimestamp = timestamp;

      const s = stateRef.current;
      if (s.frames.length > 0) {
        const deltaTicks = dtSeconds * s.tickRate * s.speed;
        const maxTick = s.frames.length - 1;
        let ended = false;

        if (s.playbackMode === "full") {
          const next = tickFloatRef.current + deltaTicks;
          if (next >= maxTick) {
            tickFloatRef.current = maxTick;
            ended = true;
          } else {
            tickFloatRef.current = next;
          }
        } else {
          const result = advanceHighlightTick(tickFloatRef.current, deltaTicks, s.activeClips);
          tickFloatRef.current = Math.min(maxTick, result.nextTick);
          ended = result.ended;
        }

        renderCurrentFrame();

        const intTick = Math.floor(tickFloatRef.current);
        if (intTick !== lastEmittedIntTickRef.current) {
          lastEmittedIntTickRef.current = intTick;
          s.onTickChange(intTick);
        }

        if (ended) {
          s.onPlaybackEnd();
          return;
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <div ref={wrapperRef} className="rink-stage">
      <canvas
        ref={canvasRef}
        className="rink-canvas"
        aria-label={`2D-rink mellan ${homeTeam.shortName} och ${awayTeam.shortName}`}
      />
    </div>
  );
}
