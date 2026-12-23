export type FaceId = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';
export type StickerColor = FaceId | 'X'; // 'X' = blank/uncolored

export type MoveNotation =
  | 'U' | "U'" | 'U2'
  | 'R' | "R'" | 'R2'
  | 'F' | "F'" | 'F2'
  | 'D' | "D'" | 'D2'
  | 'L' | "L'" | 'L2'
  | 'B' | "B'" | 'B2';

export interface ColorMeta {
  id: FaceId;
  nameVi: string;
  faceNameVi: string;
  hex: string;
  textOnColor: string;
  borderHex: string;
}

export const FACE_ORDER: FaceId[] = ['U', 'R', 'F', 'D', 'L', 'B'];

export const COLOR_PALETTE: Record<FaceId, ColorMeta> = {
  U: {
    id: 'U',
    nameVi: 'White',
    faceNameVi: 'Top (U)',
    hex: '#FFFFFF',
    textOnColor: '#0F172A',
    borderHex: '#CBD5E1',
  },
  R: {
    id: 'R',
    nameVi: 'Red',
    faceNameVi: 'Right (R)',
    hex: '#DC2626',
    textOnColor: '#FFFFFF',
    borderHex: '#B91C1C',
  },
  F: {
    id: 'F',
    nameVi: 'Green',
    faceNameVi: 'Front (F)',
    hex: '#16A34A',
    textOnColor: '#FFFFFF',
    borderHex: '#15803D',
  },
  D: {
    id: 'D',
    nameVi: 'Yellow',
    faceNameVi: 'Bottom (D)',
    hex: '#FACC15',
    textOnColor: '#0F172A',
    borderHex: '#CA8A04',
  },
  L: {
    id: 'L',
    nameVi: 'Orange',
    faceNameVi: 'Left (L)',
    hex: '#EA580C',
    textOnColor: '#FFFFFF',
    borderHex: '#C2410C',
  },
  B: {
    id: 'B',
    nameVi: 'Blue',
    faceNameVi: 'Back (B)',
    hex: '#2563EB',
    textOnColor: '#FFFFFF',
    borderHex: '#1D4ED8',
  },
};

export const BLANK_COLOR_HEX = '#CBD5E1';

export const CENTER_INDICES = new Set([4, 13, 22, 31, 40, 49]);

export function createSolvedStickers(): StickerColor[] {
  const arr: StickerColor[] = [];
  for (const face of FACE_ORDER) {
    for (let i = 0; i < 9; i++) {
      arr.push(face);
    }
  }
  return arr;
}

export function createBlankStickers(): StickerColor[] {
  const arr: StickerColor[] = [];
  for (let f = 0; f < 6; f++) {
    const face = FACE_ORDER[f];
    for (let i = 0; i < 9; i++) {
      arr.push(i === 4 ? face : 'X');
    }
  }
  return arr;
}

// Helper: cycle 4 elements clockwise: a -> b -> c -> d -> a
function cycle4(arr: StickerColor[], a: number, b: number, c: number, d: number) {
  const tmp = arr[d];
  arr[d] = arr[c];
  arr[c] = arr[b];
  arr[b] = arr[a];
  arr[a] = tmp;
}

function rotateFaceCW(arr: StickerColor[], offset: number) {
  // Corners: 0 -> 2 -> 8 -> 6
  cycle4(arr, offset + 0, offset + 2, offset + 8, offset + 6);
  // Edges: 1 -> 5 -> 7 -> 3
  cycle4(arr, offset + 1, offset + 5, offset + 7, offset + 3);
}

/**
 * Exact 54-sticker permutations matching Kociemba / cubejs facelet order:
 * U: 0..8, R: 9..17, F: 18..26, D: 27..35, L: 36..44, B: 45..53
 */
