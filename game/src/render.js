// Canvas rendering: the maze board with lantern light and fog, plus the
// explored-map minimap in the side panel. Everything is drawn from state;
// nothing here mutates the run except particle lifetimes.
import { BOARD_W, BOARD_H, paletteFor } from "./config.js";
import { gateOpen } from "./state.js";

export function boardGeometry(run) {
  const pad = 46;
  const cell = Math.floor(Math.min((BOARD_W - pad * 2) / run.maze.cols, (BOARD_H - pad * 2 - 44) / run.maze.rows));
  const w = cell * run.maze.cols, h = cell * run.maze.rows;
  return { cell, ox: (BOARD_W - w) / 2, oy: 64 + (BOARD_H - 64 - h) / 2, w, h };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBoard(ctx, run, now) {
  const pal = paletteFor(run.level);
  const g = boardGeometry(run);
  const { cell } = g;
  ctx.fillStyle = "#0b1020";
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  drawHeader(ctx, run, pal);

  // Floors: explored cells lit, the rest a dark silhouette so the maze
  // shape reads while the route stays to be earned.
  for (const c of run.maze.cells) {
    const x = g.ox + c.x * cell, y = g.oy + c.y * cell;
    const seen = run.explored.has(c.y * run.maze.cols + c.x);
    ctx.fillStyle = seen ? pal.floorSeen : pal.fog;
    ctx.fillRect(x, y, cell, cell);
    if (seen && (c.x + c.y) % 2 === 0) {
      ctx.fillStyle = "rgba(255,255,255,0.035)";
      ctx.fillRect(x, y, cell, cell);
    }
  }
  drawTrail(ctx, run, g);
  drawChalk(ctx, run, g);
  drawPits(ctx, run, g);
  drawEmbers(ctx, run, g, now);
  drawExit(ctx, run, g, now);
  if (run.hintPath && now < run.hintUntil) drawHint(ctx, run, g, now);
  drawWalls(ctx, run, g, pal);
  for (const wisp of run.wisps) drawWisp(ctx, run, g, wisp, now);
  drawPlayer(ctx, run, g, now);
  drawParticles(ctx, run, g);
  drawLanternGlow(ctx, run, g);
  if (run.flash > 0) {
    ctx.fillStyle = `rgba(255,70,50,${0.22 * run.flash})`;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    run.flash = Math.max(0, run.flash - 0.04);
  }
}

function drawHeader(ctx, run, pal) {
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffcf6e";
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText(`Level ${run.level} — ${pal.name}`, 40, 42);
  ctx.font = "italic 17px Georgia, serif";
  ctx.fillStyle = "#cfc6ae";
  const goal = gateOpen(run)
    ? "Gate open — reach the glowing exit!"
    : `Gather ${run.spec.need} embers to unbar the exit gate (${run.embersHeld}/${run.spec.need})`;
  ctx.fillText(goal, 40, 66 - 4);
  ctx.textAlign = "right";
  ctx.font = "bold 24px Georgia, serif";
  ctx.fillStyle = run.timeLeft < 15 ? "#ff7a6e" : "#fff6df";
  ctx.fillText(formatTime(run.timeLeft), BOARD_W - 40, 42);
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function centre(g, x, y) {
  return [g.ox + (x + 0.5) * g.cell, g.oy + (y + 0.5) * g.cell];
}

function drawTrail(ctx, run, g) {
  ctx.fillStyle = "rgba(255,207,110,0.20)";
  for (const t of run.trail) {
    const [x, y] = centre(g, t.x, t.y);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, g.cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawChalk(ctx, run, g) {
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 2;
  for (const k of run.chalk) {
    const cx = k % run.maze.cols, cy = Math.floor(k / run.maze.cols);
    const [x, y] = centre(g, cx, cy);
    const r = g.cell * 0.2;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
    ctx.stroke();
  }
}

function drawPits(ctx, run, g) {
  for (const pit of run.pits) {
    if (!run.explored.has(pit.y * run.maze.cols + pit.x)) continue;
    const [x, y] = centre(g, pit.x, pit.y);
    ctx.fillStyle = pit.sprung ? "#3a2c1c" : "#241a10";
    ctx.beginPath();
    ctx.ellipse(x, y, g.cell * 0.34, g.cell * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8a6b42";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#c9a86a";
    ctx.font = `bold ${Math.round(g.cell * 0.34)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.fillText("~", x, y + g.cell * 0.13);
  }
}

function drawEmbers(ctx, run, g, now) {
  for (const e of run.embers) {
    if (e.taken) continue;
    const seen = run.explored.has(e.y * run.maze.cols + e.x);
    const [x, y] = centre(g, e.x, e.y);
    const pulse = 1 + Math.sin(now / 260 + e.x) * 0.16;
    const glow = ctx.createRadialGradient(x, y, 1, x, y, g.cell * 0.62);
    glow.addColorStop(0, seen ? "rgba(255,180,60,0.75)" : "rgba(255,180,60,0.28)");
    glow.addColorStop(1, "rgba(255,180,60,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - g.cell * 0.62, y - g.cell * 0.62, g.cell * 1.24, g.cell * 1.24);
    ctx.fillStyle = "#ffb03c";
    ctx.beginPath();
    ctx.moveTo(x, y - g.cell * 0.3 * pulse);
    ctx.quadraticCurveTo(x + g.cell * 0.2, y, x, y + g.cell * 0.26);
    ctx.quadraticCurveTo(x - g.cell * 0.2, y, x, y - g.cell * 0.3 * pulse);
    ctx.fill();
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath();
    ctx.arc(x, y + g.cell * 0.05, g.cell * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawExit(ctx, run, g, now) {
  const [x, y] = centre(g, run.exit.x, run.exit.y);
  const open = gateOpen(run);
  const pulse = 0.75 + Math.sin(now / 300) * 0.25;
  const glow = ctx.createRadialGradient(x, y, 1, x, y, g.cell * 1.15);
  glow.addColorStop(0, open ? `rgba(120,255,170,${0.65 * pulse})` : "rgba(255,120,90,0.4)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - g.cell * 1.15, y - g.cell * 1.15, g.cell * 2.3, g.cell * 2.3);
  const w = g.cell * 0.84, h = g.cell * 0.82;
  ctx.fillStyle = open ? "#1f7a4d" : "#6e3a2e";
  roundRect(ctx, x - w / 2, y - h / 2, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = open ? "#8dffb8" : "#ff9a7a";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#fff6df";
  ctx.font = `bold ${Math.round(g.cell * (open ? 0.26 : 0.34))}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.fillText(open ? "EXIT" : "🔒", x, y + g.cell * 0.1);
  if (!open) {
    ctx.font = `bold ${Math.round(g.cell * 0.26)}px Georgia, serif`;
    ctx.fillStyle = "#ffb03c";
    ctx.fillText(`${run.embersHeld}/${run.spec.need} 🔥`, x, y - h / 2 - 5);
  }
}

function drawHint(ctx, run, g, now) {
  const fade = Math.min(1, (run.hintUntil - now) / 600);
  ctx.fillStyle = `rgba(140,220,255,${0.9 * fade})`;
  run.hintPath.forEach((c, i) => {
    const [x, y] = centre(g, c.x, c.y);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, g.cell * 0.08) * (1 + Math.sin(now / 150 - i) * 0.3), 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawWalls(ctx, run, g, pal) {
  const t = Math.max(4, g.cell * 0.16);
  for (const c of run.maze.cells) {
    const x = g.ox + c.x * g.cell, y = g.oy + c.y * g.cell;
    const seen = run.explored.has(c.y * run.maze.cols + c.x);
    ctx.fillStyle = seen ? pal.wall : "#1c2438";
    if (c.walls.n) ctx.fillRect(x - t / 2, y - t / 2, g.cell + t, t);
    if (c.walls.w) ctx.fillRect(x - t / 2, y - t / 2, t, g.cell + t);
    if (c.y === run.maze.rows - 1 && c.walls.s) ctx.fillRect(x - t / 2, y + g.cell - t / 2, g.cell + t, t);
    if (c.x === run.maze.cols - 1 && c.walls.e) ctx.fillRect(x + g.cell - t / 2, y - t / 2, t, g.cell + t);
    if (seen) {
      ctx.fillStyle = pal.wallTop;
      if (c.walls.n) ctx.fillRect(x - t / 2, y - t / 2, g.cell + t, Math.max(2, t * 0.35));
      if (c.walls.w) ctx.fillRect(x - t / 2, y - t / 2, Math.max(2, t * 0.35), g.cell + t);
    }
  }
  ctx.strokeStyle = "#d9a441";
  ctx.lineWidth = 3;
  ctx.strokeRect(g.ox - 3, g.oy - 3, g.w + 6, g.h + 6);
}

function drawWisp(ctx, run, g, wisp, now) {
  if (!run.explored.has(wisp.y * run.maze.cols + wisp.x)) return;
  const [x, y] = centre(g, wisp.px, wisp.py);
  const bob = Math.sin(now / 220 + wisp.home.x) * g.cell * 0.06;
  const glow = ctx.createRadialGradient(x, y + bob, 1, x, y + bob, g.cell * 0.7);
  glow.addColorStop(0, "rgba(150,200,255,0.8)");
  glow.addColorStop(1, "rgba(150,200,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - g.cell * 0.7, y + bob - g.cell * 0.7, g.cell * 1.4, g.cell * 1.4);
  ctx.fillStyle = "#cfe6ff";
  ctx.beginPath();
  ctx.arc(x, y + bob, g.cell * 0.24, Math.PI, 0);
  ctx.lineTo(x + g.cell * 0.24, y + bob + g.cell * 0.3);
  ctx.lineTo(x + g.cell * 0.08, y + bob + g.cell * 0.18);
  ctx.lineTo(x - g.cell * 0.08, y + bob + g.cell * 0.3);
  ctx.lineTo(x - g.cell * 0.24, y + bob + g.cell * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#16213d";
  ctx.beginPath();
  ctx.arc(x - g.cell * 0.09, y + bob - g.cell * 0.02, g.cell * 0.045, 0, Math.PI * 2);
  ctx.arc(x + g.cell * 0.09, y + bob - g.cell * 0.02, g.cell * 0.045, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, run, g, now) {
  const p = run.player;
  let [x, y] = centre(g, p.px, p.py);
  if (p.bump > 0) {
    const shake = Math.sin(now / 18) * 3 * p.bump;
    if (p.facing === "left" || p.facing === "right") x += shake; else y += shake;
    p.bump = Math.max(0, p.bump - 0.09);
  }
  const r = g.cell * 0.3;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.95, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c0392b";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffe08a";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Hood point and eyes look toward the facing direction.
  const look = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[p.facing];
  ctx.fillStyle = "#8e2a20";
  ctx.beginPath();
  ctx.moveTo(x - look[1] * r * 0.7, y + look[0] * r * 0.7);
  ctx.lineTo(x + look[1] * r * 0.7, y - look[0] * r * 0.7);
  ctx.lineTo(x - look[0] * r * 1.25, y - look[1] * r * 1.25);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff6df";
  ctx.beginPath();
  ctx.arc(x + look[0] * r * 0.35 - look[1] * r * 0.3, y + look[1] * r * 0.35 + look[0] * r * 0.3, r * 0.16, 0, Math.PI * 2);
  ctx.arc(x + look[0] * r * 0.35 + look[1] * r * 0.3, y + look[1] * r * 0.35 - look[0] * r * 0.3, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  // The lantern itself, held out front.
  const lx = x + look[0] * r * 1.15, ly = y + look[1] * r * 1.15;
  ctx.fillStyle = "#ffcf6e";
  roundRect(ctx, lx - r * 0.28, ly - r * 0.36, r * 0.56, r * 0.72, 3);
  ctx.fill();
  ctx.strokeStyle = "#7a5510";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawLanternGlow(ctx, run, g) {
  const [x, y] = centre(g, run.player.px, run.player.py);
  const glow = ctx.createRadialGradient(x, y, g.cell * 0.4, x, y, g.cell * 3.4);
  glow.addColorStop(0, "rgba(255,200,90,0.20)");
  glow.addColorStop(1, "rgba(255,200,90,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - g.cell * 3.4, y - g.cell * 3.4, g.cell * 6.8, g.cell * 6.8);
}

export function burst(run, x, y, colour) {
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    run.particles.push({
      x, y, vx: Math.cos(angle) * (0.02 + Math.random() * 0.03),
      vy: Math.sin(angle) * (0.02 + Math.random() * 0.03) - 0.02,
      life: 1, colour,
    });
  }
}

function drawParticles(ctx, run, g) {
  run.particles = run.particles.filter((pt) => pt.life > 0);
  for (const pt of run.particles) {
    pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.0015; pt.life -= 0.03;
    const [x, y] = centre(g, pt.x, pt.y);
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.colour;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, g.cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Minimap: only explored cells are drawn, so it visibly fills as you walk.
export function drawMinimap(ctx, run) {
  const W = 300, H = 188;
  ctx.fillStyle = "#080d1e";
  ctx.fillRect(0, 0, W, H);
  const cell = Math.min((W - 16) / run.maze.cols, (H - 16) / run.maze.rows);
  const ox = (W - cell * run.maze.cols) / 2, oy = (H - cell * run.maze.rows) / 2;
  for (const c of run.maze.cells) {
    if (!run.explored.has(c.y * run.maze.cols + c.x)) continue;
    const x = ox + c.x * cell, y = oy + c.y * cell;
    ctx.fillStyle = "#2c3a63";
    ctx.fillRect(x, y, cell, cell);
    ctx.fillStyle = "#8fa3d9";
    if (c.walls.n) ctx.fillRect(x, y, cell, 2);
    if (c.walls.w) ctx.fillRect(x, y, 2, cell);
    if (c.walls.s) ctx.fillRect(x, y + cell - 2, cell, 2);
    if (c.walls.e) ctx.fillRect(x + cell - 2, y, 2, cell);
  }
  const dot = (cx, cy, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const e of run.embers)
    if (!e.taken && run.explored.has(e.y * run.maze.cols + e.x)) dot(e.x, e.y, "#ffb03c", 3.5);
  dot(run.exit.x, run.exit.y, gateOpen(run) ? "#51ff9a" : "#ff7a6e", 4.5);
  dot(run.player.x, run.player.y, "#ffffff", 4);
  ctx.strokeStyle = "#d9a441";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + (run.player.x + 0.5) * cell, oy + (run.player.y + 0.5) * cell, 6.5, 0, Math.PI * 2);
  ctx.stroke();
}
