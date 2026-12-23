import { StickerColor } from './cubeModel';
import { buildPhasedSolution, SolveResult } from './solutionTypes';

export type PyraminxFace = 'F' | 'R' | 'L' | 'D';
export type PyraminxColor = PyraminxFace | 'X';

export type MovePyraminx =
  | 'U' | "U'" | 'u' | "u'"
  | 'L' | "L'" | 'l' | "l'"
  | 'R' | "R'" | 'r' | "r'"
  | 'B' | "B'" | 'b' | "b'";

export const PYRAMINX_FACE_ORDER: PyraminxFace[] = ['F', 'R', 'L', 'D'];

export const PYRAMINX_PALETTE: Record<
  PyraminxFace,
  { id: PyraminxFace; nameVi: string; hex: string; textOnColor: string; borderHex: string }
> = {
  F: { id: 'F', nameVi: 'Green', hex: '#16A34A', textOnColor: '#FFFFFF', borderHex: '#15803D' },
  R: { id: 'R', nameVi: 'Red', hex: '#DC2626', textOnColor: '#FFFFFF', borderHex: '#B91C1C' },
  L: { id: 'L', nameVi: 'Blue', hex: '#2563EB', textOnColor: '#FFFFFF', borderHex: '#1D4ED8' },
  D: { id: 'D', nameVi: 'Yellow', hex: '#FACC15', textOnColor: '#0F172A', borderHex: '#CA8A04' },
};

export function createSolvedPyraminx(): PyraminxColor[] {
  const arr: PyraminxColor[] = [];
  for (const f of PYRAMINX_FACE_ORDER) {
    for (let i = 0; i < 9; i++) arr.push(f);
  }
  return arr;
}

export function createBlankPyraminx(): PyraminxColor[] {
  return new Array<PyraminxColor>(36).fill('X');
}

function cycle3(arr: PyraminxColor[], a: number, b: number, c: number) {
  const tmp = arr[c];
  arr[c] = arr[b];
  arr[b] = arr[a];
  arr[a] = tmp;
}

// Face offsets: F=0, R=9, L=18, D=27
function applyTipCW(s: PyraminxColor[], vertex: 'u' | 'l' | 'r' | 'b') {
  switch (vertex) {
    case 'u':
      cycle3(s, 0, 18, 9);   // F[0] -> L[0] -> R[0]
      break;
    case 'l':
      cycle3(s, 4, 31, 26);  // F[4] -> D[4] -> L[8]
      break;
    case 'r':
      cycle3(s, 8, 13, 35);  // F[8] -> R[4] -> D[8]
      break;
    case 'b':
      cycle3(s, 17, 22, 27); // R[8] -> L[4] -> D[0]
      break;
  }
}

function applyLayerCW(s: PyraminxColor[], vertex: 'U' | 'L' | 'R' | 'B') {
  switch (vertex) {
    case 'U':
      applyTipCW(s, 'u');
      cycle3(s, 2, 20, 11);  // centers: F[2] -> L[2] -> R[2]
      cycle3(s, 1, 19, 10);  // edges: F[1] -> L[1] -> R[1]
      cycle3(s, 3, 21, 12);  // edges: F[3] -> L[3] -> R[3]
      break;
    case 'L':
      applyTipCW(s, 'l');
      cycle3(s, 5, 32, 25);  // centers: F[5] -> D[5] -> L[7]
      cycle3(s, 1, 33, 24);  // edges: F[1] -> D[6] -> L[6]
      cycle3(s, 6, 28, 21);  // edges: F[6] -> D[1] -> L[3]
      break;
    case 'R':
      applyTipCW(s, 'r');
      cycle3(s, 7, 14, 34);  // centers: F[7] -> R[5] -> D[7]
      cycle3(s, 3, 15, 33);  // edges: F[3] -> R[6] -> D[6]
      cycle3(s, 6, 10, 30);  // edges: F[6] -> R[1] -> D[3]
      break;
    case 'B':
      applyTipCW(s, 'b');
      cycle3(s, 16, 23, 29); // centers: R[7] -> L[5] -> D[2]
      cycle3(s, 12, 24, 30); // edges: R[3] -> L[6] -> D[3]
      cycle3(s, 15, 19, 28); // edges: R[6] -> L[1] -> D[1]
      break;
  }
}

