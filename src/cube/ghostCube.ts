import Cube from 'cubejs';
import {
  applyMove,
  CENTER_INDICES,
  createBlankStickers,
  createSolvedStickers,
  describeMoveVi,
  FACE_ORDER,
  FaceId,
  generateScrambleMoves,
  invertMove,
  isSolvedState,
  MoveNotation,
  parseMoves,
  StickerColor,
  validateCubeState,
} from './cubeModel';
import { buildPhasedSolution, SolveResult } from './solutionTypes';
export { FACE_ORDER };

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface GhostFaceletGeom {
  stickerIndex: number; // 0..53 matching 3x3 facelet order
  face: FaceId;
  ix: number;
  iy: number;
  iz: number;
  normal: Vec3;
  poly3D: Vec3[]; // counter-clockwise or planar polygon on outer cube face
  poly2D: [number, number][]; // normalized [0..1, 0..1] inside that face's square in 2D net!
}

export interface GhostPieceGeom {
  ix: number;
  iy: number;
  iz: number;
  centroid: Vec3;
  isCenterFace?: FaceId;
  /** Outward-oriented triangles forming the solid convex polyhedron body */
  bodyTris: [Vec3, Vec3, Vec3][];
  facelets: GhostFaceletGeom[];
}

export interface GhostState {
  stickers: StickerColor[];
  centerOri: [number, number, number, number, number, number];
}

// --- Pure 3D Vector & Plane-Clipping Engine for Exact Asymmetric Ghost Cube ---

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
function vLen(a: Vec3): number {
  return Math.hypot(a.x, a.y, a.z);
}
function vNorm(a: Vec3): Vec3 {
  const l = vLen(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}

function rotateXYZ(v: Vec3, rxRad: number, ryRad: number, rzRad: number): Vec3 {
  // Rotate around X, then Y, then Z (intrinsic XYZ = Euler 'XYZ')
  const cx = Math.cos(rxRad), sx = Math.sin(rxRad);
  const cy = Math.cos(ryRad), sy = Math.sin(ryRad);
  const cz = Math.cos(rzRad), sz = Math.sin(rzRad);

  // Rx
  const y1 = v.y * cx - v.z * sx;
  const z1 = v.y * sx + v.z * cx;
  const x1 = v.x;
  // Ry
  const x2 = x1 * cy + z1 * sy;
  const z2 = -x1 * sy + z1 * cy;
  const y2 = y1;
  // Rz
  const x3 = x2 * cz - y2 * sz;
  const y3 = x2 * sz + y2 * cz;
  const z3 = z2;
  return { x: x3, y: y3, z: z3 };
}

const DEG = Math.PI / 180;
// Asymmetric tilted mechanism basis (verified exact 1-to-1 54 facelet mapping)
const CUT_RX = 16 * DEG;
const CUT_RY = 16 * DEG;
const CUT_RZ = 10 * DEG;

export const GHOST_SHELL_HALF = 1.48;

export const GHOST_BASIS = {
  ax: vNorm(rotateXYZ({ x: 1, y: 0, z: 0 }, CUT_RX, CUT_RY, CUT_RZ)),
  ay: vNorm(rotateXYZ({ x: 0, y: 1, z: 0 }, CUT_RX, CUT_RY, CUT_RZ)),
  az: vNorm(rotateXYZ({ x: 0, y: 0, z: 1 }, CUT_RX, CUT_RY, CUT_RZ)),
};

// Asymmetric slice boundaries to ensure every cubie has a distinct shape
const CUTS_X = [-10, -0.54, 0.44, 10];
const CUTS_Y = [-10, -0.44, 0.54, 10];
const CUTS_Z = [-10, -0.52, 0.46, 10];

interface HalfSpace {
  n: Vec3;
  d: number; // n . p <= d
}

function clipPolyAgainstHalfSpace(poly: Vec3[], n: Vec3, d: number): Vec3[] {
  const out: Vec3[] = [];
  const eps = 1e-6;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = vDot(n, a) - d;
    const db = vDot(n, b) - d;
    if (da <= eps) out.push(a);
    if ((da > eps && db < -eps) || (da < -eps && db > eps)) {
      const t = da / (da - db);
      out.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
      });
    }
  }
  return out;
}

