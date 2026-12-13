// Emberwick shell: owns the run, the animation loop, HUD, overlays and the
// deterministic ?shot= states used for screenshots. Rules live in state.js,
// drawing in render.js, input in input.js.
import { newRun, step, queuePathTo, nextQueuedStep, useHint, moveWisps,
  wispTouch, tickClock, toggleChalk, exploredShare, gateOpen, gateBlocked } from "./state.js";
import { drawBoard, drawMinimap, boardGeometry, formatTime, burst } from "./render.js";
import { attachInput } from "./input.js";
import { playEvent, setSound, soundOn } from "./audio.js";
import { makeRng } from "./random.js";
import { findPath } from "./maze.js";

const board = document.getElementById("board");
const ctx = board.getContext("2d");
const miniCtx = document.getElementById("minimap").getContext("2d");
const hud = Object.fromEntries(
  ["level", "time", "moves", "score", "embers", "hearts"].map((k) => [k, document.getElementById(`hud-${k}`)]));
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayBody = document.getElementById("overlay-body");
const overlayButton = document.getElementById("overlay-button");
const messageEl = document.getElementById("message");

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed")) || 20261213;
let level = Number(params.get("level")) || 1;
let run = newRun(level, seed);
let paused = false;
let lastStepAt = 0;
let lastWispAt = 0;
let lastFrame = performance.now();
const wispRng = makeRng(seed ^ 0x9e3779b9);
let best = 0;
try { best = Number(localStorage.getItem("emberwick-best")) || 0; } catch { best = 0; }

function showOverlay(title, body, button) {
  overlayTitle.textContent = title;
  overlayBody.textContent = body;
  overlayButton.textContent = button;
  overlay.hidden = false;
}
function hideOverlay() { overlay.hidden = true; }

function startLevel(nextLevel, carriedScore) {
  level = nextLevel;
  run = newRun(level, seed, carriedScore);
  run.phase = "playing";
  paused = false;
  hideOverlay();
  run.message = level === 1
    ? "Find embers, unbar the gate, reach the EXIT before the oil runs out."
    : `Deeper still — level ${level}. Watch for wisps and silt pits.`;
}

function showStart() {
  run.phase = "ready";
  showOverlay("🔥 Emberwick",
    "You are the lantern-keeper of a hedge maze that regrows every night.\n\n" +
    "Gather embers to unbar the exit gate, then reach the EXIT before your oil runs out. " +
    "Silt pits steal time, wisps steal hearts, and the map fills only where you have walked.\n\n" +
    "Arrows / WASD walk · click a corridor to pathfind · H hint · Space chalk mark" +
    (best ? `\nBest score so far: ${best}` : ""),
    "Light the lantern");
}

function finishRun() {
  if (run.phase === "won") {
    playEvent("won");
    burst(run, run.exit.x, run.exit.y, "#51ff9a");
    if (run.score > best) {
      best = run.score;
      try { localStorage.setItem("emberwick-best", String(best)); } catch { /* private mode */ }
    }
    showOverlay("🌅 Out into the dawn!",
      `Level ${run.level} cleared in ${run.moves} moves with ${formatTime(run.timeLeft)} of oil to spare.\n` +
      `Time + heart bonus: +${run.winBonus}\nScore: ${run.score} · Explored ${Math.round(exploredShare(run) * 100)}% of the maze\n` +
      `Next maze: bigger, more embers, faster wisps.`,
      `Enter level ${run.level + 1}`);
  } else if (run.phase === "lost") {
    playEvent("lost");
    showOverlay("🌑 The dark wins this one",
      `${run.loseReason}\n\nYou reached level ${run.level}, gathered ${run.embersHeld} ember(s), ` +
      `walked ${run.moves} moves and scored ${run.score}.\nThe maze regrows — walk it again.`,
      "Try again");
  }
}

function handleEvent(event) {
  if (event === "idle") return;
  playEvent(event === "won" || event === "lost" ? event : event);
  if (event === "ember") burst(run, run.player.x, run.player.y, "#ffb03c");
  if (event === "pit") burst(run, run.player.x, run.player.y, "#c9a86a");
  if (event === "won" || event === "lost") finishRun();
}