export function applyMovePyraminx(stickers: PyraminxColor[], move: MovePyraminx): PyraminxColor[] {
  const s = [...stickers];
  const base = move[0];
  const prime = move.endsWith("'");
  const turns = prime ? 2 : 1;

  for (let t = 0; t < turns; t++) {
    if (base === 'u' || base === 'l' || base === 'r' || base === 'b') {
      applyTipCW(s, base);
    } else {
      applyLayerCW(s, base as 'U' | 'L' | 'R' | 'B');
    }
  }
  return s;
}

export function generateScramblePyraminx(length = 11): MovePyraminx[] {
  const layers: ('U' | 'L' | 'R' | 'B')[] = ['U', 'L', 'R', 'B'];
  const tips: ('u' | 'l' | 'r' | 'b')[] = ['u', 'l', 'r', 'b'];
  const moves: MovePyraminx[] = [];
  let prev: string | null = null;

  for (let i = 0; i < length; i++) {
    const allowed = layers.filter((f) => f !== prev);
    const f = allowed[Math.floor(Math.random() * allowed.length)];
    const suffix = Math.random() < 0.5 ? '' : "'";
    moves.push(`${f}${suffix}` as MovePyraminx);
    prev = f;
  }
  for (const t of tips) {
    const r = Math.floor(Math.random() * 3);
    if (r === 1) moves.push(t);
    else if (r === 2) moves.push(`${t}'` as MovePyraminx);
  }
  return moves;
}

export function isSolvedPyraminx(stickers: PyraminxColor[]): boolean {
  for (let f = 0; f < 4; f++) {
    const base = stickers[f * 9];
    if (base === 'X') return false;
    for (let i = 1; i < 9; i++) {
      if (stickers[f * 9 + i] !== base) return false;
    }
  }
  return true;
}

// Tips & Axial Centers: [F, L, R] for U; [F, D, L] for L; [F, R, D] for R; [R, L, D] for B
const TIP_INDICES: [number, number, number][] = [
  [0, 18, 9],   // u
  [4, 31, 26],  // l
  [8, 13, 35],  // r
  [17, 22, 27], // b
];

const CENTER_INDICES_PYR: [number, number, number][] = [
  [2, 20, 11],  // U center
  [5, 32, 25],  // L center
  [7, 14, 34],  // R center
  [16, 23, 29], // B center
];

const VERTEX_TARGET_COLORS: [PyraminxFace, PyraminxFace, PyraminxFace][] = [
  ['F', 'L', 'R'], // U
  ['F', 'D', 'L'], // L
  ['F', 'R', 'D'], // R
  ['R', 'L', 'D'], // B
];

// 6 Edges: [primary, secondary]
const PYR_EDGE_FACELETS: [number, number][] = [
  [1, 21],  // FL (0)
  [3, 10],  // FR (1)
  [6, 33],  // FD (2)
  [19, 12], // LB (3)? Wait: L[1] is vU-vB, R[3] is vU-vB -> RL/UB!
  [24, 28], // LD (4): L[6] is vL-vB, D[1] is vL-vB
  [15, 30], // RD (5): R[6] is vR-vB, D[3] is vR-vB
];

const PYR_EDGE_COLORS: [PyraminxFace, PyraminxFace][] = [
  ['F', 'L'],
  ['F', 'R'],
  ['F', 'D'],
  ['L', 'R'],
  ['L', 'D'],
  ['R', 'D'],
];

function findCyclicRotation(
  actual: [PyraminxFace, PyraminxFace, PyraminxFace],
  target: [PyraminxFace, PyraminxFace, PyraminxFace],
): number {
  for (let rot = 0; rot < 3; rot++) {
    if (
      actual[0] === target[rot] &&
      actual[1] === target[(rot + 1) % 3] &&
      actual[2] === target[(rot + 2) % 3]
    ) {
      return rot;
    }
  }
  return -1;
}

export interface ValidationPyraminxResult {
  valid: boolean;
  error?: string;
  tipRot?: number[];
  centerRot?: number[];
  ep?: number[];
  eo?: number[];
}

