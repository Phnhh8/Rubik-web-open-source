import Cube from 'cubejs';
import { COLOR_PALETTE, FaceId, FACE_ORDER, StickerColor } from './cubeModel';
import { buildPhasedSolution, SolveResult } from './solutionTypes';

export type Move5x5 =
  | 'U' | "U'" | 'U2' | 'Uw' | "Uw'" | 'Uw2' | '2U' | "2U'" | '2U2'
  | 'R' | "R'" | 'R2' | 'Rw' | "Rw'" | 'Rw2' | '2R' | "2R'" | '2R2'
  | 'F' | "F'" | 'F2' | 'Fw' | "Fw'" | 'Fw2' | '2F' | "2F'" | '2F2'
  | 'D' | "D'" | 'D2' | 'Dw' | "Dw'" | 'Dw2' | '2D' | "2D'" | '2D2'
  | 'L' | "L'" | 'L2' | 'Lw' | "Lw'" | 'Lw2' | '2L' | "2L'" | '2L2'
  | 'B' | "B'" | 'B2' | 'Bw' | "Bw'" | 'Bw2' | '2B' | "2B'" | '2B2'
  | 'M' | "M'" | 'M2' | 'E' | "E'" | 'E2' | 'S' | "S'" | 'S2';

export const CENTER_5X5_INDICES = new Set([12, 37, 62, 87, 112, 137]);

export function createSolved5x5(): StickerColor[] {
  const arr: StickerColor[] = [];
  for (const f of FACE_ORDER) {
    for (let i = 0; i < 25; i++) arr.push(f);
  }
  return arr;
}

export function createBlank5x5(): StickerColor[] {
  const arr: StickerColor[] = [];
  for (const f of FACE_ORDER) {
    for (let i = 0; i < 25; i++) {
      arr.push(i === 12 ? f : 'X');
    }
  }
  return arr;
}

