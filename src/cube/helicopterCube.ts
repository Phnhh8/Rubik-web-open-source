import { BLANK_COLOR_HEX, COLOR_PALETTE, FACE_ORDER, FaceId, StickerColor } from './cubeModel';
import { buildPhasedSolution, SolveResult } from './solutionTypes';

export { BLANK_COLOR_HEX, COLOR_PALETTE, FACE_ORDER };
export type HelicopterColor = StickerColor;

export type HelicopterMove =
  | 'UF'
  | 'UR'
  | 'UB'
  | 'UL'
  | 'DF'
  | 'DR'
  | 'DB'
  | 'DL'
  | 'FR'
  | 'FL'
  | 'BR'
  | 'BL';

export const HELICOPTER_MOVES: HelicopterMove[] = [
  'UF',
  'UR',
  'UB',
  'UL',
  'FR',
  'FL',
  'BR',
  'BL',
  'DF',
  'DR',
  'DB',
  'DL',
];

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface HeliFaceletGeom {
  stickerIndex: number; // 0..47 (6 faces x 8 triangles: 0..3 corners, 4..7 petals)
  face: FaceId;
  isPetal: boolean;
  normal: Vec3;
  poly3D: [Vec3, Vec3, Vec3];
  poly2D: [[number, number], [number, number], [number, number]]; // normalized [0..1, 0..1] in 2D net
}

export interface HeliPieceGeom {
  id: string;
  isCorner: boolean;
  centroid: Vec3;
  tags: Record<string, boolean>;
  bodyTris: [Vec3, Vec3, Vec3][];
  facelets: HeliFaceletGeom[];
}

export const HELICOPTER_SHELL_HALF = 1.48;

const EDGE_AXES_UNNORM: Record<HelicopterMove, [number, number, number]> = {
  UF: [0, 1, 1],
  UR: [1, 1, 0],
  UB: [0, 1, -1],
  UL: [-1, 1, 0],
  DF: [0, -1, 1],
  DR: [1, -1, 0],
  DB: [0, -1, -1],
  DL: [-1, -1, 0],
  FR: [1, 0, 1],
  FL: [-1, 0, 1],
  BR: [1, 0, -1],
  BL: [-1, 0, -1],
};

export const HELICOPTER_EDGE_AXES: Record<HelicopterMove, [number, number, number]> = (() => {
  const res = {} as Record<HelicopterMove, [number, number, number]>;
  const invSqrt2 = 1 / Math.SQRT2;
  for (const m of HELICOPTER_MOVES) {
    const [x, y, z] = EDGE_AXES_UNNORM[m];
    res[m] = [x * invSqrt2, y * invSqrt2, z * invSqrt2];
  }
  return res;
})();

const FACE_AXES: Record<FaceId, { n: Vec3; r: Vec3; d: Vec3 }> = {
  U: { n: { x: 0, y: 1, z: 0 }, r: { x: 1, y: 0, z: 0 }, d: { x: 0, y: 0, z: 1 } },
  D: { n: { x: 0, y: -1, z: 0 }, r: { x: 1, y: 0, z: 0 }, d: { x: 0, y: 0, z: -1 } },
  F: { n: { x: 0, y: 0, z: 1 }, r: { x: 1, y: 0, z: 0 }, d: { x: 0, y: -1, z: 0 } },
  B: { n: { x: 0, y: 0, z: -1 }, r: { x: -1, y: 0, z: 0 }, d: { x: 0, y: -1, z: 0 } },
  R: { n: { x: 1, y: 0, z: 0 }, r: { x: 0, y: 0, z: -1 }, d: { x: 0, y: -1, z: 0 } },
  L: { n: { x: -1, y: 0, z: 0 }, r: { x: 0, y: 0, z: 1 }, d: { x: 0, y: -1, z: 0 } },
};

// Quad layout per face: 0=Top-Left (-1,-1), 1=Top-Right (+1,-1), 2=Bottom-Right (+1,+1), 3=Bottom-Left (-1,+1)
const QUADS: [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

function vAdd(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}
function vSub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
function vScale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}
function vDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
function vCross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function orientTriOutward(a: Vec3, b: Vec3, c: Vec3, refCenter: Vec3): [Vec3, Vec3, Vec3] {
  const n = vCross(vSub(b, a), vSub(c, a));
  const triC = vScale(vAdd(vAdd(a, b), c), 1 / 3);
  if (vDot(n, vSub(triC, refCenter)) < 0) return [a, c, b];
  return [a, b, c];
}

function orientTriToNormal(a: Vec3, b: Vec3, c: Vec3, normal: Vec3): [Vec3, Vec3, Vec3] {
  const n = vCross(vSub(b, a), vSub(c, a));
  return vDot(n, normal) >= 0 ? [a, b, c] : [a, c, b];
}

function projectTo2DNet(face: FaceId, pUnit: Vec3): [number, number] {
  const ax = FACE_AXES[face];
  const rx = vDot(pUnit, ax.r); // [-1..1]
  const dy = vDot(pUnit, ax.d); // [-1..1]
  return [(rx + 1) * 0.5, (dy + 1) * 0.5];
}

// --- Exact 3D Geometry (8 Corner Tetrahedra + 24 Petal Tetrahedra + Rhombic Dodecahedron Core) ---