export function validatePyraminxState(stickers: PyraminxColor[]): ValidationPyraminxResult {
  const blanks = stickers.filter((c) => c === 'X').length;
  if (blanks > 0) {
    return {
      valid: false,
      error: `${blanks} sticker(s) are still uncolored. Please fill all 36 stickers on the Pyraminx.`,
    };
  }

  const counts: Record<PyraminxFace, number> = { F: 0, R: 0, L: 0, D: 0 };
  for (const c of stickers) {
    if (c !== 'X') counts[c]++;
  }
  for (const face of PYRAMINX_FACE_ORDER) {
    if (counts[face] !== 9) {
      return {
        valid: false,
        error: `${PYRAMINX_PALETTE[face].nameVi} currently has ${counts[face]} stickers (each color must have exactly 9).`,
      };
    }
  }

  // First check 4 axial centers to determine color-to-face mapping!
  // On Pyraminx, each axial center cannot move to another vertex; it only twists around its vertex!
  // Wait: checking if axial centers have 3 distinct colors each and identifying which face has which color:
  // Actually, if we map colors using centers? Even simpler: each vertex's axial center is missing ONE of the 4 colors.
  // The missing color at vertex U belongs to face D (opposite U)!
  const allColors: PyraminxFace[] = ['F', 'R', 'L', 'D'];
  const missingAtVertex: PyraminxFace[] = [];
  for (let v = 0; v < 4; v++) {
    const idx = CENTER_INDICES_PYR[v];
    const cols = [stickers[idx[0]], stickers[idx[1]], stickers[idx[2]]] as PyraminxFace[];
    if (new Set(cols).size !== 3) {
      return {
        valid: false,
        error: 'The 3 axial centers around each vertex must have 3 distinct colors.',
      };
    }
    const missing = allColors.find((c) => !cols.includes(c));
    if (!missing) {
      return { valid: false, error: 'Invalid axial center color layout.' };
    }
    missingAtVertex.push(missing);
  }

  // Opposite faces to vertices [U, L, R, B] are [D, R, L, F]
  if (new Set(missingAtVertex).size !== 4) {
    return {
      valid: false,
      error: 'The 4 axial center clusters do not match (each vertex cluster must miss a different color).',
    };
  }
  const colorToFace: Record<PyraminxFace, PyraminxFace> = {
    [missingAtVertex[0]]: 'D',
    [missingAtVertex[1]]: 'R',
    [missingAtVertex[2]]: 'L',
    [missingAtVertex[3]]: 'F',
  } as Record<PyraminxFace, PyraminxFace>;

  const norm = stickers.map((c) => colorToFace[c as PyraminxFace]);

  // Verify cyclic order of centers & tips
  const centerRot: number[] = [];
  const tipRot: number[] = [];
  for (let v = 0; v < 4; v++) {
    const cIdx = CENTER_INDICES_PYR[v];
    const cCols: [PyraminxFace, PyraminxFace, PyraminxFace] = [
      norm[cIdx[0]],
      norm[cIdx[1]],
      norm[cIdx[2]],
    ];
    const cRot = findCyclicRotation(cCols, VERTEX_TARGET_COLORS[v]);
    if (cRot === -1) {
      return {
        valid: false,
        error: 'The cyclic color order of the axial centers does not match a standard Pyraminx.',
      };
    }
    centerRot.push(cRot);

    const tIdx = TIP_INDICES[v];
    const tCols: [PyraminxFace, PyraminxFace, PyraminxFace] = [
      norm[tIdx[0]],
      norm[tIdx[1]],
      norm[tIdx[2]],
    ];
    const tRot = findCyclicRotation(tCols, VERTEX_TARGET_COLORS[v]);
    if (tRot === -1) {
      return {
        valid: false,
        error: 'The cyclic color order on a vertex tip does not match its 3 surrounding faces.',
      };
    }
    tipRot.push(tRot);
  }

  // Validate 6 edges
  const ep = new Array<number>(6).fill(-1);
  const eo = new Array<number>(6).fill(0);
  const seenEdges = new Set<number>();

  for (let i = 0; i < 6; i++) {
    const [f0, f1] = PYR_EDGE_FACELETS[i];
    const c0 = norm[f0];
    const c1 = norm[f1];

    let match = -1;
    let ori = 0;
    for (let j = 0; j < 6; j++) {
      if (PYR_EDGE_COLORS[j][0] === c0 && PYR_EDGE_COLORS[j][1] === c1) {
        match = j;
        ori = 0;
        break;
      }
      if (PYR_EDGE_COLORS[j][0] === c1 && PYR_EDGE_COLORS[j][1] === c0) {
        match = j;
        ori = 1;
        break;
      }
    }
    if (match === -1) {
      return { valid: false, error: 'An edge piece has two matching or invalid colors.' };
    }
    if (seenEdges.has(match)) {
      return { valid: false, error: 'Duplicate edge piece detected on the Pyraminx.' };
    }
    seenEdges.add(match);
    ep[i] = match;
    eo[i] = ori;
  }

  const flipSum = eo.reduce((a, b) => a + b, 0);
  if (flipSum % 2 !== 0) {
    return {
      valid: false,
      error: 'Edge flip error: An edge is flipped, making this Pyraminx state unsolvable.',
    };
  }

  let swaps = 0;
  const visited = new Array(6).fill(false);
  for (let i = 0; i < 6; i++) {
    if (!visited[i]) {
      let len = 0;
      let j = i;
      while (!visited[j]) {
        visited[j] = true;
        j = ep[j];
        len++;
      }
      if (len > 1) swaps += len - 1;
    }
  }
  if (swaps % 2 !== 0) {
    return {
      valid: false,
      error: 'Edge permutation error: Two edge pieces are swapped (unsolvable state).',
    };
  }

  return { valid: true, tipRot, centerRot, ep, eo };
}

