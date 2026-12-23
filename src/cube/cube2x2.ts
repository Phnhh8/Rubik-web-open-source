import { COLOR_PALETTE, FaceId, StickerColor, FACE_ORDER } from './cubeModel';
import { buildPhasedSolution, SolveResult } from './solutionTypes';

export type Move2x2 =
  | 'U' | "U'" | 'U2'
  | 'R' | "R'" | 'R2'
  | 'F' | "F'" | 'F2'
  | 'D' | "D'" | 'D2'
  | 'L' | "L'" | 'L2'
  | 'B' | "B'" | 'B2';

export function createSolved2x2(): StickerColor[] {
  const arr: StickerColor[] = [];
  for (const f of FACE_ORDER) {
    for (let i = 0; i < 4; i++) arr.push(f);
  }
  return arr;
}

export function createBlank2x2(): StickerColor[] {
  // Keep DBL corner (indices: D[2]=14, L[2]=18, B[3]=23) as orientation anchor
  const arr = new Array<StickerColor>(24).fill('X');
  arr[14] = 'D';
  arr[18] = 'L';
  arr[23] = 'B';
  return arr;
}

export const ANCHOR_2X2_INDICES = new Set([14, 18, 23]);

function cycle4(arr: StickerColor[], a: number, b: number, c: number, d: number) {
  const tmp = arr[d];
  arr[d] = arr[c];
  arr[c] = arr[b];
  arr[b] = arr[a];
  arr[a] = tmp;
}

function rotate2x2FaceCW(arr: StickerColor[], off: number) {
  cycle4(arr, off + 0, off + 1, off + 3, off + 2);
}

export function applyQuarterTurn2x2CW(stickers: StickerColor[], face: FaceId): StickerColor[] {
  const s = [...stickers];
  switch (face) {
    case 'U':
      rotate2x2FaceCW(s, 0);
      // F(8,9) -> L(16,17) -> B(20,21) -> R(4,5)
      cycle4(s, 8, 16, 20, 4);
      cycle4(s, 9, 17, 21, 5);
      break;
    case 'R':
      rotate2x2FaceCW(s, 4);
      // U(3,1) -> B(20,22) -> D(15,13) -> F(11,9)
      cycle4(s, 3, 20, 15, 11);
      cycle4(s, 1, 22, 13, 9);
      break;
    case 'F':
      rotate2x2FaceCW(s, 8);
      // U(2,3) -> R(4,6) -> D(13,12) -> L(19,17)
      cycle4(s, 2, 4, 13, 19);
      cycle4(s, 3, 6, 12, 17);
      break;
    case 'D':
      rotate2x2FaceCW(s, 12);
      // F(10,11) -> R(6,7) -> B(22,23) -> L(18,19)
      cycle4(s, 10, 6, 22, 18);
      cycle4(s, 11, 7, 23, 19);
      break;
    case 'L':
      rotate2x2FaceCW(s, 16);
      // U(0,2) -> F(8,10) -> D(12,14) -> B(23,21)
      cycle4(s, 0, 8, 12, 23);
      cycle4(s, 2, 10, 14, 21);
      break;
    case 'B':
      rotate2x2FaceCW(s, 20);
      // U(1,0) -> L(16,18) -> D(14,15) -> R(7,5)
      cycle4(s, 1, 16, 14, 7);
      cycle4(s, 0, 18, 15, 5);
      break;
  }
  return s;
}

export function applyMove2x2(stickers: StickerColor[], move: Move2x2): StickerColor[] {
  const face = move[0] as FaceId;
  const suffix = move.slice(1);
  if (suffix === '') return applyQuarterTurn2x2CW(stickers, face);
  if (suffix === '2') return applyQuarterTurn2x2CW(applyQuarterTurn2x2CW(stickers, face), face);
  return applyQuarterTurn2x2CW(
    applyQuarterTurn2x2CW(applyQuarterTurn2x2CW(stickers, face), face),
    face,
  );
}