export const HELICOPTER_GEOMETRY: {
  pieces: HeliPieceGeom[];
  faceletsByIndex: HeliFaceletGeom[];
  coreTris: [Vec3, Vec3, Vec3][];
} = (() => {
  const S = HELICOPTER_SHELL_HALF;
  const pieces: HeliPieceGeom[] = [];
  const faceletsByIndex = new Array<HeliFaceletGeom>(48);

  // Build Rhombic Dodecahedron inner core scaled down slightly (0.935) to sit cleanly behind bevel gaps
  const coreTris: [Vec3, Vec3, Vec3][] = [];
  const coreScale = S * 0.935;
  const origin: Vec3 = { x: 0, y: 0, z: 0 };
  for (const m of HELICOPTER_MOVES) {
    const [ex, ey, ez] = EDGE_AXES_UNNORM[m];
    const verts: Vec3[] = [];
    if (ex === 0) {
      // Y-Z edge: axial (0, sy, 0), (0, 0, sz) and cube-interior (+-0.5, 0.5*sy, 0.5*sz)
      verts.push(
        { x: 0, y: ey * coreScale, z: 0 },
        { x: 0.5 * coreScale, y: 0.5 * ey * coreScale, z: 0.5 * ez * coreScale },
        { x: 0, y: 0, z: ez * coreScale },
        { x: -0.5 * coreScale, y: 0.5 * ey * coreScale, z: 0.5 * ez * coreScale },
      );
    } else if (ey === 0) {
      // X-Z edge
      verts.push(
        { x: ex * coreScale, y: 0, z: 0 },
        { x: 0.5 * ex * coreScale, y: 0.5 * coreScale, z: 0.5 * ez * coreScale },
        { x: 0, y: 0, z: ez * coreScale },
        { x: 0.5 * ex * coreScale, y: -0.5 * coreScale, z: 0.5 * ez * coreScale },
      );
    } else {
      // X-Y edge
      verts.push(
        { x: ex * coreScale, y: 0, z: 0 },
        { x: 0.5 * ex * coreScale, y: 0.5 * ey * coreScale, z: 0.5 * coreScale },
        { x: 0, y: ey * coreScale, z: 0 },
        { x: 0.5 * ex * coreScale, y: 0.5 * ey * coreScale, z: -0.5 * coreScale },
      );
    }
    coreTris.push(
      orientTriOutward(verts[0], verts[1], verts[2], origin),
      orientTriOutward(verts[0], verts[2], verts[3], origin),
    );
  }

  // Helper: find stickerIndex matching face & point on unit cube
  const stickerCentersUnit: { idx: number; face: FaceId; isPetal: boolean; v: Vec3 }[] = [];
  for (let f = 0; f < 6; f++) {
    const face = FACE_ORDER[f];
    const ax = FACE_AXES[face];
    for (let k = 0; k < 8; k++) {
      const q = QUADS[k % 4];
      const isPetal = k >= 4;
      const s = isPetal ? 1 / 3 : 2 / 3;
      const v = vAdd(ax.n, vAdd(vScale(ax.r, q[0] * s), vScale(ax.d, q[1] * s)));
      stickerCentersUnit.push({ idx: f * 8 + k, face, isPetal, v });
    }
  }

  const findStickerIndex = (face: FaceId, isPetal: boolean, p0: Vec3, p1: Vec3, p2: Vec3): number => {
    const c = vScale(vAdd(vAdd(p0, p1), p2), 1 / 3);
    let bestIdx = -1;
    let bestD = Infinity;
    for (const sc of stickerCentersUnit) {
      if (sc.face !== face || sc.isPetal !== isPetal) continue;
      const d = Math.hypot(c.x - sc.v.x, c.y - sc.v.y, c.z - sc.v.z);
      if (d < bestD) {
        bestD = d;
        bestIdx = sc.idx;
      }
    }
    return bestIdx;
  };

  // 1. Build 8 Corner Tetrahedra
  const cornerSigns: [number, number, number][] = [
    [1, 1, 1],
    [-1, 1, 1],
    [-1, 1, -1],
    [1, 1, -1],
    [1, -1, 1],
    [-1, -1, 1],
    [-1, -1, -1],
    [1, -1, -1],
  ];

  for (const [sx, sy, sz] of cornerSigns) {
    const v0: Vec3 = { x: sx, y: sy, z: sz };
    const v1: Vec3 = { x: 0, y: sy, z: sz };
    const v2: Vec3 = { x: sx, y: 0, z: sz };
    const v3: Vec3 = { x: sx, y: sy, z: 0 };

    const unitCentroid = vScale(vAdd(vAdd(v0, v1), vAdd(v2, v3)), 0.25);
    const centroid = vScale(unitCentroid, S);

    const tags: Record<string, boolean> = {};
    for (const m of HELICOPTER_MOVES) {
      const [ex, ey, ez] = EDGE_AXES_UNNORM[m];
      if (unitCentroid.x * ex + unitCentroid.y * ey + unitCentroid.z * ez > 1.0) {
        tags[m] = true;
      }
    }

    const sVerts = [v0, v1, v2, v3].map((v) => vScale(v, S));
    const bodyTris: [Vec3, Vec3, Vec3][] = [
      orientTriOutward(sVerts[0], sVerts[1], sVerts[3], centroid),
      orientTriOutward(sVerts[0], sVerts[2], sVerts[3], centroid),
      orientTriOutward(sVerts[0], sVerts[1], sVerts[2], centroid),
      orientTriOutward(sVerts[1], sVerts[2], sVerts[3], centroid),
    ];

    const cornerFaces: { face: FaceId; unitTri: [Vec3, Vec3, Vec3] }[] = [
      { face: sy > 0 ? 'U' : 'D', unitTri: [v0, v1, v3] },
      { face: sx > 0 ? 'R' : 'L', unitTri: [v0, v2, v3] },
      { face: sz > 0 ? 'F' : 'B', unitTri: [v0, v1, v2] },
    ];

    const facelets: HeliFaceletGeom[] = [];
    for (const cf of cornerFaces) {
      const n = FACE_AXES[cf.face].n;
      const orderedUnit = orientTriToNormal(cf.unitTri[0], cf.unitTri[1], cf.unitTri[2], n);
      const stickerIndex = findStickerIndex(cf.face, false, orderedUnit[0], orderedUnit[1], orderedUnit[2]);
      const poly3D: [Vec3, Vec3, Vec3] = [
        vScale(orderedUnit[0], S),
        vScale(orderedUnit[1], S),
        vScale(orderedUnit[2], S),
      ];
      const poly2D: [[number, number], [number, number], [number, number]] = [
        projectTo2DNet(cf.face, orderedUnit[0]),
        projectTo2DNet(cf.face, orderedUnit[1]),
        projectTo2DNet(cf.face, orderedUnit[2]),
      ];
      const fl: HeliFaceletGeom = {
        stickerIndex,
        face: cf.face,
        isPetal: false,
        normal: n,
        poly3D,
        poly2D,
      };
      facelets.push(fl);
      faceletsByIndex[stickerIndex] = fl;
    }

    pieces.push({
      id: `C_${sx}_${sy}_${sz}`,
      isCorner: true,
      centroid,
      tags,
      bodyTris,
      facelets,
    });
  }

  // 2. Build 24 Center Petal Tetrahedra
  for (let f = 0; f < 6; f++) {
    const face = FACE_ORDER[f];
    const ax = FACE_AXES[face];
    for (let qIdx = 0; qIdx < 4; qIdx++) {
      const [qr, qd] = QUADS[qIdx];
      const v0 = ax.n; // face center
      const v1 = vAdd(ax.n, vScale(ax.r, qr)); // horizontal edge midpoint
      const v2 = vAdd(ax.n, vScale(ax.d, qd)); // vertical edge midpoint
      const v3 = vScale(vAdd(vAdd(ax.n, vScale(ax.r, qr)), vScale(ax.d, qd)), 0.5); // inner apex (0.5,0.5,0.5)

      const unitCentroid = vScale(vAdd(vAdd(v0, v1), vAdd(v2, v3)), 0.25);
      const centroid = vScale(unitCentroid, S);

      const tags: Record<string, boolean> = {};
      for (const m of HELICOPTER_MOVES) {
        const [ex, ey, ez] = EDGE_AXES_UNNORM[m];
        if (unitCentroid.x * ex + unitCentroid.y * ey + unitCentroid.z * ez > 1.0) {
          tags[m] = true;
        }
      }

      const sVerts = [v0, v1, v2, v3].map((v) => vScale(v, S));
      const bodyTris: [Vec3, Vec3, Vec3][] = [
        orientTriOutward(sVerts[0], sVerts[1], sVerts[2], centroid),
        orientTriOutward(sVerts[0], sVerts[1], sVerts[3], centroid),
        orientTriOutward(sVerts[1], sVerts[2], sVerts[3], centroid),
        orientTriOutward(sVerts[2], sVerts[0], sVerts[3], centroid),
      ];

      const orderedUnit = orientTriToNormal(v0, v1, v2, ax.n);
      const stickerIndex = f * 8 + 4 + qIdx;
      const poly3D: [Vec3, Vec3, Vec3] = [
        vScale(orderedUnit[0], S),
        vScale(orderedUnit[1], S),
        vScale(orderedUnit[2], S),
      ];
      const poly2D: [[number, number], [number, number], [number, number]] = [
        projectTo2DNet(face, orderedUnit[0]),
        projectTo2DNet(face, orderedUnit[1]),
        projectTo2DNet(face, orderedUnit[2]),
      ];

      const fl: HeliFaceletGeom = {
        stickerIndex,
        face,
        isPetal: true,
        normal: ax.n,
        poly3D,
        poly2D,
      };
      faceletsByIndex[stickerIndex] = fl;

      pieces.push({
        id: `P_${face}_${qIdx}`,
        isCorner: false,
        centroid,
        tags,
        bodyTris,
        facelets: [fl],
      });
    }
  }

  return { pieces, faceletsByIndex, coreTris };
})();

