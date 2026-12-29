import {
  AWAY_GOAL_LINE_X,
  CENTER_LINE_X,
  CORNER_RADIUS,
  FACEOFF_DOTS,
  GOAL_CENTER_Y,
  GOAL_CREASE_RADIUS,
  HOME_GOAL_LINE_X,
  LEFT_BLUE_LINE_X,
  RIGHT_BLUE_LINE_X,
  RINK_LENGTH,
  RINK_WIDTH,
} from "../../engine/match/rink.js";
import type { LeagueTeamConfig, TickPlayerState } from "../../engine/types.js";

export type TeamVisualStyle = Pick<
  LeagueTeamConfig,
  "shortName" | "primaryColor" | "secondaryColor"
>;

export interface RenderableRinkFrame {
  puck: { x: number; y: number };
  players: readonly TickPlayerState[];
  homeAttacksRight: boolean;
}

function traceRoundedRink(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function drawFaceoffCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCreaseAndGoal(
  ctx: CanvasRenderingContext2D,
  goalLineX: number,
  facesRight: boolean,
): void {
  const dir = facesRight ? 1 : -1;

  // Blue goal crease
  ctx.save();
  ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
  ctx.strokeStyle = "#dc2626";
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  if (facesRight) {
    ctx.arc(goalLineX, GOAL_CENTER_Y, GOAL_CREASE_RADIUS, -Math.PI / 2, Math.PI / 2, false);
  } else {
    ctx.arc(goalLineX, GOAL_CENTER_Y, GOAL_CREASE_RADIUS, Math.PI / 2, -Math.PI / 2, false);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Goal net frame (1.83m wide cage)
  const netDepth = 1.05;
  const halfGoalWidth = 0.92;
  ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
  ctx.strokeStyle = "#dc2626";
  ctx.lineWidth = 0.16;
  ctx.beginPath();
  ctx.rect(
    facesRight ? goalLineX - netDepth : goalLineX,
    GOAL_CENTER_Y - halfGoalWidth,
    netDepth,
    halfGoalWidth * 2,
  );
  ctx.fill();
  ctx.stroke();

  // Goal posts
  ctx.fillStyle = "#b91c1c";
  for (const py of [GOAL_CENTER_Y - halfGoalWidth, GOAL_CENTER_Y + halfGoalWidth]) {
    ctx.beginPath();
    ctx.arc(goalLineX + dir * 0.04, py, 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  player: TickPlayerState,
  homeTeam: TeamVisualStyle,
  awayTeam: TeamVisualStyle,
): void {
  const isHome = player.team === "home";
  const radius = player.slot === "G" ? 1.12 : 1.02;

  ctx.save();

  // Drop shadow on ice
  ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
  ctx.beginPath();
  ctx.arc(player.x + 0.1, player.y + 0.15, radius, 0, Math.PI * 2);
  ctx.fill();

  // Puck carrier halo
  if (player.hasPuck) {
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 0.34;
    ctx.beginPath();
    ctx.arc(player.x, player.y, radius + 0.36, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Jersey circle: Home filled primaryColor; Away classic light jersey with thick primaryColor border
  ctx.beginPath();
  ctx.arc(player.x, player.y, radius, 0, Math.PI * 2);
  if (isHome) {
    ctx.fillStyle = homeTeam.primaryColor;
    ctx.fill();
    ctx.strokeStyle = homeTeam.secondaryColor;
    ctx.lineWidth = 0.18;
    ctx.stroke();
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = awayTeam.primaryColor;
    ctx.lineWidth = 0.3;
    ctx.stroke();
  }

  // Subtle stamina ring along outer bottom edge (skaters only)
  if (player.slot !== "G") {
    const pct = Math.max(0, Math.min(1, player.stamina / 100));
    const staminaColor = pct > 0.65 ? "#10b981" : pct > 0.4 ? "#f59e0b" : "#ef4444";
    ctx.strokeStyle = staminaColor;
    ctx.lineWidth = 0.17;
    ctx.beginPath();
    const startAngle = Math.PI * 0.2;
    const sweep = Math.PI * 0.6 * pct;
    ctx.arc(player.x, player.y, radius + 0.16, startAngle, startAngle + sweep);
    ctx.stroke();
  }

  // Slot label (G, LD, RD, C, LW, RW)
  ctx.fillStyle = isHome ? homeTeam.secondaryColor : awayTeam.primaryColor;
  ctx.font = `700 ${player.slot.length > 1 ? 0.72 : 0.85}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(player.slot, player.x, player.y + 0.04);

  ctx.restore();
}

/**
 * Draw a complete IIHF 60 x 30 m rink and the active players + puck into a CSS-pixel canvas.
 */
export function drawRinkScene(
  ctx: CanvasRenderingContext2D,
  cssWidth: number,
  cssHeight: number,
  frame: RenderableRinkFrame,
  homeTeam: TeamVisualStyle,
  awayTeam: TeamVisualStyle,
): void {
  if (cssWidth <= 0 || cssHeight <= 0) return;

  ctx.clearRect(0, 0, cssWidth, cssHeight);

  const pad = 10;
  const availW = Math.max(10, cssWidth - pad * 2);
  const availH = Math.max(10, cssHeight - pad * 2);
  const scale = Math.min(availW / RINK_LENGTH, availH / RINK_WIDTH);

  const offsetX = (cssWidth - RINK_LENGTH * scale) / 2;
  const offsetY = (cssHeight - RINK_WIDTH * scale) / 2;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // Ice surface clipped to rounded IIHF rink
  ctx.save();
  traceRoundedRink(ctx, 0, 0, RINK_LENGTH, RINK_WIDTH, CORNER_RADIUS);
  ctx.fillStyle = "#f4f9fd";
  ctx.fill();
  ctx.clip();

  // Subtle zone shading
  ctx.fillStyle = "rgba(186, 230, 253, 0.14)";
  ctx.fillRect(0, 0, LEFT_BLUE_LINE_X, RINK_WIDTH);
  ctx.fillRect(RIGHT_BLUE_LINE_X, 0, RINK_LENGTH - RIGHT_BLUE_LINE_X, RINK_WIDTH);

  // Goal lines
  ctx.strokeStyle = "#dc2626";
  ctx.lineWidth = 0.16;
  for (const gx of [HOME_GOAL_LINE_X, AWAY_GOAL_LINE_X]) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, RINK_WIDTH);
    ctx.stroke();
  }

  // Blue lines
  ctx.strokeStyle = "#1d4ed8";
  ctx.lineWidth = 0.34;
  for (const bx of [LEFT_BLUE_LINE_X, RIGHT_BLUE_LINE_X]) {
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx, RINK_WIDTH);
    ctx.stroke();
  }

  // Center red line
  ctx.strokeStyle = "#dc2626";
  ctx.lineWidth = 0.34;
  ctx.beginPath();
  ctx.moveTo(CENTER_LINE_X, 0);
  ctx.lineTo(CENTER_LINE_X, RINK_WIDTH);
  ctx.stroke();

  // Center circle & dot
  drawFaceoffCircle(ctx, FACEOFF_DOTS.center.x, FACEOFF_DOTS.center.y, 4.5, "#1d4ed8");

  // Four endzone faceoff circles
  for (const dot of [
    FACEOFF_DOTS.homeLeft,
    FACEOFF_DOTS.homeRight,
    FACEOFF_DOTS.awayLeft,
    FACEOFF_DOTS.awayRight,
  ]) {
    drawFaceoffCircle(ctx, dot.x, dot.y, 4.5, "#dc2626");
  }

  // Four neutral-zone faceoff dots
  ctx.fillStyle = "#dc2626";
  for (const dot of [
    FACEOFF_DOTS.neutralHomeLeft,
    FACEOFF_DOTS.neutralHomeRight,
    FACEOFF_DOTS.neutralAwayLeft,
    FACEOFF_DOTS.neutralAwayRight,
  ]) {
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, 0.32, 0, Math.PI * 2);
    ctx.fill();
  }

  // Goal creases & nets
  drawCreaseAndGoal(ctx, HOME_GOAL_LINE_X, true);
  drawCreaseAndGoal(ctx, AWAY_GOAL_LINE_X, false);

  // Subtle attack-direction label watermark near center ice
  ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
  ctx.font = "600 0.9px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    frame.homeAttacksRight ? `${homeTeam.shortName} →` : `← ${homeTeam.shortName}`,
    CENTER_LINE_X,
    2.1,
  );

  ctx.restore(); // end ice clip

  // Outer rink boards
  traceRoundedRink(ctx, 0, 0, RINK_LENGTH, RINK_WIDTH, CORNER_RADIUS);
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 0.38;
  ctx.stroke();

  // Players
  for (const player of frame.players) {
    drawPlayer(ctx, player, homeTeam, awayTeam);
  }

  // Puck
  ctx.save();
  ctx.fillStyle = "#090d16";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  ctx.arc(frame.puck.x, frame.puck.y, 0.44, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}