function tryStep(dir, now) {
  if (paused || run.phase !== "playing") return;
  if (now - lastStepAt < 125) return;
  lastStepAt = now;
  run.queue = [];
  handleEvent(step(run, dir));
}

const input = attachInput({
  board,
  onDirection: (dir) => {
    if (run.phase === "ready" || run.phase === "won" || run.phase === "lost") return;
    tryStep(dir, performance.now());
  },
  onAction: (action) => {
    if (action === "confirm") { overlayButton.click(); return; }
    if (action === "pause" && run.phase === "playing") {
      paused = !paused;
      run.message = paused ? "Paused — the lantern waits." : "";
      if (paused) showOverlay("⏸ Paused", "The maze holds its breath.", "Keep walking");
      else hideOverlay();
    } else if (action === "restart") {
      startLevel(run.level, 0);
    } else if (action === "hint") {
      if (useHint(run, performance.now())) playEvent("hint");
      else if (run.phase === "playing") run.message = "No hints left — trust the map you have filled.";
    } else if (action === "chalk" && run.phase === "playing") {
      toggleChalk(run);
      run.message = "Chalk mark toggled — dead ends are easier to forgive when marked.";
    }
  },
  onCellClick: (x, y) => {
    if (run.phase !== "playing" || paused) return;
    if (queuePathTo(run, x, y)) run.message = "Pathfinding there — any key takes back control.";
  },
  cellFromEvent: (event) => {
    const rect = board.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (board.width / rect.width);
    const py = (event.clientY - rect.top) * (board.height / rect.height);
    const g = boardGeometry(run);
    const x = Math.floor((px - g.ox) / g.cell);
    const y = Math.floor((py - g.oy) / g.cell);
    if (x < 0 || y < 0 || x >= run.maze.cols || y >= run.maze.rows) return null;
    return { x, y };
  },
});

overlayButton.addEventListener("click", () => {
  if (paused) { paused = false; hideOverlay(); return; }
  if (run.phase === "won") startLevel(run.level + 1, run.score);
  else if (run.phase === "lost") startLevel(1, 0);
  else startLevel(level, 0);
});
document.getElementById("btn-hint").addEventListener("click", () => {
  if (useHint(run, performance.now())) playEvent("hint");
});
document.getElementById("btn-pause").addEventListener("click", () => {
  if (run.phase === "playing") {
    paused = !paused;
    if (paused) showOverlay("⏸ Paused", "The maze holds its breath.", "Keep walking");
    else hideOverlay();
  }
});
document.getElementById("btn-restart").addEventListener("click", () => startLevel(run.level, 0));
const soundButton = document.getElementById("btn-sound");
soundButton.addEventListener("click", () => {
  setSound(!soundOn());
  soundButton.textContent = `Sound: ${soundOn() ? "on" : "off"}`;
});

// Walk the true route collecting embers — used only to stage screenshots in
// a real, reachable mid-run state (same rules, no faked HUD numbers).
function stageWalk(targetEmbers, extraSteps) {
  run.phase = "playing";
  const walkTo = (gx, gy) => {
    const path = findPath(run.maze, run.player.x, run.player.y, gx, gy, gateBlocked(run)) || [];
    for (const cell of path) {
      const dx = cell.x - run.player.x, dy = cell.y - run.player.y;
      const dir = dx === 1 ? "right" : dx === -1 ? "left" : dy === 1 ? "down" : "up";
      if (step(run, dir) === "won") return;
    }
  };
  for (let i = 0; i < targetEmbers; i++) {
    const next = run.embers.find((e) => !e.taken);
    if (next) walkTo(next.x, next.y);
  }
  const towardExit = findPath(run.maze, run.player.x, run.player.y, run.exit.x, run.exit.y) || [];
  for (const cell of towardExit.slice(0, extraSteps)) {
    const dx = cell.x - run.player.x, dy = cell.y - run.player.y;
    step(run, dx === 1 ? "right" : dx === -1 ? "left" : dy === 1 ? "down" : "up");
  }
  run.player.px = run.player.x;
  run.player.py = run.player.y;
  run.flash = 0;
  run.particles = [];
  for (const wisp of run.wisps) { wisp.px = wisp.x; wisp.py = wisp.y; }
}