export function generateScramble2x2(length = 11): Move2x2[] {
  const faces: FaceId[] = ['U', 'R', 'F'];
  const suffixes = ['', "'", '2'];
  const moves: Move2x2[] = [];
  let prev: FaceId | null = null;
  for (let i = 0; i < length; i++) {
    const allowed = faces.filter((f) => f !== prev);
    const face = allowed[Math.floor(Math.random() * allowed.length)];
    const suffix = suffixes[Math.floor(Math.random() * suffixes.length)];
    moves.push(`${face}${suffix}` as Move2x2);
    prev = face;
  }
  return moves;
}

export function isSolved2x2(stickers: StickerColor[]): boolean {
  for (let f = 0; f < 6; f++) {
    const base = stickers[f * 4];
    if (base === 'X') return false;
    for (let i = 1; i < 4; i++) {
      if (stickers[f * 4 + i] !== base) return false;
    }
  }
  return true;
}

const CORNER_FACELETS_2X2: [number, number, number][] = [
  [3, 4, 9],    // URF (0)
  [2, 8, 17],   // UFL (1)
  [0, 16, 21],  // ULB (2)
  [1, 20, 5],   // UBR (3)
  [13, 11, 6],  // DFR (4)
  [12, 19, 10], // DLF (5)
  [14, 23, 18], // DBL (6)
  [15, 7, 22],  // DRB (7)
];

const CORNER_COLORS_2X2: [FaceId, FaceId, FaceId][] = [
  ['U', 'R', 'F'],
  ['U', 'F', 'L'],
  ['U', 'L', 'B'],
  ['U', 'B', 'R'],
  ['D', 'F', 'R'],
  ['D', 'L', 'F'],
  ['D', 'B', 'L'],
  ['D', 'R', 'B'],
];

const OPPOSITE_COLOR: Record<FaceId, FaceId> = {
  U: 'D', D: 'U',
  R: 'L', L: 'R',
  F: 'B', B: 'F',
};

export interface Validation2x2Result {
  valid: boolean;
  error?: string;
  cp?: number[];
  co?: number[];
}