export function applyQuarterTurnCW(stickers: StickerColor[], face: FaceId): StickerColor[] {
  const s = [...stickers];
  switch (face) {
    case 'U':
      rotateFaceCW(s, 0);
      // F top (18,19,20) -> L top (36,37,38) -> B top (45,46,47) -> R top (9,10,11) -> F
      cycle4(s, 18, 36, 45, 9);
      cycle4(s, 19, 37, 46, 10);
      cycle4(s, 20, 38, 47, 11);
      break;
    case 'R':
      rotateFaceCW(s, 9);
      // U right (8,5,2) -> B left (45,48,51) -> D right (35,32,29) -> F right (26,23,20) -> U
      cycle4(s, 8, 45, 35, 26);
      cycle4(s, 5, 48, 32, 23);
      cycle4(s, 2, 51, 29, 20);
      break;
    case 'F':
      rotateFaceCW(s, 18);
      // U bottom (6,7,8) -> R left (9,12,15) -> D top (29,28,27) -> L right (44,41,38) -> U
      cycle4(s, 6, 9, 29, 44);
      cycle4(s, 7, 12, 28, 41);
      cycle4(s, 8, 15, 27, 38);
      break;
    case 'D':
      rotateFaceCW(s, 27);
      // F bottom (24,25,26) -> R bottom (15,16,17) -> B bottom (51,52,53) -> L bottom (42,43,44) -> F
      cycle4(s, 24, 15, 51, 42);
      cycle4(s, 25, 16, 52, 43);
      cycle4(s, 26, 17, 53, 44);
      break;
    case 'L':
      rotateFaceCW(s, 36);
      // U left (0,3,6) -> F left (18,21,24) -> D left (27,30,33) -> B right (53,50,47) -> U
      cycle4(s, 0, 18, 27, 53);
      cycle4(s, 3, 21, 30, 50);
      cycle4(s, 6, 24, 33, 47);
      break;
    case 'B':
      rotateFaceCW(s, 45);
      // U top (2,1,0) -> L left (36,39,42) -> D bottom (33,34,35) -> R right (17,14,11) -> U
      cycle4(s, 2, 36, 33, 17);
      cycle4(s, 1, 39, 34, 14);
      cycle4(s, 0, 42, 35, 11);
      break;
  }
  return s;
}

export function applyMove(stickers: StickerColor[], move: MoveNotation): StickerColor[] {
  const face = move[0] as FaceId;
  const suffix = move.slice(1);
  if (suffix === '') return applyQuarterTurnCW(stickers, face);
  if (suffix === '2') return applyQuarterTurnCW(applyQuarterTurnCW(stickers, face), face);
  // Prime (') = 3 clockwise turns
  return applyQuarterTurnCW(
    applyQuarterTurnCW(applyQuarterTurnCW(stickers, face), face),
    face,
  );
}

export function applyAlgorithm(stickers: StickerColor[], moves: MoveNotation[]): StickerColor[] {
  let curr = stickers;
  for (const m of moves) {
    curr = applyMove(curr, m);
  }
  return curr;
}

export function invertMove(move: MoveNotation): MoveNotation {
  const face = move[0] as FaceId;
  const suffix = move.slice(1);
  if (suffix === '2') return move;
  if (suffix === "'") return face;
  return `${face}'` as MoveNotation;
}