// --- Exact 3D Coordinate Geometry -> 150-Sticker Permutations ---
interface StickerCoord {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

function stickerIndexToCoord(idx: number): StickerCoord {
  const faceIdx = Math.floor(idx / 25);
  const local = idx % 25;
  const row = Math.floor(local / 5);
  const col = local % 5;
  const face = FACE_ORDER[faceIdx];
  switch (face) {
    case 'U': return { x: col - 2, y: 2, z: row - 2, nx: 0, ny: 1, nz: 0 };
    case 'D': return { x: col - 2, y: -2, z: 2 - row, nx: 0, ny: -1, nz: 0 };
    case 'F': return { x: col - 2, y: 2 - row, z: 2, nx: 0, ny: 0, nz: 1 };
    case 'B': return { x: 2 - col, y: 2 - row, z: -2, nx: 0, ny: 0, nz: -1 };
    case 'R': return { x: 2, y: 2 - row, z: 2 - col, nx: 1, ny: 0, nz: 0 };
    case 'L': return { x: -2, y: 2 - row, z: col - 2, nx: -1, ny: 0, nz: 0 };
  }
}

function coordToStickerIndex(c: StickerCoord): number {
  let faceIdx = 0;
  let row = 0;
  let col = 0;
  if (c.ny === 1) {
    faceIdx = 0;
    row = c.z + 2;
    col = c.x + 2;
  } else if (c.nx === 1) {
    faceIdx = 1;
    row = 2 - c.y;
    col = 2 - c.z;
  } else if (c.nz === 1) {
    faceIdx = 2;
    row = 2 - c.y;
    col = c.x + 2;
  } else if (c.ny === -1) {
    faceIdx = 3;
    row = 2 - c.z;
    col = c.x + 2;
  } else if (c.nx === -1) {
    faceIdx = 4;
    row = 2 - c.y;
    col = c.z + 2;
  } else {
    faceIdx = 5;
    row = 2 - c.y;
    col = 2 - c.x;
  }
  return faceIdx * 25 + row * 5 + col;
}

const ALL_COORDS: StickerCoord[] = Array.from({ length: 150 }, (_, i) => stickerIndexToCoord(i));

function buildLayerPermCW(axis: 'x' | 'y' | 'z', coordVal: number, sign: 1 | -1): number[] {
  // Returns map `perm[dest] = src`
  const perm = Array.from({ length: 150 }, (_, i) => i);
  for (let i = 0; i < 150; i++) {
    const c = ALL_COORDS[i];
    if (c[axis] !== coordVal) continue;

    // Rotate (x, y, z) and (nx, ny, nz) by -90 deg around (sign * axis)
    let rx = c.x, ry = c.y, rz = c.z;
    let rnx = c.nx, rny = c.ny, rnz = c.nz;

    if (axis === 'y') {
      // +Y CW: (x, z) -> (-z, x); -Y CW: (x, z) -> (z, -x)
      if (sign === 1) {
        [rx, rz] = [-c.z, c.x];
        [rnx, rnz] = [-c.nz, c.nx];
      } else {
        [rx, rz] = [c.z, -c.x];
        [rnx, rnz] = [c.nz, -c.nx];
      }
    } else if (axis === 'x') {
      // +X CW: (y, z) -> (z, -y); -X CW: (y, z) -> (-z, y)
      if (sign === 1) {
        [ry, rz] = [c.z, -c.y];
        [rny, rnz] = [c.nz, -c.ny];
      } else {
        [ry, rz] = [-c.z, c.y];
        [rny, rnz] = [-c.nz, c.ny];
      }
    } else {
      // +Z CW: (x, y) -> (y, -x); -Z CW: (x, y) -> (-y, x)
      if (sign === 1) {
        [rx, ry] = [c.y, -c.x];
        [rnx, rny] = [c.ny, -c.nx];
      } else {
        [rx, ry] = [-c.y, c.x];
        [rnx, rny] = [-c.ny, c.nx];
      }
    }

    const dest = coordToStickerIndex({ x: rx, y: ry, z: rz, nx: rnx, ny: rny, nz: rnz });
    perm[dest] = i;
  }
  return perm;
}

const SLICE_PERMS: Record<string, number[]> = {
  U0: buildLayerPermCW('y', 2, 1),
  U1: buildLayerPermCW('y', 1, 1),
  D0: buildLayerPermCW('y', -2, -1),
  D1: buildLayerPermCW('y', -1, -1),
  R0: buildLayerPermCW('x', 2, 1),
  R1: buildLayerPermCW('x', 1, 1),
  L0: buildLayerPermCW('x', -2, -1),
  L1: buildLayerPermCW('x', -1, -1),
  F0: buildLayerPermCW('z', 2, 1),
  F1: buildLayerPermCW('z', 1, 1),
  B0: buildLayerPermCW('z', -2, -1),
  B1: buildLayerPermCW('z', -1, -1),
  M: buildLayerPermCW('x', 0, -1), // M follows L direction
  E: buildLayerPermCW('y', 0, -1), // E follows D direction
  S: buildLayerPermCW('z', 0, 1),  // S follows F direction
};

function applyPerm(s: StickerColor[], perm: number[]): StickerColor[] {
  const out = new Array<StickerColor>(150);
  for (let i = 0; i < 150; i++) out[i] = s[perm[i]];
  return out;
}

export function applyMove5x5(stickers: StickerColor[], move: Move5x5): StickerColor[] {
  const suffix = move.endsWith("'") ? "'" : move.endsWith('2') ? '2' : '';
  const base = suffix ? move.slice(0, -1) : move;
  const turns = suffix === '2' ? 2 : suffix === "'" ? 3 : 1;

  let cur = stickers;
  for (let t = 0; t < turns; t++) {
    if (base === 'M' || base === 'E' || base === 'S') {
      cur = applyPerm(cur, SLICE_PERMS[base]);
    } else if (base.endsWith('w')) {
      const f = base[0];
      cur = applyPerm(cur, SLICE_PERMS[`${f}0`]);
      cur = applyPerm(cur, SLICE_PERMS[`${f}1`]);
    } else if (base.startsWith('2')) {
      const f = base[1];
      cur = applyPerm(cur, SLICE_PERMS[`${f}1`]);
    } else {
      cur = applyPerm(cur, SLICE_PERMS[`${base}0`]);
    }
  }
  return cur;
}

export function generateScramble5x5(length = 45): Move5x5[] {
  const bases = ['U', 'R', 'F', 'D', 'L', 'B', 'Uw', 'Rw', 'Fw', 'Dw', 'Lw', 'Bw'];
  const suffixes = ['', "'", '2'];
  const moves: Move5x5[] = [];
  let prev = '';
  for (let i = 0; i < length; i++) {
    const allowed = bases.filter((b) => b[0] !== prev[0]);
    const b = allowed[Math.floor(Math.random() * allowed.length)];
    const suf = suffixes[Math.floor(Math.random() * suffixes.length)];
    moves.push(`${b}${suf}` as Move5x5);
    prev = b;
  }
  return moves;
}

export function isSolved5x5(stickers: StickerColor[]): boolean {
  for (let f = 0; f < 6; f++) {
    const center = stickers[f * 25 + 12];
    if (center === 'X') return false;
    for (let i = 0; i < 25; i++) {
      if (stickers[f * 25 + i] !== center) return false;
    }
  }
  return true;
}

// --- Piece Indexing & Validation ---
// Corners (same geometric order as 3x3)
const CORNER_5X5_FACELETS: [number, number, number][] = [
  [24, 25, 54],    // URF
  [20, 50, 104],   // UFL
  [0, 100, 129],   // ULB
  [4, 125, 29],    // UBR
  [79, 74, 45],    // DFR
  [75, 124, 70],   // DLF
  [95, 149, 120],  // DBL
  [99, 49, 145],   // DRB
];

const CORNER_COLORS: [FaceId, FaceId, FaceId][] = [
  ['U', 'R', 'F'], ['U', 'F', 'L'], ['U', 'L', 'B'], ['U', 'B', 'R'],
  ['D', 'F', 'R'], ['D', 'L', 'F'], ['D', 'B', 'L'], ['D', 'R', 'B'],
];

// Midges (middle edge pieces on the 12 edges)
const MIDGE_5X5_FACELETS: [number, number][] = [
  [14, 27],  // UR (0)
  [22, 52],  // UF (1)
  [10, 102], // UL (2)
  [2, 127],  // UB (3)
  [89, 47],  // DR (4)
  [77, 72],  // DF (5)
  [85, 122], // DL (6)
  [97, 147], // DB (7)
  [64, 35],  // FR (8)
  [60, 114], // FL (9)
  [139, 110],// BL (10)
  [135, 39], // BR (11)
];

const EDGE_COLORS: [FaceId, FaceId][] = [
  ['U', 'R'], ['U', 'F'], ['U', 'L'], ['U', 'B'],
  ['D', 'R'], ['D', 'F'], ['D', 'L'], ['D', 'B'],
  ['F', 'R'], ['F', 'L'], ['B', 'L'], ['B', 'R'],
];

// 24 Wing Edges oriented in exact single-orbit chiral pairs (Orbit A, Orbit B)
const WING_FACELETS: [number, number][] = [
  [9, 28], [26, 19],   // UR
  [51, 21], [23, 53],  // UF
  [101, 5], [15, 103], // UL
  [1, 128], [126, 3],  // UB
  [84, 46], [48, 94],  // DR
  [76, 71], [73, 78],  // DF
  [123, 80], [90, 121],// DL
  [148, 96], [98, 146],// DB
  [59, 30], [40, 69],  // FR
  [109, 55], [65, 119],// FL
  [134, 105], [115, 144], // BL
  [34, 130], [140, 44],   // BR
];

// Whether wing w's [f0, f1] order is reversed relative to MIDGE_5X5_FACELETS[floor(w/2)] in solved state
const WING_TARGET_SWAPPED: boolean[] = (() => {
  const solved = createSolved5x5();
  return WING_FACELETS.map(([f0], w) => {
    const [m0] = MIDGE_5X5_FACELETS[Math.floor(w / 2)];
    return solved[f0] !== solved[m0];
  });
})();

// Every single wing piece has an oriented orbit! Let's compute the exact reachable set of (c0, c1) for each wing slot!
// Wait: on a 5x5, wing pieces at [2i] and [2i+1] are mirror opposites (one is in orbit A, one is in orbit B—wait NO: all 24 wing slots are in ONE SINGLE ORBIT of size 24!)
// Check: when UF's left wing [21,51] moves via U to UL, it becomes [15,103] with colors (U,F)! Wait: at [15,103] solved has (U,L).
// What happens if [21,51] goes to [23,53] via 5x5 parity? [21,51] goes to [23,53] FLIPPED to (F,U)!
// Wait: that means in a single 24-element set, each of the 12 color pairs {A,B} appears TWICE: once as (A,B) and once as (B,A)!
// Let's verify that! Yes! There are 12 unordered color pairs * 2 orientations = 24 unique ordered pairs!
// Every valid 5x5 state has each of the 24 ordered pairs (A,B) appearing EXACTLY ONCE across the 24 WING_FACELETS!

const X_CENTER_OFFSETS = [6, 8, 16, 18];
const T_CENTER_OFFSETS = [7, 11, 13, 17];

export interface Validation5x5Result {
  valid: boolean;
  error?: string;
  normalized?: FaceId[];
}

function permParity(perm: number[]): number {
  let swaps = 0;
  const vis = new Array(perm.length).fill(false);
  for (let i = 0; i < perm.length; i++) {
    if (!vis[i]) {
      let len = 0;
      let j = i;
      while (!vis[j]) {
        vis[j] = true;
        j = perm[j];
        len++;
      }
      if (len > 1) swaps += len - 1;
    }
  }
  return swaps % 2;
}

export function validate5x5State(stickers: StickerColor[]): Validation5x5Result {
  const blanks = stickers.filter((c) => c === 'X').length;
  if (blanks > 0) {
    return {
      valid: false,
      error: `${blanks} sticker(s) are still uncolored. Please fill all 150 stickers on the 5x5 cube.`,
    };
  }

  const counts: Record<FaceId, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const c of stickers) {
    if (c !== 'X') counts[c]++;
  }
  for (const face of FACE_ORDER) {
    if (counts[face] !== 25) {
      return {
        valid: false,
        error: `${COLOR_PALETTE[face].nameVi} currently has ${counts[face]} stickers (each color must have exactly 25).`,
      };
    }
  }

