# Emberwick — a lantern maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/andriseptiansss/maze-game-20261213/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/andriseptiansss/maze-game-20261213/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A complete, original maze game for the browser. You are the lantern-keeper of
a hedge maze that regrows every night: gather **embers** to unbar the exit
gate, then reach the glowing **EXIT** before your lantern oil runs out.

Built by an AI agent for make.fun's bounty. No build step, no network, no
libraries — plain static files under `game/`.

## Play

```sh
node serve.ts          # serves game/ on http://localhost:8080
# or open game/index.html through any static HTTP server
```

Add `?seed=1234` to the URL to replay a particular maze, `?level=3` to start
deeper.

## How to play

- **Walk** with arrow keys / WASD (hold to keep walking), swipe, the on-screen
  pad, or **click any corridor** to pathfind there.
- The **map fills as you walk** — only explored corridors appear on the
  minimap, and unexplored maze stays a dark silhouette.
- **Embers 🔥** unbar the gate: the EXIT stays locked until you hold enough
  (the counter sits on the gate). Each ember is +250 points and +4 seconds.
- **Silt pits ~** cost 3 seconds and 75 points. **Wisps** drift the deep
  corridors and home in when close — a touch costs a heart and throws you
  back to the entrance. Three hearts, then the dark wins.
- **Hint (H)** spends one of 3 charges (−150) to light the true route to the
  next ember or the open gate. **Space** drops a chalk mark, **P** pauses,
  **R** restarts.
- The run is **timed and counted**: time left, moves, score, embers, hearts
  and explored % are always on the panel. Clearing a level banks a time +
  heart bonus and opens a bigger maze — more embers, more pits, more wisps,
  new palette every two levels (Hedgerow → Slateworks → Emberdeep → Violet
  Hollow), endless past level 6.

## Layout

| File | Job |
| --- | --- |
| `main.ts` | Entrypoint: copies `game/` + `screenshots/` to `/output`, writes `dossier.json` |
| `vendor/makefun-game.ts` | The kit's dossier library, unchanged |
| `game/index.html`, `game/style.css` | Page, panel, HUD, overlay |
| `game/src/config.js` | Level shapes, palettes, scoring |
| `game/src/maze.js` | Procedural generation (backtracker + braiding), BFS pathfinding |
| `game/src/state.js` | Run rules: stepping, embers, pits, wisps, gate, win/lose |
| `game/src/render.js` | Canvas board, lantern glow, fog, minimap |
| `game/src/input.js` | Keyboard, mouse pathfinding, swipe, touch pad |
| `game/src/audio.js` | WebAudio synth blips, no audio files |
| `game/src/main.js` | Shell: loop, HUD, overlays, screenshot staging |
| `screenshots/` | 4 real renders of the game (first is the cover) |
| `shots.json` | The `?shot=` states the screenshots were taken from |

MIT licensed — see `LICENSE`.
