import Cube from 'cubejs';
import { COLOR_PALETTE, FaceId, FACE_ORDER, StickerColor } from './cubeModel';
import { buildPhasedSolution, SolveResult } from './solutionTypes';

export type NxNSize = 4 | 6 | 7;
export type MoveNxN = string;

const OUTER_FACES: FaceId[] = ['U', 'R', 'F', 'D', 'L', 'B'];
const ALL_OUTER_TURNS: string[] = [
  'U', "U'", 'U2', 'R', "R'", 'R2', 'F', "F'", 'F2',
  'D', "D'", 'D2', 'L', "L'", 'L2', 'B', "B'", 'B2',
];

const CORNER_COLORS: [FaceId, FaceId, FaceId][] = [
  ['U', 'R', 'F'],
  ['U', 'F', 'L'],
  ['U', 'L', 'B'],
  ['U', 'B', 'R'],
  ['D', 'F', 'R'],
  ['D', 'L', 'F'],
  ['D', 'B', 'L'],
  ['D', 'R', 'B'],
];

const EDGE_COLORS: [FaceId, FaceId][] = [
  ['U', 'R'],
  ['U', 'F'],
  ['U', 'L'],
  ['U', 'B'],
  ['D', 'R'],
  ['D', 'F'],
  ['D', 'L'],
  ['D', 'B'],
  ['F', 'R'],
  ['F', 'L'],
  ['B', 'L'],
  ['B', 'R'],
];

// --- Geometry & Permutations parameterized by N ---