  const centerColors = FACE_ORDER.map((_, f) => stickers[f * 25 + 12] as FaceId);
  if (new Set(centerColors).size !== 6) {
    return { valid: false, error: 'All 6 fixed center stickers must have 6 distinct colors.' };
  }

  const mapColor: Record<FaceId, FaceId> = {} as Record<FaceId, FaceId>;
  FACE_ORDER.forEach((f, idx) => {
    mapColor[centerColors[idx]] = f;
  });
  const norm = stickers.map((c) => mapColor[c as FaceId]);

  // Check X-center and T-center counts (4 of each color per orbit)
  const xCounts: Record<FaceId, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  const tCounts: Record<FaceId, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (let f = 0; f < 6; f++) {
    for (const off of X_CENTER_OFFSETS) xCounts[norm[f * 25 + off]]++;
    for (const off of T_CENTER_OFFSETS) tCounts[norm[f * 25 + off]]++;
  }
  for (const f of FACE_ORDER) {
    if (xCounts[f] !== 4) {
      return {
        valid: false,
        error: `Diagonal center (X-center) for ${COLOR_PALETTE[f].nameVi} has ${xCounts[f]} stickers (must be 4 per color).`,
      };
    }
    if (tCounts[f] !== 4) {
      return {
        valid: false,
        error: `Orthogonal center (T-center) for ${COLOR_PALETTE[f].nameVi} has ${tCounts[f]} stickers (must be 4 per color).`,
      };
    }
  }

  // Validate 8 corners
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  const seenC = new Set<number>();
  for (let i = 0; i < 8; i++) {
    const f = CORNER_5X5_FACELETS[i];
    let ori = -1;
    for (let o = 0; o < 3; o++) {
      if (norm[f[o]] === 'U' || norm[f[o]] === 'D') {
        ori = o;
        break;
      }
    }
    if (ori === -1) {
      return { valid: false, error: 'Invalid corner piece detected (missing White/Yellow sticker).' };
    }
    const c0 = norm[f[ori]];
    const c1 = norm[f[(ori + 1) % 3]];
    const c2 = norm[f[(ori + 2) % 3]];
    let match = -1;
    for (let j = 0; j < 8; j++) {
      if (CORNER_COLORS[j][0] === c0 && CORNER_COLORS[j][1] === c1 && CORNER_COLORS[j][2] === c2) {
        match = j;
        break;
      }
    }
    if (match === -1 || seenC.has(match)) {
      return { valid: false, error: 'The 8 corner pieces contain duplicates or invalid colors for a standard 5x5 cube.' };
    }
    seenC.add(match);
    cp[i] = match;
    co[i] = ori;
  }
  if (co.reduce((a, b) => a + b, 0) % 3 !== 0) {
    return { valid: false, error: 'Corner twist parity error: A corner is twisted in an unsolvable orientation.' };
  }

  // Validate 12 midges
  const ep = new Array<number>(12);
  const eo = new Array<number>(12);
  const seenE = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const [f0, f1] = MIDGE_5X5_FACELETS[i];
    const c0 = norm[f0];
    const c1 = norm[f1];
    let match = -1;
    let ori = 0;
    for (let j = 0; j < 12; j++) {
      if (EDGE_COLORS[j][0] === c0 && EDGE_COLORS[j][1] === c1) {
        match = j; ori = 0; break;
      }
      if (EDGE_COLORS[j][0] === c1 && EDGE_COLORS[j][1] === c0) {
        match = j; ori = 1; break;
      }
    }
    if (match === -1 || seenE.has(match)) {
      return { valid: false, error: 'Duplicate or invalid middle edge (midge) piece detected.' };
    }
    seenE.add(match);
    ep[i] = match;
    eo[i] = ori;
  }
  if (eo.reduce((a, b) => a + b, 0) % 2 !== 0) {
    return { valid: false, error: 'Midge flip error: A middle edge piece is flipped.' };
  }
  if (permParity(cp) !== permParity(ep)) {
    return { valid: false, error: 'Corner-midge parity error: Cannot be solved without physical reassembly.' };
  }

  // Validate 24 directed wing pairs
  const seenWings = new Set<string>();
  const validWingKeys = new Set<string>();
  for (const [a, b] of EDGE_COLORS) {
    validWingKeys.add(`${a}${b}`);
    validWingKeys.add(`${b}${a}`);
  }
  for (let i = 0; i < 24; i++) {
    const [f0, f1] = WING_FACELETS[i];
    const key = `${norm[f0]}${norm[f1]}`;
    if (!validWingKeys.has(key) || seenWings.has(key)) {
      return {
        valid: false,
        error: 'Duplicate or invalid wing edge color pairs detected.',
      };
    }
    seenWings.add(key);
  }

  return { valid: true, normalized: norm };
}

// --- 5x5x5 Reduction Solver (Centers -> Wing Edges -> 3x3 Kociemba) ---

export function invert5x5Move(m: Move5x5): Move5x5 {
  if (m.endsWith('2')) return m;
  if (m.endsWith("'")) return m.slice(0, -1) as Move5x5;
  return `${m}'` as Move5x5;
}

function applySeq5x5(s: StickerColor[], seq: Move5x5[]): StickerColor[] {
  let cur = s;
  for (const m of seq) cur = applyMove5x5(cur, m);
  return cur;
}

// Compute fixed point set of a sequence on the 48 center pieces (X + T) to guarantee safe commutators
const FACE_TO_CODE: Record<FaceId, number> = { U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 };
const CENTER_OFFSETS_5X5 = [...X_CENTER_OFFSETS, ...T_CENTER_OFFSETS];
const IS_CENTER_OFFSET_5X5 = new Uint8Array(25);
for (const off of CENTER_OFFSETS_5X5) IS_CENTER_OFFSET_5X5[off] = 1;

const STICKER_TO_WING_5X5 = new Int8Array(150).fill(-1);
const STICKER_WING_SIDE_5X5 = new Int8Array(150).fill(-1);
for (let w = 0; w < 24; w++) {
  const [f0, f1] = WING_FACELETS[w];
  STICKER_TO_WING_5X5[f0] = w;
  STICKER_WING_SIDE_5X5[f0] = 0;
  STICKER_TO_WING_5X5[f1] = w;
  STICKER_WING_SIDE_5X5[f1] = 1;
}

const SLICE_PERMS_I16: Record<string, Int16Array> = {};
for (const k of Object.keys(SLICE_PERMS)) {
  SLICE_PERMS_I16[k] = Int16Array.from(SLICE_PERMS[k]);
}

function applyPermI16InPlace(src: Int16Array, perm: Int16Array, dst: Int16Array): void {
  for (let i = 0; i < 150; i++) dst[i] = src[perm[i]];
}

interface CenterCommutator {
  moves: Move5x5[];
  changedIdx: Int16Array;
  changedSrc: Int16Array;
  touchedFacesMask: number;
  perm: Int16Array;
}

