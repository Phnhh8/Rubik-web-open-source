import { buildPhasedSolution, SolveResult } from './solutionTypes';

export type MegaminxFace =
  | 'U'
  | 'F'
  | 'R'
  | 'BR'
  | 'BL'
  | 'L'
  | 'DL'
  | 'DR'
  | 'DBR'
  | 'DB'
  | 'DBL'
  | 'D';

export type MegaminxColor = MegaminxFace | 'X';

export type MoveMegaminx =
  | `${MegaminxFace}`
  | `${MegaminxFace}'`
  | `${MegaminxFace}2`
  | `${MegaminxFace}2'`;

export const MEGAMINX_FACE_ORDER: MegaminxFace[] = [
  'U',
  'F',
  'R',
  'BR',
  'BL',
  'L',
  'DL',
  'DR',
  'DBR',
  'DB',
  'DBL',
  'D',
];

export const MEGAMINX_PALETTE: Record<
  MegaminxFace,
  { nameVi: string; hex: string; borderHex: string; textOnColor: string }
> = {
  U: { nameVi: 'White', hex: '#FFFFFF', borderHex: '#CBD5E1', textOnColor: '#0F172A' },
  F: { nameVi: 'Green', hex: '#16A34A', borderHex: '#15803D', textOnColor: '#FFFFFF' },
  R: { nameVi: 'Red', hex: '#DC2626', borderHex: '#B91C1C', textOnColor: '#FFFFFF' },
  BR: { nameVi: 'Blue', hex: '#2563EB', borderHex: '#1D4ED8', textOnColor: '#FFFFFF' },
  BL: { nameVi: 'Yellow', hex: '#FACC15', borderHex: '#CA8A04', textOnColor: '#0F172A' },
  L: { nameVi: 'Purple', hex: '#9333EA', borderHex: '#7E22CE', textOnColor: '#FFFFFF' },
  DL: { nameVi: 'Cyan', hex: '#06B6D4', borderHex: '#0E7490', textOnColor: '#FFFFFF' },
  DR: { nameVi: 'Orange', hex: '#F97316', borderHex: '#C2410C', textOnColor: '#FFFFFF' },
  DBR: { nameVi: 'Pink', hex: '#EC4899', borderHex: '#BE185D', textOnColor: '#FFFFFF' },
  DB: { nameVi: 'Lime', hex: '#84CC16', borderHex: '#4D7C0F', textOnColor: '#0F172A' },
  DBL: { nameVi: 'Cream', hex: '#FDE68A', borderHex: '#D97706', textOnColor: '#0F172A' },
  D: { nameVi: 'Gray', hex: '#64748B', borderHex: '#475569', textOnColor: '#FFFFFF' },
};

// Each face has 11 stickers:
// 0..4: 5 corners around the face (CW from outside starting near face's local +Y)
// 5..9: 5 edges between corner i and corner (i+1)%5
// 10:   center pentagon (fixed orientation & identity)
export const CENTER_MEGAMINX_INDICES = new Set<number>(
  Array.from({ length: 12 }, (_, f) => f * 11 + 10),
);

export const MEGAMINX_CUT_FRACTION = 0.54; // Chord distance relative to pentagon apothem

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const vAdd = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const vSub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const vScale = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const vDot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const vCross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const vNorm = (a: Vec3): Vec3 => {
  const len = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
};
const vDist = (a: Vec3, b: Vec3): number =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function rotateAroundAxis(p: Vec3, axis: Vec3, angleRad: number): Vec3 {
  const k = vNorm(axis);
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const kCrossP = vCross(k, p);
  const kDotP = vDot(k, p);
  return {
    x: p.x * cos + kCrossP.x * sin + k.x * kDotP * (1 - cos),
    y: p.y * cos + kCrossP.y * sin + k.y * kDotP * (1 - cos),
    z: p.z * cos + kCrossP.z * sin + k.z * kDotP * (1 - cos),
  };
}

// --- Exact 3D Regular Dodecahedron Face Normals & Frames ---
const SQRT5 = Math.sqrt(5);
const C_TILT = 1 / SQRT5;
const S_TILT = 2 / SQRT5;

function sideNormal(phiDeg: number, ySign: 1 | -1): Vec3 {
  const rad = (phiDeg * Math.PI) / 180;
  return {
    x: S_TILT * Math.sin(rad),
    y: ySign * C_TILT,
    z: S_TILT * Math.cos(rad),
  };
}

export const MEGAMINX_FACE_NORMALS: Record<MegaminxFace, Vec3> = {
  U: { x: 0, y: 1, z: 0 },
  F: sideNormal(0, 1),
  R: sideNormal(72, 1),
  BR: sideNormal(144, 1),
  BL: sideNormal(216, 1),
  L: sideNormal(288, 1),
  DL: sideNormal(324, -1),
  DR: sideNormal(36, -1),
  DBR: sideNormal(108, -1),
  DB: sideNormal(180, -1),
  DBL: sideNormal(252, -1),
  D: { x: 0, y: -1, z: 0 },
};

// Local tangent bases (tRight, tUp) for each face such that tRight x tUp = normal
export const MEGAMINX_FACE_BASES: Record<MegaminxFace, { right: Vec3; up: Vec3 }> = (() => {
  const bases = {} as Record<MegaminxFace, { right: Vec3; up: Vec3 }>;
  const worldY: Vec3 = { x: 0, y: 1, z: 0 };
  for (const face of MEGAMINX_FACE_ORDER) {
    const n = MEGAMINX_FACE_NORMALS[face];
    if (face === 'U') {
      bases[face] = { right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 0, z: -1 } };
    } else if (face === 'D') {
      bases[face] = { right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 } };
    } else {
      const right = vNorm(vCross(worldY, n));
      const up = vNorm(vCross(n, right));
      bases[face] = { right, up };
    }
  }
  return bases;
})();

function solve3Planes(n1: Vec3, d1: number, n2: Vec3, d2: number, n3: Vec3, d3: number): Vec3 | null {
  const c23 = vCross(n2, n3);
  const det = vDot(n1, c23);
  if (Math.abs(det) < 1e-8) return null;
  const c31 = vCross(n3, n1);
  const c12 = vCross(n1, n2);
  return vScale(
    vAdd(vScale(c23, d1), vAdd(vScale(c31, d2), vScale(c12, d3))),
    1 / det,
  );
}

// 5 outer vertices of each face in 3D (ordered CW looking from outside along -normal, starting near +up)
export interface FacePolygonData {
  face: MegaminxFace;
  normal: Vec3;
  right: Vec3;
  up: Vec3;
  vertices3D: Vec3[]; // 5 vertices in CW order
  vertices2D: [number, number][]; // in face-local (right, up) coords
  neighborsCW: MegaminxFace[]; // neighbor faces adjacent to edge (v[i], v[(i+1)%5])
  stickerPolygons2D: [number, number][][]; // 11 sticker polygons in local 2D
  stickerCentroids3D: Vec3[]; // 11 sticker centroids on unit-insphere dodecahedron
}