// --- Optimal Pyraminx IDA* Solver ---
// 8 layer moves: U, U', L, L', R, R', B, B'
const PYR_LAYER_MOVES: MovePyraminx[] = ['U', "U'", 'L', "L'", 'R', "R'", 'B', "B'"];

function encodePerm6(p: number[]): number {
  let idx = 0;
  let factor = 120;
  const used = new Array<boolean>(6).fill(false);
  for (let i = 0; i < 5; i++) {
    let smaller = 0;
    for (let v = 0; v < p[i]; v++) {
      if (!used[v]) smaller++;
    }
    used[p[i]] = true;
    idx += smaller * factor;
    factor /= (5 - i);
  }
  return idx;
}

function encodeCenter4(c: number[]): number {
  return ((c[0] * 3 + c[1]) * 3 + c[2]) * 3 + c[3];
}

function encodeEdgeState(ep: number[], eo: number[]): number {
  const pIdx = encodePerm6(ep);
  let oIdx = 0;
  for (let i = 0; i < 5; i++) {
    oIdx = oIdx * 2 + eo[i];
  }
  return pIdx * 32 + oIdx;
}

let pyrCenterMove: Int8Array | null = null;
let pyrCenterDist: Uint8Array | null = null;
let pyrEdgeMove: Int32Array | null = null;
let pyrEdgeDist: Uint8Array | null = null;