const ALL_SLICES_FOR_COMMS: Move5x5[] = [
  '2U', "2U'", '2U2', '2D', "2D'", '2D2',
  '2R', "2R'", '2R2', '2L', "2L'", '2L2',
  '2F', "2F'", '2F2', '2B', "2B'", '2B2',
  'M', "M'", 'M2', 'E', "E'", 'E2', 'S', "S'", 'S2',
];

const ALL_OUTER_FOR_COMMS: Move5x5[] = [
  'U', "U'", 'U2', 'D', "D'", 'D2',
  'R', "R'", 'R2', 'L', "L'", 'L2',
  'F', "F'", 'F2', 'B', "B'", 'B2',
];

const OUTER_TURNS: Move5x5[] = [
  'U', "U'", 'U2', 'R', "R'", 'R2', 'F', "F'", 'F2',
  'D', "D'", 'D2', 'L', "L'", 'L2', 'B', "B'", 'B2',
];

const movePerm5x5Cache = new Map<string, Int16Array>();
function getMovePerm5x5I16(move: Move5x5): Int16Array {
  let p = movePerm5x5Cache.get(move);
  if (p) return p;
  const suffix = move.endsWith("'") ? "'" : move.endsWith('2') ? '2' : '';
  const b = suffix ? move.slice(0, -1) : move;
  const turns = suffix === '2' ? 2 : suffix === "'" ? 3 : 1;
  const cur = new Int16Array(150);
  const nxt = new Int16Array(150);
  for (let i = 0; i < 150; i++) cur[i] = i;
  for (let t = 0; t < turns; t++) {
    if (b === 'M' || b === 'E' || b === 'S') {
      applyPermI16InPlace(cur, SLICE_PERMS_I16[b], nxt);
      cur.set(nxt);
    } else if (b.endsWith('w')) {
      const f = b[0];
      applyPermI16InPlace(cur, SLICE_PERMS_I16[`${f}0`], nxt);
      applyPermI16InPlace(nxt, SLICE_PERMS_I16[`${f}1`], cur);
    } else if (b.startsWith('2')) {
      applyPermI16InPlace(cur, SLICE_PERMS_I16[`${b[1]}1`], nxt);
      cur.set(nxt);
    } else {
      applyPermI16InPlace(cur, SLICE_PERMS_I16[`${b}0`], nxt);
      cur.set(nxt);
    }
  }
  p = cur;
  movePerm5x5Cache.set(move, p);
  return p;
}

function buildOuterPermI16(seq: Move5x5[]): Int16Array {
  let cur = new Int16Array(150);
  let nxt = new Int16Array(150);
  for (let i = 0; i < 150; i++) cur[i] = i;
  for (const m of seq) {
    const mp = getMovePerm5x5I16(m);
    applyPermI16InPlace(cur, mp, nxt);
    const tmp = cur;
    cur = nxt;
    nxt = tmp;
  }
  return cur;
}

interface CachedSetup5x5 {
  moves: Move5x5[];
  undo: Move5x5[];
  len: number;
  tier: 0 | 1 | 2;
  facesMask: number;
  setupPerm: Int16Array; // afterSetup[i] = cur[setupPerm[i]]; final[setupPerm[k]] = cur[setupPerm[comm.perm[k]]]
}

let cachedSetups5x5: CachedSetup5x5[][] | null = null;
function getCachedSetups5x5(): CachedSetup5x5[][] {
  if (cachedSetups5x5) return cachedSetups5x5;
  const makeSetup = (moves: Move5x5[], tier: 0 | 1 | 2): CachedSetup5x5 => {
    const undo = [...moves].reverse().map(invert5x5Move);
    let facesMask = 0;
    for (const m of moves) facesMask |= 1 << FACE_TO_CODE[m[0] as FaceId];
    return {
      moves,
      undo,
      len: moves.length,
      tier,
      facesMask,
      setupPerm: buildOuterPermI16(moves),
    };
  };
  const tier0: CachedSetup5x5[] = [makeSetup([], 0)];
  const tier1: CachedSetup5x5[] = OUTER_TURNS.map((m) => makeSetup([m], 1));
  const tier2: CachedSetup5x5[] = [];
  for (const m1 of OUTER_TURNS) {
    for (const m2 of OUTER_TURNS) {
      if (m1[0] !== m2[0]) tier2.push(makeSetup([m1, m2], 2));
    }
  }
  cachedSetups5x5 = [tier0, tier1, tier2];
  return cachedSetups5x5;
}

let cachedCenterComms: CenterCommutator[] | null = null;
function getCenterComms(): CenterCommutator[] {
  if (cachedCenterComms) return cachedCenterComms;
  const list: CenterCommutator[] = [];
  const seenEffects = new Set<string>();
  const axisOf = (ch: string) =>
    ch === 'U' || ch === 'D' || ch === 'E'
      ? 'y'
      : ch === 'R' || ch === 'L' || ch === 'M'
        ? 'x'
        : 'z';

  const bufA = new Int16Array(150);
  const bufB = new Int16Array(150);

  for (const s1 of ALL_SLICES_FOR_COMMS) {
    const s1Axis = axisOf(s1[0] === '2' ? s1[1] : s1[0]);
    const s1Inv = invert5x5Move(s1);
    const pS1 = getMovePerm5x5I16(s1);
    const pS1Inv = getMovePerm5x5I16(s1Inv);
    for (const f of ALL_OUTER_FOR_COMMS) {
      const fAxis = axisOf(f[0]);
      if (s1Axis === fAxis) continue;
      const fInv = invert5x5Move(f);
      const pF = getMovePerm5x5I16(f);
      const pFInv = getMovePerm5x5I16(fInv);

      for (const s2 of ALL_SLICES_FOR_COMMS) {
        if (s1[0] === s2[0] && (s1 === s2 || s1 === invert5x5Move(s2))) continue;
        if (axisOf(s2[0] === '2' ? s2[1] : s2[0]) === fAxis) continue;

        const s2Inv = invert5x5Move(s2);
        const pS2 = getMovePerm5x5I16(s2);
        const pS2Inv = getMovePerm5x5I16(s2Inv);

        for (let i = 0; i < 150; i++) bufA[i] = i;
        applyPermI16InPlace(bufA, pS1, bufB);
        applyPermI16InPlace(bufB, pF, bufA);
        applyPermI16InPlace(bufA, pS2, bufB);
        applyPermI16InPlace(bufB, pFInv, bufA);
        applyPermI16InPlace(bufA, pS1Inv, bufB);
        applyPermI16InPlace(bufB, pF, bufA);
        applyPermI16InPlace(bufA, pS2Inv, bufB);
        applyPermI16InPlace(bufB, pFInv, bufA);

        const changedIdxArr: number[] = [];
        const changedSrcArr: number[] = [];
        let nonCenterChanged = false;
        let touchedFacesMask = 0;
        for (let i = 0; i < 150; i++) {
          const src = bufA[i];
          if (src !== i) {
            if (IS_CENTER_OFFSET_5X5[i % 25]) {
              changedIdxArr.push(i);
              changedSrcArr.push(src);
              touchedFacesMask |= 1 << ((i / 25) | 0);
            } else {
              nonCenterChanged = true;
              break;
            }
          }
        }
        if (!nonCenterChanged && changedIdxArr.length === 3) {
          const sig = `${changedIdxArr[0]}:${changedSrcArr[0]},${changedIdxArr[1]}:${changedSrcArr[1]},${changedIdxArr[2]}:${changedSrcArr[2]}`;
          if (!seenEffects.has(sig)) {
            seenEffects.add(sig);
            list.push({
              moves: [s1, f, s2, fInv, s1Inv, f, s2Inv, fInv],
              changedIdx: Int16Array.from(changedIdxArr),
              changedSrc: Int16Array.from(changedSrcArr),
              touchedFacesMask,
              perm: Int16Array.from(bufA),
            });
          }
        }
      }
    }
  }

  cachedCenterComms = list;
  return list;
}

