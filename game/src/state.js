// Run state and rules: stepping, embers, pits, wisps, the barred gate,
// winning and losing. Pure logic over plain objects — no DOM, no canvas —
// so the same rules can be exercised headlessly in tests.
import { levelSpec, HINT_CHARGES, START_HEARTS, SCORE } from "./config.js";
import { generateMaze, findPath, scatterFar, neighbours, DIRS } from "./maze.js";
import { makeRng, shuffle } from "./random.js";

export function newRun(level, seed, carriedScore = 0) {
  const spec = levelSpec(level);
  const rng = makeRng(seed * 100003 + level * 9176);
  const maze = generateMaze(rng, spec.cols, spec.rows, spec.braid);
  const start = { x: 0, y: spec.rows - 1 };
  const exit = { x: spec.cols - 1, y: 0 };
  const banned = new Set([start.y * spec.cols + start.x, exit.y * spec.cols + exit.x]);
  // Nothing essential may sit where only the barred gate cell leads:
  // scatter inside the region reachable without stepping on the exit.
  const gateCell = new Set([exit.y * spec.cols + exit.x]);
  const embers = scatterFar(rng, maze, spec.embers, start.x, start.y, banned, gateCell)
    .map((p) => ({ ...p, taken: false }));
  for (const e of embers) banned.add(e.y * spec.cols + e.x);
  const pits = scatterFar(rng, maze, spec.pits, start.x, start.y, banned, gateCell)
    .map((p) => ({ ...p, sprung: false }));
  for (const p of pits) banned.add(p.y * spec.cols + p.x);
  const wisps = scatterFar(rng, maze, spec.wisps, start.x, start.y, banned, gateCell)
    .map((p) => ({ x: p.x, y: p.y, px: p.x, py: p.y, home: { ...p }, tick: 0 }));
  const run = {
    level, seed, spec, maze, start, exit, embers, pits, wisps,
    player: { x: start.x, y: start.y, px: start.x, py: start.y, facing: "right", bump: 0 },
    explored: new Set(), trail: [{ ...start }], chalk: new Set(),
    moves: 0, score: carriedScore, hearts: START_HEARTS,
    embersHeld: 0, timeLeft: spec.seconds, elapsed: 0,
    hints: HINT_CHARGES, hintPath: null, hintUntil: 0,
    queue: [], phase: "ready", message: "", flash: 0, particles: [],
  };
  revealAround(run, start.x, start.y);
  return run;
}

// The map fills as you go: the cell you stand in and what you can see
// through open passages up to two steps away become explored.
export function revealAround(run, x, y) {
  const seen = new Set([y * run.maze.cols + x]);
  let frontier = [{ x, y }];
  for (let depth = 0; depth < 2; depth++) {
    const next = [];
    for (const c of frontier)
      for (const n of neighbours(run.maze, c.x, c.y)) {
        const k = n.y * run.maze.cols + n.x;
        if (!seen.has(k)) { seen.add(k); next.push(n); }
      }
    frontier = next;
  }
  for (const k of seen) run.explored.add(k);
}

export function gateOpen(run) {
  return run.embersHeld >= run.spec.need;
}

// While the gate is barred its cell is not a corridor: routes to embers,
// hints and wisps must go around it, never through it.
export function gateBlocked(run) {
  return gateOpen(run) ? null : new Set([run.exit.y * run.maze.cols + run.exit.x]);
}

export function exploredShare(run) {
  return run.explored.size / (run.maze.cols * run.maze.rows);
}

// One step. Returns an event word the shell turns into sound and particles.
export function step(run, dirName) {
  if (run.phase !== "playing") return "idle";
  const dir = DIRS[dirName];
  const p = run.player;
  p.facing = dirName;
  const cell = run.maze.cells[p.y * run.maze.cols + p.x];
  if (cell.walls[dir.wall]) { p.bump = 1; return "bump"; }
  const nx = p.x + dir.dx, ny = p.y + dir.dy;
  if (nx === run.exit.x && ny === run.exit.y && !gateOpen(run)) {
    run.message = `The gate is barred — bring ${run.spec.need - run.embersHeld} more ember(s).`;
    p.bump = 1;
    return "barred";
  }
  p.x = nx; p.y = ny;
  run.moves++;
  run.trail.push({ x: nx, y: ny });
  revealAround(run, nx, ny);
  for (const e of run.embers) {
    if (!e.taken && e.x === nx && e.y === ny) {
      e.taken = true;
      run.embersHeld++;
      run.score += SCORE.ember;
      run.timeLeft += 4;
      run.message = gateOpen(run)
        ? "The gate unbars with a warm clunk. Run for the light!"
        : `Ember gathered (${run.embersHeld}/${run.spec.need} to unbar the gate) +4s`;
      return "ember";
    }
  }
  for (const pit of run.pits) {
    if (!pit.sprung && pit.x === nx && pit.y === ny) {
      pit.sprung = true;
      run.timeLeft = Math.max(0, run.timeLeft - 3);
      run.score = Math.max(0, run.score + SCORE.pit);
      run.flash = 1;
      run.message = "Silt pit! You haul yourself out, 3 seconds poorer.";
      return "pit";
    }
  }
  if (nx === run.exit.x && ny === run.exit.y) {
    run.phase = "won";
    const bonus = Math.ceil(run.timeLeft) * SCORE.secondLeft + run.hearts * SCORE.heartLeft;
    run.score += bonus;
    run.winBonus = bonus;
    return "won";
  }
  return "step";
}