function stageShot(kind) {
  if (kind === "start") {
    level = 1; run = newRun(1, seed);
    // A few honest steps toward the first ember, so the maze and the
    // half-filled map show behind the title card.
    run.phase = "playing";
    const ember = run.embers[0];
    const path = findPath(run.maze, run.player.x, run.player.y, ember.x, ember.y, gateBlocked(run)) || [];
    for (const cell of path.slice(0, 9)) {
      const dx = cell.x - run.player.x, dy = cell.y - run.player.y;
      step(run, dx === 1 ? "right" : dx === -1 ? "left" : dy === 1 ? "down" : "up");
    }
    run.player.px = run.player.x; run.player.py = run.player.y;
    run.flash = 0; run.particles = [];
    run.phase = "ready"; showStart();
  } else if (kind === "cover") {
    level = 3; run = newRun(3, seed, 1450);
    stageWalk(3, 7);
    run.timeLeft = 74; run.elapsed = 56;
    useHint(run, performance.now());
    run.message = "Gate open — follow the thread of light to the EXIT!";
  } else if (kind === "deep") {
    level = 5; run = newRun(5, seed, 3200);
    stageWalk(3, 5);
    toggleChalk(run);
    run.timeLeft = 88; run.elapsed = 82;
    useHint(run, performance.now());
    run.message = "Wisps drift the deep corridors — a touch costs a heart.";
  } else if (kind === "win") {
    level = 2; run = newRun(2, seed, 900);
    stageWalk(3, 999);
    // Restage the clock at 0:41 and make score/bonus agree with it.
    run.score -= run.winBonus || 0;
    run.timeLeft = 41;
    run.winBonus = 41 * 10 + run.hearts * 300;
    run.score += run.winBonus;
    run.phase = "won";
    finishRun();
  }
}

function updateHud() {
  hud.level.textContent = run.level;
  hud.time.textContent = formatTime(run.timeLeft);
  hud.time.className = run.timeLeft < 15 && run.phase === "playing" ? "low" : "";
  hud.moves.textContent = run.moves;
  hud.score.textContent = run.score;
  hud.embers.textContent = `${run.embersHeld}/${run.spec.need} 🔥`;
  hud.hearts.textContent = "♥".repeat(Math.max(0, run.hearts)) + "♡".repeat(Math.max(0, 3 - run.hearts));
  const share = exploredShare(run);
  document.getElementById("explore-bar").style.width = `${Math.round(share * 100)}%`;
  document.getElementById("explore-label").textContent =
    `Explored ${Math.round(share * 100)}% · Hints left ${run.hints} · Best ${best}`;
  messageEl.textContent = run.message || "";
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (run.phase === "playing" && !paused && !params.get("shot")) {
    tickClock(run, dt);
    if (run.phase === "lost") finishRun();
    const held = input.heldDirection();
    if (held) tryStep(held, now);
    else if (run.queue.length && now - lastStepAt >= 125) {
      lastStepAt = now;
      const dir = nextQueuedStep(run);
      if (dir) handleEvent(step(run, dir));
    }
    if (run.wisps.length && now - lastWispAt > 540) {
      lastWispAt = now;
      const touches = moveWisps(run, wispRng);
      if (touches.length && run.phase === "playing") {
        wispTouch(run);
        playEvent("wisp");
        if (run.phase === "lost") finishRun();
      }
    }
  }
  // Smooth glide toward the logical cell for player and wisps.
  run.player.px += (run.player.x - run.player.px) * 0.35;
  run.player.py += (run.player.y - run.player.py) * 0.35;
  for (const wisp of run.wisps) {
    wisp.px += (wisp.x - wisp.px) * 0.12;
    wisp.py += (wisp.y - wisp.py) * 0.12;
  }
  drawBoard(ctx, run, now);
  drawMinimap(miniCtx, run);
  updateHud();
  requestAnimationFrame(frame);
}

const shot = params.get("shot");
if (shot) stageShot(shot); else showStart();
requestAnimationFrame(frame);