interface ShortCenterMacro5x5 {
  moves: Move5x5[];
  perm: Int16Array;
  touchedFacesMask: number;
  changedIdx: Int16Array;
  changedSrc: Int16Array;
}

let cachedShortCenterMacros: ShortCenterMacro5x5[] | null = null;
function getShortCenterMacros5x5(): ShortCenterMacro5x5[] {
  if (cachedShortCenterMacros) return cachedShortCenterMacros;

  const list: ShortCenterMacro5x5[] = [];
  const seen = new Set<string>();
  const bufA = new Int16Array(150);
  const bufB = new Int16Array(150);

  const axisOf = (token: string) => {
    const ch = token.startsWith('2') ? token[1] : token[0];
    if (ch === 'U' || ch === 'D' || ch === 'E') return 'y';
    if (ch === 'R' || ch === 'L' || ch === 'M') return 'x';
    return 'z';
  };

  const addMacro = (moves: Move5x5[]) => {
    for (let i = 0; i < 150; i++) bufA[i] = i;
    for (const m of moves) {
      applyPermI16InPlace(bufA, getMovePerm5x5I16(m), bufB);
      bufA.set(bufB);
    }
    for (let f = 0; f < 6; f++) {
      const midIdx = f * 25 + 12;
      if (bufA[midIdx] !== midIdx) return;
    }
    let touchedFacesMask = 0;
    const changedIdxArr: number[] = [];
    const changedSrcArr: number[] = [];
    const sigParts: string[] = [];
    for (let f = 0; f < 6; f++) {
      let broken = false;
      for (const off of CENTER_OFFSETS_5X5) {
        const idx = f * 25 + off;
        const src = bufA[idx];
        if (((src / 25) | 0) !== f) broken = true;
        if (src !== idx) {
          changedIdxArr.push(idx);
          changedSrcArr.push(src);
          sigParts.push(`${idx}:${src}`);
        }
      }
      if (broken) touchedFacesMask |= 1 << f;
    }
    if (sigParts.length === 0) return;
    const sig = sigParts.join(',');
    if (seen.has(sig)) return;
    seen.add(sig);
    list.push({
      moves,
      perm: Int16Array.from(bufA),
      touchedFacesMask,
      changedIdx: Int16Array.from(changedIdxArr),
      changedSrc: Int16Array.from(changedSrcArr),
    });
  };

  const wideBases: Move5x5[] = ['Uw', 'Dw', 'Rw', 'Lw', 'Fw', 'Bw'];
  const nonFixedSlices = ALL_SLICES_FOR_COMMS.filter(
    (s) => s[0] !== 'M' && s[0] !== 'E' && s[0] !== 'S',
  );
  const wideAndSlices: Move5x5[] = [...ALL_SLICES_FOR_COMMS];
  for (const w of wideBases) wideAndSlices.push(w, `${w}'` as Move5x5, `${w}2` as Move5x5);

  for (const s of nonFixedSlices) addMacro([s]);
  for (const w of wideBases) {
    addMacro([w]);
    addMacro([`${w}'` as Move5x5]);
    addMacro([`${w}2` as Move5x5]);
  }
  for (const s of wideAndSlices) {
    const sAx = axisOf(s);
    const sInv = invert5x5Move(s);
    for (const f of ALL_OUTER_FOR_COMMS) {
      if (axisOf(f) === sAx) continue;
      addMacro([s, f, sInv]);
    }
  }

  list.sort((a, b) => a.moves.length - b.moves.length);
  cachedShortCenterMacros = list;
  return list;
}

function stickersToU8(s: StickerColor[]): Uint8Array {
  const out = new Uint8Array(150);
  for (let i = 0; i < 150; i++) out[i] = FACE_TO_CODE[s[i] as FaceId];
  return out;
}

function applySeqU8InPlace(cur: Uint8Array, scratch: Uint8Array, seq: Move5x5[]): void {
  for (const m of seq) {
    const mp = getMovePerm5x5I16(m);
    for (let i = 0; i < 150; i++) scratch[i] = cur[mp[i]];
    cur.set(scratch);
  }
}