function ensurePyraminxTables() {
  if (pyrCenterDist && pyrEdgeDist && pyrCenterMove && pyrEdgeMove) return;

  // Center table: 81 * 8
  pyrCenterMove = new Int8Array(81 * 8);
  pyrCenterDist = new Uint8Array(81).fill(255);

  for (let idx = 0; idx < 81; idx++) {
    const c = [
      Math.floor(idx / 27) % 3,
      Math.floor(idx / 9) % 3,
      Math.floor(idx / 3) % 3,
      idx % 3,
    ];
    for (let m = 0; m < 8; m++) {
      const v = Math.floor(m / 2);
      const delta = m % 2 === 0 ? 2 : 1;
      const nc = [...c];
      nc[v] = (nc[v] + delta) % 3;
      pyrCenterMove[idx * 8 + m] = encodeCenter4(nc);
    }
  }

  pyrCenterDist[0] = 0;
  const cq = [0];
  let head = 0;
  while (head < cq.length) {
    const cur = cq[head++];
    const d = pyrCenterDist[cur] + 1;
    for (let m = 0; m < 8; m++) {
      const nxt = pyrCenterMove[cur * 8 + m];
      if (pyrCenterDist[nxt] === 255) {
        pyrCenterDist[nxt] = d;
        cq.push(nxt);
      }
    }
  }

  // Edge table: 720 * 32 = 23040 states
  // Derive exact edge permutation/orientation from applying layer moves to a solved sticker state!
  const TOTAL_EDGE = 720 * 32;
  pyrEdgeMove = new Int32Array(TOTAL_EDGE * 8);
  pyrEdgeDist = new Uint8Array(TOTAL_EDGE).fill(255);

  // Build move effects on the 6 edges by testing on solved stickers
  const edgeEffects: { from: number[]; flip: number[] }[] = [];
  for (const mv of PYR_LAYER_MOVES) {
    // Tag each edge with unique identifier in solved state
    const base = createSolvedPyraminx();
    // Apply move to check where each edge goes
    const moved = applyMovePyraminx(base, mv);
    const from = new Array<number>(6);
    const flip = new Array<number>(6);
    for (let i = 0; i < 6; i++) {
      const [f0, f1] = PYR_EDGE_FACELETS[i];
      const c0 = moved[f0] as PyraminxFace;
      const c1 = moved[f1] as PyraminxFace;
      for (let j = 0; j < 6; j++) {
        if (PYR_EDGE_COLORS[j][0] === c0 && PYR_EDGE_COLORS[j][1] === c1) {
          from[i] = j;
          flip[i] = 0;
          break;
        }
        if (PYR_EDGE_COLORS[j][0] === c1 && PYR_EDGE_COLORS[j][1] === c0) {
          from[i] = j;
          flip[i] = 1;
          break;
        }
      }
    }
    edgeEffects.push({ from, flip });
  }

  // Decode perm6 helper
  function decodePerm6(idx: number): number[] {
    const avail = [0, 1, 2, 3, 4, 5];
    const res = new Array<number>(6);
    let factor = 120;
    let rem = idx;
    for (let i = 0; i < 5; i++) {
      const q = Math.floor(rem / factor);
      rem %= factor;
      res[i] = avail.splice(q, 1)[0];
      factor /= (5 - i);
    }
    res[5] = avail[0];
    return res;
  }

  for (let pIdx = 0; pIdx < 720; pIdx++) {
    const ep = decodePerm6(pIdx);
    for (let oIdx = 0; oIdx < 32; oIdx++) {
      const eo = new Array<number>(6).fill(0);
      let parity = 0;
      let rem = oIdx;
      for (let i = 4; i >= 0; i--) {
        eo[i] = rem & 1;
        parity ^= eo[i];
        rem >>= 1;
      }
      eo[5] = parity;

      const curState = pIdx * 32 + oIdx;
      for (let m = 0; m < 8; m++) {
        const eff = edgeEffects[m];
        const nep = new Array<number>(6);
        const neo = new Array<number>(6);
        for (let i = 0; i < 6; i++) {
          const src = eff.from[i];
          nep[i] = ep[src];
          neo[i] = eo[src] ^ eff.flip[i];
        }
        pyrEdgeMove[curState * 8 + m] = encodeEdgeState(nep, neo);
      }
    }
  }

  pyrEdgeDist[0] = 0;
  const eq = [0];
  head = 0;
  while (head < eq.length) {
    const cur = eq[head++];
    const d = pyrEdgeDist[cur] + 1;
    const base = cur * 8;
    for (let m = 0; m < 8; m++) {
      const nxt = pyrEdgeMove[base + m];
      if (pyrEdgeDist[nxt] === 255) {
        pyrEdgeDist[nxt] = d;
        eq.push(nxt);
      }
    }
  }
}