// --- Exact Sticker Permutation Engine ---

const MOVE_PERMS: Record<HelicopterMove, number[]> = (() => {
  const stickerCentersUnit = new Array<Vec3>(48);
  for (let i = 0; i < 48; i++) {
    const p = HELICOPTER_GEOMETRY.faceletsByIndex[i].poly3D;
    stickerCentersUnit[i] = vScale(vAdd(vAdd(p[0], p[1]), p[2]), 1 / (3 * HELICOPTER_SHELL_HALF));
  }

  const perms = {} as Record<HelicopterMove, number[]>;
  for (const m of HELICOPTER_MOVES) {
    const [ex, ey, ez] = EDGE_AXES_UNNORM[m];
    const perm = Array.from({ length: 48 }, (_, i) => i);
    for (let i = 0; i < 48; i++) {
      const sv = stickerCentersUnit[i];
      const dot = sv.x * ex + sv.y * ey + sv.z * ez;
      if (dot > 1.01) {
        // 180-deg rotation around e (|e|^2 = 2): v' = (v . e)*e - v
        const rx = dot * ex - sv.x;
        const ry = dot * ey - sv.y;
        const rz = dot * ez - sv.z;
        let target = -1;
        for (let j = 0; j < 48; j++) {
          const tv = stickerCentersUnit[j];
          if (Math.abs(tv.x - rx) < 1e-4 && Math.abs(tv.y - ry) < 1e-4 && Math.abs(tv.z - rz) < 1e-4) {
            target = j;
            break;
          }
        }
        if (target >= 0) perm[target] = i;
      }
    }
    perms[m] = perm;
  }
  return perms;
})();

export function createSolvedHelicopter(): HelicopterColor[] {
  const arr: HelicopterColor[] = [];
  for (const f of FACE_ORDER) {
    for (let i = 0; i < 8; i++) arr.push(f);
  }
  return arr;
}

export function createBlankHelicopter(): HelicopterColor[] {
  return new Array<HelicopterColor>(48).fill('X');
}

export function applyMoveHelicopter(
  stickers: HelicopterColor[],
  move: HelicopterMove,
): HelicopterColor[] {
  const perm = MOVE_PERMS[move];
  if (!perm) return [...stickers];
  const next = new Array<HelicopterColor>(48);
  for (let i = 0; i < 48; i++) {
    next[i] = stickers[perm[i]];
  }
  return next;
}

export function invertHelicopterMove(move: HelicopterMove): HelicopterMove {
  // Every edge turn on Helicopter Cube is a 180-deg involution
  return move;
}

export function isSolvedHelicopter(stickers: HelicopterColor[]): boolean {
  if (stickers.length !== 48) return false;
  for (let f = 0; f < 6; f++) {
    const base = stickers[f * 8];
    if (base === 'X') return false;
    for (let k = 1; k < 8; k++) {
      if (stickers[f * 8 + k] !== base) return false;
    }
  }
  return true;
}