function solveCenters5x5(startStickers: StickerColor[]): { stickers: StickerColor[]; moves: Move5x5[] } {
  const curU8 = stickersToU8(startStickers);
  const scratchU8 = new Uint8Array(150);
  const allMoves: Move5x5[] = [];
  const shortMacros = getShortCenterMacros5x5();
  const comms = getCenterComms();
  const allSetups = getCachedSetups5x5();

  const solveFaceOrder: FaceId[] = ['U', 'D', 'F', 'B', 'L'];
  let solvedMask = 0;

  for (const targetFace of solveFaceOrder) {
    const faceIdx = FACE_TO_CODE[targetFace];
    const faceBit = 1 << faceIdx;
    const faceStart = faceIdx * 25;
    const faceEnd = faceStart + 25;
    const targetSlots = CENTER_OFFSETS_5X5.map((o) => faceStart + o);

    const eligibleShorts = shortMacros.filter((m) => (m.touchedFacesMask & solvedMask) === 0);
    const eligibleComms = comms.filter(
      (comm) => (comm.touchedFacesMask & faceBit) !== 0 && (comm.touchedFacesMask & solvedMask) === 0,
    );
    const shortSetups0 = allSetups[0];
    const shortSetups1 = allSetups[1].filter((s) => (s.facesMask & solvedMask) === 0);
    const shortSetupTiers = [shortSetups0, shortSetups1];
    const commSetupTiers = [
      shortSetups0,
      shortSetups1,
      allSetups[2].filter((s) => (s.facesMask & solvedMask) === 0),
    ];

    const countWrong = () => {
      let w = 0;
      for (let i = 0; i < 8; i++) if (curU8[targetSlots[i]] !== faceIdx) w++;
      return w;
    };

    let wrongCountBefore = countWrong();
    let safety = 0;
    while (wrongCountBefore > 0 && safety++ < 48) {
      let bestMoves: Move5x5[] | null = null;
      let bestScore = -1;

      // Tier 1: short 1-move & 3-move triggers with 0-move or 1-move outer setup (O(changed))
      for (let tierIdx = 0; tierIdx < 2; tierIdx++) {
        const setups = shortSetupTiers[tierIdx];
        for (let si = 0; si < setups.length; si++) {
          const setup = setups[si];
          const S = setup.setupPerm;
          const baseLen = setup.len << 1;

          for (let mi = 0; mi < eligibleShorts.length; mi++) {
            const macro = eligibleShorts[mi];
            const mLen = macro.moves.length;
            if (tierIdx === 1 && mLen === 3 && bestScore >= 600) break;

            const cIdx = macro.changedIdx;
            const cSrc = macro.changedSrc;
            let delta = 0;
            for (let k = 0; k < cIdx.length; k++) {
              const idx = cIdx[k];
              if (idx >= faceStart && idx < faceEnd) {
                const dst = S[idx];
                const oldW = curU8[dst] !== faceIdx ? 1 : 0;
                const newW = curU8[S[cSrc[k]]] !== faceIdx ? 1 : 0;
                delta += oldW - newW;
              }
            }
            if (delta > 0) {
              const wrongAfter = wrongCountBefore - delta;
              const score = (delta * 1000) / (baseLen + mLen) + (wrongAfter === 0 ? 500 : 0);
              if (score > bestScore) {
                bestScore = score;
                bestMoves = [...setup.moves, ...macro.moves, ...setup.undo];
              }
            }
          }
          if (bestMoves && bestScore >= 900) break;
        }
        if (bestMoves && bestScore >= 900) break;
      }

      // Tier 2: 8-move pure center 3-cycle commutators (only 3 changed indices!)
      if (!bestMoves || bestScore < 240) {
        outerSearch:
        for (let tierIdx = 0; tierIdx < commSetupTiers.length; tierIdx++) {
          const setups = commSetupTiers[tierIdx];
          for (let si = 0; si < setups.length; si++) {
            const setup = setups[si];
            const S = setup.setupPerm;
            const totalLen = (setup.len << 1) + 8;

            for (let ci = 0; ci < eligibleComms.length; ci++) {
              const comm = eligibleComms[ci];
              const cIdx = comm.changedIdx;
              const cSrc = comm.changedSrc;
              let delta = 0;
              for (let k = 0; k < 3; k++) {
                const idx = cIdx[k];
                if (idx >= faceStart && idx < faceEnd) {
                  const dst = S[idx];
                  const oldW = curU8[dst] !== faceIdx ? 1 : 0;
                  const newW = curU8[S[cSrc[k]]] !== faceIdx ? 1 : 0;
                  delta += oldW - newW;
                }
              }
              if (delta > 0) {
                const wrongAfter = wrongCountBefore - delta;
                const score = (delta * 1000) / totalLen + (wrongAfter === 0 ? 500 : 0);
                if (score > bestScore) {
                  bestScore = score;
                  bestMoves = [...setup.moves, ...comm.moves, ...setup.undo];
                  if (wrongAfter === 0 || (tierIdx === 2 && delta >= 2)) break outerSearch;
                }
              }
            }
          }
          if (bestMoves && bestScore >= 240) break;
        }
      }

      if (!bestMoves) {
        throw new Error(`Unable to complete center face ${targetFace}.`);
      }
      applySeqU8InPlace(curU8, scratchU8, bestMoves);
      allMoves.push(...bestMoves);
      wrongCountBefore = countWrong();
    }

    solvedMask |= faceBit;
  }

  return { stickers: applySeq5x5(startStickers, allMoves), moves: allMoves };
}

interface WingCommutator {
  moves: Move5x5[];
  perm: Int16Array;
  wingF0: Int16Array;    // length 3: f0 sticker of each changed wing
  wingF1: Int16Array;    // length 3: f1 sticker of each changed wing
  wingSrc0: Int16Array;  // length 3: perm[f0]
  wingSrc1: Int16Array;  // length 3: perm[f1]
}

const SLICE_FOR_WINGS: Move5x5[] = [
  '2U', "2U'", '2U2', '2D', "2D'", '2D2',
  '2R', "2R'", '2R2', '2L', "2L'", '2L2',
  '2F', "2F'", '2F2', '2B', "2B'", '2B2',
];

let cachedWingComms: WingCommutator[] | null = null;
function getWingComms(): WingCommutator[] {
  if (cachedWingComms) return cachedWingComms;
  const list: WingCommutator[] = [];
  const seenEffects = new Set<string>();
  const bufA = new Int16Array(150);
  const bufB = new Int16Array(150);

  for (const s1 of SLICE_FOR_WINGS) {
    const s1Inv = invert5x5Move(s1);
    const pS1 = getMovePerm5x5I16(s1);
    const pS1Inv = getMovePerm5x5I16(s1Inv);
    for (const f1 of OUTER_TURNS) {
      const f1Inv = invert5x5Move(f1);
      const pF1 = getMovePerm5x5I16(f1);
      const pF1Inv = getMovePerm5x5I16(f1Inv);
      for (const f2 of OUTER_TURNS) {
        if (f1[0] === f2[0]) continue;
        const f2Inv = invert5x5Move(f2);
        const pF2 = getMovePerm5x5I16(f2);
        const pF2Inv = getMovePerm5x5I16(f2Inv);

        for (let i = 0; i < 150; i++) bufA[i] = i;
        applyPermI16InPlace(bufA, pS1, bufB);
        applyPermI16InPlace(bufB, pF1, bufA);
        applyPermI16InPlace(bufA, pF2, bufB);
        applyPermI16InPlace(bufB, pF1Inv, bufA);
        applyPermI16InPlace(bufA, pS1Inv, bufB);
        applyPermI16InPlace(bufB, pF1, bufA);
        applyPermI16InPlace(bufA, pF2Inv, bufB);
        applyPermI16InPlace(bufB, pF1Inv, bufA);

        let nonWingChanged = false;
        const changedStickers: number[] = [];
        for (let i = 0; i < 150; i++) {
          if (bufA[i] !== i) {
            if (IS_CENTER_OFFSET_5X5[i % 25]) {
              nonWingChanged = true;
              break;
            }
            changedStickers.push(i);
          }
        }
        if (!nonWingChanged && changedStickers.length === 6) {
          const wings: number[] = [];
          for (let w = 0; w < 24; w++) {
            const [a, b] = WING_FACELETS[w];
            if (bufA[a] !== a || bufA[b] !== b) wings.push(w);
          }
          if (wings.length === 3) {
            const sig = changedStickers.map((idx) => `${idx}:${bufA[idx]}`).join(',');
            if (!seenEffects.has(sig)) {
              seenEffects.add(sig);
              const f0s = [WING_FACELETS[wings[0]][0], WING_FACELETS[wings[1]][0], WING_FACELETS[wings[2]][0]];
              const f1s = [WING_FACELETS[wings[0]][1], WING_FACELETS[wings[1]][1], WING_FACELETS[wings[2]][1]];
              list.push({
                moves: [s1, f1, f2, f1Inv, s1Inv, f1, f2Inv, f1Inv],
                perm: Int16Array.from(bufA),
                wingF0: Int16Array.from(f0s),
                wingF1: Int16Array.from(f1s),
                wingSrc0: Int16Array.from(f0s.map((idx) => bufA[idx])),
                wingSrc1: Int16Array.from(f1s.map((idx) => bufA[idx])),
              });
            }
          }
        }
      }
    }
  }

  cachedWingComms = list;
  return list;
}