export function solvePyraminxFromStickers(stickers: PyraminxColor[]): MovePyraminx[] {
  const val = validatePyraminxState(stickers);
  if (!val.valid || !val.centerRot || !val.tipRot || !val.ep || !val.eo) {
    throw new Error(val.error ?? 'Invalid Pyraminx state.');
  }
  if (isSolvedPyraminx(stickers)) return [];

  ensurePyraminxTables();

  const startCenter = encodeCenter4(val.centerRot);
  const startEdge = encodeEdgeState(val.ep, val.eo);

  const layerPath: number[] = [];

  function dfs(cState: number, eState: number, g: number, bound: number, lastVertex: number): boolean {
    const h = Math.max(pyrCenterDist![cState], pyrEdgeDist![eState]);
    if (g + h > bound) return false;
    if (cState === 0 && eState === 0) return true;

    for (let m = 0; m < 8; m++) {
      const v = Math.floor(m / 2);
      if (v === lastVertex) continue;
      layerPath.push(m);
      const nc = pyrCenterMove![cState * 8 + m];
      const ne = pyrEdgeMove![eState * 8 + m];
      if (dfs(nc, ne, g + 1, bound, v)) return true;
      layerPath.pop();
    }
    return false;
  }

  let bound = Math.max(pyrCenterDist![startCenter], pyrEdgeDist![startEdge]);
  let foundLayers: MovePyraminx[] = [];
  while (bound <= 11) {
    if (dfs(startCenter, startEdge, 0, bound, -1)) {
      foundLayers = layerPath.map((m) => PYR_LAYER_MOVES[m]);
      break;
    }
    bound++;
  }

  // Apply found layer moves to stickers, then fix any remaining rotated tips
  let cur = [...stickers];
  for (const m of foundLayers) {
    cur = applyMovePyraminx(cur, m);
  }
  const postVal = validatePyraminxState(cur);
  const tipMoves: MovePyraminx[] = [];
  const tipNames: ('u' | 'l' | 'r' | 'b')[] = ['u', 'l', 'r', 'b'];
  if (postVal.valid && postVal.tipRot) {
    for (let v = 0; v < 4; v++) {
      // If tipRot[v] == 1, CW rotated by 1 => need 2 CW (which is prime ') to return to 0!
      // Wait: check direction by testing applyMovePyraminx!
      if (postVal.tipRot[v] !== 0) {
        const cand1 = tipNames[v] as MovePyraminx;
        const test1 = applyMovePyraminx(cur, cand1);
        const v1 = validatePyraminxState(test1);
        if (v1.tipRot && v1.tipRot[v] === 0) {
          tipMoves.push(cand1);
        } else {
          tipMoves.push(`${tipNames[v]}'` as MovePyraminx);
        }
      }
    }
  }

  return [...foundLayers, ...tipMoves];
}

export function solvePyraminxPhasedFromStickers(
  stickers: PyraminxColor[],
): SolveResult<MovePyraminx> {
  const moves = solvePyraminxFromStickers(stickers);
  if (moves.length === 0) return { moves: [], phases: [] };
  const bodyMoves = moves.filter((m) => m[0] === m[0].toUpperCase());
  const tipMoves = moves.filter((m) => m[0] === m[0].toLowerCase());
  return buildPhasedSolution(
    [
      { name: 'Body & Edges', moves: bodyMoves },
      { name: 'Vertex Tips', moves: tipMoves },
    ],
    (s) => s,
  );
}

export function describePyraminxMoveVi(move: MovePyraminx): string {
  const base = move[0];
  const prime = move.endsWith("'");
  const isTip = base === base.toLowerCase();
  const names: Record<string, string> = {
    u: 'Top vertex (U)',
    l: 'Left vertex (L)',
    r: 'Right vertex (R)',
    b: 'Back vertex (B)',
  };
  const target = names[base.toLowerCase()] ?? base;
  const part = isTip ? `${target} tip` : `${target} layer`;
  return prime
    ? `Rotate ${part} counter-clockwise 120°`
    : `Rotate ${part} clockwise 120°`;
}

// Re-export StickerColor compatibility helper
export function isBlankPyraminxColor(c: StickerColor | PyraminxColor): boolean {
  return c === 'X';
}

export function invertPyraminxMove(m: MovePyraminx): MovePyraminx {
  if (m.endsWith("'")) return m.slice(0, -1) as MovePyraminx;
  return `${m}'` as MovePyraminx;
}

export interface PatternPyraminx {
  id: string;
  nameVi: string;
  subtitleVi: string;
  moves: MovePyraminx[];
}

export const FAMOUS_PATTERNS_PYRAMINX: PatternPyraminx[] = [
  {
    id: 'pyr-3edge',
    nameVi: '3-Edge Cycle',
    subtitleVi: 'Cycles 3 edges on the top layer',
    moves: ['R', 'U', "R'", 'U', 'R', 'U', "R'"],
  },
  {
    id: 'pyr-flip2',
    nameVi: '2-Edge Flip',
    subtitleVi: 'Symmetric flip of two front edges',
    moves: ['R', "L'", 'R', 'L', "U'", 'L', "U'", "L'"],
  },
  {
    id: 'pyr-tips',
    nameVi: '4-Tip Twist',
    subtitleVi: 'Twists all 4 triangular tips',
    moves: ['u', 'l', 'r', 'b'],
  },
];