export function parseMoves(alg: string): MoveNotation[] {
  return alg
    .trim()
    .split(/\s+/)
    .filter((token): token is MoveNotation =>
      /^[URFDLB](['2])?$/.test(token),
    );
}

export function generateScrambleMoves(length = 20): MoveNotation[] {
  const faces: FaceId[] = ['U', 'R', 'F', 'D', 'L', 'B'];
  const suffixes = ['', "'", '2'];
  const opposite: Record<FaceId, FaceId> = {
    U: 'D', D: 'U',
    R: 'L', L: 'R',
    F: 'B', B: 'F',
  };
  const moves: MoveNotation[] = [];
  let prevFace: FaceId | null = null;
  let prevPrevFace: FaceId | null = null;

  for (let i = 0; i < length; i++) {
    const allowed = faces.filter((f) => {
      if (f === prevFace) return false;
      if (prevFace && opposite[prevFace] === f && prevPrevFace === f) return false;
      return true;
    });
    const face = allowed[Math.floor(Math.random() * allowed.length)];
    const suffix = suffixes[Math.floor(Math.random() * suffixes.length)];
    moves.push(`${face}${suffix}` as MoveNotation);
    prevPrevFace = prevFace;
    prevFace = face;
  }
  return moves;
}

export function isSolvedState(stickers: StickerColor[]): boolean {
  for (let f = 0; f < 6; f++) {
    const center = stickers[f * 9 + 4];
    if (center === 'X') return false;
    for (let i = 0; i < 9; i++) {
      if (stickers[f * 9 + i] !== center) return false;
    }
  }
  return true;
}

export function describeMoveVi(move: MoveNotation): string {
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
  if (suffix === '2') {
    return `Rotate ${faceNames[face]} 180°`;
  }
  if (suffix === "'") {
    return `Rotate ${faceNames[face]} counter-clockwise 90°`;
  }
  return `Rotate ${faceNames[face]} clockwise 90°`;
}

// --- Solvability Validation ---

const CORNER_FACELETS: [number, number, number][] = [
  [8, 9, 20],   // URF
  [6, 18, 38],  // UFL
  [0, 36, 47],  // ULB
  [2, 45, 11],  // UBR
  [29, 26, 15], // DFR
  [27, 44, 24], // DLF
  [33, 53, 42], // DBL
  [35, 17, 51], // DRB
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

const EDGE_FACELETS: [number, number][] = [
  [5, 10],  // UR
  [7, 19],  // UF
  [3, 37],  // UL
  [1, 46],  // UB
  [32, 16], // DR
  [28, 25], // DF
  [30, 43], // DL
  [34, 52], // DB
  [23, 12], // FR
  [21, 41], // FL
  [50, 39], // BL
  [48, 14], // BR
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

function permutationParity(perm: number[]): number {
  let swaps = 0;
  const visited = new Array(perm.length).fill(false);
  for (let i = 0; i < perm.length; i++) {
    if (!visited[i]) {
      let cycleLen = 0;
      let j = i;
      while (!visited[j]) {
        visited[j] = true;
        j = perm[j];
        cycleLen++;
      }
      if (cycleLen > 1) swaps += cycleLen - 1;
    }
  }
  return swaps % 2;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  faceletString?: string;
}

export function validateCubeState(stickers: StickerColor[]): ValidationResult {
  // 1. Check blanks
  const blankCount = stickers.filter((c) => c === 'X').length;
  if (blankCount > 0) {
    return {
      valid: false,
      error: `${blankCount} sticker(s) are still uncolored. Please fill all 54 stickers on the cube.`,
    };
  }

  // 2. Check color counts (9 per color)
  const counts: Record<FaceId, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const c of stickers) {
    if (c !== 'X') counts[c]++;
  }
  for (const face of FACE_ORDER) {
    if (counts[face] !== 9) {
      return {
        valid: false,
        error: `${COLOR_PALETTE[face].nameVi} currently has ${counts[face]} stickers (each color must have exactly 9).`,
      };
    }
  }

  // 3. Check centers are all distinct
  const centerColors = FACE_ORDER.map((_, idx) => stickers[idx * 9 + 4] as FaceId);
  if (new Set(centerColors).size !== 6) {
    return {
      valid: false,
      error: 'All 6 center stickers must have 6 distinct colors.',
    };
  }

  // Map each sticker's color to the canonical face defined by its center
  const colorToCanonicalFace: Record<FaceId, FaceId> = {} as Record<FaceId, FaceId>;
  FACE_ORDER.forEach((canonicalFace, idx) => {
    colorToCanonicalFace[centerColors[idx]] = canonicalFace;
  });

  const normalized: FaceId[] = stickers.map((c) => colorToCanonicalFace[c as FaceId]);

  // 4. Validate all 8 corners
  const cp = new Array<number>(8).fill(-1);
  const co = new Array<number>(8).fill(0);
  const seenCorners = new Set<number>();

  for (let i = 0; i < 8; i++) {
    const f = CORNER_FACELETS[i];
    const c0 = normalized[f[0]];
    const c1 = normalized[f[1]];
    const c2 = normalized[f[2]];

    // Find orientation where U or D sticker sits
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
        error: 'Invalid corner piece detected (missing White or Yellow sticker). Please check the corners.',
      };
    }

    const col0 = normalized[f[ori]];
    const col1 = normalized[f[(ori + 1) % 3]];
    const col2 = normalized[f[(ori + 2) % 3]];

    let match = -1;
    for (let j = 0; j < 8; j++) {
      if (
        CORNER_COLORS[j][0] === col0 &&
        CORNER_COLORS[j][1] === col1 &&
        CORNER_COLORS[j][2] === col2
      ) {
        match = j;
        break;
      }
    }

    if (match === -1) {
      return {
        valid: false,
        error: `Corner (${COLOR_PALETTE[c0].nameVi} - ${COLOR_PALETTE[c1].nameVi} - ${COLOR_PALETTE[c2].nameVi}) does not exist on a standard Rubik's Cube.`,
      };
    }
    if (seenCorners.has(match)) {
      return {
        valid: false,
        error: 'Duplicate corner piece detected. Please recheck your sticker colors.',
      };
    }
    seenCorners.add(match);
    cp[i] = match;
    co[i] = ori;
  }

  // 5. Validate corner twist parity
  const twistSum = co.reduce((acc, v) => acc + v, 0);
  if (twistSum % 3 !== 0) {
    return {
      valid: false,
      error: 'Corner twist parity error: At least one corner is twisted in a physically unsolvable orientation.',
    };
  }

  // 6. Validate all 12 edges
  const ep = new Array<number>(12).fill(-1);
  const eo = new Array<number>(12).fill(0);
  const seenEdges = new Set<number>();

  for (let i = 0; i < 12; i++) {
    const f = EDGE_FACELETS[i];
    const c0 = normalized[f[0]];
    const c1 = normalized[f[1]];

    let match = -1;
    let ori = 0;
    for (let j = 0; j < 12; j++) {
      if (EDGE_COLORS[j][0] === c0 && EDGE_COLORS[j][1] === c1) {
        match = j;
        ori = 0;
        break;
      }
      if (EDGE_COLORS[j][0] === c1 && EDGE_COLORS[j][1] === c0) {
        match = j;
        ori = 1;
        break;
      }
    }

    if (match === -1) {
      return {
        valid: false,
        error: `Edge (${COLOR_PALETTE[c0].nameVi} - ${COLOR_PALETTE[c1].nameVi}) does not exist on a standard Rubik's Cube.`,
      };
    }
    if (seenEdges.has(match)) {
      return {
        valid: false,
        error: 'Duplicate edge piece detected. Please recheck your sticker colors.',
      };
    }
    seenEdges.add(match);
    ep[i] = match;
    eo[i] = ori;
  }

  // 7. Validate edge flip parity
  const flipSum = eo.reduce((acc, v) => acc + v, 0);
  if (flipSum % 2 !== 0) {
    return {
      valid: false,
      error: 'Edge flip parity error: An edge piece is flipped, making this state unsolvable.',
    };
  }

  // 8. Validate permutation parity (corner parity === edge parity)
  if (permutationParity(cp) !== permutationParity(ep)) {
    return {
      valid: false,
      error: 'Permutation parity error: Two corners or two edges are swapped (must be physically reassembled to solve).',
    };
  }

  return {
    valid: true,
    faceletString: normalized.join(''),
  };
}

export interface CubePattern {
  id: string;
  nameVi: string;
  subtitleVi: string;
  moves: MoveNotation[];
}

export const FAMOUS_PATTERNS: CubePattern[] = [
  {
    id: 'checkerboard',
    nameVi: 'Checkerboard',
    subtitleVi: 'Symmetric alternating pattern on all 6 faces',
    moves: parseMoves('U2 D2 R2 L2 F2 B2'),
  },
  {
    id: 'cube-in-cube',
    nameVi: 'Cube in a Cube',
    subtitleVi: 'Nested 3D inner-cube illusion',
    moves: parseMoves("F L F U' R U F2 L2 U' L' B D' B' L2 U"),
  },
  {
    id: 'six-spots',
    nameVi: 'Six Spots',
    subtitleVi: 'Cycles all 6 center stickers',
    moves: parseMoves("U D' R L' F B' U D'"),
  },
  {
    id: 'superflip',
    nameVi: 'Superflip',
    subtitleVi: 'Flips all 12 edge pieces in place',
    moves: parseMoves("U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2"),
  },
];
