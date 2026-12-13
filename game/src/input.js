// Input: keyboard (arrows/WASD + action keys), mouse click-to-pathfind on
// the board, touch swipe, and the on-screen direction pad. Held keys are
// tracked so walking flows cell to cell instead of tapping.
export function attachInput({ board, onDirection, onAction, onCellClick, cellFromEvent }) {
  const held = [];
  const keyDir = {
    ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
    ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  };
  window.addEventListener("keydown", (event) => {
    const dir = keyDir[event.code];
    if (dir) {
      event.preventDefault();
      if (!held.includes(dir)) held.push(dir);
      onDirection(dir);
      return;
    }
    if (event.code === "Space") { event.preventDefault(); onAction("chalk"); }
    else if (event.code === "KeyH") onAction("hint");
    else if (event.code === "KeyP" || event.code === "Escape") onAction("pause");
    else if (event.code === "KeyR") onAction("restart");
    else if (event.code === "Enter") onAction("confirm");
  });
  window.addEventListener("keyup", (event) => {
    const dir = keyDir[event.code];
    if (dir) {
      const i = held.indexOf(dir);
      if (i >= 0) held.splice(i, 1);
    }
  });

  board.addEventListener("click", (event) => {
    const cell = cellFromEvent(event);
    if (cell) onCellClick(cell.x, cell.y);
  });

  let touchStart = null;
  board.addEventListener("touchstart", (event) => {
    const t = event.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  board.addEventListener("touchend", (event) => {
    if (!touchStart) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.hypot(dx, dy) < 24) return;
    onDirection(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  }, { passive: true });

  for (const button of document.querySelectorAll("#dpad button")) {
    button.addEventListener("click", () => onDirection(button.dataset.dir));
  }

  return { heldDirection: () => held[held.length - 1] || null };
}