function dedupePoly(poly: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (const p of poly) {
    if (out.length === 0 || vLen(vSub(p, out[out.length - 1])) > 1e-5) {
      out.push(p);
    }
  }
  if (out.length > 1 && vLen(vSub(out[0], out[out.length - 1])) <= 1e-5) {
    out.pop();
  }
  return out;
}

function buildPolygonFromHalfSpaces(hsList: HalfSpace[], planeIdx: number): Vec3[] {
  const target = hsList[planeIdx];
  const n = target.n;
  // Construct huge tangent quad on plane n . p = target.d
  const up = Math.abs(n.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const t1 = vNorm(vCross(up, n));
  const t2 = vNorm(vCross(n, t1));
  const origin = vScale(n, target.d);
  const R = 12;
  let poly: Vec3[] = [
    vAdd(origin, vAdd(vScale(t1, -R), vScale(t2, -R))),
    vAdd(origin, vAdd(vScale(t1, R), vScale(t2, -R))),
    vAdd(origin, vAdd(vScale(t1, R), vScale(t2, R))),
    vAdd(origin, vAdd(vScale(t1, -R), vScale(t2, R))),
  ];

  for (let i = 0; i < hsList.length; i++) {
    if (i === planeIdx) continue;
    poly = clipPolyAgainstHalfSpace(poly, hsList[i].n, hsList[i].d);
    if (poly.length < 3) return [];
  }
  return dedupePoly(poly);
}

function getCube3x3StickerIdx(ix: number, iy: number, iz: number, face: FaceId): number {
  switch (face) {
    case 'U': return 0 + iz * 3 + ix;
    case 'R': return 9 + (2 - iy) * 3 + (2 - iz);
    case 'F': return 18 + (2 - iy) * 3 + ix;
    case 'D': return 27 + (2 - iz) * 3 + ix;
    case 'L': return 36 + (2 - iy) * 3 + iz;
    case 'B': return 45 + (2 - iy) * 3 + (2 - ix);
  }
}

function projectTo2DNet(face: FaceId, p: Vec3): [number, number] {
  const S = GHOST_SHELL_HALF;
  const inv = 1 / (2 * S);
  // Returns normalized [0..1, 0..1] (x right, y down) matching 3x3 net orientation
  switch (face) {
    case 'U': return [(p.x + S) * inv, (p.z + S) * inv];
    case 'D': return [(p.x + S) * inv, (S - p.z) * inv];
    case 'F': return [(p.x + S) * inv, (S - p.y) * inv];
    case 'B': return [(S - p.x) * inv, (S - p.y) * inv];
    case 'R': return [(S - p.z) * inv, (S - p.y) * inv];
    case 'L': return [(p.z + S) * inv, (S - p.y) * inv];
  }
}

export const GHOST_GEOMETRY: {
  pieces: GhostPieceGeom[];
  faceletsByIndex: GhostFaceletGeom[];
} = (() => {
  const S = GHOST_SHELL_HALF;
  const pieces: GhostPieceGeom[] = [];
  const faceletsByIndex = new Array<GhostFaceletGeom>(54);

  const shellHalfSpaces: { face: FaceId; n: Vec3; d: number }[] = [
    { face: 'R', n: { x: 1, y: 0, z: 0 }, d: S },
    { face: 'L', n: { x: -1, y: 0, z: 0 }, d: S },
    { face: 'U', n: { x: 0, y: 1, z: 0 }, d: S },
    { face: 'D', n: { x: 0, y: -1, z: 0 }, d: S },
    { face: 'F', n: { x: 0, y: 0, z: 1 }, d: S },
    { face: 'B', n: { x: 0, y: 0, z: -1 }, d: S },
  ];

  for (let ix = 0; ix < 3; ix++) {
    for (let iy = 0; iy < 3; iy++) {
      for (let iz = 0; iz < 3; iz++) {
        if (ix === 1 && iy === 1 && iz === 1) continue;

        const hsList: HalfSpace[] = [
          ...shellHalfSpaces.map((s) => ({ n: s.n, d: s.d })),
          { n: GHOST_BASIS.ax, d: CUTS_X[ix + 1] },
          { n: vScale(GHOST_BASIS.ax, -1), d: -CUTS_X[ix] },
          { n: GHOST_BASIS.ay, d: CUTS_Y[iy + 1] },
          { n: vScale(GHOST_BASIS.ay, -1), d: -CUTS_Y[iy] },
          { n: GHOST_BASIS.az, d: CUTS_Z[iz + 1] },
          { n: vScale(GHOST_BASIS.az, -1), d: -CUTS_Z[iz] },
        ];

        const polys: { idx: number; pts: Vec3[]; normal: Vec3 }[] = [];
        for (let i = 0; i < hsList.length; i++) {
          const pts = buildPolygonFromHalfSpaces(hsList, i);
          if (pts.length >= 3) {
            polys.push({ idx: i, pts, normal: hsList[i].n });
          }
        }

        // Compute polyhedron centroid
        const centroid: Vec3 = { x: 0, y: 0, z: 0 };
        let vCount = 0;
        for (const p of polys) {
          for (const v of p.pts) {
            centroid.x += v.x;
            centroid.y += v.y;
            centroid.z += v.z;
            vCount++;
          }
        }
        if (vCount > 0) {
          centroid.x /= vCount;
          centroid.y /= vCount;
          centroid.z /= vCount;
        }

        // Triangulate body outward
        const bodyTris: [Vec3, Vec3, Vec3][] = [];
        for (const poly of polys) {
          const v0 = poly.pts[0];
          for (let i = 1; i < poly.pts.length - 1; i++) {
            const va = poly.pts[i];
            const vb = poly.pts[i + 1];
            const triN = vCross(vSub(va, v0), vSub(vb, v0));
            if (vDot(triN, poly.normal) >= 0) {
              bodyTris.push([v0, va, vb]);
            } else {
              bodyTris.push([v0, vb, va]);
            }
          }
        }

        // Extract outer shell facelets mapped 1-to-1 to 3x3 indices
        const facelets: GhostFaceletGeom[] = [];
        for (const poly of polys) {
          if (poly.idx < 6) {
            const face = shellHalfSpaces[poly.idx].face;
            const stickerIndex = getCube3x3StickerIdx(ix, iy, iz, face);
            // Ensure consistent winding outward
            const v0 = poly.pts[0];
            const triN = vCross(vSub(poly.pts[1], v0), vSub(poly.pts[2], v0));
            const orderedPts = vDot(triN, poly.normal) >= 0 ? poly.pts : [...poly.pts].reverse();
            const poly2D = orderedPts.map((pt) => projectTo2DNet(face, pt));
            const fl: GhostFaceletGeom = {
              stickerIndex,
              face,
              ix,
              iy,
              iz,
              normal: poly.normal,
              poly3D: orderedPts,
              poly2D,
            };
            facelets.push(fl);
            faceletsByIndex[stickerIndex] = fl;
          }
        }

        let isCenterFace: FaceId | undefined;
        const centerMatches = [
          iy === 2 && ix === 1 && iz === 1 ? 'U' : null,
          ix === 2 && iy === 1 && iz === 1 ? 'R' : null,
          iz === 2 && ix === 1 && iy === 1 ? 'F' : null,
          iy === 0 && ix === 1 && iz === 1 ? 'D' : null,
          ix === 0 && iy === 1 && iz === 1 ? 'L' : null,
          iz === 0 && ix === 1 && iy === 1 ? 'B' : null,
        ].filter(Boolean) as FaceId[];
        if (centerMatches.length === 1) isCenterFace = centerMatches[0];

        pieces.push({
          ix,
          iy,
          iz,
          centroid,
          isCenterFace,
          bodyTris,
          facelets,
        });
      }
    }
  }

  return { pieces, faceletsByIndex };
})();

// --- Ghost Cube State & Supercube 3x3 Solver ---

export function createSolvedGhost(): GhostState {
  return {
    stickers: createSolvedStickers(),
    centerOri: [0, 0, 0, 0, 0, 0],
  };
}

export function createBlankGhost(): GhostState {
  return {
    stickers: createBlankStickers(),
    centerOri: [0, 0, 0, 0, 0, 0],
  };
}

export function applyMoveGhost(state: GhostState, move: MoveNotation): GhostState {
  const face = move[0] as FaceId;
  const suf = move.slice(1);
  const turns = suf === '2' ? 2 : suf === "'" ? 3 : 1;
  const fi = FACE_ORDER.indexOf(face);
  const nextOri = [...state.centerOri] as [number, number, number, number, number, number];
  nextOri[fi] = (nextOri[fi] + turns) % 4;
  return {
    stickers: applyMove(state.stickers, move),
    centerOri: nextOri,
  };
}

export function isSolvedGhost(state: GhostState): boolean {
  return (
    isSolvedState(state.stickers) &&
    state.centerOri.every((o) => o === 0)
  );
}

export function generateScrambleGhost(length = 20): MoveNotation[] {
  return generateScrambleMoves(length);
}

export function validateGhostState(stickers: StickerColor[]) {
  return validateCubeState(stickers);
}

export { CENTER_INDICES, describeMoveVi as describeGhostMoveVi, invertMove as invertGhostMove };

// --- Optimal 2,048-State Pure-Outer Supercube Center Orientation Solver ---
// Every macro preserves ALL 54 outer stickers (all 8 corners & 12 edges untouched!)
// and rotates ONLY specific center(s) mod 4.

interface GhostCenterOp {
  seq: MoveNotation[];
  ori: [number, number, number, number, number, number];
}

interface GhostCenterTable {
  ops: GhostCenterOp[];
  dist: Int16Array;
  prevState: Int16Array;
  prevOp: Int16Array;
}

let cachedGhostCenterTable: GhostCenterTable | null = null;

function invertSeq(seq: MoveNotation[]): MoveNotation[] {
  return [...seq].reverse().map(invertMove);
}

function encodeGhostCenterOri(o: readonly number[]): number {
  return (((((o[0] * 4 + o[1]) * 4 + o[2]) * 4 + o[3]) * 4 + o[4]) * 4 + o[5]);
}

function getGhostCenterTable(): GhostCenterTable {
  if (cachedGhostCenterTable) return cachedGhostCenterTable;

  type FaceMap = Record<FaceId, FaceId>;
  const rotX: FaceMap = { U: 'B', B: 'D', D: 'F', F: 'U', R: 'R', L: 'L' };
  const rotY: FaceMap = { U: 'U', D: 'D', F: 'L', L: 'B', B: 'R', R: 'F' };
  const composeMap = (a: FaceMap, b: FaceMap): FaceMap => {
    const res = {} as FaceMap;
    for (const f of FACE_ORDER) res[f] = a[b[f]];
    return res;
  };
  const rotXInv = composeMap(rotX, composeMap(rotX, rotX));
  const rotZ = composeMap(rotXInv, composeMap(rotY, rotX));

  const rotations: FaceMap[] = [];
  const seenRot = new Set<string>();
  let rx = { U: 'U', R: 'R', F: 'F', D: 'D', L: 'L', B: 'B' } as FaceMap;
  for (let ix = 0; ix < 4; ix++) {
    let ry = rx;
    for (let iy = 0; iy < 4; iy++) {
      let rz = ry;
      for (let iz = 0; iz < 4; iz++) {
        const key = FACE_ORDER.map((f) => rz[f]).join('');
        if (!seenRot.has(key)) {
          seenRot.add(key);
          rotations.push(rz);
        }
        rz = composeMap(rz, rotZ);
      }
      ry = composeMap(ry, rotY);
    }
    rx = composeMap(rx, rotX);
  }

  const baseTemplates: MoveNotation[][] = [
    parseMoves("R L U2 R' L' U R L U2 R' L' U"),          // 12 moves: U +2
    parseMoves("R' L U R L' F B' D' U R' D U' F' B"),      // 14 moves: U +1, R -1
    parseMoves("U L R' F2 B2 R' L D' R L' F2 B2 L' R"),    // 14 moves: U +1, D -1
  ];

  const ops: GhostCenterOp[] = [];
  const seenOri = new Set<string>();
  for (const tmpl of baseTemplates) {
    for (const rot of rotations) {
      for (const inverted of [false, true]) {
        const rotated = tmpl.map((m) => `${rot[m[0] as FaceId]}${m.slice(1)}` as MoveNotation);
        const seq = inverted ? invertSeq(rotated) : rotated;
        let st = createSolvedGhost();
        for (const m of seq) st = applyMoveGhost(st, m);
        if (!isSolvedState(st.stickers)) continue;
        const oriKey = st.centerOri.join(',');
        if (oriKey === '0,0,0,0,0,0' || seenOri.has(oriKey)) continue;
        seenOri.add(oriKey);
        ops.push({ seq, ori: st.centerOri });
      }
    }
  }
  ops.sort((a, b) => a.seq.length - b.seq.length);

  // Backward Dijkstra from solved centers (id = 0) across all 2,048 even-parity states
  const dist = new Int16Array(4096).fill(999);
  const prevState = new Int16Array(4096).fill(-1);
  const prevOp = new Int16Array(4096).fill(-1);
  const buckets: number[][] = Array.from({ length: 84 }, () => []);
  dist[0] = 0;
  buckets[0].push(0);

  for (let d = 0; d < buckets.length; d++) {
    const bucket = buckets[d];
    for (let bi = 0; bi < bucket.length; bi++) {
      const id = bucket[bi];
      if (dist[id] !== d) continue;
      const o0 = (id >> 10) & 3;
      const o1 = (id >> 8) & 3;
      const o2 = (id >> 6) & 3;
      const o3 = (id >> 4) & 3;
      const o4 = (id >> 2) & 3;
      const o5 = id & 3;

      for (let oi = 0; oi < ops.length; oi++) {
        const op = ops[oi];
        const nd = d + op.seq.length;
        if (nd >= buckets.length) continue;
        // Applying `op.seq` to `nid` adds `op.ori` mod 4 to reach `id`, so nid = (o - op.ori) mod 4
        const n0 = (o0 - op.ori[0] + 4) & 3;
        const n1 = (o1 - op.ori[1] + 4) & 3;
        const n2 = (o2 - op.ori[2] + 4) & 3;
        const n3 = (o3 - op.ori[3] + 4) & 3;
        const n4 = (o4 - op.ori[4] + 4) & 3;
        const n5 = (o5 - op.ori[5] + 4) & 3;
        const nid = (((((n0 * 4 + n1) * 4 + n2) * 4 + n3) * 4 + n4) * 4 + n5);
        if (nd < dist[nid]) {
          dist[nid] = nd;
          prevState[nid] = id;
          prevOp[nid] = oi;
          buckets[nd].push(nid);
        }
      }
    }
  }

  cachedGhostCenterTable = { ops, dist, prevState, prevOp };
  return cachedGhostCenterTable;
}

function simplifyCubeMoves(moves: MoveNotation[]): MoveNotation[] {
  const stack: MoveNotation[] = [];
  for (const m of moves) {
    if (stack.length === 0) {
      stack.push(m);
      continue;
    }
    const prev = stack[stack.length - 1];
    if (prev[0] === m[0]) {
      stack.pop();
      const pT = prev.endsWith('2') ? 2 : prev.endsWith("'") ? 3 : 1;
      const mT = m.endsWith('2') ? 2 : m.endsWith("'") ? 3 : 1;
      const tot = (pT + mT) % 4;
      const f = m[0] as FaceId;
      if (tot === 1) stack.push(f);
      else if (tot === 2) stack.push(`${f}2` as MoveNotation);
      else if (tot === 3) stack.push(`${f}'` as MoveNotation);
    } else {
      stack.push(m);
    }
  }
  return stack;
}

export function solveGhostCubePhasedFromStickers(
  stickers: StickerColor[],
  initialCenterOri: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0],
): SolveResult<MoveNotation> {
  const val = validateCubeState(stickers);
  if (!val.valid || !val.faceletString) {
    throw new Error(val.error ?? 'Invalid Ghost Cube state.');
  }

  let curState: GhostState = {
    stickers: [...stickers],
    centerOri: [...initialCenterOri] as [number, number, number, number, number, number],
  };

  if (isSolvedGhost(curState)) return { moves: [], phases: [] };

  // Phase 1: Solve 3x3 positions & shape via cubejs
  const cube = Cube.fromString(val.faceletString);
  const sol3 = cube.isSolved() ? [] : parseMoves(cube.solve());
  for (const m of sol3) {
    curState = applyMoveGhost(curState, m);
  }

  // Phase 2: Optimal Ghost Cube center orientation solve via 2,048-state Dijkstra
  const table = getGhostCenterTable();
  let startId = encodeGhostCenterOri(curState.centerOri);

  // If user manually painted inconsistent center parity (sum % 2 === 1), align R/F/D/L/B to 0 best-effort
  if (table.dist[startId] >= 999) {
    const adjusted = [...curState.centerOri];
    adjusted[0] = (adjusted[0] + 3) & 3;
    startId = encodeGhostCenterOri(adjusted);
  }

  const centerMoves: MoveNotation[] = [];
  let curId = startId;
  while (curId !== 0 && table.prevOp[curId] !== -1) {
    const oi = table.prevOp[curId];
    centerMoves.push(...table.ops[oi].seq);
    curId = table.prevState[curId];
  }

  return buildPhasedSolution(
    [
      { name: 'Shape & Corners/Edges', moves: sol3 },
      { name: 'Center Alignment', moves: centerMoves },
    ],
    simplifyCubeMoves,
  );
}