export function validate2x2State(stickers: StickerColor[]): Validation2x2Result {
  const blanks = stickers.filter((c) => c === 'X').length;
  if (blanks > 0) {
    return {
      valid: false,
      error: `${blanks} sticker(s) are still uncolored. Please fill all 24 stickers on the 2x2 cube.`,
    };
  }

  const counts: Record<FaceId, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const c of stickers) {
    if (c !== 'X') counts[c]++;
  }
  for (const face of FACE_ORDER) {
    if (counts[face] !== 4) {
      return {
        valid: false,
        error: `${COLOR_PALETTE[face].nameVi} currently has ${counts[face]} stickers (each color must have exactly 4).`,
      };
    }
  }

  // Determine orientation frame from DBL corner (indices 14, 23, 18 -> D, B, L)
  const dblD = stickers[14] as FaceId;
  const dblB = stickers[23] as FaceId;
  const dblL = stickers[18] as FaceId;

  if (new Set([dblD, dblB, dblL]).size !== 3 ||
      OPPOSITE_COLOR[dblD] === dblB ||
      OPPOSITE_COLOR[dblD] === dblL ||
      OPPOSITE_COLOR[dblB] === dblL) {
    return {
      valid: false,
      error: 'The anchor Down-Back-Left (DBL) corner has an invalid color combination.',
    };
  }

  // Verify cyclic handedness of DBL colors against standard corner set
  const colorToFace: Record<FaceId, FaceId> = {
    [dblD]: 'D',
    [OPPOSITE_COLOR[dblD]]: 'U',
    [dblB]: 'B',
    [OPPOSITE_COLOR[dblB]]: 'F',
    [dblL]: 'L',
    [OPPOSITE_COLOR[dblL]]: 'R',
  } as Record<FaceId, FaceId>;

  const normalized = stickers.map((c) => colorToFace[c as FaceId]);

  const cp = new Array<number>(8).fill(-1);
  const co = new Array<number>(8).fill(0);
  const seen = new Set<number>();

  for (let i = 0; i < 8; i++) {
    const f = CORNER_FACELETS_2X2[i];
    let ori = -1;
    for (let o = 0; o < 3; o++) {
      const col = normalized[f[o]];
      if (col === 'U' || col === 'D') {
        ori = o;
        break;
      }
    }
    if (ori === -1) {
      return {
        valid: false,
        error: 'A corner is missing an opposite White/Yellow sticker. Please check your colors.',
      };
    }
    const c0 = normalized[f[ori]];
    const c1 = normalized[f[(ori + 1) % 3]];
    const c2 = normalized[f[(ori + 2) % 3]];

    let match = -1;
    for (let j = 0; j < 8; j++) {
      if (
        CORNER_COLORS_2X2[j][0] === c0 &&
        CORNER_COLORS_2X2[j][1] === c1 &&
        CORNER_COLORS_2X2[j][2] === c2
      ) {
        match = j;
        break;
      }
    }
    if (match === -1) {
      return {
        valid: false,
        error: 'A corner has a 3-color combination that does not exist on a standard 2x2 cube.',
      };
    }
    if (seen.has(match)) {
      return {
        valid: false,
        error: 'Duplicate corner piece detected. Please recheck your sticker colors.',
      };
    }
    seen.add(match);
    cp[i] = match;
    co[i] = ori;
  }

  const twist = co.reduce((a, b) => a + b, 0);
  if (twist % 3 !== 0) {
    return {
      valid: false,
      error: 'Corner twist parity error: A corner is twisted in an unsolvable orientation.',
    };
  }

  return { valid: true, cp, co };
}

// --- Optimal <U, R, F> 2x2 IDA* Solver ---
// Corner 6 (DBL) stays fixed at slot 6 with ori 0; active slots are [0, 1, 2, 3, 4, 5, 7]
const ACTIVE_SLOTS = [0, 1, 2, 3, 4, 5, 7];
const SLOT_TO_IDX: Record<number, number> = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 7: 6 };

const MOVES_URF: Move2x2[] = ['U', 'U2', "U'", 'R', 'R2', "R'", 'F', 'F2', "F'"];

// Quarter-turn permutations on 8 corners
const Q_CP: Record<'U' | 'R' | 'F', number[]> = {
  U: [3, 0, 1, 2, 4, 5, 6, 7],
  R: [4, 1, 2, 0, 7, 5, 6, 3],
  F: [1, 5, 2, 3, 0, 4, 6, 7],
};
const Q_CO: Record<'U' | 'R' | 'F', number[]> = {
  U: [0, 0, 0, 0, 0, 0, 0, 0],
  R: [2, 0, 0, 1, 1, 0, 0, 2],
  F: [1, 2, 0, 0, 2, 1, 0, 0],
};

function encodePerm7(p7: number[]): number {
  let idx = 0;
  let factor = 720; // 6!
  const used = new Array<boolean>(7).fill(false);
  for (let i = 0; i < 6; i++) {
    let smaller = 0;
    for (let v = 0; v < p7[i]; v++) {
      if (!used[v]) smaller++;
    }
    used[p7[i]] = true;
    idx += smaller * factor;
    factor /= (6 - i);
  }
  return idx;
}

function decodePerm7(idx: number): number[] {
  const avail = [0, 1, 2, 3, 4, 5, 6];
  const res = new Array<number>(7);
  let factor = 720;
  let rem = idx;
  for (let i = 0; i < 6; i++) {
    const q = Math.floor(rem / factor);
    rem %= factor;
    res[i] = avail.splice(q, 1)[0];
    factor /= (6 - i);
  }
  res[6] = avail[0];
  return res;
}

