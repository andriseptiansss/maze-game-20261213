// Level shapes and palettes for Emberwick. Difficulty grows for a reason:
// bigger grids, more embers to unbar the gate, more silt pits, faster wisps.
export const BOARD_W = 920;
export const BOARD_H = 800;

export const LEVELS = [
  { cols: 13, rows: 11, embers: 3, need: 2, pits: 3, wisps: 0, seconds: 95,  braid: 0.10 },
  { cols: 15, rows: 12, embers: 4, need: 3, pits: 5, wisps: 1, seconds: 115, braid: 0.09 },
  { cols: 17, rows: 13, embers: 5, need: 3, pits: 7, wisps: 1, seconds: 130, braid: 0.08 },
  { cols: 19, rows: 14, embers: 6, need: 4, pits: 9, wisps: 2, seconds: 150, braid: 0.07 },
  { cols: 21, rows: 15, embers: 7, need: 5, pits: 11, wisps: 2, seconds: 170, braid: 0.06 },
  { cols: 23, rows: 16, embers: 8, need: 6, pits: 13, wisps: 3, seconds: 190, braid: 0.05 },
];

export function levelSpec(level) {
  if (level <= LEVELS.length) return LEVELS[level - 1];
  const last = LEVELS[LEVELS.length - 1];
  const extra = level - LEVELS.length;
  return {
    cols: Math.min(29, last.cols + extra * 2),
    rows: Math.min(20, last.rows + extra),
    embers: last.embers + extra,
    need: last.need + extra,
    pits: last.pits + extra * 2,
    wisps: Math.min(4, last.wisps + Math.floor(extra / 2)),
    seconds: last.seconds + extra * 20,
    braid: 0.05,
  };
}

// One palette per depth band: hedgerow green, slate, ember rust, violet dark.
export const PALETTES = [
  { name: "Hedgerow", wall: "#2e6b46", wallTop: "#3f8f5f", floor: "#16241c", floorSeen: "#22392b", fog: "#0b1410" },
  { name: "Slateworks", wall: "#3d5a80", wallTop: "#52779f", floor: "#141d2e", floorSeen: "#21314a", fog: "#0a101d" },
  { name: "Emberdeep", wall: "#8a4b2a", wallTop: "#b06a3a", floor: "#261710", floorSeen: "#3a2417", fog: "#150c07" },
  { name: "Violet Hollow", wall: "#5b4390", wallTop: "#7759b5", floor: "#1b1430", floorSeen: "#2c2149", fog: "#0f0a1e" },
];

export function paletteFor(level) {
  return PALETTES[Math.min(PALETTES.length - 1, Math.floor((level - 1) / 2))];
}

export const SCORE = { ember: 250, step: 0, hint: -150, pit: -75, wisp: -200, secondLeft: 10, heartLeft: 300 };
export const HINT_CHARGES = 3;
export const START_HEARTS = 3;