export function generateScrambleHelicopter(length = 22): HelicopterMove[] {
  const moves: HelicopterMove[] = [];
  let prev: HelicopterMove | null = null;
  for (let i = 0; i < length; i++) {
    const allowed = HELICOPTER_MOVES.filter((m) => m !== prev);
    const pick = allowed[Math.floor(Math.random() * allowed.length)];
    moves.push(pick);
    prev = pick;
  }
  return moves;
}

const EDGE_NAMES_VI: Record<HelicopterMove, string> = {
  UF: 'Top–Front (UF)',
  UR: 'Top–Right (UR)',
  UB: 'Top–Back (UB)',
  UL: 'Top–Left (UL)',
  DF: 'Bottom–Front (DF)',
  DR: 'Bottom–Right (DR)',
  DB: 'Bottom–Back (DB)',
  DL: 'Bottom–Left (DL)',
  FR: 'Front–Right (FR)',
  FL: 'Front–Left (FL)',
  BR: 'Back–Right (BR)',
  BL: 'Back–Left (BL)',
};

export function describeHelicopterMoveVi(move: HelicopterMove): string {
  return `Rotate ${EDGE_NAMES_VI[move] ?? move} edge 180°`;
}

// --- Group-Theory Constants & Validation ---

const CORNER_SLOTS: [number, number, number][] = [
  [2, 17, 8],   // 0: URF
  [3, 33, 16],  // 1: UFL
  [0, 41, 32],  // 2: ULB
  [1, 9, 40],   // 3: UBR
  [25, 11, 18], // 4: DFR
  [24, 19, 34], // 5: DLF
  [27, 35, 42], // 6: DBL
  [26, 43, 10], // 7: DRB
];

const CORNER_COLORS: [FaceId, FaceId, FaceId][] = [
  ['U', 'F', 'R'],
  ['U', 'L', 'F'],
  ['U', 'B', 'L'],
  ['U', 'R', 'B'],
  ['D', 'R', 'F'],
  ['D', 'F', 'L'],
  ['D', 'L', 'B'],
  ['D', 'B', 'R'],
];

const PETAL_ORBITS: number[][] = [
  [4, 14, 23, 29, 37, 44],
  [5, 12, 22, 28, 39, 45],
  [6, 13, 20, 31, 38, 47],
  [7, 15, 21, 30, 36, 46],
];

function permParity(perm: number[]): number {
  let inv = 0;
  for (let i = 0; i < perm.length; i++) {
    for (let j = i + 1; j < perm.length; j++) {
      if (perm[i] > perm[j]) inv++;
    }
  }
  return inv & 1;
}

export interface HelicopterValidationResult {
  valid: boolean;
  error?: string;
  cp?: number[];
  co?: number[];
  petalOrbs?: number[][];
}

export function validateHelicopterState(
  stickers: HelicopterColor[],
): HelicopterValidationResult {
  if (stickers.length !== 48) {
    return { valid: false, error: 'Helicopter Cube must have exactly 48 stickers.' };
  }
  const blanks = stickers.filter((c) => c === 'X').length;
  if (blanks > 0) {
    return {
      valid: false,
      error: `${blanks} sticker(s) are still uncolored. Please fill all 48 triangles (24 corners + 24 center petals).`,
    };
  }

  const counts: Record<FaceId, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const c of stickers) {
    if (c !== 'X') counts[c]++;
  }
  for (const face of FACE_ORDER) {
    if (counts[face] !== 8) {
      return {
        valid: false,
        error: `${COLOR_PALETTE[face].nameVi} currently has ${counts[face]} stickers (each color must have exactly 8).`,
      };
    }
  }

  // Validate 8 corners
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  const seenCorner = new Set<number>();

  for (let i = 0; i < 8; i++) {
    const [a, b, c] = CORNER_SLOTS[i].map((idx) => stickers[idx] as FaceId);
    let matchedPiece = -1;
    let matchedOri = -1;
    for (let p = 0; p < 8; p++) {
      const [c0, c1, c2] = CORNER_COLORS[p];
      if (a === c0 && b === c1 && c === c2) {
        matchedPiece = p;
        matchedOri = 0;
        break;
      }
      if (a === c1 && b === c2 && c === c0) {
        matchedPiece = p;
        matchedOri = 1;
        break;
      }
      if (a === c2 && b === c0 && c === c1) {
        matchedPiece = p;
        matchedOri = 2;
        break;
      }
    }
    if (matchedPiece === -1) {
      return {
        valid: false,
        error: `Corner #${i + 1} (${a}-${b}-${c}) has an invalid or mirrored color combination.`,
      };
    }
    if (seenCorner.has(matchedPiece)) {
      return {
        valid: false,
        error: 'Duplicate corner 3-color piece detected. Please recheck the 24 corner triangles.',
      };
    }
    seenCorner.add(matchedPiece);
    cp[i] = matchedPiece;
    co[i] = matchedOri;
  }

  if (co.reduce((acc, v) => acc + v, 0) % 3 !== 0) {
    return {
      valid: false,
      error: 'Corner twist parity error: Total twist across all 8 corners is not divisible by 3.',
    };
  }

  // Validate 4 petal orbits: each orbit has [U, R, F, D, L, B] once
  const petalOrbs: number[][] = [];
  let orbParityXor = 0;
  for (let o = 0; o < 4; o++) {
    const orb = PETAL_ORBITS[o];
    const perm = new Array<number>(6);
    const seenColors = new Set<FaceId>();
    for (let k = 0; k < 6; k++) {
      const col = stickers[orb[k]] as FaceId;
      if (seenColors.has(col)) {
        return {
          valid: false,
          error: `Center petal orbit #${o + 1} has a duplicate ${COLOR_PALETTE[col].nameVi} sticker. Each symmetric 6-petal orbit must contain all 6 distinct colors.`,
        };
      }
      seenColors.add(col);
      perm[k] = FACE_ORDER.indexOf(col);
    }
    petalOrbs.push(perm);
    orbParityXor ^= permParity(perm);
  }

  if (orbParityXor !== 0) {
    return {
      valid: false,
      error: 'Center petal parity error: Combined permutation parity across the 4 petal orbits is invalid (two petals may be swapped).',
    };
  }

  return { valid: true, cp, co, petalOrbs };
}