function encodeOri7(o7: number[]): number {
  let idx = 0;
  for (let i = 0; i < 6; i++) {
    idx = idx * 3 + o7[i];
  }
  return idx;
}

function decodeOri7(idx: number): number[] {
  const res = new Array<number>(7).fill(0);
  let sum = 0;
  let rem = idx;
  for (let i = 5; i >= 0; i--) {
    res[i] = rem % 3;
    sum += res[i];
    rem = Math.floor(rem / 3);
  }
  res[6] = (3 - (sum % 3)) % 3;
  return res;
}

let permMoveTable: Int16Array | null = null;
let oriMoveTable: Int16Array | null = null;
let permDist: Uint8Array | null = null;
let oriDist: Uint8Array | null = null;

function ensure2x2Tables() {
  if (permDist && oriDist && permMoveTable && oriMoveTable) return;

  // Map 9 moves on perm7 (5040) and ori7 (729)
  permMoveTable = new Int16Array(5040 * 9);
  oriMoveTable = new Int16Array(729 * 9);

  // Build 9 move deltas on 8 corners first
  const moveCp: number[][] = [];
  const moveCo: number[][] = [];
  for (const face of ['U', 'R', 'F'] as const) {
    let cp = [0, 1, 2, 3, 4, 5, 6, 7];
    let co = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let pow = 0; pow < 3; pow++) {
      const nextCp = new Array<number>(8);
      const nextCo = new Array<number>(8);
      for (let i = 0; i < 8; i++) {
        const from = Q_CP[face][i];
        nextCp[i] = cp[from];
        nextCo[i] = (co[from] + Q_CO[face][i]) % 3;
      }
      cp = nextCp;
      co = nextCo;
      moveCp.push(cp);
      moveCo.push(co);
    }
  }

  for (let idx = 0; idx < 5040; idx++) {
    const p7 = decodePerm7(idx);
    for (let m = 0; m < 9; m++) {
      const np = new Array<number>(7);
      for (let slotIdx = 0; slotIdx < 7; slotIdx++) {
        const slot8 = ACTIVE_SLOTS[slotIdx];
        const from8 = moveCp[m][slot8];
        np[slotIdx] = p7[SLOT_TO_IDX[from8]];
      }
      permMoveTable[idx * 9 + m] = encodePerm7(np);
    }
  }

  for (let idx = 0; idx < 729; idx++) {
    const o7 = decodeOri7(idx);
    for (let m = 0; m < 9; m++) {
      const no = new Array<number>(7);
      for (let slotIdx = 0; slotIdx < 7; slotIdx++) {
        const slot8 = ACTIVE_SLOTS[slotIdx];
        const from8 = moveCp[m][slot8];
        no[slotIdx] = (o7[SLOT_TO_IDX[from8]] + moveCo[m][slot8]) % 3;
      }
      oriMoveTable[idx * 9 + m] = encodeOri7(no);
    }
  }

  permDist = new Uint8Array(5040).fill(255);
  permDist[0] = 0;
  const pq = [0];
  let head = 0;
  while (head < pq.length) {
    const cur = pq[head++];
    const d = permDist[cur] + 1;
    const base = cur * 9;
    for (let m = 0; m < 9; m++) {
      const nxt = permMoveTable[base + m];
      if (permDist[nxt] === 255) {
        permDist[nxt] = d;
        pq.push(nxt);
      }
    }
  }

  oriDist = new Uint8Array(729).fill(255);
  oriDist[0] = 0;
  const oq = [0];
  head = 0;
  while (head < oq.length) {
    const cur = oq[head++];
    const d = oriDist[cur] + 1;
    const base = cur * 9;
    for (let m = 0; m < 9; m++) {
      const nxt = oriMoveTable[base + m];
      if (oriDist[nxt] === 255) {
        oriDist[nxt] = d;
        oq.push(nxt);
      }
    }
  }
}