export const MEGAMINX_FACE_GEOMETRY: Record<MegaminxFace, FacePolygonData> = (() => {
  // Find all 20 dodecahedron vertices: triples of mutually adjacent faces (n_i . n_j ≈ 1/sqrt(5))
  const adjMap: Record<MegaminxFace, MegaminxFace[]> = {} as Record<MegaminxFace, MegaminxFace[]>;
  for (const f1 of MEGAMINX_FACE_ORDER) {
    adjMap[f1] = MEGAMINX_FACE_ORDER.filter(
      (f2) => f2 !== f1 && Math.abs(vDot(MEGAMINX_FACE_NORMALS[f1], MEGAMINX_FACE_NORMALS[f2]) - C_TILT) < 1e-4,
    );
  }

  const pentApothem = Math.tan(Math.acos(C_TILT) / 2) * 1.0; //Wait: in 3D, dist from face center to edge = 1 * tan(dihedral_complement/2)? Let's measure directly!

  const result = {} as Record<MegaminxFace, FacePolygonData>;
  for (const face of MEGAMINX_FACE_ORDER) {
    const n = MEGAMINX_FACE_NORMALS[face];
    const { right, up } = MEGAMINX_FACE_BASES[face];
    const nbrs = adjMap[face];

    // Sort 5 neighbors in CW order looking from outside (decreasing atan2(up, right) from +pi/2)
    const nbrEntries = nbrs.map((nbr) => {
      const n2 = MEGAMINX_FACE_NORMALS[nbr];
      const rel = vSub(n2, vScale(n, vDot(n2, n)));
      const rx = vDot(rel, right);
      const ry = vDot(rel, up);
      // Angle around center: start from pi/2 going CW (decreasing angle)
      let cwRank = Math.PI / 2 - Math.atan2(ry, rx);
      if (cwRank < -1e-6) cwRank += Math.PI * 2;
      return { nbr, cwRank, rx, ry };
    });
    nbrEntries.sort((a, b) => a.cwRank - b.cwRank);
    const neighborsCW = nbrEntries.map((e) => e.nbr);

    // Corner i sits between neighbor (i+4)%5 and neighbor i -> wait let's order corners so corner 0 is near +pi/2 (top)
    // Wait: let's compute the 5 vertices from adjacent neighbor pairs
    const rawVerts: { p: Vec3; x: number; y: number; cwRank: number }[] = [];
    for (let i = 0; i < 5; i++) {
      const fA = neighborsCW[i];
      const fB = neighborsCW[(i + 1) % 5];
      const p = solve3Planes(n, 1, MEGAMINX_FACE_NORMALS[fA], 1, MEGAMINX_FACE_NORMALS[fB], 1)!;
      const rel = vSub(p, n);
      const x = vDot(rel, right);
      const y = vDot(rel, up);
      let cwRank = Math.PI / 2 + 0.01 - Math.atan2(y, x);
      if (cwRank < 0) cwRank += Math.PI * 2;
      rawVerts.push({ p, x, y, cwRank });
    }
    rawVerts.sort((a, b) => a.cwRank - b.cwRank);

    // Ensure edge i connects corner i and corner (i+1)%5 cleanly and align neighborsCW[i] with midpoint(v[i], v[(i+1)%5])
    const vertices3D = rawVerts.map((rv) => rv.p);
    const vertices2D: [number, number][] = rawVerts.map((rv) => [rv.x, rv.y]);

    const alignedNeighborsCW: MegaminxFace[] = [];
    for (let i = 0; i < 5; i++) {
      const v0 = vertices3D[i];
      const v1 = vertices3D[(i + 1) % 5];
      const mid = vScale(vAdd(v0, v1), 0.5);
      let bestNbr = neighborsCW[0];
      let bestDot = -Infinity;
      for (const cand of neighborsCW) {
        const d = vDot(MEGAMINX_FACE_NORMALS[cand], mid);
        if (d > bestDot) {
          bestDot = d;
          bestNbr = cand;
        }
      }
      alignedNeighborsCW.push(bestNbr);
    }

    // Subdivide the 2D regular pentagon into 11 crisp polygons using chord cut fraction
    const P = vertices2D;
    const apothem = Math.hypot((P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2);
    const dCut = apothem * MEGAMINX_CUT_FRACTION;

    // For each edge i (from P[i] to P[(i+1)%5]): outward normal u_i and inner chord line u_i . q = dCut
    const edgeOutNormals: [number, number][] = [];
    for (let i = 0; i < 5; i++) {
      const mx = (P[i][0] + P[(i + 1) % 5][0]) / 2;
      const my = (P[i][1] + P[(i + 1) % 5][1]) / 2;
      const len = Math.hypot(mx, my) || 1;
      edgeOutNormals.push([mx / len, my / len]);
    }

    const intersectLines2D = (
      n1: [number, number],
      c1: number,
      n2: [number, number],
      c2: number,
    ): [number, number] => {
      const det = n1[0] * n2[1] - n1[1] * n2[0];
      return [
        (c1 * n2[1] - c2 * n1[1]) / det,
        (n1[0] * c2 - n2[0] * c1) / det,
      ];
    };

    // Inner center pentagon vertices Q[i] = intersection of chord (i-1) and chord i
    const Q: [number, number][] = [];
    // Intersection of chord (i-1) with edge i -> A[i] (left side of edge i, near P[i])
    // Intersection of chord (i+1) with edge i -> B[i] (right side of edge i, near P[(i+1)%5])
    const A: [number, number][] = [];
    const B: [number, number][] = [];

    for (let i = 0; i < 5; i++) {
      const prev = (i + 4) % 5;
      const next = (i + 1) % 5;
      Q.push(intersectLines2D(edgeOutNormals[prev], dCut, edgeOutNormals[i], dCut));
      A.push(intersectLines2D(edgeOutNormals[prev], dCut, edgeOutNormals[i], apothem));
      B.push(intersectLines2D(edgeOutNormals[next], dCut, edgeOutNormals[i], apothem));
    }

    const stickerPolygons2D: [number, number][][] = [];
    // 0..4: corners i
    for (let i = 0; i < 5; i++) {
      const prev = (i + 4) % 5;
      stickerPolygons2D.push([P[i], A[i], Q[i], B[prev]]);
    }
    // 5..9: edges i
    for (let i = 0; i < 5; i++) {
      const next = (i + 1) % 5;
      stickerPolygons2D.push([Q[i], A[i], B[i], Q[next]]);
    }
    // 10: center
    stickerPolygons2D.push([Q[0], Q[1], Q[2], Q[3], Q[4]]);

    const stickerCentroids3D = stickerPolygons2D.map((poly) => {
      let cx = 0;
      let cy = 0;
      for (const [px, py] of poly) {
        cx += px;
        cy += py;
      }
      cx /= poly.length;
      cy /= poly.length;
      return vAdd(n, vAdd(vScale(right, cx), vScale(up, cy)));
    });

    void pentApothem;
    result[face] = {
      face,
      normal: n,
      right,
      up,
      vertices3D,
      vertices2D,
      neighborsCW: alignedNeighborsCW,
      stickerPolygons2D,
      stickerCentroids3D,
    };
  }
  return result;
})();

export const MEGAMINX_STICKER_CENTROIDS: Vec3[] = (() => {
  const list: Vec3[] = [];
  for (const face of MEGAMINX_FACE_ORDER) {
    list.push(...MEGAMINX_FACE_GEOMETRY[face].stickerCentroids3D);
  }
  return list;
})();

// --- Precompute Exact 12-Face 72°-CW Permutations on 132 Stickers via 3D Geometry ---
const MEGAMINX_ALL_STICKERS_COUNT = 132;

function buildCWPermutationForFace(face: MegaminxFace): number[] {
  const normal = MEGAMINX_FACE_NORMALS[face];
  // Which stickers belong to layer `face`?
  // 1) All 11 stickers on `face` itself (n . centroid === 1.0)
  // 2) On the 5 neighboring faces, 3 stickers per neighbor adjacent to the shared edge:
  //    Let's check dot product with `normal`: on a neighbor face, the stickers touching `face` are
  //    the 2 corners + 1 edge closest to `face` (`vDot(normal, centroid) > 0.65`)!
  // Let's verify cleanly: a sticker belongs to turning layer `face` iff it is on `face` OR
  // both its centroid and its piece are on the shared edge with `face` (highest dot products).
  // Actually let's check exact threshold:
  // On `face`: dot(n, c) = 1.0.
  // Adjacent edge + 2 adjacent corners on neighbors: dot(n, c) ≈ 0.72..0.90.
  // Next closest stickers on neighbors (center & other edges): dot(n, c) ≈ 0.45..0.55.
  // Let's take all stickers with vDot(normal, c) > 0.68 -> MUST be exact 11 + 5*3 = 26 stickers!
  const layerIndices: number[] = [];
  for (let i = 0; i < MEGAMINX_ALL_STICKERS_COUNT; i++) {
    if (vDot(normal, MEGAMINX_STICKER_CENTROIDS[i]) > 0.68) {
      layerIndices.push(i);
    }
  }
  if (layerIndices.length !== 26) {
    throw new Error(`Expected 26 stickers in layer ${face}, got ${layerIndices.length}`);
  }

  // Permute array: perm[dest] = src (i.e. next[dest] = state[src])
  const perm = Array.from({ length: MEGAMINX_ALL_STICKERS_COUNT }, (_, i) => i);
  const angleCW = (-2 * Math.PI) / 5; // Right-hand rule: CW looking from outside along -normal is -72° around +normal

  for (const src of layerIndices) {
    const rotated = rotateAroundAxis(MEGAMINX_STICKER_CENTROIDS[src], normal, angleCW);
    let bestDest = -1;
    let bestDist = Infinity;
    for (const cand of layerIndices) {
      const d = vDist(rotated, MEGAMINX_STICKER_CENTROIDS[cand]);
      if (d < bestDist) {
        bestDist = d;
        bestDest = cand;
      }
    }
    if (bestDest < 0 || bestDist > 0.15) {
      throw new Error(`Failed mapping rotated sticker ${src} on face ${face} (dist=${bestDist})`);
    }
    perm[bestDest] = src;
  }

  return perm;
}

function composePerm(p1: number[], p2: number[]): number[] {
  // Apply p1 then p2: next[i] = after_p1[p2[i]] = start[p1[p2[i]]]
  const out = new Array<number>(p1.length);
  for (let i = 0; i < p1.length; i++) {
    out[i] = p1[p2[i]];
  }
  return out;
}

const MOVE_PERMS: Record<MoveMegaminx, number[]> = (() => {
  const perms = {} as Record<MoveMegaminx, number[]>;
  for (const face of MEGAMINX_FACE_ORDER) {
    const p1 = buildCWPermutationForFace(face);
    const p2 = composePerm(p1, p1);
    const p3 = composePerm(p2, p1); // 2' (-144° = +216°)
    const p4 = composePerm(p3, p1); // '  (-72° = +288°)
    perms[face] = p1;
    perms[`${face}2`] = p2;
    perms[`${face}2'`] = p3;
    perms[`${face}'`] = p4;
  }
  return perms;
})();

export const ALL_MEGAMINX_MOVES: MoveMegaminx[] = Object.keys(MOVE_PERMS) as MoveMegaminx[];

export function createSolvedMegaminx(): MegaminxColor[] {
  const arr: MegaminxColor[] = [];
  for (const face of MEGAMINX_FACE_ORDER) {
    for (let i = 0; i < 11; i++) arr.push(face);
  }
  return arr;
}

export function createBlankMegaminx(): MegaminxColor[] {
  const arr: MegaminxColor[] = [];
  for (const face of MEGAMINX_FACE_ORDER) {
    for (let i = 0; i < 11; i++) {
      arr.push(i === 10 ? face : 'X');
    }
  }
  return arr;
}

export function isSolvedMegaminx(stickers: MegaminxColor[]): boolean {
  if (stickers.length !== 132) return false;
  for (let f = 0; f < 12; f++) {
    const col = stickers[f * 11 + 10];
    if (col === 'X') return false;
    for (let k = 0; k < 11; k++) {
      if (stickers[f * 11 + k] !== col) return false;
    }
  }
  return true;
}

export function applyMoveMegaminx(stickers: MegaminxColor[], move: MoveMegaminx): MegaminxColor[] {
  const perm = MOVE_PERMS[move];
  if (!perm) return stickers;
  const out = new Array<MegaminxColor>(132);
  for (let i = 0; i < 132; i++) {
    out[i] = stickers[perm[i]];
  }
  return out;
}

export function invertMegaminxMove(move: MoveMegaminx): MoveMegaminx {
  if (move.endsWith("2'")) return move.slice(0, -1) as MoveMegaminx;
  if (move.endsWith('2')) return `${move}'` as MoveMegaminx;
  if (move.endsWith("'")) return move.slice(0, -1) as MoveMegaminx;
  return `${move}'` as MoveMegaminx;
}

export function generateScrambleMegaminx(length = 45): MoveMegaminx[] {
  const seq: MoveMegaminx[] = [];
  let prevFace: MegaminxFace | null = null;
  const suffixes = ['', "'", '2', "2'"] as const;
  for (let i = 0; i < length; i++) {
    const candidates = MEGAMINX_FACE_ORDER.filter((f) => f !== prevFace);
    const face = candidates[Math.floor(Math.random() * candidates.length)];
    const suf = suffixes[Math.floor(Math.random() * suffixes.length)];
    seq.push(`${face}${suf}` as MoveMegaminx);
    prevFace = face;
  }
  return seq;
}

export function describeMegaminxMoveVi(move: MoveMegaminx): string {
  const face = (
    move.endsWith("2'")
      ? move.slice(0, -2)
      : move.endsWith('2') || move.endsWith("'")
        ? move.slice(0, -1)
        : move
  ) as MegaminxFace;
  const colorName = MEGAMINX_PALETTE[face]?.nameVi ?? face;
  if (move.endsWith("2'")) {
    return `Rotate ${face} face (${colorName}) 144° counter-clockwise`;
  }
  if (move.endsWith('2')) {
    return `Rotate ${face} face (${colorName}) 144° clockwise`;
  }
  if (move.endsWith("'")) {
    return `Rotate ${face} face (${colorName}) 72° counter-clockwise`;
  }
  return `Rotate ${face} face (${colorName}) 72° clockwise`;
}

// --- Piece Topology Extraction (30 Edges + 20 Corners) ---
// Each edge piece has 2 sticker indices [s0, s1] in canonical order (lower face index first)
// Each corner piece has 3 sticker indices [s0, s1, s2] in CCW/CW order looking from outside
export interface MegaminxTopology {
  edges: [number, number][];
  corners: [number, number, number][];
  edgeColors: [MegaminxFace, MegaminxFace][];
  cornerColors: [MegaminxFace, MegaminxFace, MegaminxFace][];
}

export const MEGAMINX_TOPOLOGY: MegaminxTopology = (() => {
  // Cluster edge stickers (local 5..9 on each face) by nearest 3D centroid distance
  const edgeStickers: { idx: number; face: MegaminxFace; p: Vec3 }[] = [];
  const cornerStickers: { idx: number; face: MegaminxFace; p: Vec3 }[] = [];

  for (let f = 0; f < 12; f++) {
    const face = MEGAMINX_FACE_ORDER[f];
    const base = f * 11;
    for (let k = 0; k < 5; k++) {
      cornerStickers.push({ idx: base + k, face, p: MEGAMINX_STICKER_CENTROIDS[base + k] });
    }
    for (let k = 5; k < 10; k++) {
      edgeStickers.push({ idx: base + k, face, p: MEGAMINX_STICKER_CENTROIDS[base + k] });
    }
  }

  // On dodecahedron, two stickers of the SAME edge are at distance ~0.40, whereas stickers of different edges are >0.75 apart
  const edges: [number, number][] = [];
  const edgeUsed = new Set<number>();
  for (let i = 0; i < edgeStickers.length; i++) {
    if (edgeUsed.has(i)) continue;
    let bestJ = -1;
    let bestD = Infinity;
    for (let j = i + 1; j < edgeStickers.length; j++) {
      if (edgeUsed.has(j)) continue;
      const d = vDist(edgeStickers[i].p, edgeStickers[j].p);
      if (d < bestD) {
        bestD = d;
        bestJ = j;
      }
    }
    edgeUsed.add(i);
    edgeUsed.add(bestJ);
    edges.push([edgeStickers[i].idx, edgeStickers[bestJ].idx]);
  }

  // Order edges cleanly from Bottom (D) -> Lower -> Middle -> Upper -> Top (U)
  // Using y-coordinate ascending so D-star is indices 0..4 and U-star is indices 25..29!
  edges.sort((a, b) => {
    const ya = (MEGAMINX_STICKER_CENTROIDS[a[0]].y + MEGAMINX_STICKER_CENTROIDS[a[1]].y) / 2;
    const yb = (MEGAMINX_STICKER_CENTROIDS[b[0]].y + MEGAMINX_STICKER_CENTROIDS[b[1]].y) / 2;
    return ya - yb;
  });

  // Two stickers of same corner are at distance ~0.35, different corners >0.7
  const corners: [number, number, number][] = [];
  const cornerUsed = new Set<number>();
  for (let i = 0; i < cornerStickers.length; i++) {
    if (cornerUsed.has(i)) continue;
    const dists: { j: number; d: number }[] = [];
    for (let j = i + 1; j < cornerStickers.length; j++) {
      if (!cornerUsed.has(j)) {
        dists.push({ j, d: vDist(cornerStickers[i].p, cornerStickers[j].p) });
      }
    }
    dists.sort((a, b) => a.d - b.d);
    const j1 = dists[0].j;
    const j2 = dists[1].j;
    cornerUsed.add(i);
    cornerUsed.add(j1);
    cornerUsed.add(j2);

    // Order the 3 stickers CW when viewed from outside (right-hand rule around outward vertex normal)
    const sA = cornerStickers[i];
    const sB = cornerStickers[j1];
    const sC = cornerStickers[j2];
    const center = vAdd(sA.p, vAdd(sB.p, sC.p));
    const cross = vCross(vSub(sB.p, sA.p), vSub(sC.p, sA.p));
    // Notice (B-A)x(C-A) dot center > 0 means CCW from outside -> flip B,C for consistent CW cycle!
    const triple: [number, number, number] =
      vDot(cross, center) < 0 ? [sA.idx, sB.idx, sC.idx] : [sA.idx, sC.idx, sB.idx];
    corners.push(triple);
  }

  corners.sort((a, b) => {
    const ya =
      (MEGAMINX_STICKER_CENTROIDS[a[0]].y +
        MEGAMINX_STICKER_CENTROIDS[a[1]].y +
        MEGAMINX_STICKER_CENTROIDS[a[2]].y) /
      3;
    const yb =
      (MEGAMINX_STICKER_CENTROIDS[b[0]].y +
        MEGAMINX_STICKER_CENTROIDS[b[1]].y +
        MEGAMINX_STICKER_CENTROIDS[b[2]].y) /
      3;
    return ya - yb;
  });

  if (edges.length !== 30 || corners.length !== 20) {
    throw new Error(`Invalid topology: ${edges.length} edges, ${corners.length} corners`);
  }

  const edgeColors = edges.map(
    ([a, b]) =>
      [
        MEGAMINX_FACE_ORDER[Math.floor(a / 11)],
        MEGAMINX_FACE_ORDER[Math.floor(b / 11)],
      ] as [MegaminxFace, MegaminxFace],
  );

  const cornerColors = corners.map(
    ([a, b, c]) =>
      [
        MEGAMINX_FACE_ORDER[Math.floor(a / 11)],
        MEGAMINX_FACE_ORDER[Math.floor(b / 11)],
        MEGAMINX_FACE_ORDER[Math.floor(c / 11)],
      ] as [MegaminxFace, MegaminxFace, MegaminxFace],
  );

  return { edges, corners, edgeColors, cornerColors };
})();

// --- Fast Piece State Representation ---
interface MegaminxPieceState {
  ep: Int8Array; // 30
  eo: Int8Array; // 30 (0 or 1)
  cp: Int8Array; // 20
  co: Int8Array; // 20 (0, 1, or 2)
}

interface PieceMoveEffect {
  ep: Int8Array;
  eo: Int8Array;
  cp: Int8Array;
  co: Int8Array;
}

const PIECE_MOVE_EFFECTS: Record<MoveMegaminx, PieceMoveEffect> = (() => {
  const { edges, corners, edgeColors, cornerColors } = MEGAMINX_TOPOLOGY;

  // Lookup maps from unordered color tuple -> piece index & solved order
  const edgeLookup = new Map<string, [MegaminxFace, MegaminxFace] & { idx?: number }>();
  const edgeIndexMap = new Map<string, number>();
  for (let i = 0; i < 30; i++) {
    const [a, b] = edgeColors[i];
    edgeIndexMap.set(`${a}|${b}`, i);
    edgeIndexMap.set(`${b}|${a}`, i);
    void edgeLookup;
  }

  const cornerKey = (a: MegaminxFace, b: MegaminxFace, c: MegaminxFace) =>
    [a, b, c].sort().join('|');
  const cornerIndexMap = new Map<string, number>();
  for (let i = 0; i < 20; i++) {
    const [a, b, c] = cornerColors[i];
    cornerIndexMap.set(cornerKey(a, b, c), i);
  }

  const effects = {} as Record<MoveMegaminx, PieceMoveEffect>;
  const solved = createSolvedMegaminx();

  for (const move of ALL_MEGAMINX_MOVES) {
    const after = applyMoveMegaminx(solved, move);
    const ep = new Int8Array(30);
    const eo = new Int8Array(30);
    const cp = new Int8Array(20);
    const co = new Int8Array(20);

    for (let slot = 0; slot < 30; slot++) {
      const c0 = after[edges[slot][0]] as MegaminxFace;
      const c1 = after[edges[slot][1]] as MegaminxFace;
      const pieceId = edgeIndexMap.get(`${c0}|${c1}`)!;
      ep[slot] = pieceId;
      eo[slot] = c0 === edgeColors[pieceId][0] ? 0 : 1;
    }

    for (let slot = 0; slot < 20; slot++) {
      const c0 = after[corners[slot][0]] as MegaminxFace;
      const c1 = after[corners[slot][1]] as MegaminxFace;
      const c2 = after[corners[slot][2]] as MegaminxFace;
      const pieceId = cornerIndexMap.get(cornerKey(c0, c1, c2))!;
      cp[slot] = pieceId;
      const ref0 = cornerColors[pieceId][0];
      if (c0 === ref0) co[slot] = 0;
      else if (c1 === ref0) co[slot] = 1;
      else co[slot] = 2;
    }

    effects[move] = { ep, eo, cp, co };
  }

  return effects;
})();

function clonePieceState(s: MegaminxPieceState): MegaminxPieceState {
  return {
    ep: new Int8Array(s.ep),
    eo: new Int8Array(s.eo),
    cp: new Int8Array(s.cp),
    co: new Int8Array(s.co),
  };
}

function applyPieceMoveInPlace(s: MegaminxPieceState, move: MoveMegaminx): void {
  const m = PIECE_MOVE_EFFECTS[move];
  const newEp = new Int8Array(30);
  const newEo = new Int8Array(30);
  const newCp = new Int8Array(20);
  const newCo = new Int8Array(20);

  for (let i = 0; i < 30; i++) {
    const src = m.ep[i];
    newEp[i] = s.ep[src];
    newEo[i] = s.eo[src] ^ m.eo[i];
  }
  for (let i = 0; i < 20; i++) {
    const src = m.cp[i];
    newCp[i] = s.cp[src];
    newCo[i] = (s.co[src] + m.co[i]) % 3;
  }

  s.ep.set(newEp);
  s.eo.set(newEo);
  s.cp.set(newCp);
  s.co.set(newCo);
}

function applySeqInPlace(s: MegaminxPieceState, moves: MoveMegaminx[]): void {
  for (const m of moves) applyPieceMoveInPlace(s, m);
}

function permParity(arr: Int8Array): number {
  const seen = new Uint8Array(arr.length);
  let parity = 0;
  for (let i = 0; i < arr.length; i++) {
    if (seen[i]) continue;
    let len = 0;
    let cur = i;
    while (!seen[cur]) {
      seen[cur] = 1;
      cur = arr[cur];
      len++;
    }
    if (len > 1) parity ^= (len - 1) & 1;
  }
  return parity;
}

// Extract normalized PieceState (mapping center colors -> canonical face IDs) & validate physical solvability
export function validateMegaminxState(stickers: MegaminxColor[]): {
  valid: boolean;
  error?: string;
  pieceState?: MegaminxPieceState;
} {
  if (stickers.length !== 132) {
    return { valid: false, error: 'Megaminx must have exactly 132 stickers.' };
  }
  if (stickers.some((c) => c === 'X')) {
    return {
      valid: false,
      error: 'Some stickers are still uncolored. Please fill all 132 stickers across the 12 faces.',
    };
  }

  // Verify center colors are 12 distinct colors and map each user color -> canonical face
  const centerColorToCanonical = new Map<MegaminxFace, MegaminxFace>();
  for (let f = 0; f < 12; f++) {
    const rawCol = stickers[f * 11 + 10] as MegaminxFace;
    if (centerColorToCanonical.has(rawCol)) {
      return {
        valid: false,
        error: 'All 12 pentagonal center stickers must have 12 distinct colors.',
      };
    }
    centerColorToCanonical.set(rawCol, MEGAMINX_FACE_ORDER[f]);
  }

  // Count 11 stickers per color
  const counts = new Map<MegaminxFace, number>();
  for (const raw of stickers) {
    const c = raw as MegaminxFace;
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  for (const face of MEGAMINX_FACE_ORDER) {
    const n = counts.get(face) ?? 0;
    if (n !== 11) {
      return {
        valid: false,
        error: `${MEGAMINX_PALETTE[face].nameVi} currently has ${n}/11 stickers (each color must have exactly 11).`,
      };
    }
  }

  // Normalize colors relative to fixed center orientation
  const norm = stickers.map((c) => centerColorToCanonical.get(c as MegaminxFace)!);
  const { edges, corners, edgeColors, cornerColors } = MEGAMINX_TOPOLOGY;

  // Map 30 edges
  const ep = new Int8Array(30);
  const eo = new Int8Array(30);
  const edgeUsed = new Uint8Array(30);
  const edgeLookup = new Map<string, number>();
  for (let i = 0; i < 30; i++) {
    const [a, b] = edgeColors[i];
    edgeLookup.set(`${a}|${b}`, i);
    edgeLookup.set(`${b}|${a}`, i);
  }

  let edgeFlipSum = 0;
  for (let slot = 0; slot < 30; slot++) {
    const c0 = norm[edges[slot][0]];
    const c1 = norm[edges[slot][1]];
    if (c0 === c1) {
      return {
        valid: false,
        error: 'Detected an edge piece with two identical colors — impossible on a Megaminx.',
      };
    }
    const pieceId = edgeLookup.get(`${c0}|${c1}`);
    if (pieceId === undefined) {
      return {
        valid: false,
        error: `Edge (${MEGAMINX_PALETTE[c0].nameVi} – ${MEGAMINX_PALETTE[c1].nameVi}) does not exist on this Megaminx.`,
      };
    }
    if (edgeUsed[pieceId]) {
      return {
        valid: false,
        error: `Duplicate edge (${MEGAMINX_PALETTE[c0].nameVi} – ${MEGAMINX_PALETTE[c1].nameVi}) detected.`,
      };
    }
    edgeUsed[pieceId] = 1;
    ep[slot] = pieceId;
    const flip = c0 === edgeColors[pieceId][0] ? 0 : 1;
    eo[slot] = flip;
    edgeFlipSum += flip;
  }

  if (edgeFlipSum % 2 !== 0) {
    return {
      valid: false,
      error: 'Edge parity error: One edge piece is flipped. Please recheck the stickers on that edge.',
    };
  }
  if (permParity(ep) !== 0) {
    return {
      valid: false,
      error: 'Edge permutation error: Two edges are swapped, making this Megaminx state unsolvable.',
    };
  }

  // Map 20 corners
  const cp = new Int8Array(20);
  const co = new Int8Array(20);
  const cornerUsed = new Uint8Array(20);
  const cornerKey = (a: MegaminxFace, b: MegaminxFace, c: MegaminxFace) =>
    [a, b, c].sort().join('|');
  const cornerLookup = new Map<string, number>();
  for (let i = 0; i < 20; i++) {
    const [a, b, c] = cornerColors[i];
    cornerLookup.set(cornerKey(a, b, c), i);
  }

  let cornerTwistSum = 0;
  for (let slot = 0; slot < 20; slot++) {
    const c0 = norm[corners[slot][0]];
    const c1 = norm[corners[slot][1]];
    const c2 = norm[corners[slot][2]];
    const pieceId = cornerLookup.get(cornerKey(c0, c1, c2));
    if (pieceId === undefined) {
      return {
        valid: false,
        error: 'Detected a corner piece with an invalid 3-color combination.',
      };
    }
    if (cornerUsed[pieceId]) {
      return {
        valid: false,
        error: 'Duplicate corner piece detected. Please recheck your corner colors.',
      };
    }

    // Check cyclic CW order of the 3 colors matches solved corner piece (no physical reflection!)
    const [r0, r1, r2] = cornerColors[pieceId];
    const i0 = [c0, c1, c2].indexOf(r0);
    const matchesCyclic =
      [c0, c1, c2][(i0 + 1) % 3] === r1 && [c0, c1, c2][(i0 + 2) % 3] === r2;
    if (!matchesCyclic) {
      return {
        valid: false,
        error: 'A corner has its 3 colors arranged in reversed clockwise order — impossible on a physical Megaminx.',
      };
    }

    cornerUsed[pieceId] = 1;
    cp[slot] = pieceId;
    co[slot] = i0;
    cornerTwistSum += i0;
  }

  if (cornerTwistSum % 3 !== 0) {
    return {
      valid: false,
      error: 'Corner twist parity error: Total twist across all 20 corners is not divisible by 3.',
    };
  }
  if (permParity(cp) !== 0) {
    return {
      valid: false,
      error: 'Corner permutation error: Two corners are swapped, so it cannot be solved by face turns.',
    };
  }

  return { valid: true, pieceState: { ep, eo, cp, co } };
}

// --- Optimized Bottom-Up F2L/S2L + Exact OLL/PLL Megaminx Solver ---
function simplifyMegaminxMoves(moves: MoveMegaminx[]): MoveMegaminx[] {
  const powerOf = (m: MoveMegaminx): { face: MegaminxFace; pow: number } => {
    if (m.endsWith("2'")) return { face: m.slice(0, -2) as MegaminxFace, pow: 3 };
    if (m.endsWith('2')) return { face: m.slice(0, -1) as MegaminxFace, pow: 2 };
    if (m.endsWith("'")) return { face: m.slice(0, -1) as MegaminxFace, pow: 4 };
    return { face: m as MegaminxFace, pow: 1 };
  };
  const fromPow = (face: MegaminxFace, p: number): MoveMegaminx | null => {
    const r = ((p % 5) + 5) % 5;
    if (r === 1) return face;
    if (r === 2) return `${face}2`;
    if (r === 3) return `${face}2'`;
    if (r === 4) return `${face}'`;
    return null;
  };

  const stack: { face: MegaminxFace; pow: number }[] = [];
  for (const m of moves) {
    const cur = powerOf(m);
    if (stack.length > 0 && stack[stack.length - 1].face === cur.face) {
      const top = stack[stack.length - 1];
      top.pow = (top.pow + cur.pow) % 5;
      if (top.pow === 0) stack.pop();
    } else {
      stack.push(cur);
    }
  }
  const out: MoveMegaminx[] = [];
  for (const item of stack) {
    const tok = fromPow(item.face, item.pow);
    if (tok) out.push(tok);
  }
  return out;
}

function getIdentityPieceState(): MegaminxPieceState {
  const ep = new Int8Array(30);
  const eo = new Int8Array(30);
  const cp = new Int8Array(20);
  const co = new Int8Array(20);
  for (let i = 0; i < 30; i++) ep[i] = i;
  for (let i = 0; i < 20; i++) cp[i] = i;
  return { ep, eo, cp, co };
}

interface SolverMacroOp {
  seq: MoveMegaminx[];
  eff: MegaminxPieceState;
  maskE: number;
  maskC: number;
  len: number;
  eNext: Uint8Array;
  cNext: Uint8Array;
  isPureC3: boolean;
}

interface MegaminxSolverTables {
  mvIdx: Map<MoveMegaminx, number>;
  mvFace: number[];
  mvInv: number[];
  mvEff: MegaminxPieceState[];
  mvENext: Uint8Array[];
  microOps: SolverMacroOp[];
  shortOps3: SolverMacroOp[];
  shortOps8: SolverMacroOp[];
  opsByE: SolverMacroOp[][];     // ops (including isPureC3) that move edge state eKey (0..59), sorted by len
  opsByC: SolverMacroOp[][];     // ops (including isPureC3) that move corner state cKey (0..59), sorted by len
  pairOpsByE: SolverMacroOp[][]; // non-pureC3 ops that move edge state eKey (0..59), sorted by len
  pairOpsByC: SolverMacroOp[][]; // non-pureC3 ops that move corner state cKey (0..59), sorted by len
  ollTable: Map<string, MoveMegaminx[]>;
  pllTable: Map<string, MoveMegaminx[]>;
}

let cachedSolverTables: MegaminxSolverTables | null = null;

function opSignatureRaw(ep: Int8Array, eo: Int8Array, cp: Int8Array, co: Int8Array): string {
  let s = '';
  for (let i = 0; i < 30; i++) {
    const e = ep[i];
    const o = eo[i];
    if (e !== i || o !== 0) {
      s += String.fromCharCode(i, (e << 1) | o);
    }
  }
  s += '\uffff';
  for (let i = 0; i < 20; i++) {
    const c = cp[i];
    const o = co[i];
    if (c !== i || o !== 0) {
      s += String.fromCharCode(i, c * 3 + o);
    }
  }
  return s;
}

function opSignature(eff: MegaminxPieceState): string {
  return opSignatureRaw(eff.ep, eff.eo, eff.cp, eff.co);
}

function opBitMasks(eff: MegaminxPieceState): { maskE: number; maskC: number } {
  let maskE = 0;
  let maskC = 0;
  for (let i = 0; i < 30; i++) {
    if (eff.ep[i] !== i || eff.eo[i] !== 0) maskE |= 1 << i;
  }
  for (let i = 0; i < 20; i++) {
    if (eff.cp[i] !== i || eff.co[i] !== 0) maskC |= 1 << i;
  }
  return { maskE, maskC };
}

function buildTransitionTables(eff: MegaminxPieceState): { eNext: Uint8Array; cNext: Uint8Array } {
  const eNext = new Uint8Array(60);
  for (let dstSlot = 0; dstSlot < 30; dstSlot++) {
    const srcSlot = eff.ep[dstSlot];
    const flip = eff.eo[dstSlot];
    eNext[srcSlot << 1] = (dstSlot << 1) | flip;
    eNext[(srcSlot << 1) | 1] = (dstSlot << 1) | (1 ^ flip);
  }
  const cNext = new Uint8Array(60);
  for (let dstSlot = 0; dstSlot < 20; dstSlot++) {
    const srcSlot = eff.cp[dstSlot];
    const tw = eff.co[dstSlot];
    cNext[srcSlot * 3] = dstSlot * 3 + tw;
    cNext[srcSlot * 3 + 1] = dstSlot * 3 + ((1 + tw) % 3);
    cNext[srcSlot * 3 + 2] = dstSlot * 3 + ((2 + tw) % 3);
  }
  return { eNext, cNext };
}

function composeEffect(s: MegaminxPieceState, eff: MegaminxPieceState): MegaminxPieceState {
  const ep = new Int8Array(30);
  const eo = new Int8Array(30);
  const cp = new Int8Array(20);
  const co = new Int8Array(20);
  for (let i = 0; i < 30; i++) {
    const src = eff.ep[i];
    ep[i] = s.ep[src];
    eo[i] = s.eo[src] ^ eff.eo[i];
  }
  for (let i = 0; i < 20; i++) {
    const src = eff.cp[i];
    cp[i] = s.cp[src];
    co[i] = (s.co[src] + eff.co[i]) % 3;
  }
  return { ep, eo, cp, co };
}

function getSolverTables(): MegaminxSolverTables {
  if (cachedSolverTables) return cachedSolverTables;

  const isAdj = (f1: MegaminxFace, f2: MegaminxFace) =>
    f1 !== f2 && Math.abs(vDot(MEGAMINX_FACE_NORMALS[f1], MEGAMINX_FACE_NORMALS[f2]) - C_TILT) < 1e-4;

  const mvIdx = new Map<MoveMegaminx, number>();
  const mvFace: number[] = [];
  const mvInv: number[] = [];
  const mvEff: MegaminxPieceState[] = [];
  const mvENext: Uint8Array[] = [];

  ALL_MEGAMINX_MOVES.forEach((mv, idx) => {
    mvIdx.set(mv, idx);
    const face = mv.replace(/['2]/g, '') as MegaminxFace;
    mvFace.push(MEGAMINX_FACE_ORDER.indexOf(face));
    const e = PIECE_MOVE_EFFECTS[mv];
    const eff: MegaminxPieceState = {
      ep: e.ep,
      eo: e.eo,
      cp: e.cp,
      co: e.co,
    };
    mvEff.push(eff);
    mvENext.push(buildTransitionTables(eff).eNext);
  });
  ALL_MEGAMINX_MOVES.forEach((mv, idx) => {
    mvInv[idx] = mvIdx.get(invertMegaminxMove(mv))!;
  });

  const tmpEpA = new Int8Array(30);
  const tmpEoA = new Int8Array(30);
  const tmpCpA = new Int8Array(20);
  const tmpCoA = new Int8Array(20);
  const tmpEpB = new Int8Array(30);
  const tmpEoB = new Int8Array(30);
  const tmpCpB = new Int8Array(20);
  const tmpCoB = new Int8Array(20);

  const applySeqEffScratch = (seq: MoveMegaminx[]): void => {
    for (let i = 0; i < 30; i++) {
      tmpEpA[i] = i;
      tmpEoA[i] = 0;
    }
    for (let i = 0; i < 20; i++) {
      tmpCpA[i] = i;
      tmpCoA[i] = 0;
    }
    for (let k = 0; k < seq.length; k++) {
      const m = PIECE_MOVE_EFFECTS[seq[k]];
      for (let i = 0; i < 30; i++) {
        const src = m.ep[i];
        tmpEpB[i] = tmpEpA[src];
        tmpEoB[i] = tmpEoA[src] ^ m.eo[i];
      }
      for (let i = 0; i < 20; i++) {
        const src = m.cp[i];
        tmpCpB[i] = tmpCpA[src];
        tmpCoB[i] = (tmpCoA[src] + m.co[i]) % 3;
      }
      tmpEpA.set(tmpEpB);
      tmpEoA.set(tmpEoB);
      tmpCpA.set(tmpCpB);
      tmpCoA.set(tmpCoB);
    }
  };

  const applySeqEff = (seq: MoveMegaminx[]): MegaminxPieceState => {
    applySeqEffScratch(seq);
    return {
      ep: new Int8Array(tmpEpA),
      eo: new Int8Array(tmpEoA),
      cp: new Int8Array(tmpCpA),
      co: new Int8Array(tmpCoA),
    };
  };

  const microOps: SolverMacroOp[] = [];
  const seenOp = new Set<string>();
  const addOp = (seq: MoveMegaminx[], effPre?: MegaminxPieceState, isPureC3 = false) => {
    const simp = simplifyMegaminxMoves(seq);
    if (simp.length === 0) return;
    let ep: Int8Array, eo: Int8Array, cp: Int8Array, co: Int8Array;
    if (effPre) {
      ep = effPre.ep; eo = effPre.eo; cp = effPre.cp; co = effPre.co;
    } else {
      applySeqEffScratch(simp);
      ep = tmpEpA; eo = tmpEoA; cp = tmpCpA; co = tmpCoA;
    }
    let maskE = 0;
    let maskC = 0;
    for (let i = 0; i < 30; i++) if (ep[i] !== i || eo[i] !== 0) maskE |= 1 << i;
    for (let i = 0; i < 20; i++) if (cp[i] !== i || co[i] !== 0) maskC |= 1 << i;
    if (maskE === 0 && maskC === 0) return;
    const sig = opSignatureRaw(ep, eo, cp, co);
    if (seenOp.has(sig)) return;
    seenOp.add(sig);
    const eff = effPre ?? {
      ep: new Int8Array(ep),
      eo: new Int8Array(eo),
      cp: new Int8Array(cp),
      co: new Int8Array(co),
    };
    const { eNext, cNext } = buildTransitionTables(eff);
    microOps.push({ seq: simp, eff, maskE, maskC, len: simp.length, eNext, cNext, isPureC3 });
  };

  // 1) All 48 single face turns
  for (const m of ALL_MEGAMINX_MOVES) addOp([m]);

  // 2) All 3-move conjugates [A, B, A'] for adjacent faces (unlocks R U R'-style F2L/S2L inserts)
  for (let ai = 0; ai < 48; ai++) {
    const mA = ALL_MEGAMINX_MOVES[ai];
    const mAi = ALL_MEGAMINX_MOVES[mvInv[ai]];
    const fA = MEGAMINX_FACE_ORDER[mvFace[ai]];
    for (let bi = 0; bi < 48; bi++) {
      const fB = MEGAMINX_FACE_ORDER[mvFace[bi]];
      if (!isAdj(fA, fB)) continue;
      const eff = composeEffect(composeEffect(mvEff[ai], mvEff[bi]), mvEff[mvInv[ai]]);
      addOp([mA, ALL_MEGAMINX_MOVES[bi], mAi], eff);
    }
  }

  const sufs = ['', "'", '2', "2'"] as const;

  // 3) All 4-move commutators [A, B] for adjacent faces
  for (const fA of MEGAMINX_FACE_ORDER) {
    for (const fB of MEGAMINX_FACE_ORDER) {
      if (!isAdj(fA, fB)) continue;
      for (const sA of sufs) {
        const mA = `${fA}${sA}` as MoveMegaminx;
        const mAi = invertMegaminxMove(mA);
        for (const sB of sufs) {
          const mB = `${fB}${sB}` as MoveMegaminx;
          const mBi = invertMegaminxMove(mB);
          addOp([mA, mB, mAi, mBi]);
        }
      }
    }
  }

  // 4) All 8-move F2L/S2L edge-insert triggers across mutually adjacent triples (C, A, B)
  for (const fC of MEGAMINX_FACE_ORDER) {
    for (const fA of MEGAMINX_FACE_ORDER) {
      if (!isAdj(fC, fA)) continue;
      for (const fB of MEGAMINX_FACE_ORDER) {
        if (!isAdj(fC, fB) || !isAdj(fA, fB)) continue;
        for (const sC of ['', "'"] as const) {
          const mC = `${fC}${sC}` as MoveMegaminx;
          const mCi = invertMegaminxMove(mC);
          for (const sA of ['', "'"] as const) {
            const mA = `${fA}${sA}` as MoveMegaminx;
            const mAi = invertMegaminxMove(mA);
            for (const sB of ['', "'"] as const) {
              const mB = `${fB}${sB}` as MoveMegaminx;
              const mBi = invertMegaminxMove(mB);
              addOp([mCi, mAi, mC, mA, mC, mB, mCi, mBi]);
            }
          }
        }
      }
    }
  }

  // 5) All 8-move pure corner 3-cycles [A C A', B]
  for (const fB of MEGAMINX_FACE_ORDER) {
    for (const fA of MEGAMINX_FACE_ORDER) {
      if (!isAdj(fB, fA)) continue;
      for (const fC of MEGAMINX_FACE_ORDER) {
        if (!isAdj(fA, fC) || fC === fB || isAdj(fB, fC)) continue;
        for (const sA of ['', "'"] as const) {
          const mA = `${fA}${sA}` as MoveMegaminx;
          const mAi = invertMegaminxMove(mA);
          for (const sC of sufs) {
            const mC = `${fC}${sC}` as MoveMegaminx;
            const mCi = invertMegaminxMove(mC);
            for (const sB of sufs) {
              const mB = `${fB}${sB}` as MoveMegaminx;
              const mBi = invertMegaminxMove(mB);
              addOp([mA, mC, mAi, mB, mA, mCi, mAi, mBi], undefined, true);
            }
          }
        }
      }
    }
  }

  microOps.sort((a, b) => a.len - b.len);
  const shortOps3 = microOps.filter((op) => op.len <= 3);
  const shortOps8 = microOps.filter((op) => op.len <= 8 && !op.isPureC3);

  // Build per-slot active op lists (already sorted by len!) for ~25x faster Dijkstra
  const opsByE: SolverMacroOp[][] = Array.from({ length: 60 }, () => []);
  const opsByC: SolverMacroOp[][] = Array.from({ length: 60 }, () => []);
  const pairOpsByE: SolverMacroOp[][] = Array.from({ length: 60 }, () => []);
  const pairOpsByC: SolverMacroOp[][] = Array.from({ length: 60 }, () => []);
  for (let i = 0; i < microOps.length; i++) {
    const op = microOps[i];
    for (let ek = 0; ek < 60; ek++) {
      if (op.eNext[ek] !== ek) {
        opsByE[ek].push(op);
        if (!op.isPureC3) pairOpsByE[ek].push(op);
      }
    }
    for (let ck = 0; ck < 60; ck++) {
      if (op.cNext[ck] !== ck) {
        opsByC[ck].push(op);
        if (!op.isPureC3) pairOpsByC[ck].push(op);
      }
    }
  }

  // --- Full 1,296-state OLL Table & 3,600-state PLL Table for Last Layer (U) ---
  const uRing: MegaminxFace[] = ['F', 'R', 'BR', 'BL', 'L'];
  const rotFace = (f: MegaminxFace, r: number): MegaminxFace =>
    f === 'U' ? 'U' : uRing[((uRing.indexOf(f) - r) % 5 + 5) % 5];
  const rotSeq = (seq: MoveMegaminx[], r: number): MoveMegaminx[] =>
    seq.map((m) => {
      const face = m.replace(/['2]/g, '') as MegaminxFace;
      return `${rotFace(face, r)}${m.slice(face.length)}` as MoveMegaminx;
    });

  interface UMacro {
    seq: MoveMegaminx[];
    ep: number[];
    eo: number[];
    cp: number[];
    co: number[];
  }

  const getUMacro = (seq: MoveMegaminx[]): UMacro | null => {
    const simp = simplifyMegaminxMoves(seq);
    if (simp.length === 0) return null;
    const eff = applySeqEff(simp);
    for (let i = 0; i < 25; i++) if (eff.ep[i] !== i || eff.eo[i] !== 0) return null;
    for (let i = 0; i < 15; i++) if (eff.cp[i] !== i || eff.co[i] !== 0) return null;
    const ep: number[] = [];
    const eo: number[] = [];
    const cp: number[] = [];
    const co: number[] = [];
    for (let i = 0; i < 5; i++) {
      ep.push(eff.ep[25 + i] - 25);
      eo.push(eff.eo[25 + i]);
    }
    for (let i = 0; i < 5; i++) {
      cp.push(eff.cp[15 + i] - 15);
      co.push(eff.co[15 + i]);
    }
    return { seq: simp, ep, eo, cp, co };
  };

  const ollTriggersRaw: MoveMegaminx[][] = [
    ['R', 'U', "R'", 'U', 'R', "U2'", "R'"],
    ['R', 'U2', "R'", "U'", 'R', "U'", "R'"],
    ['F', 'R', 'U', "R'", "U'", "F'"],
    ['F', 'U', 'R', "U'", "R'", "F'"],
    ['R', 'U', "R'", "U'", "R'", 'F', 'R', "F'"],
    ['F', "R'", "F'", 'R', 'U', 'R', "U'", "R'"],
    ["R'", "U'", 'R', "U'", "R'", 'U2', 'R'],
    ["R'", "U2'", 'R', 'U', "R'", 'U', 'R'],
    ['R', 'U', "R'", 'U', 'R', "U'", "R'", 'U', 'R', "U2'", "R'"],
    ['F', 'R', 'U', "R'", "U'", 'R', 'U', "R'", "U'", "F'"],
    ["F'", "U'", 'F', "U'", "F'", 'U2', 'F'],
    ['R', 'U2', "R'", "U'", 'R', 'U', "R'", "U'", 'R', "U'", "R'"],
  ];

  const ollMacros: UMacro[] = [];
  const ollSeen = new Set<string>();
  const addOll = (seq: MoveMegaminx[]) => {
    const m = getUMacro(seq);
    if (!m) return;
    const k = m.ep.join('') + m.eo.join('') + m.cp.join('') + m.co.join('');
    if (!ollSeen.has(k)) {
      ollSeen.add(k);
      ollMacros.push(m);
    }
  };
  for (const s of sufs) addOll([`U${s}` as MoveMegaminx]);
  for (const raw of ollTriggersRaw) {
    for (let r = 0; r < 5; r++) {
      const seq = rotSeq(raw, r);
      addOll(seq);
      addOll(seq.slice().reverse().map(invertMegaminxMove));
    }
  }

  const ollTable = new Map<string, MoveMegaminx[]>();
  {
    const bestLen = new Map<string, number>();
    const buckets: { k: string; eo: number[]; co: number[]; d: number }[][] = Array.from(
      { length: 30 },
      () => [],
    );
    const k0 = '0000000000';
    ollTable.set(k0, []);
    bestLen.set(k0, 0);
    buckets[0].push({ k: k0, eo: [0, 0, 0, 0, 0], co: [0, 0, 0, 0, 0], d: 0 });

    for (let d = 0; d < 28 && ollTable.size < 1296; d++) {
      for (const cur of buckets[d]) {
        if (bestLen.get(cur.k)! < d) continue;
        const curSol = ollTable.get(cur.k)!;
        for (const mac of ollMacros) {
          const nd = d + mac.seq.length;
          if (nd >= buckets.length) continue;
          const neo = [0, 0, 0, 0, 0];
          const nco = [0, 0, 0, 0, 0];
          let k = '';
          for (let i = 0; i < 5; i++) {
            neo[i] = cur.eo[mac.ep[i]] ^ mac.eo[i];
            k += neo[i];
          }
          for (let i = 0; i < 5; i++) {
            nco[i] = (cur.co[mac.cp[i]] + mac.co[i]) % 3;
            k += nco[i];
          }
          const prev = bestLen.get(k);
          if (prev === undefined || nd < prev) {
            const inv = mac.seq.slice().reverse().map(invertMegaminxMove);
            const sol = simplifyMegaminxMoves([...inv, ...curSol]);
            bestLen.set(k, nd);
            ollTable.set(k, sol);
            buckets[nd].push({ k, eo: neo, co: nco, d: nd });
          }
        }
      }
    }
  }

  const pllMacros: UMacro[] = [];
  const pllSeen = new Set<string>();
  const addPll = (seq: MoveMegaminx[]) => {
    const m = getUMacro(seq);
    if (!m || m.eo.some((x) => x !== 0) || m.co.some((x) => x !== 0)) return;
    const k = m.ep.join('') + m.cp.join('');
    if (k === '0123401234' || pllSeen.has(k)) return;
    pllSeen.add(k);
    pllMacros.push(m);
  };
  for (const s of sufs) addPll([`U${s}` as MoveMegaminx]);

  const pllAlgsRaw: MoveMegaminx[][] = [
    ['R', 'U', "R'", "F'", 'R', 'U', "R'", "U'", "R'", 'F', 'R2', "U'", "R'"],
    ['R', 'U', "R'", "U'", "R'", 'F', 'R2', "U'", "R'", "U'", 'R', 'U', "R'", "F'"],
    ['R', 'U', "R'", 'U', "R'", "U'", 'R2', "U'", "R'", 'U', "R'", 'U', 'R'],
    ['F', 'R', "U'", "R'", "U'", 'R', 'U', "R'", "F'", 'R', 'U', "R'", "U'", "R'", 'F', 'R', "F'"],
    ["L'", "U'", 'L', 'F', "L'", "U'", 'L', 'U', 'L', "F'", 'L2', 'U', 'L'],
    ['F', 'R', "U'", "R'", "U'", 'R', 'U', "R'", "F'", 'R', 'U', "R'", "U'", "R'", 'F', 'R', "F'"],
    ['R', 'U', "R'", 'U', 'R', "U2'", "R'", 'U', 'R', 'U2', "R'", "U'", 'R', "U'", "R'"],
    ['R', 'U2', "R'", "U'", 'R', "U'", "R'", 'U', 'R', 'U', "R'", 'U', 'R', "U2'", "R'"],
    ['R', 'U', "R'", 'U', "R'", 'U', 'R', 'U', "R'", "U'", 'R', "U'", "R2'", "U2'", 'R'],
    ["R'", 'U', 'R', 'U', 'R', "U'", "R'", "U'", "R'", 'U2', 'R', 'U', "R'", 'U2', 'R'],
    ['R', 'U2', "R'", 'U', 'R', 'U2', "R'", 'U', 'F', 'U', "F'", "U'", 'F', "U'", "F'"],
  ];
  for (const alg of pllAlgsRaw) {
    for (let r = 0; r < 5; r++) {
      const seq = rotSeq(alg, r);
      addPll(seq);
      addPll(seq.slice().reverse().map(invertMegaminxMove));
    }
  }

  const pureOll = ollMacros.filter((m) => m.seq.length > 1);
  const uOpts: MoveMegaminx[][] = [[], ['U'], ["U'"], ['U2'], ["U2'"]];
  for (const o1 of pureOll) {
    for (const um of uOpts) {
      for (const o2 of pureOll) {
        if (o1.seq.length + um.length + o2.seq.length <= 16) {
          addPll([...o1.seq, ...um, ...o2.seq]);
        }
      }
    }
  }

  const uCornerComm: { lowC: number; seq: MoveMegaminx[] }[] = [];
  for (const fA of uRing) {
    for (const fC of MEGAMINX_FACE_ORDER) {
      if (!isAdj(fA, fC) || fC === 'U' || isAdj('U', fC)) continue;
      for (const sA of ['', "'"] as const) {
        const mA = `${fA}${sA}` as MoveMegaminx;
        const mAi = invertMegaminxMove(mA);
        for (const sC of sufs) {
          const mC = `${fC}${sC}` as MoveMegaminx;
          const mCi = invertMegaminxMove(mC);
          for (const sU of sufs) {
            const mU = `U${sU}` as MoveMegaminx;
            const mUi = invertMegaminxMove(mU);
            const seq: MoveMegaminx[] = [mA, mC, mAi, mU, mA, mCi, mAi, mUi];
            const eff = applySeqEff(seq);
            let edgeBroken = false;
            for (let i = 0; i < 30; i++) {
              if (eff.ep[i] !== i || eff.eo[i] !== 0) {
                edgeBroken = true;
                break;
              }
            }
            if (edgeBroken) continue;
            const lowChanged: number[] = [];
            for (let i = 0; i < 15; i++) {
              if (eff.cp[i] !== i || eff.co[i] !== 0) lowChanged.push(i);
            }
            if (lowChanged.length === 1) uCornerComm.push({ lowC: lowChanged[0], seq });
          }
        }
      }
    }
  }
  for (const c1 of uCornerComm) {
    for (const c2 of uCornerComm) {
      if (c1.lowC !== c2.lowC) continue;
      for (const sU of ['', "'", '2', "2'"] as const) {
        const u = `U${sU}` as MoveMegaminx;
        const ui = invertMegaminxMove(u);
        addPll([...c1.seq, u, ...c2.seq, ui]);
      }
      addPll([...c1.seq, ...c2.seq]);
    }
  }

  const pllTable = new Map<string, MoveMegaminx[]>();
  {
    const bestLen = new Map<string, number>();
    const buckets: { k: string; ep: number[]; cp: number[]; d: number }[][] = Array.from(
      { length: 65 },
      () => [],
    );
    const k0 = '0123401234';
    pllTable.set(k0, []);
    bestLen.set(k0, 0);
    buckets[0].push({ k: k0, ep: [0, 1, 2, 3, 4], cp: [0, 1, 2, 3, 4], d: 0 });

    for (let d = 0; d < 64 && pllTable.size < 3600; d++) {
      for (const cur of buckets[d]) {
        if (cur.d > bestLen.get(cur.k)!) continue;
        const curSol = pllTable.get(cur.k)!;
        for (const mac of pllMacros) {
          const nd = d + mac.seq.length;
          if (nd >= buckets.length) continue;
          const nep = [0, 0, 0, 0, 0];
          const ncp = [0, 0, 0, 0, 0];
          let k = '';
          for (let i = 0; i < 5; i++) {
            nep[i] = cur.ep[mac.ep[i]];
            k += nep[i];
          }
          for (let i = 0; i < 5; i++) {
            ncp[i] = cur.cp[mac.cp[i]];
            k += ncp[i];
          }
          const prev = bestLen.get(k);
          if (prev === undefined || nd < prev) {
            const inv = mac.seq.slice().reverse().map(invertMegaminxMove);
            const sol = simplifyMegaminxMoves([...inv, ...curSol]);
            bestLen.set(k, nd);
            pllTable.set(k, sol);
            buckets[nd].push({ k, ep: nep, cp: ncp, d: nd });
          }
        }
      }
    }
  }

  cachedSolverTables = {
    mvIdx,
    mvFace,
    mvInv,
    mvEff,
    mvENext,
    microOps,
    shortOps3,
    shortOps8,
    opsByE,
    opsByC,
    pairOpsByE,
    pairOpsByC,
    ollTable,
    pllTable,
  };
  return cachedSolverTables;
}

// Reusable scratch buffers for zero-GC solver execution
const scrEp1 = new Int8Array(30);
const scrEo1 = new Int8Array(30);
const scrCp1 = new Int8Array(20);
const scrCo1 = new Int8Array(20);
const scrEp2 = new Int8Array(30);
const scrEo2 = new Int8Array(30);
const scrCp2 = new Int8Array(20);
const scrCo2 = new Int8Array(20);
const dist1 = new Int16Array(60);
const prevKey1 = new Int8Array(60);
const prevOp1: (SolverMacroOp | null)[] = new Array(60).fill(null);
const buckets1: number[][] = Array.from({ length: 32 }, () => []);

const distPair = new Int16Array(3600);
const prevSPair = new Int16Array(3600);
const prevOpPair: (SolverMacroOp | null)[] = new Array(3600).fill(null);
const bucketsPair: number[][] = Array.from({ length: 24 }, () => []);

interface SafeOpSet {
  byE: (SolverMacroOp[] | null)[];
  byC: (SolverMacroOp[] | null)[];
  pairByE: (SolverMacroOp[] | null)[];
  pairByC: (SolverMacroOp[] | null)[];
  safeAll: SolverMacroOp[] | null;
  safePair: SolverMacroOp[] | null;
  lockedE: number;
  lockedC: number;
}

function getSafeOpSet(
  lockedE: number,
  lockedC: number,
  safeCache: Map<string, SafeOpSet>,
): SafeOpSet {
  const key = `${lockedE}|${lockedC}`;
  let cached = safeCache.get(key);
  if (!cached) {
    cached = {
      byE: new Array<SolverMacroOp[] | null>(60).fill(null),
      byC: new Array<SolverMacroOp[] | null>(60).fill(null),
      pairByE: new Array<SolverMacroOp[] | null>(60).fill(null),
      pairByC: new Array<SolverMacroOp[] | null>(60).fill(null),
      safeAll: null,
      safePair: null,
      lockedE,
      lockedC,
    };
    safeCache.set(key, cached);
  }
  return cached;
}

function filterSafeOps(src: SolverMacroOp[], lockedE: number, lockedC: number): SolverMacroOp[] {
  const out: SolverMacroOp[] = [];
  for (let i = 0; i < src.length; i++) {
    const op = src[i];
    if ((op.maskE & lockedE) === 0 && (op.maskC & lockedC) === 0) out.push(op);
  }
  return out;
}

function getSafeSlotList(
  tables: MegaminxSolverTables,
  safeSet: SafeOpSet,
  kind: 'E' | 'C' | 'PE' | 'PC',
  slot: number,
): SolverMacroOp[] {
  const cacheArr =
    kind === 'E' ? safeSet.byE :
    kind === 'C' ? safeSet.byC :
    kind === 'PE' ? safeSet.pairByE :
    safeSet.pairByC;
  let list = cacheArr[slot];
  if (!list) {
    const srcArr =
      kind === 'E' ? tables.opsByE[slot] :
      kind === 'C' ? tables.opsByC[slot] :
      kind === 'PE' ? tables.pairOpsByE[slot] :
      tables.pairOpsByC[slot];
    list = filterSafeOps(srcArr, safeSet.lockedE, safeSet.lockedC);
    cacheArr[slot] = list;
  }
  return list;
}

function getSafeAllOps(tables: MegaminxSolverTables, safeSet: SafeOpSet): SolverMacroOp[] {
  if (!safeSet.safeAll) {
    safeSet.safeAll = filterSafeOps(tables.microOps, safeSet.lockedE, safeSet.lockedC);
  }
  return safeSet.safeAll;
}

function getSafePairOps(tables: MegaminxSolverTables, safeSet: SafeOpSet): SolverMacroOp[] {
  if (!safeSet.safePair) {
    const all = getSafeAllOps(tables, safeSet);
    const out: SolverMacroOp[] = [];
    for (let i = 0; i < all.length; i++) {
      if (!all[i].isPureC3) out.push(all[i]);
    }
    safeSet.safePair = out;
  }
  return safeSet.safePair;
}

function indexOpsBySlot(ops: SolverMacroOp[], skipPureC3: boolean): { byE: SolverMacroOp[][]; byC: SolverMacroOp[][] } {
  const byE: SolverMacroOp[][] = Array.from({ length: 60 }, () => []);
  const byC: SolverMacroOp[][] = Array.from({ length: 60 }, () => []);
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (skipPureC3 && op.isPureC3) continue;
    for (let ek = 0; ek < 60; ek++) if (op.eNext[ek] !== ek) byE[ek].push(op);
    for (let ck = 0; ck < 60; ck++) if (op.cNext[ck] !== ck) byC[ck].push(op);
  }
  return { byE, byC };
}

interface ConjOpPack {
  all: { byE: SolverMacroOp[][]; byC: SolverMacroOp[][] };
  pair: { byE: SolverMacroOp[][]; byC: SolverMacroOp[][] };
}

function buildConjugatedOps(
  tables: MegaminxSolverTables,
  safeOps: SolverMacroOp[],
  lockedE: number,
  lockedC: number,
  pool: SolverMacroOp[],
  poolTag: '3' | '8',
  conjCache: Map<string, ConjOpPack>,
): ConjOpPack {
  const cacheKey = `${lockedE}|${lockedC}|${poolTag}`;
  const cached = conjCache.get(cacheKey);
  if (cached) return cached;

  const conjOps: SolverMacroOp[] = [...safeOps];
  const seenConj = new Set<string>();
  for (let i = 0; i < safeOps.length; i++) seenConj.add(opSignature(safeOps[i].eff));

  for (let si = 0; si < 48; si++) {
    const sMove = ALL_MEGAMINX_MOVES[si];
    const invMove = ALL_MEGAMINX_MOVES[tables.mvInv[si]];
    const mEff = tables.mvEff[si];
    const iEff = tables.mvEff[tables.mvInv[si]];
    for (let pi = 0; pi < pool.length; pi++) {
      const op = pool[pi];
      const oe = op.eff;
      for (let i = 0; i < 30; i++) {
        const src = oe.ep[i];
        scrEp1[i] = mEff.ep[src];
        scrEo1[i] = mEff.eo[src] ^ oe.eo[i];
      }
      for (let i = 0; i < 20; i++) {
        const src = oe.cp[i];
        scrCp1[i] = mEff.cp[src];
        scrCo1[i] = (mEff.co[src] + oe.co[i]) % 3;
      }
      let maskE = 0;
      let maskC = 0;
      let bad = false;
      for (let i = 0; i < 30; i++) {
        const src = iEff.ep[i];
        const e = scrEp1[src];
        const o = scrEo1[src] ^ iEff.eo[i];
        if (e !== i || o !== 0) {
          if ((lockedE >> i) & 1) {
            bad = true;
            break;
          }
          maskE |= 1 << i;
        }
        scrEp2[i] = e;
        scrEo2[i] = o;
      }
      if (bad) continue;
      for (let i = 0; i < 20; i++) {
        const src = iEff.cp[i];
        const c = scrCp1[src];
        const o = (scrCo1[src] + iEff.co[i]) % 3;
        if (c !== i || o !== 0) {
          if ((lockedC >> i) & 1) {
            bad = true;
            break;
          }
          maskC |= 1 << i;
        }
        scrCp2[i] = c;
        scrCo2[i] = o;
      }
      if (bad || (maskE === 0 && maskC === 0)) continue;
      const sig = opSignatureRaw(scrEp2, scrEo2, scrCp2, scrCo2);
      if (seenConj.has(sig)) continue;
      seenConj.add(sig);
      const cEff: MegaminxPieceState = {
        ep: new Int8Array(scrEp2),
        eo: new Int8Array(scrEo2),
        cp: new Int8Array(scrCp2),
        co: new Int8Array(scrCo2),
      };
      const seq = simplifyMegaminxMoves([sMove, ...op.seq, invMove]);
      const { eNext, cNext } = buildTransitionTables(cEff);
      conjOps.push({ seq, eff: cEff, maskE, maskC, len: seq.length, eNext, cNext, isPureC3: false });
    }
  }
  conjOps.sort((a, b) => a.len - b.len);
  const pack: ConjOpPack = {
    all: indexOpsBySlot(conjOps, false),
    pair: indexOpsBySlot(conjOps, true),
  };
  conjCache.set(cacheKey, pack);
  return pack;
}

function runPieceDijkstra(
  tables: MegaminxSolverTables,
  safeSet: SafeOpSet | null,
  fixedBySlot: SolverMacroOp[][] | null,
  isEdge: boolean,
  k0: number,
  goal: number,
  maxD: number,
): MoveMegaminx[] | null {
  dist1.fill(9999);
  for (let d = 0; d <= maxD; d++) buckets1[d].length = 0;
  dist1[k0] = 0;
  buckets1[0].push(k0);

  const kind = isEdge ? 'E' : 'C';
  for (let d = 0; d <= maxD; d++) {
    const b = buckets1[d];
    for (let bi = 0; bi < b.length; bi++) {
      const ck = b[bi];
      if (d > dist1[ck]) continue;
      if (ck === goal) {
        const seq: MoveMegaminx[] = [];
        let cur = goal;
        while (cur !== k0) {
          const op = prevOp1[cur]!;
          seq.unshift(...op.seq);
          cur = prevKey1[cur];
        }
        return simplifyMegaminxMoves(seq);
      }
      const ops = fixedBySlot ? fixedBySlot[ck] : getSafeSlotList(tables, safeSet!, kind, ck);
      for (let oi = 0; oi < ops.length; oi++) {
        const op = ops[oi];
        const nd = d + op.len;
        if (nd > maxD) break;
        const nk = isEdge ? op.eNext[ck] : op.cNext[ck];
        if (nd < dist1[nk]) {
          dist1[nk] = nd;
          prevKey1[nk] = ck;
          prevOp1[nk] = op;
          buckets1[nd].push(nk);
        }
      }
    }
  }
  return null;
}

function solvePieceFast(
  tables: MegaminxSolverTables,
  start: MegaminxPieceState,
  type: 'E' | 'C',
  targetId: number,
  lockedE: number,
  lockedC: number,
  safeCache: Map<string, SafeOpSet>,
  conjCache: Map<string, ConjOpPack>,
): MoveMegaminx[] {
  const isEdge = type === 'E';
  let k0 = 0;
  if (isEdge) {
    for (let i = 0; i < 30; i++) {
      if (start.ep[i] === targetId) {
        k0 = (i << 1) | start.eo[i];
        break;
      }
    }
  } else {
    for (let i = 0; i < 20; i++) {
      if (start.cp[i] === targetId) {
        k0 = i * 3 + start.co[i];
        break;
      }
    }
  }
  const goal = isEdge ? targetId << 1 : targetId * 3;
  if (k0 === goal) return [];

  const safeSet = getSafeOpSet(lockedE, lockedC, safeCache);
  let res = runPieceDijkstra(tables, safeSet, null, isEdge, k0, goal, 16);
  if (res) return res;
  const safeAll = getSafeAllOps(tables, safeSet);
  const conj3 = buildConjugatedOps(tables, safeAll, lockedE, lockedC, tables.shortOps3, '3', conjCache);
  res = runPieceDijkstra(tables, null, isEdge ? conj3.all.byE : conj3.all.byC, isEdge, k0, goal, 22);
  if (res) return res;
  const conj8 = buildConjugatedOps(tables, safeAll, lockedE, lockedC, tables.shortOps8, '8', conjCache);
  res = runPieceDijkstra(tables, null, isEdge ? conj8.all.byE : conj8.all.byC, isEdge, k0, goal, 26);
  if (res) return res;
  throw new Error(`Unable to find path for piece ${type}#${targetId}.`);
}

function runPairDijkstra(
  tables: MegaminxSolverTables,
  safeSet: SafeOpSet | null,
  fixedByC: SolverMacroOp[][] | null,
  fixedByE: SolverMacroOp[][] | null,
  s0: number,
  sGoal: number,
  limit: number,
): MoveMegaminx[] | null {
  distPair.fill(9999);
  for (let d = 0; d <= limit; d++) bucketsPair[d].length = 0;
  distPair[s0] = 0;
  bucketsPair[0].push(s0);

  for (let d = 0; d <= limit; d++) {
    const b = bucketsPair[d];
    for (let bi = 0; bi < b.length; bi++) {
      const cs = b[bi];
      if (d > distPair[cs]) continue;
      if (cs === sGoal) {
        const seq: MoveMegaminx[] = [];
        let cur = sGoal;
        while (cur !== s0) {
          const op = prevOpPair[cur]!;
          seq.unshift(...op.seq);
          cur = prevSPair[cur];
        }
        return simplifyMegaminxMoves(seq);
      }
      const ck = (cs / 60) | 0;
      const ek = cs - ck * 60;

      // 1) All safe ops that move ck (handles both C-only and C+E moves)
      const opsC = fixedByC ? fixedByC[ck] : getSafeSlotList(tables, safeSet!, 'PC', ck);
      for (let oi = 0; oi < opsC.length; oi++) {
        const op = opsC[oi];
        const nd = d + op.len;
        if (nd > limit) break;
        const ns = op.cNext[ck] * 60 + op.eNext[ek];
        if (nd < distPair[ns]) {
          distPair[ns] = nd;
          prevSPair[ns] = cs;
          prevOpPair[ns] = op;
          bucketsPair[nd].push(ns);
        }
      }

      // 2) Safe ops that move ek while leaving ck unchanged (zero duplicate work!)
      const ckBase = ck * 60;
      const opsE = fixedByE ? fixedByE[ek] : getSafeSlotList(tables, safeSet!, 'PE', ek);
      for (let oi = 0; oi < opsE.length; oi++) {
        const op = opsE[oi];
        const nd = d + op.len;
        if (nd > limit) break;
        if (op.cNext[ck] !== ck) continue;
        const ns = ckBase + op.eNext[ek];
        if (nd < distPair[ns]) {
          distPair[ns] = nd;
          prevSPair[ns] = cs;
          prevOpPair[ns] = op;
          bucketsPair[nd].push(ns);
        }
      }
    }
  }
  return null;
}

function solvePairFast(
  tables: MegaminxSolverTables,
  start: MegaminxPieceState,
  cId: number,
  eId: number,
  lockedE: number,
  lockedC: number,
  maxDist: number,
  safeCache: Map<string, SafeOpSet>,
  conjCache: Map<string, ConjOpPack>,
): MoveMegaminx[] | null {
  if (maxDist < 0) return null;
  let ck0 = 0;
  let ek0 = 0;
  for (let i = 0; i < 20; i++) {
    if (start.cp[i] === cId) {
      ck0 = i * 3 + start.co[i];
      break;
    }
  }
  for (let i = 0; i < 30; i++) {
    if (start.ep[i] === eId) {
      ek0 = (i << 1) | start.eo[i];
      break;
    }
  }
  const s0 = ck0 * 60 + ek0;
  const sGoal = cId * 3 * 60 + (eId << 1);
  if (s0 === sGoal) return [];

  const safeSet = getSafeOpSet(lockedE, lockedC, safeCache);
  const direct = runPairDijkstra(tables, safeSet, null, null, s0, sGoal, maxDist);
  if (direct) return direct;

  if (maxDist >= 8) {
    const safePair = getSafePairOps(tables, safeSet);
    if (safePair.length < 45) {
      const conj3 = buildConjugatedOps(tables, safePair, lockedE, lockedC, tables.shortOps3, '3', conjCache);
      return runPairDijkstra(tables, null, conj3.pair.byC, conj3.pair.byE, s0, sGoal, maxDist);
    }
  }
  return null;
}

// 30-bit zero-GC D-star beam search (each of the 5 D-star edges occupies 6 bits: slot*2 + ori)
function solveDStarBeam(tables: MegaminxSolverTables, start: MegaminxPieceState): MoveMegaminx[] {
  let p0 = 0, p1 = 0, p2 = 0, p3 = 0, p4 = 0;
  for (let i = 0; i < 30; i++) {
    const e = start.ep[i];
    if (e < 5) {
      const k = (i << 1) | start.eo[i];
      if (e === 0) p0 = k;
      else if (e === 1) p1 = k;
      else if (e === 2) p2 = k;
      else if (e === 3) p3 = k;
      else p4 = k;
    }
  }
  const goalKey = 0 | (2 << 6) | (4 << 12) | (6 << 18) | (8 << 24);
  const startKey = p0 | (p1 << 6) | (p2 << 12) | (p3 << 18) | (p4 << 24);
  if (startKey === goalKey) return [];

  const mvENext = tables.mvENext;
  const mvFace = tables.mvFace;

  interface BeamNode {
    key: number;
    parent: BeamNode | null;
    move: number;
    lastFace: number;
    score: number;
  }

  let beam: BeamNode[] = [{ key: startKey, parent: null, move: -1, lastFace: -1, score: 0 }];
  for (let step = 1; step <= 11; step++) {
    const nexts: BeamNode[] = [];
    const seen = new Set<number>();

    for (let bi = 0; bi < beam.length; bi++) {
      const node = beam[bi];
      const nk0 = node.key & 63;
      const nk1 = (node.key >>> 6) & 63;
      const nk2 = (node.key >>> 12) & 63;
      const nk3 = (node.key >>> 18) & 63;
      const nk4 = (node.key >>> 24) & 63;
      const lastF = node.lastFace;

      for (let mi = 0; mi < 48; mi++) {
        const f = mvFace[mi];
        if (f === lastF) continue;
        const en = mvENext[mi];
        const np0 = en[nk0];
        const np1 = en[nk1];
        const np2 = en[nk2];
        const np3 = en[nk3];
        const np4 = en[nk4];
        const key = np0 | (np1 << 6) | (np2 << 12) | (np3 << 18) | (np4 << 24);
        if (key === goalKey) {
          const idxs: number[] = [mi];
          let cur: BeamNode | null = node;
          while (cur && cur.move >= 0) {
            idxs.push(cur.move);
            cur = cur.parent;
          }
          idxs.reverse();
          return idxs.map((idx) => ALL_MEGAMINX_MOVES[idx]);
        }
        if (seen.has(key)) continue;
        seen.add(key);

        let done = 0;
        if (np0 === 0) done++;
        if (np1 === 2) done++;
        if (np2 === 4) done++;
        if (np3 === 6) done++;
        if (np4 === 8) done++;
        let near = 0;
        if (np0 < 20) near++;
        if (np1 < 20) near++;
        if (np2 < 20) near++;
        if (np3 < 20) near++;
        if (np4 < 20) near++;
        nexts.push({ key, parent: node, move: mi, lastFace: f, score: done * 14 + near });
      }
    }
    nexts.sort((a, b) => b.score - a.score);
    beam = nexts.length > 300 ? nexts.slice(0, 300) : nexts;
  }
  return [];
}

export function solveMegaminxPhasedFromStickers(
  stickers: MegaminxColor[],
): SolveResult<MoveMegaminx> {
  if (isSolvedMegaminx(stickers)) return { moves: [], phases: [] };
  const val = validateMegaminxState(stickers);
  if (!val.valid || !val.pieceState) {
    throw new Error(val.error ?? 'Invalid Megaminx state.');
  }

  const tables = getSolverTables();
  const ps = clonePieceState(val.pieceState);
  const safeCache = new Map<string, SafeOpSet>();
  const conjCache = new Map<string, ConjOpPack>();
  const rawPhases: { name: string; moves: MoveMegaminx[] }[] = [];

  const runStage = (name: string, fn: (push: (seq: MoveMegaminx[]) => void) => void) => {
    const stageMoves: MoveMegaminx[] = [];
    const push = (seq: MoveMegaminx[]) => {
      if (seq.length === 0) return;
      applySeqInPlace(ps, seq);
      stageMoves.push(...seq);
    };
    fn(push);
    rawPhases.push({ name, moves: stageMoves });
  };

  let lockedE = 0;
  let lockedC = 0;

  // Stage 1: D-star (edges 0..4)
  runStage('Bottom Star', (push) => {
    push(solveDStarBeam(tables, ps));
    for (let i = 0; i < 5; i++) {
      if (!(ps.ep[i] === i && ps.eo[i] === 0)) {
        push(solvePieceFast(tables, ps, 'E', i, lockedE, lockedC, safeCache, conjCache));
      }
      lockedE |= 1 << i;
    }
  });

  // Helper: best F2L/S2L pair insertion (Joint Pair Dijkstra up to 13 moves or shorter of C->E / E->C)
  const bestPairSeq = (c: number, e: number, cap: number): MoveMegaminx[] => {
    const joint = solvePairFast(tables, ps, c, e, lockedE, lockedC, Math.min(13, cap), safeCache, conjCache);
    if (joint) return joint;

    const s1a = solvePieceFast(tables, ps, 'C', c, lockedE, lockedC, safeCache, conjCache);
    const t1 = clonePieceState(ps);
    applySeqInPlace(t1, s1a);
    const s1b = solvePieceFast(tables, t1, 'E', e, lockedE, lockedC | (1 << c), safeCache, conjCache);
    let best = simplifyMegaminxMoves([...s1a, ...s1b]);

    const s2a = solvePieceFast(tables, ps, 'E', e, lockedE, lockedC, safeCache, conjCache);
    if (s2a.length < best.length) {
      const t2 = clonePieceState(ps);
      applySeqInPlace(t2, s2a);
      const s2b = solvePieceFast(tables, t2, 'C', c, lockedE | (1 << e), lockedC, safeCache, conjCache);
      const seq2 = simplifyMegaminxMoves([...s2a, ...s2b]);
      if (seq2.length < best.length) best = seq2;
    }
    return best;
  };

  // Stage 2: Lower F2L pairs (D-corner + lower belt edge)
  runStage('Lower F2L', (push) => {
    const lowerPairs: [number, number][] = [
      [0, 6],
      [1, 5],
      [2, 8],
      [4, 9],
      [3, 7],
    ];
    const doneL = new Set<number>();
    for (let step = 0; step < 5; step++) {
      let bestSeq: MoveMegaminx[] | null = null;
      let bestIdx = -1;
      for (let idx = 0; idx < 5; idx++) {
        if (doneL.has(idx)) continue;
        const cap = bestSeq ? bestSeq.length - 1 : 99;
        const seq = bestPairSeq(lowerPairs[idx][0], lowerPairs[idx][1], cap);
        if (!bestSeq || seq.length < bestSeq.length) {
          bestSeq = seq;
          bestIdx = idx;
          if (bestSeq.length <= 3) break;
        }
      }
      const [bc, be] = lowerPairs[bestIdx];
      push(bestSeq!);
      lockedC |= 1 << bc;
      lockedE |= 1 << be;
      doneL.add(bestIdx);
    }
  });

  // Stage 3: Middle belt groups (mid-lower corner + 2 adjacent mid-zigzag edges)
  runStage('Middle Belt', (push) => {
    const midGroups: [number, number, number][] = [
      [6, 13, 17],
      [9, 16, 14],
      [5, 10, 15],
      [7, 19, 11],
      [8, 18, 12],
    ];
    const doneM = new Set<number>();
    for (let step = 0; step < 5; step++) {
      const best: { seq: MoveMegaminx[] | null; idx: number } = { seq: null, idx: -1 };
      for (let idx = 0; idx < 5; idx++) {
        if (doneM.has(idx)) continue;
        const [c, e1, e2] = midGroups[idx];

        const evalPairFirst = (firstE: number, secondE: number) => {
          const cap = best.seq ? best.seq.length - 1 : 99;
          const p = bestPairSeq(c, firstE, cap);
          if (p.length <= cap) {
            const tmp = clonePieceState(ps);
            applySeqInPlace(tmp, p);
            const r = solvePieceFast(tables, tmp, 'E', secondE, lockedE | (1 << firstE), lockedC | (1 << c), safeCache, conjCache);
            const seq = simplifyMegaminxMoves([...p, ...r]);
            if (!best.seq || seq.length < best.seq.length) {
              best.seq = seq;
              best.idx = idx;
            }
          }
        };

        const evalEdgeFirst = (firstE: number, secondE: number) => {
          const cap = best.seq ? best.seq.length - 1 : 99;
          const sE = solvePieceFast(tables, ps, 'E', firstE, lockedE, lockedC, safeCache, conjCache);
          if (sE.length <= cap) {
            const tmp = clonePieceState(ps);
            applySeqInPlace(tmp, sE);
            const remCap = cap - sE.length;
            const pair = solvePairFast(tables, tmp, c, secondE, lockedE | (1 << firstE), lockedC, Math.min(13, remCap), safeCache, conjCache);
            if (pair) {
              const seq = simplifyMegaminxMoves([...sE, ...pair]);
              if (!best.seq || seq.length < best.seq.length) {
                best.seq = seq;
                best.idx = idx;
              }
            }
          }
        };

        evalPairFirst(e1, e2);
        evalPairFirst(e2, e1);
        evalEdgeFirst(e1, e2);
        evalEdgeFirst(e2, e1);

        if (best.seq && best.seq.length <= 4) break;
      }
      const [bc, be1, be2] = midGroups[best.idx];
      push(best.seq!);
      lockedC |= 1 << bc;
      lockedE |= (1 << be1) | (1 << be2);
      doneM.add(best.idx);
    }
  });

  // Stage 4: Upper S2L pairs (upper-mid corner + upper belt edge)
  runStage('Upper S2L', (push) => {
    const upperPairs: [number, number][] = [
      [11, 20],
      [12, 22],
      [13, 24],
      [10, 23],
      [14, 21],
    ];
    const doneU = new Set<number>();
    for (let step = 0; step < 5; step++) {
      let bestSeq: MoveMegaminx[] | null = null;
      let bestIdx = -1;
      for (let idx = 0; idx < 5; idx++) {
        if (doneU.has(idx)) continue;
        const cap = bestSeq ? bestSeq.length - 1 : 99;
        const seq = bestPairSeq(upperPairs[idx][0], upperPairs[idx][1], cap);
        if (!bestSeq || seq.length < bestSeq.length) {
          bestSeq = seq;
          bestIdx = idx;
          if (bestSeq.length <= 3) break;
        }
      }
      const [bc, be] = upperPairs[bestIdx];
      push(bestSeq!);
      lockedC |= 1 << bc;
      lockedE |= 1 << be;
      doneU.add(bestIdx);
    }
  });

  // Stage 5: Last Layer OLL + PLL
  runStage('Last Layer · OLL', (push) => {
    let ollKey = '';
    for (let i = 25; i < 30; i++) ollKey += ps.eo[i];
    for (let i = 15; i < 20; i++) ollKey += ps.co[i];
    const ollMoves = tables.ollTable.get(ollKey);
    if (!ollMoves) {
      throw new Error(`OLL state not found (${ollKey}).`);
    }
    push(ollMoves);
  });

  runStage('Last Layer · PLL', (push) => {
    let pllKey = '';
    for (let i = 25; i < 30; i++) pllKey += ps.ep[i] - 25;
    for (let i = 15; i < 20; i++) pllKey += ps.cp[i] - 15;
    const pllMoves = tables.pllTable.get(pllKey);
    if (!pllMoves) {
      throw new Error(`PLL state not found (${pllKey}).`);
    }
    push(pllMoves);
  });

  void applyPieceMoveInPlace;
  return buildPhasedSolution(rawPhases, simplifyMegaminxMoves);
}

export function solveMegaminxFromStickers(stickers: MegaminxColor[]): MoveMegaminx[] {
  return solveMegaminxPhasedFromStickers(stickers).moves;
}

export interface MegaminxPattern {
  id: string;
  nameVi: string;
  subtitleVi: string;
  moves: MoveMegaminx[];
}

export const FAMOUS_PATTERNS_MEGAMINX: MegaminxPattern[] = [
  {
    id: 'mega-superflip',
    nameVi: '5-Pointed Star',
    subtitleVi: 'Symmetric star pattern on the top and bottom faces.',
    moves: ['U', 'F', 'R', 'U', "F'", "R'", 'D', 'DR', 'DB', "DR'", "DB'", "D'"],
  },
  {
    id: 'mega-checker',
    nameVi: 'Chromatic Checkerboard',
    subtitleVi: 'Permutes all 12 pentagonal faces for vibrant alternating stripes.',
    moves: ['U2', 'D2', 'F2', 'DB2', 'R2', 'DBL2', 'BR2', 'DL2', 'BL2', 'DR2', 'L2', 'DBR2'],
  },
  {
    id: 'mega-ring',
    nameVi: 'Pentagonal Spiral',
    subtitleVi: 'Cycles the upper ring to create a continuous 5-color swirl.',
    moves: ['F', 'R', 'BR', 'BL', 'L', "U'", "L'", "BL'", "BR'", "R'", "F'", 'U'],
  },
  {
    id: 'mega-3cycle',
    nameVi: '3-Corner Cycle',
    subtitleVi: 'Pure 3-corner permutation on the top face via commutator.',
    moves: ["R'", 'DR', 'R', 'U', "R'", "DR'", 'R', "U'"],
  },
];