// --- Ultra-Fast Exact 2-Stage Corner + Joint-Orbit Petal Solver ---

interface PureMacro {
  seq: HelicopterMove[];
  len: number;
  perm: number[];
  moved: number[];
}

interface OrbitBfsResult {
  prev: Int32Array;
  macIdx: Int16Array;
  cost: Int16Array;
  macros: PureMacro[];
}

interface SolverTables {
  moveCp: Uint8Array[];
  moveCo: Uint8Array[];
  distD: Int8Array;
  distU: Int8Array;
  r0: OrbitBfsResult;
  r1: OrbitBfsResult;
  m23: PureMacro[];
  cost23: Uint8Array;
  prev23: Int32Array;
  mac23: Int8Array;
}

let cachedTables: SolverTables | null = null;

function encodeD(cp: number[] | Uint8Array, co: number[] | Uint8Array): number {
  let p4 = 0, p5 = 0, p6 = 0, p7 = 0;
  let o4 = 0, o5 = 0, o6 = 0, o7 = 0;
  for (let s = 0; s < 8; s++) {
    const p = cp[s];
    if (p === 4) { p4 = s; o4 = co[s]; }
    else if (p === 5) { p5 = s; o5 = co[s]; }
    else if (p === 6) { p6 = s; o6 = co[s]; }
    else if (p === 7) { p7 = s; o7 = co[s]; }
  }
  let permIdx = p4 * 210;
  permIdx += (p5 - (p5 > p4 ? 1 : 0)) * 30;
  permIdx += (p6 - (p6 > p4 ? 1 : 0) - (p6 > p5 ? 1 : 0)) * 5;
  permIdx += p7 - (p7 > p4 ? 1 : 0) - (p7 > p5 ? 1 : 0) - (p7 > p6 ? 1 : 0);
  return permIdx * 81 + ((o4 * 3 + o5) * 3 + o6) * 3 + o7;
}

function encodeU(cp: number[] | Uint8Array, co: number[] | Uint8Array): number {
  let permIdx = 0;
  for (let i = 0; i < 4; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 4; j++) if (cp[j] < cp[i]) smaller++;
    permIdx = permIdx * (4 - i) + smaller;
  }
  return permIdx * 27 + (co[0] * 3 + co[1]) * 3 + co[2];
}

function encodeS6(perm: number[]): number {
  let code = 0;
  for (let i = 0; i < 6; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 6; j++) if (perm[j] < perm[i]) smaller++;
    code = code * (6 - i) + smaller;
  }
  return code;
}

function decodeS6(code: number): number[] {
  const avail = [0, 1, 2, 3, 4, 5];
  const perm = new Array<number>(6);
  let fact = 120;
  let rem = code;
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor(rem / fact);
    rem %= fact;
    perm[i] = avail.splice(idx, 1)[0];
    if (i < 5) fact /= 5 - i;
  }
  return perm;
}

function getOrbitPermFromState(st: number[], o: number): number[] {
  const orb = PETAL_ORBITS[o];
  return orb.map((idx) => orb.indexOf(st[idx]));
}

function simplifyHelicopterMoves(seq: HelicopterMove[]): HelicopterMove[] {
  const out: HelicopterMove[] = [];
  for (const m of seq) {
    if (out.length > 0 && out[out.length - 1] === m) out.pop();
    else out.push(m);
  }
  return out;
}