export function solve2x2FromStickers(stickers: StickerColor[]): Move2x2[] {
  const val = validate2x2State(stickers);
  if (!val.valid || !val.cp || !val.co) {
    throw new Error(val.error ?? 'Invalid 2x2 cube state.');
  }
  if (isSolved2x2(stickers)) return [];

  ensure2x2Tables();

  const p7 = ACTIVE_SLOTS.map((s) => SLOT_TO_IDX[val.cp![s]]);
  const o7 = ACTIVE_SLOTS.map((s) => val.co![s]);

  const startPerm = encodePerm7(p7);
  const startOri = encodeOri7(o7);

  if (startPerm === 0 && startOri === 0) return [];

  const path: number[] = [];

  function dfs(perm: number, ori: number, g: number, bound: number, lastFace: number): boolean {
    const h = Math.max(permDist![perm], oriDist![ori]);
    const f = g + h;
    if (f > bound) return false;
    if (perm === 0 && ori === 0) return true;

    for (let m = 0; m < 9; m++) {
      const face = Math.floor(m / 3);
      if (face === lastFace) continue;
      path.push(m);
      const np = permMoveTable![perm * 9 + m];
      const no = oriMoveTable![ori * 9 + m];
      if (dfs(np, no, g + 1, bound, face)) return true;
      path.pop();
    }
    return false;
  }

  let bound = Math.max(permDist![startPerm], oriDist![startOri]);
  while (bound <= 11) {
    if (dfs(startPerm, startOri, 0, bound, -1)) {
      return path.map((m) => MOVES_URF[m]);
    }
    bound++;
  }

  throw new Error('Could not find a 2x2 solution.');
}

export function solve2x2PhasedFromStickers(stickers: StickerColor[]): SolveResult<Move2x2> {
  const moves = solve2x2FromStickers(stickers);
  if (moves.length === 0) return { moves: [], phases: [] };
  return buildPhasedSolution([{ name: 'Optimal Finish', moves }], (s) => s);
}

export function invert2x2Move(m: Move2x2): Move2x2 {
  if (m.endsWith('2')) return m;
  if (m.endsWith("'")) return m.slice(0, -1) as Move2x2;
  return `${m}'` as Move2x2;
}

export function describe2x2MoveVi(move: Move2x2): string {
  const face = move[0] as FaceId;
  const suffix = move.slice(1);
  const faceNames: Record<FaceId, string> = {
    U: 'Top face (White)',
    R: 'Right face (Red)',
    F: 'Front face (Green)',
    D: 'Bottom face (Yellow)',
    L: 'Left face (Orange)',
    B: 'Back face (Blue)',
  };
  if (suffix === '2') return `Rotate ${faceNames[face]} 180°`;
  if (suffix === "'") return `Rotate ${faceNames[face]} counter-clockwise 90°`;
  return `Rotate ${faceNames[face]} clockwise 90°`;
}

export interface Pattern2x2 {
  id: string;
  nameVi: string;
  subtitleVi: string;
  moves: Move2x2[];
}

export const FAMOUS_PATTERNS_2X2: Pattern2x2[] = [
  {
    id: 'checker-2',
    nameVi: '2x2 Checkerboard',
    subtitleVi: 'Symmetric alternating two-color faces',
    moves: ['R2', 'F2', 'U2', 'R2', 'U2'],
  },
  {
    id: 'orb-2',
    nameVi: '3-Corner Twist',
    subtitleVi: 'Quick diagonal 3-corner orientation twist',
    moves: ['R', 'U', "R'", 'U', 'R', 'U2', "R'", 'U2'],
  },
  {
    id: 't-perm-2',
    nameVi: 'T-Perm Swap',
    subtitleVi: 'Classic adjacent 2-corner permutation',
    moves: ['R', 'U', "R'", "U'", "R'", 'F', 'R2', "U'", "R'", "U'", 'R', 'U', "R'", "F'"],
  },
];