interface StickerCoord {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

const FACE_TO_CODE: Record<FaceId, number> = { U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 };

interface CachedSetupNxN {
  moves: string[];
  undo: string[];
  len: number;
  tier: 0 | 1 | 2;
  facesMask: number;
  setupPerm: Int16Array; // afterSetup[i] = cur[setupPerm[i]]; final[setupPerm[k]] = cur[setupPerm[comm.perm[k]]]
}

interface NxNEngine {
  n: NxNSize;
  total: number;
  perFace: number;
  layerPerms: Record<string, number[]>;
  movePermI16: Map<string, Int16Array>;
  cornerFacelets: [number, number, number][];
  midgeFacelets: [number, number][] | null;
  wingOrbits: [number, number][][]; // wingOrbits[orbitIdx][0..23] = [f0, f1]
  wingStickerToIdx: Int8Array[];
  wingStickerSide: Int8Array[];
  centerOffsets: number[]; // movable center offsets within face
  centerOrbitOfOffset: Map<number, number>;
  centerOrbitOffsets: number[][]; // grouped by orbit
  shortCenterMacros: ShortCenterMacroNxN[];
  centerComms: CenterCommEntry[];
  wingCommsByOrbit: WingCommEntry[][];
  setupTiers: CachedSetupNxN[][];
}

interface ShortCenterMacroNxN {
  moves: string[];
  perm: Int16Array;
  touchedFacesMask: number;
  changedIdx: Int16Array;
  changedSrc: Int16Array;
}

interface CenterCommEntry {
  moves: string[];
  perm: Int16Array;
  touchedFacesMask: number;
  changedIdx: Int16Array;
  changedSrc: Int16Array;
}

interface WingCommEntry {
  moves: string[];
  wingF0: Int16Array;
  wingF1: Int16Array;
  wingSrc0: Int16Array;
  wingSrc1: Int16Array;
}

function stickerIndexToCoord(n: number, idx: number): StickerCoord {
  const perFace = n * n;
  const faceIdx = Math.floor(idx / perFace);
  const local = idx % perFace;
  const row = Math.floor(local / n);
  const col = local % n;
  const half = (n - 1) / 2;
  const face = FACE_ORDER[faceIdx];
  switch (face) {
    case 'U': return { x: col - half, y: half, z: row - half, nx: 0, ny: 1, nz: 0 };
    case 'D': return { x: col - half, y: -half, z: half - row, nx: 0, ny: -1, nz: 0 };
    case 'F': return { x: col - half, y: half - row, z: half, nx: 0, ny: 0, nz: 1 };
    case 'B': return { x: half - col, y: half - row, z: -half, nx: 0, ny: 0, nz: -1 };
    case 'R': return { x: half, y: half - row, z: half - col, nx: 1, ny: 0, nz: 0 };
    case 'L': return { x: -half, y: half - row, z: col - half, nx: -1, ny: 0, nz: 0 };
  }
}

function coordToStickerIndex(n: number, c: StickerCoord): number {
  const half = (n - 1) / 2;
  let faceIdx = 0;
  let row = 0;
  let col = 0;
  if (c.ny === 1) {
    faceIdx = 0;
    row = Math.round(c.z + half);
    col = Math.round(c.x + half);
  } else if (c.nx === 1) {
    faceIdx = 1;
    row = Math.round(half - c.y);
    col = Math.round(half - c.z);
  } else if (c.nz === 1) {
    faceIdx = 2;
    row = Math.round(half - c.y);
    col = Math.round(c.x + half);
  } else if (c.ny === -1) {
    faceIdx = 3;
    row = Math.round(half - c.z);
    col = Math.round(c.x + half);
  } else if (c.nx === -1) {
    faceIdx = 4;
    row = Math.round(half - c.y);
    col = Math.round(c.z + half);
  } else {
    faceIdx = 5;
    row = Math.round(half - c.y);
    col = Math.round(half - c.x);
  }
  return faceIdx * n * n + row * n + col;
}

function buildLayerPermCW(
  n: number,
  allCoords: StickerCoord[],
  axis: 'x' | 'y' | 'z',
  coordVal: number,
  sign: 1 | -1,
): number[] {
  const total = 6 * n * n;
  const perm = Array.from({ length: total }, (_, i) => i);
  for (let i = 0; i < total; i++) {
    const c = allCoords[i];
    if (Math.abs(c[axis] - coordVal) > 0.01) continue;

    let rx = c.x, ry = c.y, rz = c.z;
    let rnx = c.nx, rny = c.ny, rnz = c.nz;

    if (axis === 'y') {
      if (sign === 1) {
        [rx, rz] = [-c.z, c.x];
        [rnx, rnz] = [-c.nz, c.nx];
      } else {
        [rx, rz] = [c.z, -c.x];
        [rnx, rnz] = [c.nz, -c.nx];
      }
    } else if (axis === 'x') {
      if (sign === 1) {
        [ry, rz] = [c.z, -c.y];
        [rny, rnz] = [c.nz, -c.ny];
      } else {
        [ry, rz] = [-c.z, c.y];
        [rny, rnz] = [-c.nz, c.ny];
      }
    } else {
      if (sign === 1) {
        [rx, ry] = [c.y, -c.x];
        [rnx, rny] = [c.ny, -c.nx];
      } else {
        [rx, ry] = [-c.y, c.x];
        [rnx, rny] = [-c.ny, c.nx];
      }
    }

    const dest = coordToStickerIndex(n, { x: rx, y: ry, z: rz, nx: rnx, ny: rny, nz: rnz });
    perm[dest] = i;
  }
  return perm;
}

function composePerm(a: number[], b: number[]): number[] {
  const out = new Array<number>(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[b[i]];
  return out;
}

function applyPermStr(s: StickerColor[], perm: number[]): StickerColor[] {
  const out = new Array<StickerColor>(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s[perm[i]];
  return out;
}

function getMovePerm(engine: NxNEngine, move: string): number[] {
  const total = engine.total;
  const suf = move.endsWith("'") ? "'" : move.endsWith('2') ? '2' : '';
  const base = suf ? move.slice(0, -1) : move;
  const turns = suf === '2' ? 2 : suf === "'" ? 3 : 1;

  const layers: number[][] = [];
  if (base === 'M' || base === 'E' || base === 'S') {
    const p = engine.layerPerms[base];
    if (p) layers.push(p);
  } else if (base.endsWith('w')) {
    const depth = base.startsWith('3') ? 3 : 2;
    const f = base.startsWith('3') ? base[1] : base[0];
    for (let d = 0; d < depth; d++) {
      const p = engine.layerPerms[`${f}${d}`];
      if (p) layers.push(p);
    }
  } else if (base.startsWith('2') || base.startsWith('3')) {
    const d = Number(base[0]) - 1;
    const f = base[1];
    const p = engine.layerPerms[`${f}${d}`];
    if (p) layers.push(p);
  } else {
    const p = engine.layerPerms[`${base}0`];
    if (p) layers.push(p);
  }

  let cur = Array.from({ length: total }, (_, i) => i);
  for (let t = 0; t < turns; t++) {
    for (const lp of layers) {
      cur = composePerm(cur, lp);
    }
  }
  return cur;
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

export function invertNxNMove(m: string): string {
  if (m.endsWith('2')) return m;
  if (m.endsWith("'")) return m.slice(0, -1);
  return `${m}'`;
}

function buildEngine(n: NxNSize): NxNEngine {
  const perFace = n * n;
  const total = 6 * perFace;
  const half = (n - 1) / 2;
  const allCoords = Array.from({ length: total }, (_, i) => stickerIndexToCoord(n, i));

  const layerPerms: Record<string, number[]> = {};
  const maxLayerDepth = Math.floor(n / 2); // 4->2, 6->3, 7->3
  for (let d = 0; d < maxLayerDepth; d++) {
    const v = half - d;
    layerPerms[`U${d}`] = buildLayerPermCW(n, allCoords, 'y', v, 1);
    layerPerms[`D${d}`] = buildLayerPermCW(n, allCoords, 'y', -v, -1);
    layerPerms[`R${d}`] = buildLayerPermCW(n, allCoords, 'x', v, 1);
    layerPerms[`L${d}`] = buildLayerPermCW(n, allCoords, 'x', -v, -1);
    layerPerms[`F${d}`] = buildLayerPermCW(n, allCoords, 'z', v, 1);
    layerPerms[`B${d}`] = buildLayerPermCW(n, allCoords, 'z', -v, -1);
  }
  if (n % 2 === 1) {
    layerPerms.M = buildLayerPermCW(n, allCoords, 'x', 0, -1);
    layerPerms.E = buildLayerPermCW(n, allCoords, 'y', 0, -1);
    layerPerms.S = buildLayerPermCW(n, allCoords, 'z', 0, 1);
  }

  const idxOf = (f: FaceId, row: number, col: number) =>
    FACE_ORDER.indexOf(f) * perFace + row * n + col;
  const last = n - 1;
  const mid = Math.floor(n / 2);

  // 8 Corners (exact URF..DRB order)
  const cornerFacelets: [number, number, number][] = [
    [idxOf('U', last, last), idxOf('R', 0, 0), idxOf('F', 0, last)],       // URF
    [idxOf('U', last, 0), idxOf('F', 0, 0), idxOf('L', 0, last)],          // UFL
    [idxOf('U', 0, 0), idxOf('L', 0, 0), idxOf('B', 0, last)],             // ULB
    [idxOf('U', 0, last), idxOf('B', 0, 0), idxOf('R', 0, last)],          // UBR
    [idxOf('D', 0, last), idxOf('F', last, last), idxOf('R', last, 0)],    // DFR
    [idxOf('D', 0, 0), idxOf('L', last, last), idxOf('F', last, 0)],       // DLF
    [idxOf('D', last, 0), idxOf('B', last, last), idxOf('L', last, 0)],    // DBL
    [idxOf('D', last, last), idxOf('R', last, last), idxOf('B', last, 0)], // DRB
  ];

  // Midges if odd
  const midgeFacelets: [number, number][] | null =
    n % 2 === 1
      ? [
          [idxOf('U', mid, last), idxOf('R', 0, mid)],    // UR
          [idxOf('U', last, mid), idxOf('F', 0, mid)],    // UF
          [idxOf('U', mid, 0), idxOf('L', 0, mid)],       // UL
          [idxOf('U', 0, mid), idxOf('B', 0, mid)],       // UB
          [idxOf('D', mid, last), idxOf('R', last, mid)], // DR
          [idxOf('D', 0, mid), idxOf('F', last, mid)],    // DF
          [idxOf('D', mid, 0), idxOf('L', last, mid)],    // DL
          [idxOf('D', last, mid), idxOf('B', last, mid)], // DB
          [idxOf('F', mid, last), idxOf('R', mid, 0)],    // FR
          [idxOf('F', mid, 0), idxOf('L', mid, last)],    // FL
          [idxOf('B', mid, last), idxOf('L', mid, 0)],    // BL
          [idxOf('B', mid, 0), idxOf('R', mid, last)],    // BR
        ]
      : null;

  // Build all 24 directed wing pairs per orbit via exact BFS propagation from seed UR_0!
  // This guarantees 100% invariance under ALL NxN face & inner-slice moves.
  const seedGenerators = [
    layerPerms.U0, layerPerms.R0, layerPerms.F0,
    layerPerms.D0, layerPerms.L0, layerPerms.B0,
  ];
  // Build raw edge sets to map each sticker pair to its canonical edge index 0..11
  const edgeFacePairs: [FaceId, FaceId][] = [
    ['U', 'R'], ['U', 'F'], ['U', 'L'], ['U', 'B'],
    ['D', 'R'], ['D', 'F'], ['D', 'L'], ['D', 'B'],
    ['F', 'R'], ['F', 'L'], ['B', 'L'], ['B', 'R'],
  ];
  const faceOfSticker = (idx: number): FaceId => FACE_ORDER[Math.floor(idx / perFace)];
  const findEdgeIdx = (a: number, b: number): number => {
    const fa = faceOfSticker(a);
    const fb = faceOfSticker(b);
    return edgeFacePairs.findIndex(
      ([e0, e1]) => (e0 === fa && e1 === fb) || (e0 === fb && e1 === fa),
    );
  };

  // Helper: inverse of a permutation `inv[src] = dest` (since `perm[dest] = src`)
  const invertPerm = (p: number[]) => {
    const inv = new Array<number>(p.length);
    for (let d = 0; d < p.length; d++) inv[p[d]] = d;
    return inv;
  };
  const fwdGens = seedGenerators.map(invertPerm);

  const depths = n === 4 ? [1] : [2, 1]; // slice distance from corner (2 = slice 3, 1 = slice 2)
  const wingOrbits: [number, number][][] = depths.map((k) => {
    const rk = n - 1 - k;
    const seed: [number, number] = [idxOf('U', k, last), idxOf('R', 0, rk)];
    const visited = new Map<string, [number, number]>();
    const queue: [number, number][] = [seed];
    visited.set(`${seed[0]}_${seed[1]}`, seed);

    // Include the depth slice moves (`2U` or `3U` etc. where depth = k)
    const sliceIdx = k; // k=1 -> d=1 (`2F`), k=2 -> d=2 (`3F`)
    const allGens = [
      ...fwdGens,
      invertPerm(layerPerms[`U${sliceIdx}`]),
      invertPerm(layerPerms[`R${sliceIdx}`]),
      invertPerm(layerPerms[`F${sliceIdx}`]),
    ];

    while (queue.length > 0) {
      const [a, b] = queue.shift()!;
      for (const gen of allGens) {
        const na = gen[a];
        const nb = gen[b];
        const key = `${na}_${nb}`;
        if (!visited.has(key)) {
          const pair: [number, number] = [na, nb];
          visited.set(key, pair);
          queue.push(pair);
        }
      }
    }

    // Group the 24 directed pairs by edge 0..11, 2 wings per edge
    const byEdge: [number, number][][] = Array.from({ length: 12 }, () => []);
    for (const pair of visited.values()) {
      const ei = findEdgeIdx(pair[0], pair[1]);
      if (ei !== -1) byEdge[ei].push(pair);
    }
    const ordered: [number, number][] = [];
    for (let e = 0; e < 12; e++) {
      // Ensure consistent deterministic ordering within edge e: wing with faceOfSticker(f0) === edgeFacePairs[e][0] first
      const pairs = byEdge[e];
      if (pairs.length === 2 && faceOfSticker(pairs[0][0]) !== edgeFacePairs[e][0]) {
        ordered.push(pairs[1], pairs[0]);
      } else {
        ordered.push(...pairs);
      }
    }
    return ordered;
  });

  // Compute movable center offsets and group them by exact orbit equivalence under face rotation
  const fixedCenterLocal = n % 2 === 1 ? mid * n + mid : -1;
  const centerOffsets: number[] = [];
  for (let r = 1; r < n - 1; r++) {
    for (let c = 1; c < n - 1; c++) {
      const off = r * n + c;
      if (off !== fixedCenterLocal) centerOffsets.push(off);
    }
  }

  // Group centerOffsets into equivalence orbits of size 4 under 90-deg face CW + chiral position
  // Wait: under cube moves (not rotating in mirror), two centers are in the same orbit iff they belong to same orbit under 90-deg face rotation!
  // On 4x4: 1 orbit of 4. On 6x6: 4 orbits of 4. On 7x7: 6 orbits of 4.
  const centerOrbitOffsets: number[][] = [];
  const centerOrbitOfOffset = new Map<number, number>();
  const visitedOff = new Set<number>();
  for (const off of centerOffsets) {
    if (visitedOff.has(off)) continue;
    const orbit: number[] = [];
    let r = Math.floor(off / n);
    let c = off % n;
    for (let k = 0; k < 4; k++) {
      const curOff = r * n + c;
      orbit.push(curOff);
      visitedOff.add(curOff);
      const nr = c;
      const nc = n - 1 - r;
      r = nr;
      c = nc;
    }
    const oid = centerOrbitOffsets.length;
    centerOrbitOffsets.push(orbit);
    for (const o of orbit) centerOrbitOfOffset.set(o, oid);
  }

  const isCenterOffset = new Uint8Array(perFace);
  for (const off of centerOffsets) isCenterOffset[off] = 1;

  // Build Center Commutators: [s1, f, s2, f', s1', f, s2', f']
  const sliceBases: string[] = [];
  for (let sliceIdx = 2; sliceIdx <= maxLayerDepth; sliceIdx++) {
    for (const f of OUTER_FACES) {
      sliceBases.push(`${sliceIdx}${f}`);
    }
  }
  if (n % 2 === 1) {
    sliceBases.push('M', 'E', 'S');
  }

  const sliceMoves: string[] = [];
  for (const b of sliceBases) {
    sliceMoves.push(b, `${b}'`, `${b}2`);
  }

  const movePermI16 = new Map<string, Int16Array>();
  const getCachedPermI16 = (m: string): Int16Array => {
    let p = movePermI16.get(m);
    if (!p) {
      p = Int16Array.from(
        getMovePerm(
          {
            n,
            total,
            perFace,
            layerPerms,
          } as NxNEngine,
          m,
        ),
      );
      movePermI16.set(m, p);
    }
    return p;
  };

  const applyPermI16InPlace = (src: Int16Array, perm: Int16Array, dst: Int16Array) => {
    for (let i = 0; i < total; i++) dst[i] = src[perm[i]];
  };

  const axisOf = (token: string) => {
    const ch = token.startsWith('2') || token.startsWith('3') ? token[1] : token[0];
    if (ch === 'U' || ch === 'D' || ch === 'E') return 'y';
    if (ch === 'R' || ch === 'L' || ch === 'M') return 'x';
    return 'z';
  };
  const sliceDepthKey = (token: string) => {
    const suf = token.endsWith("'") || token.endsWith('2') ? token.slice(0, -1) : token;
    if (suf === 'M' || suf === 'E' || suf === 'S') return suf;
    return `${suf[0]}${axisOf(suf)}`;
  };

  const bufA = new Int16Array(total);
  const bufB = new Int16Array(total);

  const centerComms: CenterCommEntry[] = [];
  const seenCenterSig = new Set<string>();

  for (const s1 of sliceMoves) {
    const ax1 = axisOf(s1);
    const s1Inv = invertNxNMove(s1);
    const pS1 = getCachedPermI16(s1);
    const pS1Inv = getCachedPermI16(s1Inv);
    const dk1 = sliceDepthKey(s1);

    for (const f of ALL_OUTER_TURNS) {
      const axF = axisOf(f);
      if (ax1 === axF) continue;
      const fInv = invertNxNMove(f);
      const pF = getCachedPermI16(f);
      const pFInv = getCachedPermI16(fInv);

      for (const s2 of sliceMoves) {
        if (axisOf(s2) === axF) continue;
        if (dk1 === sliceDepthKey(s2) && (s1 === s2 || s1 === invertNxNMove(s2))) continue;

        const s2Inv = invertNxNMove(s2);
        const pS2 = getCachedPermI16(s2);
        const pS2Inv = getCachedPermI16(s2Inv);

        for (let i = 0; i < total; i++) bufA[i] = i;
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
        let nonCenter = false;
        let touchedFacesMask = 0;
        for (let i = 0; i < total; i++) {
          const src = bufA[i];
          if (src !== i) {
            if (isCenterOffset[i % perFace]) {
              changedIdxArr.push(i);
              changedSrcArr.push(src);
              touchedFacesMask |= 1 << ((i / perFace) | 0);
            } else {
              nonCenter = true;
              break;
            }
          }
        }

        if (!nonCenter && changedIdxArr.length === 3) {
          const sig = `${changedIdxArr[0]}:${changedSrcArr[0]},${changedIdxArr[1]}:${changedSrcArr[1]},${changedIdxArr[2]}:${changedSrcArr[2]}`;
          if (!seenCenterSig.has(sig)) {
            seenCenterSig.add(sig);
            centerComms.push({
              moves: [s1, f, s2, fInv, s1Inv, f, s2Inv, fInv],
              perm: Int16Array.from(bufA),
              touchedFacesMask,
              changedIdx: Int16Array.from(changedIdxArr),
              changedSrc: Int16Array.from(changedSrcArr),
            });
          }
        }
      }
    }
  }

  // Precompute wing sticker lookup tables per orbit
  const wingStickerToIdx: Int8Array[] = wingOrbits.map((wingList) => {
    const arr = new Int8Array(total).fill(-1);
    for (let w = 0; w < 24; w++) {
      arr[wingList[w][0]] = w;
      arr[wingList[w][1]] = w;
    }
    return arr;
  });
  const wingStickerSide: Int8Array[] = wingOrbits.map((wingList) => {
    const arr = new Int8Array(total).fill(-1);
    for (let w = 0; w < 24; w++) {
      arr[wingList[w][0]] = 0;
      arr[wingList[w][1]] = 1;
    }
    return arr;
  });

  // Build Wing Commutators per orbit: [s1, f1, f2, f1', s1', f1, f2', f1']
  const wingCommsByOrbit: WingCommEntry[][] = depths.map((depth, orbitIdx) => {
    const sliceNum = depth + 1;
    const sMoves: string[] = [];
    for (const f of OUTER_FACES) {
      const b = `${sliceNum}${f}`;
      sMoves.push(b, `${b}'`, `${b}2`);
    }
    const wingList = wingOrbits[orbitIdx];
    const comms: WingCommEntry[] = [];
    const seen = new Set<string>();

    for (const s1 of sMoves) {
      const s1Inv = invertNxNMove(s1);
      const pS1 = getCachedPermI16(s1);
      const pS1Inv = getCachedPermI16(s1Inv);
      for (const f1 of ALL_OUTER_TURNS) {
        const f1Inv = invertNxNMove(f1);
        const pF1 = getCachedPermI16(f1);
        const pF1Inv = getCachedPermI16(f1Inv);
        for (const f2 of ALL_OUTER_TURNS) {
          if (f1[0] === f2[0]) continue;
          const f2Inv = invertNxNMove(f2);
          const pF2 = getCachedPermI16(f2);
          const pF2Inv = getCachedPermI16(f2Inv);

          for (let i = 0; i < total; i++) bufA[i] = i;
          applyPermI16InPlace(bufA, pS1, bufB);
          applyPermI16InPlace(bufB, pF1, bufA);
          applyPermI16InPlace(bufA, pF2, bufB);
          applyPermI16InPlace(bufB, pF1Inv, bufA);
          applyPermI16InPlace(bufA, pS1Inv, bufB);
          applyPermI16InPlace(bufB, pF1, bufA);
          applyPermI16InPlace(bufA, pF2Inv, bufB);
          applyPermI16InPlace(bufB, pF1Inv, bufA);

          let nonWing = false;
          const changed: number[] = [];
          for (let i = 0; i < total; i++) {
            if (bufA[i] !== i) {
              if (isCenterOffset[i % perFace]) {
                nonWing = true;
                break;
              }
              changed.push(i);
            }
          }
          if (!nonWing && changed.length === 6) {
            const wings: number[] = [];
            for (let w = 0; w < 24; w++) {
              const [a, b] = wingList[w];
              if (bufA[a] !== a || bufA[b] !== b) wings.push(w);
            }
            if (wings.length === 3) {
              const sig = changed.map((idx) => `${idx}:${bufA[idx]}`).join(',');
              if (!seen.has(sig)) {
                seen.add(sig);
                const f0s = [wingList[wings[0]][0], wingList[wings[1]][0], wingList[wings[2]][0]];
                const f1s = [wingList[wings[0]][1], wingList[wings[1]][1], wingList[wings[2]][1]];
                comms.push({
                  moves: [s1, f1, f2, f1Inv, s1Inv, f1, f2Inv, f1Inv],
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
    return comms;
  });

  // Build Short Center Macros: 1-move slice/wide shifts + 3-move [s, f, s'] triggers
  const shortCenterMacros: ShortCenterMacroNxN[] = [];
  const seenShort = new Set<string>();
  const axisOfShort = (token: string) => {
    let ch = token[0];
    if (ch === '2' || ch === '3') ch = token[1];
    if (ch === 'U' || ch === 'D' || ch === 'E') return 'y';
    if (ch === 'R' || ch === 'L' || ch === 'M') return 'x';
    return 'z';
  };
  const addShortMacro = (moves: string[]) => {
    for (let i = 0; i < total; i++) bufA[i] = i;
    for (const m of moves) {
      applyPermI16InPlace(bufA, getCachedPermI16(m), bufB);
      bufA.set(bufB);
    }
    if (n % 2 === 1) {
      const midOff = mid * n + mid;
      for (let f = 0; f < 6; f++) {
        const midIdx = f * perFace + midOff;
        if (bufA[midIdx] !== midIdx) return;
      }
    }
    let touchedFacesMask = 0;
    const changedIdxArr: number[] = [];
    const changedSrcArr: number[] = [];
    const sigParts: string[] = [];
    for (let f = 0; f < 6; f++) {
      let broken = false;
      for (const off of centerOffsets) {
        const idx = f * perFace + off;
        const src = bufA[idx];
        if (((src / perFace) | 0) !== f) broken = true;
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
    if (seenShort.has(sig)) return;
    seenShort.add(sig);
    shortCenterMacros.push({
      moves,
      perm: Int16Array.from(bufA),
      touchedFacesMask,
      changedIdx: Int16Array.from(changedIdxArr),
      changedSrc: Int16Array.from(changedSrcArr),
    });
  };

  const wideBases: string[] = [];
  for (const f of OUTER_FACES) {
    wideBases.push(`${f}w`);
    if (n >= 6) wideBases.push(`3${f}w`);
  }
  const wideMoves: string[] = [];
  for (const wb of wideBases) wideMoves.push(wb, `${wb}'`, `${wb}2`);

  const nonFixedSliceMoves = sliceMoves.filter(
    (s) => s[0] !== 'M' && s[0] !== 'E' && s[0] !== 'S',
  );
  for (const s of nonFixedSliceMoves) addShortMacro([s]);
  for (const w of wideMoves) addShortMacro([w]);

  const allCenterTriggers = [...sliceMoves, ...wideMoves];
  for (const s of allCenterTriggers) {
    const sAx = axisOfShort(s);
    const sInv = invertNxNMove(s);
    for (const f of ALL_OUTER_TURNS) {
      if (axisOfShort(f) === sAx) continue;
      addShortMacro([s, f, sInv]);
    }
  }
  shortCenterMacros.sort((a, b) => a.moves.length - b.moves.length);

  // Precompute all 0-move, 1-move, and 2-move outer setup permutations once per engine
  const makeSetup = (moves: string[], tier: 0 | 1 | 2): CachedSetupNxN => {
    const undo = [...moves].reverse().map(invertNxNMove);
    let facesMask = 0;
    for (const m of moves) facesMask |= 1 << FACE_TO_CODE[m[0] as FaceId];
    let cur = new Int16Array(total);
    let nxt = new Int16Array(total);
    for (let i = 0; i < total; i++) cur[i] = i;
    for (const m of moves) {
      applyPermI16InPlace(cur, getCachedPermI16(m), nxt);
      const tmp = cur;
      cur = nxt;
      nxt = tmp;
    }
    return { moves, undo, len: moves.length, tier, facesMask, setupPerm: cur };
  };

  const tier0: CachedSetupNxN[] = [makeSetup([], 0)];
  const tier1: CachedSetupNxN[] = ALL_OUTER_TURNS.map((m) => makeSetup([m], 1));
  const tier2: CachedSetupNxN[] = [];
  for (const m1 of ALL_OUTER_TURNS) {
    for (const m2 of ALL_OUTER_TURNS) {
      if (m1[0] !== m2[0]) tier2.push(makeSetup([m1, m2], 2));
    }
  }

  return {
    n,
    total,
    perFace,
    layerPerms,
    movePermI16,
    cornerFacelets,
    midgeFacelets,
    wingOrbits,
    wingStickerToIdx,
    wingStickerSide,
    centerOffsets,
    centerOrbitOfOffset,
    centerOrbitOffsets,
    shortCenterMacros,
    centerComms,
    wingCommsByOrbit,
    setupTiers: [tier0, tier1, tier2],
  };
}

const engineCache = new Map<NxNSize, NxNEngine>();
function getEngine(n: NxNSize): NxNEngine {
  let e = engineCache.get(n);
  if (!e) {
    e = buildEngine(n);
    engineCache.set(n, e);
  }
  return e;
}

export function createSolvedNxN(n: NxNSize): StickerColor[] {
  const perFace = n * n;
  const arr: StickerColor[] = [];
  for (const f of FACE_ORDER) {
    for (let i = 0; i < perFace; i++) arr.push(f);
  }
  return arr;
}

export function createBlankNxN(n: NxNSize): StickerColor[] {
  const perFace = n * n;
  const centerIdx = n % 2 === 1 ? Math.floor(n / 2) * n + Math.floor(n / 2) : -1;
  const arr: StickerColor[] = [];
  for (const f of FACE_ORDER) {
    for (let i = 0; i < perFace; i++) {
      arr.push(i === centerIdx ? f : 'X');
    }
  }
  return arr;
}

export const CENTER_7X7_INDICES = new Set([24, 73, 122, 171, 220, 269]);

export function applyMoveNxN(n: NxNSize, stickers: StickerColor[], move: string): StickerColor[] {
  const engine = getEngine(n);
  return applyPermStr(stickers, getMovePerm(engine, move));
}

function applySeqNxN(engine: NxNEngine, s: StickerColor[], seq: string[]): StickerColor[] {
  let cur = s;
  for (const m of seq) {
    cur = applyPermStr(cur, getMovePerm(engine, m));
  }
  return cur;
}

export function isSolvedNxN(n: NxNSize, stickers: StickerColor[]): boolean {
  const perFace = n * n;
  if (n % 2 === 1) {
    const midOff = Math.floor(n / 2) * n + Math.floor(n / 2);
    for (let f = 0; f < 6; f++) {
      const center = stickers[f * perFace + midOff];
      if (center === 'X') return false;
      for (let i = 0; i < perFace; i++) {
        if (stickers[f * perFace + i] !== center) return false;
      }
    }
    return true;
  }
  // Even cube (4x4, 6x6): solved when every face is monochromatic AND forms a valid cube orientation
  for (let f = 0; f < 6; f++) {
    const c0 = stickers[f * perFace];
    if (c0 === 'X') return false;
    for (let i = 1; i < perFace; i++) {
      if (stickers[f * perFace + i] !== c0) return false;
    }
  }
  return true;
}

export function generateScrambleNxN(n: NxNSize): string[] {
  const bases =
    n === 4
      ? ['U', 'R', 'F', 'D', 'L', 'B', 'Uw', 'Rw', 'Fw']
      : ['U', 'R', 'F', 'D', 'L', 'B', 'Uw', 'Rw', 'Fw', '3Uw', '3Rw', '3Fw'];
  const suffixes = ['', "'", '2'];
  const length = n === 4 ? 32 : n === 6 ? 45 : 50;
  const moves: string[] = [];
  let prev = '';
  for (let i = 0; i < length; i++) {
    const allowed = bases.filter((b) => {
      const bf = b.startsWith('3') ? b[1] : b[0];
      return bf !== prev;
    });
    const pick = allowed[Math.floor(Math.random() * allowed.length)];
    const suf = suffixes[Math.floor(Math.random() * suffixes.length)];
    moves.push(`${pick}${suf}`);
    prev = pick.startsWith('3') ? pick[1] : pick[0];
  }
  return moves;
}

// --- 24 proper cube rotations on 6-face color labels (for even-cube orientation normalization) ---
// Maps canonical solved face -> rotated color if the user held an even cube in another orientation
const ROTATIONS_24: Record<FaceId, FaceId>[] = (() => {
  const res: Record<FaceId, FaceId>[] = [];
  const rotY = (m: Record<FaceId, FaceId>): Record<FaceId, FaceId> => ({
    U: m.U,
    D: m.D,
    F: m.R,
    R: m.B,
    B: m.L,
    L: m.F,
  });
  const rotX = (m: Record<FaceId, FaceId>): Record<FaceId, FaceId> => ({
    U: m.F,
    F: m.D,
    D: m.B,
    B: m.U,
    R: m.R,
    L: m.L,
  });
  const rotZ = (m: Record<FaceId, FaceId>): Record<FaceId, FaceId> => ({
    U: m.L,
    L: m.D,
    D: m.R,
    R: m.U,
    F: m.F,
    B: m.B,
  });

  let base: Record<FaceId, FaceId> = { U: 'U', R: 'R', F: 'F', D: 'D', L: 'L', B: 'B' };
  const bases = [
    base,
    rotX(base),
    rotX(rotX(base)),
    rotX(rotX(rotX(base))),
    rotZ(base),
    rotZ(rotZ(rotZ(base))),
  ];
  for (const b of bases) {
    let cur = b;
    for (let k = 0; k < 4; k++) {
      res.push(cur);
      cur = rotY(cur);
    }
  }
  return res;
})();

export interface ValidationNxNResult {
  valid: boolean;
  error?: string;
  normalized?: FaceId[];
}

export function validateNxNState(n: NxNSize, stickers: StickerColor[]): ValidationNxNResult {
  const engine = getEngine(n);
  const blanks = stickers.filter((c) => c === 'X').length;
  if (blanks > 0) {
    return {
      valid: false,
      error: `${blanks} sticker(s) are still uncolored. Please fill all ${engine.total} stickers on the ${n}x${n} cube.`,
    };
  }

  const counts: Record<FaceId, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const c of stickers) {
    if (c !== 'X') counts[c]++;
  }
  for (const f of FACE_ORDER) {
    if (counts[f] !== engine.perFace) {
      return {
        valid: false,
        error: `${COLOR_PALETTE[f].nameVi} currently has ${counts[f]} stickers (each color must have exactly ${engine.perFace}).`,
      };
    }
  }

  let norm: FaceId[];
  if (n % 2 === 1) {
    const midOff = Math.floor(n / 2) * n + Math.floor(n / 2);
    const centerColors = FACE_ORDER.map((_, f) => stickers[f * engine.perFace + midOff] as FaceId);
    if (new Set(centerColors).size !== 6) {
      return { valid: false, error: `All 6 fixed center stickers on the ${n}x${n} cube must have 6 distinct colors.` };
    }
    const mapColor: Record<FaceId, FaceId> = {} as Record<FaceId, FaceId>;
    FACE_ORDER.forEach((f, idx) => {
      mapColor[centerColors[idx]] = f;
    });
    norm = stickers.map((c) => mapColor[c as FaceId]);
  } else {
    // Even cube (4x4, 6x6): detect consistent color orientation from corner 0 (or any corner)
    const rawC = stickers as FaceId[];
    let matchedMap: Record<FaceId, FaceId> | null = null;
    for (const rot of ROTATIONS_24) {
      const testNorm = rawC.map((c) => {
        for (const k of FACE_ORDER) {
          if (rot[k] === c) return k;
        }
        return c;
      });
      // Check if DBL (corner 6) or any corner matches a valid canonical corner
      const f = engine.cornerFacelets[0];
      const cols = [testNorm[f[0]], testNorm[f[1]], testNorm[f[2]]];
      const uOrD = cols.findIndex((c) => c === 'U' || c === 'D');
      if (uOrD !== -1) {
        const c0 = cols[uOrD];
        const c1 = cols[(uOrD + 1) % 3];
        const c2 = cols[(uOrD + 2) % 3];
        if (CORNER_COLORS.some((cc) => cc[0] === c0 && cc[1] === c1 && cc[2] === c2)) {
          matchedMap = {} as Record<FaceId, FaceId>;
          for (const k of FACE_ORDER) matchedMap[rot[k]] = k;
          break;
        }
      }
    }
    if (!matchedMap) {
      return {
        valid: false,
        error: `The corner colors on the ${n}x${n} cube do not match the standard Rubik's color scheme.`,
      };
    }
    norm = rawC.map((c) => matchedMap![c]);
  }

  // 1. Validate center orbits (4 pieces per color per orbit)
  for (let oid = 0; oid < engine.centerOrbitOffsets.length; oid++) {
    const offsets = engine.centerOrbitOffsets[oid];
    const orbitCounts: Record<FaceId, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
    for (let f = 0; f < 6; f++) {
      for (const off of offsets) {
        orbitCounts[norm[f * engine.perFace + off]]++;
      }
    }
    for (const f of FACE_ORDER) {
      if (orbitCounts[f] !== 4) {
        return {
          valid: false,
          error: `Center orbit #${oid + 1} for ${COLOR_PALETTE[f].nameVi} has ${orbitCounts[f]} stickers (must be 4 per color).`,
        };
      }
    }
  }

  // 2. Validate 8 corners
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  const seenC = new Set<number>();
  for (let i = 0; i < 8; i++) {
    const f = engine.cornerFacelets[i];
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
      return { valid: false, error: `The 8 corner pieces contain duplicates or invalid colors for a standard ${n}x${n} cube.` };
    }
    seenC.add(match);
    cp[i] = match;
    co[i] = ori;
  }
  if (co.reduce((a, b) => a + b, 0) % 3 !== 0) {
    return { valid: false, error: 'Corner twist parity error: A corner is twisted in an unsolvable orientation.' };
  }

  // 3. Validate 12 midges (if odd cube)
  if (engine.midgeFacelets) {
    const ep = new Array<number>(12);
    const eo = new Array<number>(12);
    const seenE = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const [f0, f1] = engine.midgeFacelets[i];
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
  }

  // 4. Validate all 24 directed wings per orbit
  const validWingKeys = new Set<string>();
  for (const [a, b] of EDGE_COLORS) {
    validWingKeys.add(`${a}${b}`);
    validWingKeys.add(`${b}${a}`);
  }
  for (let o = 0; o < engine.wingOrbits.length; o++) {
    const seenW = new Set<string>();
    for (let i = 0; i < 24; i++) {
      const [f0, f1] = engine.wingOrbits[o][i];
      const key = `${norm[f0]}${norm[f1]}`;
      if (!validWingKeys.has(key) || seenW.has(key)) {
        return {
          valid: false,
          error: `Wing orbit #${o + 1} has duplicate or invalid edge color pairs.`,
        };
      }
      seenW.add(key);
    }
  }

  return { valid: true, normalized: norm };
}

// --- Phase 1: Solve All Movable Centers ---

function getEngineMovePermI16(engine: NxNEngine, m: string): Int16Array {
  let p = engine.movePermI16.get(m);
  if (!p) {
    p = Int16Array.from(getMovePerm(engine, m));
    engine.movePermI16.set(m, p);
  }
  return p;
}

function stickersToU8NxN(total: number, s: StickerColor[]): Uint8Array {
  const out = new Uint8Array(total);
  for (let i = 0; i < total; i++) out[i] = FACE_TO_CODE[s[i] as FaceId];
  return out;
}

function applySeqU8NxNInPlace(engine: NxNEngine, cur: Uint8Array, scratch: Uint8Array, seq: string[]): void {
  const total = engine.total;
  for (let k = 0; k < seq.length; k++) {
    const mp = getEngineMovePermI16(engine, seq[k]);
    for (let i = 0; i < total; i++) scratch[i] = cur[mp[i]];
    cur.set(scratch);
  }
}

function solveCentersNxN(engine: NxNEngine, startStickers: StickerColor[]): { stickers: StickerColor[]; moves: string[] } {
  const curU8 = stickersToU8NxN(engine.total, startStickers);
  const scratchU8 = new Uint8Array(engine.total);
  const allMoves: string[] = [];
  const solveFaceOrder: FaceId[] = ['U', 'D', 'F', 'B', 'L'];
  const perFace = engine.perFace;
  let solvedMask = 0;

  for (const targetFace of solveFaceOrder) {
    const faceIdx = FACE_TO_CODE[targetFace];
    const faceBit = 1 << faceIdx;
    const faceStart = faceIdx * perFace;
    const faceEnd = faceStart + perFace;
    const targetSlots = engine.centerOffsets.map((o) => faceStart + o);
    const numSlots = targetSlots.length;

    const eligibleShorts = engine.shortCenterMacros.filter((m) => (m.touchedFacesMask & solvedMask) === 0);
    const eligibleComms = engine.centerComms.filter(
      (comm) => (comm.touchedFacesMask & faceBit) !== 0 && (comm.touchedFacesMask & solvedMask) === 0,
    );
    const setups0 = engine.setupTiers[0];
    const setups1 = engine.setupTiers[1].filter((s) => (s.facesMask & solvedMask) === 0);
    const shortSetupTiers = [setups0, setups1];
    const commSetupTiers = [
      setups0,
      setups1,
      engine.setupTiers[2].filter((s) => (s.facesMask & solvedMask) === 0),
    ];

    const countWrong = () => {
      let w = 0;
      for (let i = 0; i < numSlots; i++) if (curU8[targetSlots[i]] !== faceIdx) w++;
      return w;
    };

    let wrongBefore = countWrong();
    let safety = 0;
    while (wrongBefore > 0 && safety++ < 140) {
      let bestMoves: string[] | null = null;
      let bestScore = -1;

      // Tier 1: short 1-move & 3-move triggers (O(changed))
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
              const wrongAfter = wrongBefore - delta;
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
                const wrongAfter = wrongBefore - delta;
                const score = (delta * 1000) / totalLen + (wrongAfter === 0 ? 500 : 0);
                if (score > bestScore) {
                  bestScore = score;
                  bestMoves = [...setup.moves, ...comm.moves, ...setup.undo];
                  if (wrongAfter === 0 || (tierIdx === 2 && delta >= 2)) {
                    break outerSearch;
                  }
                }
              }
            }
          }
          if (bestMoves && bestScore >= 240) break;
        }
      }

      if (!bestMoves) {
        throw new Error(`Unable to complete center face ${targetFace} on the ${engine.n}x${engine.n} cube.`);
      }
      applySeqU8NxNInPlace(engine, curU8, scratchU8, bestMoves);
      allMoves.push(...bestMoves);
      wrongBefore = countWrong();
    }

    if (wrongBefore > 0) {
      throw new Error(`Step limit exceeded while solving center face ${targetFace}.`);
    }
    solvedMask |= faceBit;
  }

  return { stickers: applySeqNxN(engine, startStickers, allMoves), moves: allMoves };
}

// --- Phase 2: Solve Wing Orbits ---

function buildParitySeqForSlice(sliceNum: number): string[] {
  const s = `${sliceNum}`;
  return [
    `${s}R2`, 'B2', 'U2', `${s}L`, 'U2', `${s}R'`, 'U2', `${s}R`, 'U2', 'F2', `${s}R`, 'F2', `${s}L'`, 'B2', `${s}R2`,
  ];
}

function getWingTargetsFromReference(
  wingList: [number, number][],
  refFacelets: [number, number][],
  s: StickerColor[],
): [StickerColor, StickerColor][] {
  const targets: [StickerColor, StickerColor][] = [];
  for (let w = 0; w < 24; w++) {
    const [r0, r1] = refFacelets[Math.floor(w / 2)];
    if (w % 2 === 0) {
      targets.push([s[r0], s[r1]]);
    } else {
      targets.push([s[r1], s[r0]]);
    }
  }
  void wingList;
  return targets;
}

function chooseEvenCubeInnerTargets(
  wingList: [number, number][],
  s: StickerColor[],
): [StickerColor, StickerColor][] {
  const usedEdgeIdx = new Set<number>();
  const edgeIdxOfPair = new Map<string, number>();
  EDGE_COLORS.forEach(([a, b], i) => {
    edgeIdxOfPair.set(`${a}${b}`, i);
    edgeIdxOfPair.set(`${b}${a}`, i);
  });

  const assignedEdge = new Array<number>(12).fill(-1);
  const assignedDir = new Array<number>(12).fill(0);
  const lockedPairSlots = new Set<number>();

  // Pass 1: keep already paired dedges intact
  for (let e = 0; e < 12; e++) {
    const [f0, f1] = wingList[2 * e];
    const [g0, g1] = wingList[2 * e + 1];
    if (s[f0] === s[g1] && s[f1] === s[g0]) {
      const ei = edgeIdxOfPair.get(`${s[f0]}${s[f1]}`);
      if (ei !== undefined && !usedEdgeIdx.has(ei)) {
        assignedEdge[e] = ei;
        assignedDir[e] = s[f0] === EDGE_COLORS[ei][0] ? 0 : 1;
        usedEdgeIdx.add(ei);
        lockedPairSlots.add(e);
      }
    }
  }

  // Pass 2: match either w0 or w1 cleanly when edge is unused
  for (let e = 0; e < 12; e++) {
    if (assignedEdge[e] !== -1) continue;
    const [f0, f1] = wingList[2 * e];
    const [g0, g1] = wingList[2 * e + 1];
    const ei0 = edgeIdxOfPair.get(`${s[f0]}${s[f1]}`);
    if (ei0 !== undefined && !usedEdgeIdx.has(ei0)) {
      assignedEdge[e] = ei0;
      assignedDir[e] = s[f0] === EDGE_COLORS[ei0][0] ? 0 : 1;
      usedEdgeIdx.add(ei0);
      continue;
    }
    const ei1 = edgeIdxOfPair.get(`${s[g0]}${s[g1]}`);
    if (ei1 !== undefined && !usedEdgeIdx.has(ei1)) {
      assignedEdge[e] = ei1;
      assignedDir[e] = s[g1] === EDGE_COLORS[ei1][0] ? 0 : 1;
      usedEdgeIdx.add(ei1);
    }
  }

  // Pass 3: fill remaining slots
  for (let e = 0; e < 12; e++) {
    if (assignedEdge[e] !== -1) continue;
    for (let ei = 0; ei < 12; ei++) {
      if (!usedEdgeIdx.has(ei)) {
        assignedEdge[e] = ei;
        usedEdgeIdx.add(ei);
        break;
      }
    }
  }

  const buildTargets = () => {
    const targets: [StickerColor, StickerColor][] = [];
    for (let e = 0; e < 12; e++) {
      const [a, b] = EDGE_COLORS[assignedEdge[e]];
      if (assignedDir[e] === 0) {
        targets.push([a, b], [b, a]);
      } else {
        targets.push([b, a], [a, b]);
      }
    }
    return targets;
  };

  let targets = buildTargets();
  const map = new Map<string, number>();
  targets.forEach(([a, b], w) => map.set(`${a}${b}`, w));
  const perm = wingList.map(([f0, f1]) => map.get(`${s[f0]}${s[f1]}`) ?? 0);
  if (permParity(perm) === 1) {
    // Flip direction on an unlocked slot first so we never break an already paired dedge!
    let flipSlot = -1;
    for (let e = 11; e >= 0; e--) {
      if (!lockedPairSlots.has(e)) {
        flipSlot = e;
        break;
      }
    }
    if (flipSlot === -1) flipSlot = 0;
    assignedDir[flipSlot] ^= 1;
    targets = buildTargets();
  }
  return targets;
}

function solveWingOrbit(
  engine: NxNEngine,
  startStickers: StickerColor[],
  orbitIdx: number,
  sliceNum: number,
  fixedTargets: [StickerColor, StickerColor][],
): { stickers: StickerColor[]; moves: string[] } {
  const curU8 = stickersToU8NxN(engine.total, startStickers);
  const scratchU8 = new Uint8Array(engine.total);
  const candBuf = new Uint8Array(engine.total);
  const allMoves: string[] = [];
  const wingList = engine.wingOrbits[orbitIdx];
  const wingComms = engine.wingCommsByOrbit[orbitIdx];
  const sToW = engine.wingStickerToIdx[orbitIdx];
  const sSide = engine.wingStickerSide[orbitIdx];
  const setupTiers = engine.setupTiers;

  const wingF0 = Int16Array.from(wingList.map(([a]) => a));
  const wingF1 = Int16Array.from(wingList.map(([, b]) => b));
  const target0 = Uint8Array.from(fixedTargets.map(([a]) => FACE_TO_CODE[a as FaceId]));
  const target1 = Uint8Array.from(fixedTargets.map(([, b]) => FACE_TO_CODE[b as FaceId]));

  const countWrong = (s: Uint8Array) => {
    let w = 0;
    for (let i = 0; i < 24; i++) {
      if (s[wingF0[i]] !== target0[i] || s[wingF1[i]] !== target1[i]) w++;
    }
    return w;
  };

  const wingSig = (s: Uint8Array) => {
    let out = '';
    for (let w = 0; w < 24; w++) {
      out += String.fromCharCode(48 + s[wingF0[w]], 48 + s[wingF1[w]]);
    }
    return out;
  };

  const keyToSlot = new Int8Array(36).fill(-1);
  for (let w = 0; w < 24; w++) keyToSlot[target0[w] * 6 + target1[w]] = w;

  const getParity = (s: Uint8Array) => {
    const p = new Array<number>(24);
    for (let w = 0; w < 24; w++) {
      const dest = keyToSlot[s[wingF0[w]] * 6 + s[wingF1[w]]];
      p[w] = dest >= 0 ? dest : 0;
    }
    return permParity(p);
  };

  // Fix odd wing parity using Lucas parity on this slice only
  if (getParity(curU8) === 1) {
    const paritySeq = buildParitySeqForSlice(sliceNum);
    let bestSeq = paritySeq;
    const tmp = new Uint8Array(engine.total);
    scratchU8.set(curU8);
    applySeqU8NxNInPlace(engine, scratchU8, tmp, paritySeq);
    let bestWrong = countWrong(scratchU8);
    for (const m of ALL_OUTER_TURNS) {
      const seq = [m, ...paritySeq, invertNxNMove(m)];
      scratchU8.set(curU8);
      applySeqU8NxNInPlace(engine, scratchU8, tmp, seq);
      const w = countWrong(scratchU8);
      if (w < bestWrong) {
        bestWrong = w;
        bestSeq = seq;
      }
    }
    applySeqU8NxNInPlace(engine, curU8, tmp, bestSeq);
    allMoves.push(...bestSeq);
  }

  const visited = new Set<string>([wingSig(curU8)]);
  let wrongBefore = countWrong(curU8);
  let safety = 0;

  while (wrongBefore > 0 && safety++ < 140) {
    let bestSeq: string[] | null = null;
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
          const wf0 = comm.wingF0;
          const wf1 = comm.wingF1;
          const ws0 = comm.wingSrc0;
          const ws1 = comm.wingSrc1;
          let delta = 0;
          for (let k = 0; k < 3; k++) {
            const dstA = S[wf0[k]];
            const dstB = S[wf1[k]];
            const w = sToW[dstA];
            const t0 = target0[w];
            const t1 = target1[w];
            const swapped = sSide[dstA] === 1;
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
              const wf0 = comm.wingF0;
              const wf1 = comm.wingF1;
              const ws0 = comm.wingSrc0;
              const ws1 = comm.wingSrc1;
              let delta = 0;
              let fixedOne = false;
              let touchesWrong = false;
              for (let k = 0; k < 3; k++) {
                const dstA = S[wf0[k]];
                const dstB = S[wf1[k]];
                const w = sToW[dstA];
                const t0 = target0[w];
                const t1 = target1[w];
                const swapped = sSide[dstA] === 1;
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
                const sig = wingSig(candBuf);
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
      throw new Error(`Unable to finish pairing wing edges on the ${engine.n}x${engine.n} cube.`);
    }

    applySeqU8NxNInPlace(engine, curU8, scratchU8, bestSeq);
    visited.add(wingSig(curU8));
    allMoves.push(...bestSeq);
    wrongBefore = countWrong(curU8);
  }

  return { stickers: applySeqNxN(engine, startStickers, allMoves), moves: allMoves };
}

// --- Phase 3: Extract 3x3 & Handle Even-Cube OLL/PLL Parity ---

function extract3x3FromReducedNxN(engine: NxNEngine, s: StickerColor[]): string {
  const n = engine.n;
  const last = n - 1;
  const edgeSample = Math.floor(n / 2) - 1;
  const sampleCoord = n % 2 === 1 ? Math.floor(n / 2) : edgeSample;
  const ctrSample = n % 2 === 1 ? Math.floor(n / 2) : 1;

  const gridIdx = (f: number, r: number, c: number) => f * engine.perFace + r * n + c;
  const rows = [0, sampleCoord, last];
  const cols = [0, sampleCoord, last];

  let str = '';
  for (let f = 0; f < 6; f++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (r === 1 && c === 1) {
          str += s[gridIdx(f, ctrSample, ctrSample)];
        } else {
          str += s[gridIdx(f, rows[r], cols[c])];
        }
      }
    }
  }
  return str;
}

// Lucas OLL Parity (15 moves using wide block on 6x6; inner slice on 4x4)
function buildCombinedOllParity(n: NxNSize): string[] {
  if (n === 6) {
    return ['3Rw2', 'B2', 'U2', '3Lw', 'U2', "3Rw'", 'U2', '3Rw', 'U2', 'F2', '3Rw', 'F2', "3Lw'", 'B2', '3Rw2'];
  }
  return ['2R2', 'B2', 'U2', '2L', 'U2', "2R'", 'U2', '2R', 'U2', 'F2', '2R', 'F2', "2L'", 'B2', '2R2'];
}

// Combined PLL Parity
function buildCombinedPllParity(n: NxNSize): string[] {
  if (n === 4) {
    return ['2R2', 'U2', '2R2', 'Uw2', '2R2', 'Uw2'];
  }
  return ['2R2', '3R2', 'U2', '2R2', '3R2', '3Uw2', '2R2', '3R2', '3Uw2'];
}

function get3x3Parities(facelets3x3: string): { cornerParity: number; edgeParity: number; edgeFlipParity: number } {
  const s = facelets3x3.split('') as FaceId[];
  const cf3: [number, number, number][] = [
    [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
    [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
  ];
  const ef3: [number, number][] = [
    [5, 10], [7, 19], [3, 37], [1, 46],
    [32, 16], [28, 25], [30, 43], [34, 52],
    [23, 12], [21, 41], [50, 39], [48, 14],
  ];
  const cp = new Array<number>(8);
  for (let i = 0; i < 8; i++) {
    const f = cf3[i];
    const ori = [0, 1, 2].find((o) => s[f[o]] === 'U' || s[f[o]] === 'D')!;
    const c0 = s[f[ori]], c1 = s[f[(ori + 1) % 3]], c2 = s[f[(ori + 2) % 3]];
    cp[i] = CORNER_COLORS.findIndex((cc) => cc[0] === c0 && cc[1] === c1 && cc[2] === c2);
  }
  const ep = new Array<number>(12);
  let flipSum = 0;
  for (let i = 0; i < 12; i++) {
    const [a, b] = ef3[i];
    let match = -1;
    for (let j = 0; j < 12; j++) {
      if (EDGE_COLORS[j][0] === s[a] && EDGE_COLORS[j][1] === s[b]) {
        match = j;
        break;
      }
      if (EDGE_COLORS[j][0] === s[b] && EDGE_COLORS[j][1] === s[a]) {
        match = j;
        flipSum++;
        break;
      }
    }
    ep[i] = match;
  }
  return {
    cornerParity: permParity(cp),
    edgeParity: permParity(ep),
    edgeFlipParity: flipSum % 2,
  };
}

function simplifyMovesNxN(moves: string[]): string[] {
  const stack: string[] = [];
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
      if (total === 1) stack.push(pBase);
      else if (total === 2) stack.push(`${pBase}2`);
      else if (total === 3) stack.push(`${pBase}'`);
    } else {
      stack.push(m);
    }
  }
  return stack;
}

export function solveNxNPhasedFromStickers(n: NxNSize, stickers: StickerColor[]): SolveResult<string> {
  const val = validateNxNState(n, stickers);
  if (!val.valid || !val.normalized) {
    throw new Error(val.error ?? `Invalid ${n}x${n} cube state.`);
  }
  if (isSolvedNxN(n, stickers)) return { moves: [], phases: [] };

  const engine = getEngine(n);
  let cur: StickerColor[] = [...val.normalized];
  const rawPhases: { name: string; moves: string[] }[] = [];

  // 1. Solve all centers
  const phase1 = solveCentersNxN(engine, cur);
  cur = phase1.stickers;
  rawPhases.push({ name: 'Centers', moves: phase1.moves });

  // 2. Solve wings
  if (n === 4) {
    const targets = chooseEvenCubeInnerTargets(engine.wingOrbits[0], cur);
    const phase2 = solveWingOrbit(engine, cur, 0, 2, targets);
    cur = phase2.stickers;
    rawPhases.push({ name: 'Edge Pairing', moves: phase2.moves });
  } else if (n === 6) {
    const innerTargets = chooseEvenCubeInnerTargets(engine.wingOrbits[0], cur);
    const p2a = solveWingOrbit(engine, cur, 0, 3, innerTargets);
    cur = p2a.stickers;
    rawPhases.push({ name: 'Inner Wings', moves: p2a.moves });

    const outerTargets = getWingTargetsFromReference(engine.wingOrbits[1], engine.wingOrbits[0].filter((_, i) => i % 2 === 0), cur);
    const p2b = solveWingOrbit(engine, cur, 1, 2, outerTargets);
    cur = p2b.stickers;
    rawPhases.push({ name: 'Outer Wings', moves: p2b.moves });
  } else {
    const midges = engine.midgeFacelets!;
    const innerTargets = getWingTargetsFromReference(engine.wingOrbits[0], midges, cur);
    const p2a = solveWingOrbit(engine, cur, 0, 3, innerTargets);
    cur = p2a.stickers;
    rawPhases.push({ name: 'Inner Wings', moves: p2a.moves });

    const outerTargets = getWingTargetsFromReference(engine.wingOrbits[1], midges, cur);
    const p2b = solveWingOrbit(engine, cur, 1, 2, outerTargets);
    cur = p2b.stickers;
    rawPhases.push({ name: 'Outer Wings', moves: p2b.moves });
  }

  // 3. Even-cube OLL / PLL parity check on reduced 3x3
  if (n % 2 === 0) {
    const parityMoves: string[] = [];
    let f3 = extract3x3FromReducedNxN(engine, cur);
    let par = get3x3Parities(f3);
    if (par.edgeFlipParity === 1) {
      const ollSeq = buildCombinedOllParity(n);
      cur = applySeqNxN(engine, cur, ollSeq);
      parityMoves.push(...ollSeq);
      f3 = extract3x3FromReducedNxN(engine, cur);
      par = get3x3Parities(f3);
    }
    if (par.cornerParity !== par.edgeParity) {
      const pllSeq = buildCombinedPllParity(n);
      cur = applySeqNxN(engine, cur, pllSeq);
      parityMoves.push(...pllSeq);
    }
    if (parityMoves.length > 0) {
      rawPhases.push({ name: 'OLL / PLL Parity', moves: parityMoves });
    }
  }

  // 4. Solve 3x3 phase using cubejs
  const facelets3x3 = extract3x3FromReducedNxN(engine, cur);
  const cube3 = Cube.fromString(facelets3x3);
  const sol3Str = cube3.isSolved() ? '' : cube3.solve();
  const phase3Moves = sol3Str ? sol3Str.trim().split(/\s+/) : [];
  rawPhases.push({ name: '3x3 Finish', moves: phase3Moves });

  return buildPhasedSolution(rawPhases, simplifyMovesNxN);
}

export function solveNxNFromStickers(n: NxNSize, stickers: StickerColor[]): string[] {
  return solveNxNPhasedFromStickers(n, stickers).moves;
}

export function describeNxNMoveVi(move: string): string {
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
  if (base.startsWith('3') && base.endsWith('w')) {
    return `Rotate 3 outer layers of ${faceNames[base[1]]} ${dir}`;
  }
  if (base.endsWith('w')) {
    return `Rotate 2 outer layers of ${faceNames[base[0]]} ${dir}`;
  }
  if (base.startsWith('2')) {
    return `Rotate 2nd inner slice of ${faceNames[base[1]]} ${dir}`;
  }
  if (base.startsWith('3')) {
    return `Rotate 3rd inner slice of ${faceNames[base[1]]} ${dir}`;
  }
  return `Rotate ${faceNames[base]} face ${dir}`;
}

export interface PatternNxN {
  id: string;
  nameVi: string;
  subtitleVi: string;
  moves: string[];
}

export const FAMOUS_PATTERNS_4X4: PatternNxN[] = [
  {
    id: 'checker-4',
    nameVi: '4x4 Checkerboard',
    subtitleVi: 'Symmetric checkerboard across all 16 stickers per face',
    moves: ['Uw2', 'Rw2', 'Fw2', 'U2', 'D2', 'R2', 'L2', 'F2', 'B2'],
  },
  {
    id: 'cube-in-cube-4',
    nameVi: '4-Layer Cube in Cube',
    subtitleVi: 'Nested 3D inner-cube effect',
    moves: ['F', 'L', 'F', "U'", 'R', 'U', 'F2', 'L2', "U'", "L'", 'B', "D'", "B'", 'L2', 'U', '2F', '2L', '2F', "2U'", '2R', '2U', '2F2', '2L2', "2U'", "2L'", '2B', "2D'", "2B'", '2L2', '2U'],
  },
  {
    id: 'oll-parity-4',
    nameVi: '4x4 OLL Edge Parity',
    subtitleVi: 'Classic single-dedge flip found only on even-order cubes',
    moves: ['2R2', 'B2', 'U2', '2L', 'U2', "2R'", 'U2', '2R', 'U2', 'F2', '2R', 'F2', "2L'", 'B2', '2R2'],
  },
];

export const FAMOUS_PATTERNS_6X6: PatternNxN[] = [
  {
    id: 'checker-6',
    nameVi: '6x6 Checkerboard',
    subtitleVi: 'Alternating checkerboard across all 36 stickers per face',
    moves: ['3Uw2', '3Rw2', '3Fw2', '2U2', '2D2', '2R2', '2L2', '2F2', '2B2', 'U2', 'D2', 'R2', 'L2', 'F2', 'B2'],
  },
  {
    id: 'rings-6',
    nameVi: '6x6 Concentric Rings',
    subtitleVi: 'Swaps the 4x4 inner center clusters across all faces',
    moves: ['3U', "3D'", '3R', "3L'", '3F', "3B'", '3U', "3D'", '2U', "2D'", '2R', "2L'", '2F', "2B'", '2U', "2D'"],
  },
  {
    id: 'cube-in-cube-6',
    nameVi: '6-Layer Cube in Cube',
    subtitleVi: 'Multi-layered nested cube illusion on the 6x6',
    moves: ['Uw', "Dw'", 'Rw', "Lw'", 'Fw', "Bw'", 'Uw', "Dw'", '3U2', '3D2', '3R2', '3L2', '3F2', '3B2'],
  },
];

export const FAMOUS_PATTERNS_7X7: PatternNxN[] = [
  {
    id: 'checker-7',
    nameVi: '7x7 Checkerboard',
    subtitleVi: 'Symmetric checkerboard across all 49 stickers per face',
    moves: ['3Uw2', '3Dw2', '3Rw2', '3Lw2', '3Fw2', '3Bw2', '2U2', '2D2', '2R2', '2L2', '2F2', '2B2', 'U2', 'D2', 'R2', 'L2', 'F2', 'B2'],
  },
  {
    id: 'flowers-7',
    nameVi: '7x7 3-Tier Flower',
    subtitleVi: 'Cycles the nested 5x5 center rings across faces',
    moves: ['3Uw', "3Dw'", '3Rw', "3Lw'", '3Fw', "3Bw'", '3Uw', "3Dw'", '2U', "2D'", '2R', "2L'", '2F', "2B'", '2U', "2D'"],
  },
  {
    id: 'cross-7',
    nameVi: '7x7 Multi-Layer Cross',
    subtitleVi: 'Symmetric cross pattern across all 6 faces',
    moves: ['M2', 'E2', 'S2', '3U2', '3D2', '3R2', '3L2', '3F2', '3B2'],
  },
];