function getSolverTables(): SolverTables {
  if (cachedTables) return cachedTables;

  // 1. Corner move transitions
  const moveCp: Uint8Array[] = [];
  const moveCo: Uint8Array[] = [];
  for (const m of HELICOPTER_MOVES) {
    const perm = MOVE_PERMS[m];
    const cp = new Uint8Array(8);
    const co = new Uint8Array(8);
    for (let c = 0; c < 8; c++) {
      const src = perm[CORNER_SLOTS[c][0]];
      const sc = CORNER_SLOTS.findIndex((sl) => sl.includes(src));
      cp[c] = sc;
      co[c] = CORNER_SLOTS[sc].indexOf(src);
    }
    moveCp.push(cp);
    moveCo.push(co);
  }

  // 2. Stage 1 BFS: D-layer corners (136,080 states)
  const distD = new Int8Array(136080).fill(-1);
  const qD = new Int32Array(136080);
  const packedQ = new Int32Array(136080);
  const packD = (p4: number, p5: number, p6: number, p7: number, o4: number, o5: number, o6: number, o7: number) =>
    p4 | (p5 << 3) | (p6 << 6) | (p7 << 9) | (o4 << 12) | (o5 << 15) | (o6 << 18) | (o7 << 21);

  let head = 0;
  let tail = 0;
  const solvedD = encodeD([0, 1, 2, 3, 4, 5, 6, 7], [0, 0, 0, 0, 0, 0, 0, 0]);
  distD[solvedD] = 0;
  qD[tail] = solvedD;
  packedQ[tail++] = packD(4, 5, 6, 7, 0, 0, 0, 0);

  while (head < tail) {
    const id = qD[head];
    const pk = packedQ[head++];
    const d = distD[id];
    const p4 = pk & 7;
    const p5 = (pk >> 3) & 7;
    const p6 = (pk >> 6) & 7;
    const p7 = (pk >> 9) & 7;
    const o4 = (pk >> 12) & 7;
    const o5 = (pk >> 15) & 7;
    const o6 = (pk >> 18) & 7;
    const o7 = (pk >> 21) & 7;

    for (let m = 0; m < 12; m++) {
      const mcp = moveCp[m];
      const mco = moveCo[m];
      const np4 = mcp[p4];
      const np5 = mcp[p5];
      const np6 = mcp[p6];
      const np7 = mcp[p7];
      const no4 = (o4 + mco[np4]) % 3;
      const no5 = (o5 + mco[np5]) % 3;
      const no6 = (o6 + mco[np6]) % 3;
      const no7 = (o7 + mco[np7]) % 3;

      let permIdx = np4 * 210;
      permIdx += (np5 - (np5 > np4 ? 1 : 0)) * 30;
      permIdx += (np6 - (np6 > np4 ? 1 : 0) - (np6 > np5 ? 1 : 0)) * 5;
      permIdx += np7 - (np7 > np4 ? 1 : 0) - (np7 > np5 ? 1 : 0) - (np7 > np6 ? 1 : 0);
      const nid = permIdx * 81 + ((no4 * 3 + no5) * 3 + no6) * 3 + no7;
      if (distD[nid] === -1) {
        distD[nid] = d + 1;
        qD[tail] = nid;
        packedQ[tail++] = packD(np4, np5, np6, np7, no4, no5, no6, no7);
      }
    }
  }

  // 3. Stage 2 BFS: U-layer corners using <UF, UR, UB, UL> (648 states)
  const distU = new Int8Array(648).fill(-1);
  const qU: { id: number; cp: number[]; co: number[] }[] = [{ id: 0, cp: [0, 1, 2, 3], co: [0, 0, 0, 0] }];
  distU[0] = 0;
  for (let hi = 0; hi < qU.length; hi++) {
    const { id, cp, co } = qU[hi];
    for (let m = 0; m < 4; m++) {
      const mcp = moveCp[m];
      const mco = moveCo[m];
      const ncp = [0, 1, 2, 3].map((s) => cp[mcp[s]]);
      const nco = [0, 1, 2, 3].map((s) => (co[mcp[s]] + mco[s]) % 3);
      const nid = encodeU(ncp, nco);
      if (distU[nid] === -1) {
        distU[nid] = distU[id] + 1;
        qU.push({ id: nid, cp: ncp, co: nco });
      }
    }
  }

  // 4. Discover shortest pure-petal macros (6-move double swaps + 8-move pure 1-orbit 3-cycles)
  const applySeqIdx = (seq: HelicopterMove[]) => {
    let st = Array.from({ length: 48 }, (_, i) => i);
    for (const m of seq) {
      const p = MOVE_PERMS[m];
      const nst = new Array<number>(48);
      for (let i = 0; i < 48; i++) nst[i] = st[p[i]];
      st = nst;
    }
    return st;
  };

  const cornersFixed = (st: number[]) => {
    for (const sl of CORNER_SLOTS) {
      for (const idx of sl) {
        if (st[idx] !== idx) return false;
      }
    }
    return true;
  };

  const pureMacros: PureMacro[] = [];
  const seenMacroPerm = new Set<string>();

  for (let i = 0; i < 12; i++) {
    for (let j = i + 1; j < 12; j++) {
      const a = HELICOPTER_MOVES[i];
      const b = HELICOPTER_MOVES[j];
      const seq: HelicopterMove[] = [a, b, a, b, a, b];
      const perm = applySeqIdx(seq);
      if (!cornersFixed(perm)) continue;
      const moved: number[] = [];
      for (let o = 0; o < 4; o++) {
        if (PETAL_ORBITS[o].some((idx) => perm[idx] !== idx)) moved.push(o);
      }
      if (moved.length > 0) {
        const key = perm.join(',');
        if (!seenMacroPerm.has(key)) {
          seenMacroPerm.add(key);
          pureMacros.push({ seq, len: 6, perm, moved });
        }
      }
    }
  }

  for (let a = 0; a < 12; a++) {
    for (let b = 0; b < 12; b++) {
      if (b === a) continue;
      for (let c = 0; c < 12; c++) {
        if (c === a || c === b) continue;
        const ma = HELICOPTER_MOVES[a];
        const mb = HELICOPTER_MOVES[b];
        const mc = HELICOPTER_MOVES[c];
        const seq: HelicopterMove[] = [ma, mb, ma, mc, ma, mb, ma, mc];
        const perm = applySeqIdx(seq);
        if (!cornersFixed(perm)) continue;
        const moved: number[] = [];
        for (let o = 0; o < 4; o++) {
          if (PETAL_ORBITS[o].some((idx) => perm[idx] !== idx)) moved.push(o);
        }
        if (moved.length === 1) {
          const key = perm.join(',');
          if (!seenMacroPerm.has(key)) {
            seenMacroPerm.add(key);
            pureMacros.push({ seq, len: 8, perm, moved });
          }
        }
      }
    }
  }

  // Sort 6-move swaps before 8-move 3-cycles
  pureMacros.sort((x, y) => x.len - y.len);

  const s6Perms = Array.from({ length: 720 }, (_, i) => decodeS6(i));

  const buildSingleOrbitDijkstra = (macros: PureMacro[], o: number): OrbitBfsResult => {
    const trans = macros.map((mac) => {
      const mOrb = getOrbitPermFromState(mac.perm, o);
      return Int16Array.from(s6Perms, (p) => encodeS6(mOrb.map((i) => p[i])));
    });
    const cost = new Int16Array(720).fill(30000);
    const prev = new Int32Array(720).fill(-1);
    const macIdx = new Int16Array(720).fill(-1);
    const buckets: number[][] = Array.from({ length: 64 }, () => []);
    cost[0] = 0;
    buckets[0].push(0);

    for (let c = 0; c < buckets.length; c++) {
      const q = buckets[c];
      for (let h = 0; h < q.length; h++) {
        const id = q[h];
        if (cost[id] !== c) continue;
        for (let mi = 0; mi < macros.length; mi++) {
          const nid = trans[mi][id];
          const nc = c + macros[mi].len;
          if (nc < cost[nid] && nc < buckets.length) {
            cost[nid] = nc;
            prev[nid] = id;
            macIdx[nid] = mi;
            buckets[nc].push(nid);
          }
        }
      }
    }
    return { prev, macIdx, cost, macros };
  };

  const m0 = pureMacros.filter((m) => m.moved.includes(0));
  const m1 = pureMacros.filter((m) => m.moved.includes(1) && !m.moved.includes(0));
  const m23 = pureMacros.filter((m) => !m.moved.includes(0) && !m.moved.includes(1));

  const r0 = buildSingleOrbitDijkstra(m0, 0);
  const r1 = buildSingleOrbitDijkstra(m1, 1);

  // Joint bucketed Dijkstra on (Orbit 2, Orbit 3) -> 259,200 reachable states
  const trans2 = m23.map((mac) => {
    const mOrb = getOrbitPermFromState(mac.perm, 2);
    return Int16Array.from(s6Perms, (p) => encodeS6(mOrb.map((i) => p[i])));
  });
  const trans3 = m23.map((mac) => {
    const mOrb = getOrbitPermFromState(mac.perm, 3);
    return Int16Array.from(s6Perms, (p) => encodeS6(mOrb.map((i) => p[i])));
  });

  const N23 = 720 * 720;
  const cost23 = new Uint8Array(N23).fill(255);
  const prev23 = new Int32Array(N23).fill(-1);
  const mac23 = new Int8Array(N23).fill(-1);
  const buckets23: number[][] = Array.from({ length: 90 }, () => []);
  cost23[0] = 0;
  buckets23[0].push(0);

  for (let c = 0; c < buckets23.length; c++) {
    const q = buckets23[c];
    for (let h = 0; h < q.length; h++) {
      const stId = q[h];
      if (cost23[stId] !== c) continue;
      const id2 = Math.floor(stId / 720);
      const id3 = stId % 720;
      for (let mi = 0; mi < m23.length; mi++) {
        const nid = trans2[mi][id2] * 720 + trans3[mi][id3];
        const nc = c + m23[mi].len;
        if (nc < cost23[nid] && nc < buckets23.length) {
          cost23[nid] = nc;
          prev23[nid] = stId;
          mac23[nid] = mi;
          buckets23[nc].push(nid);
        }
      }
    }
  }

  cachedTables = { moveCp, moveCo, distD, distU, r0, r1, m23, cost23, prev23, mac23 };
  return cachedTables;
}