const WING_PARITY_SEQ: Move5x5[] = [
  '2R2', 'B2', 'U2', '2L', 'U2', "2R'", 'U2', '2R', 'U2', 'F2', '2R', 'F2', "2L'", 'B2', '2R2',
];

function solveWings5x5(startStickers: StickerColor[]): { stickers: StickerColor[]; moves: Move5x5[] } {
  const curU8 = stickersToU8(startStickers);
  const scratchU8 = new Uint8Array(150);
  const allMoves: Move5x5[] = [];
  const wingComms = getWingComms();
  const setupTiers = getCachedSetups5x5();

  const wingF0 = Int16Array.from(WING_FACELETS.map(([a]) => a));
  const wingF1 = Int16Array.from(WING_FACELETS.map(([, b]) => b));
  const target0 = new Uint8Array(24);
  const target1 = new Uint8Array(24);

  const loadTargets = (s: Uint8Array) => {
    for (let w = 0; w < 24; w++) {
      const [m0, m1] = MIDGE_5X5_FACELETS[w >> 1];
      if (WING_TARGET_SWAPPED[w]) {
        target0[w] = s[m1];
        target1[w] = s[m0];
      } else {
        target0[w] = s[m0];
        target1[w] = s[m1];
      }
    }
  };

  const countUnsolved = (s: Uint8Array): number => {
    let wrong = 0;
    for (let w = 0; w < 24; w++) {
      if (s[wingF0[w]] !== target0[w] || s[wingF1[w]] !== target1[w]) wrong++;
    }
    return wrong;
  };

  const wingStateSig = (s: Uint8Array): string => {
    let out = '';
    for (let w = 0; w < 24; w++) {
      out += String.fromCharCode(48 + s[wingF0[w]], 48 + s[wingF1[w]]);
    }
    return out;
  };

  const getWingPermParity = (s: Uint8Array): number => {
    const keyToSlot = new Int8Array(36).fill(-1);
    for (let w = 0; w < 24; w++) {
      keyToSlot[target0[w] * 6 + target1[w]] = w;
    }
    const perm = new Array<number>(24);
    for (let w = 0; w < 24; w++) {
      const dest = keyToSlot[s[wingF0[w]] * 6 + s[wingF1[w]]];
      if (dest < 0) return 0;
      perm[w] = dest;
    }
    return permParity(perm);
  };

  loadTargets(curU8);
  if (getWingPermParity(curU8) === 1) {
    let bestParitySeq: Move5x5[] = WING_PARITY_SEQ;
    scratchU8.set(curU8);
    const tmp = new Uint8Array(150);
    applySeqU8InPlace(scratchU8, tmp, WING_PARITY_SEQ);
    loadTargets(scratchU8);
    let bestWrong = countUnsolved(scratchU8);
    for (const m of OUTER_TURNS) {
      const seq = [m, ...WING_PARITY_SEQ, invert5x5Move(m)];
      scratchU8.set(curU8);
      applySeqU8InPlace(scratchU8, tmp, seq);
      loadTargets(scratchU8);
      const w = countUnsolved(scratchU8);
      if (w < bestWrong) {
        bestWrong = w;
        bestParitySeq = seq;
      }
    }
    applySeqU8InPlace(curU8, tmp, bestParitySeq);
    allMoves.push(...bestParitySeq);
  }

  loadTargets(curU8);
  const visited = new Set<string>([wingStateSig(curU8)]);
  const candBuf = new Uint8Array(150);
  let wrongBefore = countUnsolved(curU8);
  let safety = 0;

  // Evaluate exact delta for a 3-wing commutator under setup S in O(3)
  const evalWingDelta = (S: Int16Array, comm: WingCommutator): number => {
    let delta = 0;
    const wf0 = comm.wingF0;
    const wf1 = comm.wingF1;
    const ws0 = comm.wingSrc0;
    const ws1 = comm.wingSrc1;
    for (let k = 0; k < 3; k++) {
      const dstA = S[wf0[k]];
      const dstB = S[wf1[k]];
      const w = STICKER_TO_WING_5X5[dstA];
      const t0 = target0[w];
      const t1 = target1[w];
      const swapped = STICKER_WING_SIDE_5X5[dstA] === 1;
      const oldOk = swapped
        ? curU8[dstA] === t1 && curU8[dstB] === t0
        : curU8[dstA] === t0 && curU8[dstB] === t1;
      const newC0 = curU8[S[ws0[k]]];
      const newC1 = curU8[S[ws1[k]]];
      const newOk = swapped
        ? newC0 === t1 && newC1 === t0
        : newC0 === t0 && newC1 === t1;
      if (newOk !== oldOk) delta += newOk ? 1 : -1;
    }
    return delta;
  };

  while (wrongBefore > 0 && safety++ < 110) {
    let bestSeq: Move5x5[] | null = null;
    let bestScore = -1;

    searchLoop:
    for (let tierIdx = 0; tierIdx < setupTiers.length; tierIdx++) {
      if (tierIdx === 2 && bestSeq) break;
      const setups = setupTiers[tierIdx];
      for (let si = 0; si < setups.length; si++) {
        const setup = setups[si];
        const S = setup.setupPerm;
        const totalLen = (setup.len << 1) + 8;

        for (let ci = 0; ci < wingComms.length; ci++) {
          const comm = wingComms[ci];
          const delta = evalWingDelta(S, comm);
          if (delta > 0) {
            const wAfter = wrongBefore - delta;
            const score = (delta * 1000) / totalLen + (wAfter === 0 ? 500 : 0);
            if (score > bestScore) {
              bestScore = score;
              bestSeq = [...setup.moves, ...comm.moves, ...setup.undo];
              if (wAfter === 0 || (tierIdx <= 1 && delta >= 3)) break searchLoop;
              if (tierIdx === 2 && delta >= 2) break searchLoop;
            }
          }
        }
      }
      if (bestSeq && tierIdx === 0 && bestScore >= 240) break;
    }

    if (!bestSeq) {
      for (const pass of [
        { maxIncrease: 1, requireFixedOne: true },
        { maxIncrease: 2, requireFixedOne: true },
        { maxIncrease: 2, requireFixedOne: false },
      ]) {
        if (bestSeq) break;
        fallbackLoop:
        for (let tierIdx = 0; tierIdx < setupTiers.length; tierIdx++) {
          const setups = setupTiers[tierIdx];
          for (let si = 0; si < setups.length; si++) {
            const setup = setups[si];
            const S = setup.setupPerm;
            for (let ci = 0; ci < wingComms.length; ci++) {
              const comm = wingComms[ci];
              let delta = 0;
              let fixedOne = false;
              let touchesWrong = false;
              const wf0 = comm.wingF0;
              const wf1 = comm.wingF1;
              const ws0 = comm.wingSrc0;
              const ws1 = comm.wingSrc1;
              for (let k = 0; k < 3; k++) {
                const dstA = S[wf0[k]];
                const dstB = S[wf1[k]];
                const w = STICKER_TO_WING_5X5[dstA];
                const t0 = target0[w];
                const t1 = target1[w];
                const swapped = STICKER_WING_SIDE_5X5[dstA] === 1;
                const oldOk = swapped
                  ? curU8[dstA] === t1 && curU8[dstB] === t0
                  : curU8[dstA] === t0 && curU8[dstB] === t1;
                if (!oldOk) touchesWrong = true;
                const newC0 = curU8[S[ws0[k]]];
                const newC1 = curU8[S[ws1[k]]];
                const newOk = swapped
                  ? newC0 === t1 && newC1 === t0
                  : newC0 === t0 && newC1 === t1;
                if (newOk !== oldOk) {
                  delta += newOk ? 1 : -1;
                  if (newOk) fixedOne = true;
                }
              }
              const ok = pass.requireFixedOne ? fixedOne : touchesWrong;
              if (ok && wrongBefore - delta <= wrongBefore + pass.maxIncrease) {
                candBuf.set(curU8);
                for (let k = 0; k < 3; k++) {
                  candBuf[S[wf0[k]]] = curU8[S[ws0[k]]];
                  candBuf[S[wf1[k]]] = curU8[S[ws1[k]]];
                }
                const sig = wingStateSig(candBuf);
                if (!visited.has(sig)) {
                  bestSeq = [...setup.moves, ...comm.moves, ...setup.undo];
                  break fallbackLoop;
                }
              }
            }
          }
        }
      }
    }

    if (!bestSeq) {
      throw new Error('Unable to finish pairing 5x5 wing edges.');
    }

    applySeqU8InPlace(curU8, scratchU8, bestSeq);
    visited.add(wingStateSig(curU8));
    allMoves.push(...bestSeq);
    wrongBefore = countUnsolved(curU8);
  }

  return { stickers: applySeq5x5(startStickers, allMoves), moves: allMoves };
}