export function solveGhostCubeFromStickers(
  stickers: StickerColor[],
  initialCenterOri: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0],
): MoveNotation[] {
  return solveGhostCubePhasedFromStickers(stickers, initialCenterOri).moves;
}

export interface GhostPattern {
  id: string;
  nameVi: string;
  subtitleVi: string;
  moves: MoveNotation[];
}

export const FAMOUS_PATTERNS_GHOST: GhostPattern[] = [
  {
    id: 'ghost-checker',
    nameVi: 'Ghost Checkerboard',
    subtitleVi: 'Swaps opposite edges & corners into a symmetric polyhedron',
    moves: parseMoves('U2 D2 R2 L2 F2 B2'),
  },
  {
    id: 'ghost-spikes',
    nameVi: 'Asymmetric Spikes',
    subtitleVi: 'Turns all 6 faces for maximum shape-shifting effect',
    moves: parseMoves("R U' F L' D B'"),
  },
  {
    id: 'ghost-cube-in-cube',
    nameVi: 'Ghost Cube-in-Cube',
    subtitleVi: 'Layered corner-and-edge shape transformation',
    moves: parseMoves("F L F U' R U F2 L2 U' L' B D' B' L2 U"),
  },
  {
    id: 'ghost-center-twist',
    nameVi: '180° Center Twist',
    subtitleVi: 'Rotates the top center 180° while the remaining 20 pieces align',
    moves: parseMoves("R L U2 R' L' U R L U2 R' L' U"),
  },
];