function stickersToIdxState(
  stickers: HelicopterColor[],
  val: HelicopterValidationResult,
): number[] {
  const st = new Array<number>(48);
  const cp = val.cp!;
  const co = val.co!;

  for (let c = 0; c < 8; c++) {
    const slot = CORNER_SLOTS[c];
    const targetCorner = CORNER_SLOTS[cp[c]];
    const ori = co[c];
    st[slot[0]] = targetCorner[ori];
    st[slot[1]] = targetCorner[(ori + 1) % 3];
    st[slot[2]] = targetCorner[(ori + 2) % 3];
  }

  for (let o = 0; o < 4; o++) {
    const orb = PETAL_ORBITS[o];
    const perm = val.petalOrbs![o];
    for (let k = 0; k < 6; k++) {
      st[orb[k]] = PETAL_ORBITS[o][perm[k]];
    }
  }
  return st;
}

export function solveHelicopterPhasedFromStickers(
  stickers: HelicopterColor[],
): SolveResult<HelicopterMove> {
  if (isSolvedHelicopter(stickers)) return { moves: [], phases: [] };
  const val = validateHelicopterState(stickers);
  if (!val.valid) {
    throw new Error(val.error ?? 'Invalid Helicopter Cube state.');
  }

  const tables = getSolverTables();
  let st = stickersToIdxState(stickers, val);

  const applyIdxMove = (cur: number[], mIdx: number) => {
    const p = MOVE_PERMS[HELICOPTER_MOVES[mIdx]];
    const nst = new Array<number>(48);
    for (let i = 0; i < 48; i++) nst[i] = cur[p[i]];
    return nst;
  };

  const applyIdxSeqInv = (cur: number[], seq: HelicopterMove[]) => {
    let s = cur;
    for (let i = seq.length - 1; i >= 0; i--) {
      const p = MOVE_PERMS[seq[i]];
      const nst = new Array<number>(48);
      for (let k = 0; k < 48; k++) nst[k] = s[p[k]];
      s = nst;
    }
    return s;
  };

  const getCornerState = (s: number[]) => {
    const cp = CORNER_SLOTS.map((sl) => CORNER_SLOTS.findIndex((x) => x.includes(s[sl[0]])));
    const co = CORNER_SLOTS.map((sl, i) => CORNER_SLOTS[cp[i]].indexOf(s[sl[0]]));
    return { cp, co };
  };

  const petalScore = (s: number[]) => {
    const c0 = tables.r0.cost[encodeS6(getOrbitPermFromState(s, 0))];
    const c1 = tables.r1.cost[encodeS6(getOrbitPermFromState(s, 1))];
    const c23 = tables.cost23[
      encodeS6(getOrbitPermFromState(s, 2)) * 720 + encodeS6(getOrbitPermFromState(s, 3))
    ];
    return c0 + c1 + c23;
  };

  const stage1Moves: HelicopterMove[] = [];
  const stage2Moves: HelicopterMove[] = [];
  const stage3Moves: HelicopterMove[] = [];

  // Stage 1: Solve D-layer corners (slots 4..7) with downstream U + petal heuristic tie-breaking
  let guard = 0;
  while (guard++ < 25) {
    const { cp, co } = getCornerState(st);
    const id = encodeD(cp, co);
    const d = tables.distD[id];
    if (d <= 0) break;

    let bestNext: number[] | null = null;
    let bestMove: HelicopterMove | null = null;
    let bestScore = Infinity;

    for (let m = 0; m < 12; m++) {
      const nst = applyIdxMove(st, m);
      const { cp: ncp, co: nco } = getCornerState(nst);
      if (tables.distD[encodeD(ncp, nco)] === d - 1) {
        const uPenalty = d === 1 ? tables.distU[encodeU(ncp, nco)] * 4 : 0;
        const score = uPenalty + petalScore(nst);
        if (score < bestScore) {
          bestScore = score;
          bestNext = nst;
          bestMove = HELICOPTER_MOVES[m];
        }
      }
    }
    if (!bestNext || !bestMove) break;
    st = bestNext;
    stage1Moves.push(bestMove);
  }

  // Stage 2: Solve U-layer corners using <UF, UR, UB, UL> with petal heuristic tie-breaking
  while (guard++ < 50) {
    const { cp, co } = getCornerState(st);
    const id = encodeU(cp, co);
    const d = tables.distU[id];
    if (d <= 0) break;

    let bestNext: number[] | null = null;
    let bestMove: HelicopterMove | null = null;
    let bestScore = Infinity;

    for (let m = 0; m < 4; m++) {
      const nst = applyIdxMove(st, m);
      const { cp: ncp, co: nco } = getCornerState(nst);
      if (tables.distU[encodeU(ncp, nco)] === d - 1) {
        const score = petalScore(nst);
        if (score < bestScore) {
          bestScore = score;
          bestNext = nst;
          bestMove = HELICOPTER_MOVES[m];
        }
      }
    }
    if (!bestNext || !bestMove) break;
    st = bestNext;
    stage2Moves.push(bestMove);
  }

  // Stage 3: Solve Orbit 0, Orbit 1 (evaluating all shortest macros for best downstream orbit cost), then Joint (Orbit 2, 3)
  const applySeqInvPush = (seq: HelicopterMove[]) => {
    for (let i = seq.length - 1; i >= 0; i--) {
      const m = seq[i];
      const p = MOVE_PERMS[m];
      const nst = new Array<number>(48);
      for (let k = 0; k < 48; k++) nst[k] = st[p[k]];
      st = nst;
      stage3Moves.push(m);
    }
  };

  let cur0 = encodeS6(getOrbitPermFromState(st, 0));
  while (cur0 !== 0) {
    const c0 = tables.r0.cost[cur0];
    let bestSeq: HelicopterMove[] | null = null;
    let bestScore = Infinity;

    for (const mac of tables.r0.macros) {
      if (mac.len > c0) continue;
      const candSt = applyIdxSeqInv(st, mac.seq);
      const n0 = encodeS6(getOrbitPermFromState(candSt, 0));
      if (tables.r0.cost[n0] + mac.len === c0) {
        const c1 = tables.r1.cost[encodeS6(getOrbitPermFromState(candSt, 1))];
        const c23 = tables.cost23[
          encodeS6(getOrbitPermFromState(candSt, 2)) * 720 + encodeS6(getOrbitPermFromState(candSt, 3))
        ];
        const cancel = stage3Moves.length > 0 && stage3Moves[stage3Moves.length - 1] === mac.seq[mac.seq.length - 1] ? -2 : 0;
        const score = c1 + c23 + cancel;
        if (score < bestScore) {
          bestScore = score;
          bestSeq = mac.seq;
        }
      }
    }

    if (bestSeq) {
      applySeqInvPush(bestSeq);
      cur0 = encodeS6(getOrbitPermFromState(st, 0));
    } else {
      const mi = tables.r0.macIdx[cur0];
      if (mi === -1) break;
      applySeqInvPush(tables.r0.macros[mi].seq);
      cur0 = tables.r0.prev[cur0];
    }
  }

  let cur1 = encodeS6(getOrbitPermFromState(st, 1));
  while (cur1 !== 0) {
    const c1 = tables.r1.cost[cur1];
    let bestSeq: HelicopterMove[] | null = null;
    let bestScore = Infinity;

    for (const mac of tables.r1.macros) {
      if (mac.len > c1) continue;
      const candSt = applyIdxSeqInv(st, mac.seq);
      const n1 = encodeS6(getOrbitPermFromState(candSt, 1));
      if (tables.r1.cost[n1] + mac.len === c1) {
        const c23 = tables.cost23[
          encodeS6(getOrbitPermFromState(candSt, 2)) * 720 + encodeS6(getOrbitPermFromState(candSt, 3))
        ];
        const cancel = stage3Moves.length > 0 && stage3Moves[stage3Moves.length - 1] === mac.seq[mac.seq.length - 1] ? -2 : 0;
        const score = c23 + cancel;
        if (score < bestScore) {
          bestScore = score;
          bestSeq = mac.seq;
        }
      }
    }

    if (bestSeq) {
      applySeqInvPush(bestSeq);
      cur1 = encodeS6(getOrbitPermFromState(st, 1));
    } else {
      const mi = tables.r1.macIdx[cur1];
      if (mi === -1) break;
      applySeqInvPush(tables.r1.macros[mi].seq);
      cur1 = tables.r1.prev[cur1];
    }
  }

  let cur23 =
    encodeS6(getOrbitPermFromState(st, 2)) * 720 +
    encodeS6(getOrbitPermFromState(st, 3));
  while (cur23 !== 0) {
    const mi = tables.mac23[cur23];
    if (mi === -1) break;
    applySeqInvPush(tables.m23[mi].seq);
    cur23 = tables.prev23[cur23];
  }

  return buildPhasedSolution(
    [
      { name: 'Bottom Corners', moves: stage1Moves },
      { name: 'Top Corners', moves: stage2Moves },
      { name: 'Center Petals', moves: stage3Moves },
    ],
    simplifyHelicopterMoves,
  );
}