export function queuePathTo(run, gx, gy) {
  const path = findPath(run.maze, run.player.x, run.player.y, gx, gy, gateBlocked(run));
  if (!path || !path.length) return false;
  run.queue = path;
  return true;
}

export function nextQueuedStep(run) {
  if (!run.queue.length) return null;
  const target = run.queue[0];
  const dx = target.x - run.player.x, dy = target.y - run.player.y;
  const name = Object.keys(DIRS).find((k) => DIRS[k].dx === dx && DIRS[k].dy === dy);
  if (!name) { run.queue = []; return null; }
  run.queue.shift();
  return name;
}

// Spend a hint charge: show the true route to the nearest ember still
// needed, or to the gate once it stands open.
export function useHint(run, now) {
  if (run.phase !== "playing" || run.hints <= 0) return false;
  let goal = run.exit;
  if (!gateOpen(run)) {
    let best = null, bestLen = Infinity;
    for (const e of run.embers) {
      if (e.taken) continue;
      const path = findPath(run.maze, run.player.x, run.player.y, e.x, e.y, gateBlocked(run));
      if (path && path.length < bestLen) { bestLen = path.length; best = e; }
    }
    if (best) goal = best;
  }
  run.hintPath = findPath(run.maze, run.player.x, run.player.y, goal.x, goal.y, gateBlocked(run));
  run.hintUntil = now + 2600;
  run.hints--;
  run.score = Math.max(0, run.score + SCORE.hint);
  run.message = `A thread of light shows the way (${run.hints} hint(s) left).`;
  return true;
}

// Wisps drift the corridors and home in when close. A touch costs a heart
// and throws you back to the entrance — a wrong turn can cost the run.
export function moveWisps(run, rng) {
  const events = [];
  for (const wisp of run.wisps) {
    const toPlayer = findPath(run.maze, wisp.x, wisp.y, run.player.x, run.player.y,
      new Set([run.exit.y * run.maze.cols + run.exit.x]));
    let target = null;
    if (toPlayer && toPlayer.length <= 6 && toPlayer.length > 0) target = toPlayer[0];
    else {
      const options = neighbours(run.maze, wisp.x, wisp.y);
      if (options.length) target = options[Math.floor(rng() * options.length)];
    }
    if (target) { wisp.x = target.x; wisp.y = target.y; }
    if (wisp.x === run.player.x && wisp.y === run.player.y) events.push(wisp);
  }
  return events;
}

export function wispTouch(run) {
  run.hearts--;
  run.score = Math.max(0, run.score + SCORE.wisp);
  run.flash = 1;
  run.queue = [];
  run.player.x = run.start.x;
  run.player.y = run.start.y;
  run.player.px = run.start.x;
  run.player.py = run.start.y;
  revealAround(run, run.start.x, run.start.y);
  if (run.hearts <= 0) {
    run.phase = "lost";
    run.loseReason = "The wisps snuffed your lantern three times.";
  } else {
    run.message = `A wisp snuffs your lantern! Back to the entrance (${run.hearts} heart(s) left).`;
  }
}

export function tickClock(run, dt) {
  if (run.phase !== "playing") return;
  run.elapsed += dt;
  run.timeLeft -= dt;
  if (run.timeLeft <= 0) {
    run.timeLeft = 0;
    run.phase = "lost";
    run.loseReason = "The lantern oil ran dry in the dark.";
  }
}

export function toggleChalk(run) {
  const k = run.player.y * run.maze.cols + run.player.x;
  if (run.chalk.has(k)) run.chalk.delete(k); else run.chalk.add(k);
}
