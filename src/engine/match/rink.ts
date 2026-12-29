/**
 * IIHF-standard rink dimensions and boundary physics (60 m x 30 m, 8.5 m corner radius).
 * See docs/MATCH_ENGINE.md for exact coordinate definitions.
 */
export const RINK_LENGTH = 60;
export const RINK_WIDTH = 30;
export const CORNER_RADIUS = 8.5;

export const HOME_GOAL_LINE_X = 4;
export const LEFT_BLUE_LINE_X = 21;
export const CENTER_LINE_X = 30;
export const RIGHT_BLUE_LINE_X = 39;
export const AWAY_GOAL_LINE_X = 56;
export const GOAL_CENTER_Y = 15;
export const GOAL_CREASE_RADIUS = 1.8;

export interface Point2D {
  x: number;
  y: number;
}

export const FACEOFF_DOTS = {
  center: { x: CENTER_LINE_X, y: GOAL_CENTER_Y },
  homeLeft: { x: 11, y: 8 },
  homeRight: { x: 11, y: 22 },
  neutralHomeLeft: { x: 24, y: 8 },
  neutralHomeRight: { x: 24, y: 22 },
  neutralAwayLeft: { x: 36, y: 8 },
  neutralAwayRight: { x: 36, y: 22 },
  awayLeft: { x: 49, y: 8 },
  awayRight: { x: 49, y: 22 },
} as const;

export function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * Clamp coordinates strictly inside the 60 x 30 m rink including 8.5 m rounded corners.
 * Returns finite coordinates even if inputs are NaN/Infinity.
 */
export function clampToRink(x: number, y: number, margin = 0): Point2D {
  const safeMargin = Math.max(0, Math.min(2, Number.isFinite(margin) ? margin : 0));
  const safeX = Number.isFinite(x) ? x : CENTER_LINE_X;
  const safeY = Number.isFinite(y) ? y : GOAL_CENTER_Y;

  let cx = Math.max(safeMargin, Math.min(RINK_LENGTH - safeMargin, safeX));
  let cy = Math.max(safeMargin, Math.min(RINK_WIDTH - safeMargin, safeY));

  const effectiveRadius = Math.max(0.5, CORNER_RADIUS - safeMargin);
  const cornerCenterX =
    cx < CORNER_RADIUS
      ? CORNER_RADIUS
      : cx > RINK_LENGTH - CORNER_RADIUS
        ? RINK_LENGTH - CORNER_RADIUS
        : null;
  const cornerCenterY =
    cy < CORNER_RADIUS
      ? CORNER_RADIUS
      : cy > RINK_WIDTH - CORNER_RADIUS
        ? RINK_WIDTH - CORNER_RADIUS
        : null;

  if (cornerCenterX !== null && cornerCenterY !== null) {
    const dx = cx - cornerCenterX;
    const dy = cy - cornerCenterY;
    const dist = Math.hypot(dx, dy);
    if (dist > effectiveRadius && dist > 0) {
      const scale = effectiveRadius / dist;
      cx = cornerCenterX + dx * scale;
      cy = cornerCenterY + dy * scale;
    }
  }

  return {
    x: Math.max(0, Math.min(RINK_LENGTH, cx)),
    y: Math.max(0, Math.min(RINK_WIDTH, cy)),
  };
}

/** Check whether a coordinate lies strictly inside the rounded IIHF boards. */
export function isInsideRink(x: number, y: number, tolerance = 1e-6): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (x < -tolerance || x > RINK_LENGTH + tolerance) return false;
  if (y < -tolerance || y > RINK_WIDTH + tolerance) return false;

  const cornerCenterX =
    x < CORNER_RADIUS
      ? CORNER_RADIUS
      : x > RINK_LENGTH - CORNER_RADIUS
        ? RINK_LENGTH - CORNER_RADIUS
        : null;
  const cornerCenterY =
    y < CORNER_RADIUS
      ? CORNER_RADIUS
      : y > RINK_WIDTH - CORNER_RADIUS
        ? RINK_WIDTH - CORNER_RADIUS
        : null;

  if (cornerCenterX !== null && cornerCenterY !== null) {
    return Math.hypot(x - cornerCenterX, y - cornerCenterY) <= CORNER_RADIUS + tolerance;
  }
  return true;
}

/**
 * Advance a moving object by (vx, vy) * dt and reflect velocity smoothly off straight
 * boards and 8.5 m rounded corners while keeping coordinates inside the rink.
 */
export function bounceInRink(
  x: number,
  y: number,
  vx: number,
  vy: number,
  dt: number,
  restitution = 0.72,
  margin = 0.15,
): { x: number; y: number; vx: number; vy: number } {
  const safeVx = Number.isFinite(vx) ? vx : 0;
  const safeVy = Number.isFinite(vy) ? vy : 0;
  let nx = (Number.isFinite(x) ? x : CENTER_LINE_X) + safeVx * dt;
  let ny = (Number.isFinite(y) ? y : GOAL_CENTER_Y) + safeVy * dt;
  let nvx = safeVx;
  let nvy = safeVy;

  if (nx < margin) {
    nx = margin;
    nvx = Math.abs(nvx) * restitution;
  } else if (nx > RINK_LENGTH - margin) {
    nx = RINK_LENGTH - margin;
    nvx = -Math.abs(nvx) * restitution;
  }

  if (ny < margin) {
    ny = margin;
    nvy = Math.abs(nvy) * restitution;
  } else if (ny > RINK_WIDTH - margin) {
    ny = RINK_WIDTH - margin;
    nvy = -Math.abs(nvy) * restitution;
  }

  const effectiveRadius = Math.max(0.5, CORNER_RADIUS - margin);
  const cornerCenterX =
    nx < CORNER_RADIUS
      ? CORNER_RADIUS
      : nx > RINK_LENGTH - CORNER_RADIUS
        ? RINK_LENGTH - CORNER_RADIUS
        : null;
  const cornerCenterY =
    ny < CORNER_RADIUS
      ? CORNER_RADIUS
      : ny > RINK_WIDTH - CORNER_RADIUS
        ? RINK_WIDTH - CORNER_RADIUS
        : null;

  if (cornerCenterX !== null && cornerCenterY !== null) {
    const dx = nx - cornerCenterX;
    const dy = ny - cornerCenterY;
    const dist = Math.hypot(dx, dy);
    if (dist > effectiveRadius && dist > 0) {
      const ux = dx / dist;
      const uy = dy / dist;
      nx = cornerCenterX + ux * effectiveRadius;
      ny = cornerCenterY + uy * effectiveRadius;

      const dot = nvx * ux + nvy * uy;
      if (dot > 0) {
        nvx = (nvx - 2 * dot * ux) * restitution;
        nvy = (nvy - 2 * dot * uy) * restitution;
      }
    }
  }

  const clamped = clampToRink(nx, ny, margin);
  return { x: clamped.x, y: clamped.y, vx: nvx, vy: nvy };
}