export function solveHelicopterFromStickers(stickers: HelicopterColor[]): HelicopterMove[] {
  return solveHelicopterPhasedFromStickers(stickers).moves;
}

export interface HelicopterPattern {
  id: string;
  nameVi: string;
  subtitleVi: string;
  moves: HelicopterMove[];
}

export const FAMOUS_PATTERNS_HELICOPTER: HelicopterPattern[] = [
  {
    id: 'heli-checker',
    nameVi: 'Petal Checkerboard',
    subtitleVi: 'Swaps center petals diagonally across symmetric orbits',
    moves: ['UF', 'UR', 'UF', 'UR', 'UF', 'UR', 'DF', 'DR', 'DF', 'DR', 'DF', 'DR'],
  },
  {
    id: 'heli-wings',
    nameVi: '3-Petal Chopper Cycle',
    subtitleVi: 'Preserves all 8 corners while cycling 3 top center petals',
    moves: ['UF', 'UL', 'UF', 'FL', 'UF', 'UL', 'UF', 'FL'],
  },
  {
    id: 'heli-cross',
    nameVi: '4-Edge Cross',
    subtitleVi: 'Alternating top and bottom edge turns for a symmetric cross',
    moves: ['UF', 'UB', 'DF', 'DB', 'FR', 'BL'],
  },
  {
    id: 'heli-twist',
    nameVi: 'Opposite Corner Twist',
    subtitleVi: 'Creates contrasting corner twists across diagonal edges',
    moves: ['UF', 'DR', 'FR', 'BL', 'UR', 'DL'],
  },
];