function simplifyMoves5x5(moves: Move5x5[]): Move5x5[] {
  const stack: Move5x5[] = [];
  for (const m of moves) {
    if (stack.length === 0) {
      stack.push(m);
      continue;
    }
    const prev = stack[stack.length - 1];
    const pSuf = prev.endsWith("'") ? 3 : prev.endsWith('2') ? 2 : 1;
    const pBase = pSuf !== 1 ? prev.slice(0, -1) : prev;
    const mSuf = m.endsWith("'") ? 3 : m.endsWith('2') ? 2 : 1;
    const mBase = mSuf !== 1 ? m.slice(0, -1) : m;

    if (pBase === mBase) {
      stack.pop();
      const total = (pSuf + mSuf) % 4;
      if (total === 1) stack.push(pBase as Move5x5);
      else if (total === 2) stack.push(`${pBase}2` as Move5x5);
      else if (total === 3) stack.push(`${pBase}'` as Move5x5);
    } else {
      stack.push(m);
    }
  }
  return stack;
}

export function extract3x3FaceletsFrom5x5(norm: FaceId[]): string {
  const indices3x3 = [0, 2, 4, 10, 12, 14, 20, 22, 24];
  let str = '';
  for (let f = 0; f < 6; f++) {
    for (const off of indices3x3) {
      str += norm[f * 25 + off];
    }
  }
  return str;
}

export function solve5x5PhasedFromStickers(stickers: StickerColor[]): SolveResult<Move5x5> {
  const val = validate5x5State(stickers);
  if (!val.valid || !val.normalized) {
    throw new Error(val.error ?? 'Invalid 5x5 cube state.');
  }
  if (isSolved5x5(stickers)) return { moves: [], phases: [] };

  const norm: StickerColor[] = [...val.normalized];

  const phase1 = solveCenters5x5(norm);
  const phase2 = solveWings5x5(phase1.stickers);

  const facelets3x3 = extract3x3FaceletsFrom5x5(phase2.stickers as FaceId[]);
  const cube3 = Cube.fromString(facelets3x3);
  const sol3Str = cube3.isSolved() ? '' : cube3.solve();
  const phase3Moves = sol3Str
    ? (sol3Str.trim().split(/\s+/) as Move5x5[])
    : [];

  return buildPhasedSolution<Move5x5>(
    [
      { name: 'Centers', moves: phase1.moves },
      { name: 'Wing Edges', moves: phase2.moves },
      { name: '3x3 Finish', moves: phase3Moves },
    ],
    simplifyMoves5x5,
  );
}

export function solve5x5FromStickers(stickers: StickerColor[]): Move5x5[] {
  return solve5x5PhasedFromStickers(stickers).moves;
}

export function describe5x5MoveVi(move: Move5x5): string {
  const suf = move.endsWith("'") ? "'" : move.endsWith('2') ? '2' : '';
  const base = suf ? move.slice(0, -1) : move;
  const dir =
    suf === '2' ? '180°' : suf === "'" ? 'counter-clockwise 90°' : 'clockwise 90°';

  const faceNames: Record<string, string> = {
    U: 'Top (White)',
    R: 'Right (Red)',
    F: 'Front (Green)',
    D: 'Bottom (Yellow)',
    L: 'Left (Orange)',
    B: 'Back (Blue)',
  };

  if (base === 'M') return `Rotate middle slice (L direction) ${dir}`;
  if (base === 'E') return `Rotate equator slice (D direction) ${dir}`;
  if (base === 'S') return `Rotate standing slice (F direction) ${dir}`;
  if (base.endsWith('w')) {
    return `Rotate 2 outer layers of ${faceNames[base[0]]} ${dir}`;
  }
  if (base.startsWith('2')) {
    return `Rotate 2nd inner slice of ${faceNames[base[1]]} ${dir}`;
  }
  return `Rotate ${faceNames[base]} face ${dir}`;
}

export interface Pattern5x5 {
  id: string;
  nameVi: string;
  subtitleVi: string;
  moves: Move5x5[];
}

export const FAMOUS_PATTERNS_5X5: Pattern5x5[] = [
  {
    id: 'checker-5',
    nameVi: '5x5 Checkerboard',
    subtitleVi: 'Symmetric checkerboard across all 25 stickers per face',
    moves: ['Uw2', 'Dw2', 'Rw2', 'Lw2', 'Fw2', 'Bw2', 'U2', 'D2', 'R2', 'L2', 'F2', 'B2'],
  },
  {
    id: 'cube-in-cube-5',
    nameVi: '5-Layer Cube in Cube',
    subtitleVi: 'Nested 3D inner-cube effect on the 5x5',
    moves: ['F', 'L', 'F', "U'", 'R', 'U', 'F2', 'L2', "U'", "L'", 'B', "D'", "B'", 'L2', 'U', '2F', '2L', '2F', "2U'", '2R', '2U', '2F2', '2L2', "2U'", "2L'", '2B', "2D'", "2B'", '2L2', '2U'],
  },
  {
    id: 'dots-5',
    nameVi: '3x3 Center Dots',
    subtitleVi: 'Swaps the full 3x3 center cluster across all 6 faces',
    moves: ['Uw', "Dw'", 'Rw', "Lw'", 'Fw', "Bw'", 'Uw', "Dw'"],
  },
];
