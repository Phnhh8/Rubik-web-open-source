import { StickerColor } from './cubeModel';
import { MegaminxColor } from './megaminx';
import { PyraminxColor } from './pyraminx';

export type PuzzleType =
  | '2x2'
  | '3x3'
  | '4x4'
  | '5x5'
  | '6x6'
  | '7x7'
  | 'ghost'
  | 'pyraminx'
  | 'megaminx'
  | 'helicopter';

export type AnySticker = StickerColor | PyraminxColor | MegaminxColor;
export type { SolutionPhase, SolveResult } from './solutionTypes';
export { buildPhasedSolution } from './solutionTypes';

export interface PuzzleMeta {
  id: PuzzleType;
  label: string;
  shortLabel: string;
  titleVi: string;
  subtitleVi: string;
  stickerCount: number;
  perColorCount: number;
}

export const PUZZLE_LIST: PuzzleMeta[] = [
  {
    id: '2x2',
    label: '2x2 Cube',
    shortLabel: '2x2',
    titleVi: 'Online 2x2 Cube Solver',
    subtitleVi: 'Paint all 24 stickers on the 2D net or click directly on the 3D model to find an optimal solution in 11 moves or fewer.',
    stickerCount: 24,
    perColorCount: 4,
  },
  {
    id: '3x3',
    label: '3x3 Cube',
    shortLabel: '3x3',
    titleVi: 'Online 3x3 Rubik\'s Cube Solver',
    subtitleVi: 'Color the cube to match your real puzzle on the 2D net or 3D model, then follow the optimal step-by-step solution.',
    stickerCount: 54,
    perColorCount: 9,
  },
  {
    id: '4x4',
    label: '4x4 Cube',
    shortLabel: '4x4',
    titleVi: 'Online 4x4 Rubik\'s Revenge Solver',
    subtitleVi: 'Enter all 96 stickers (no fixed centers). Automatically groups all 6 centers, pairs 12 edge pairs, and resolves OLL/PLL parity.',
    stickerCount: 96,
    perColorCount: 16,
  },
  {
    id: '5x5',
    label: '5x5 Cube',
    shortLabel: '5x5',
    titleVi: 'Online 5x5 Professor\'s Cube Solver',
    subtitleVi: 'Enter all 150 stickers on the 5x5 cube. Automatically solves all 6 center clusters, pairs 12 wing edges, and finishes like a 3x3.',
    stickerCount: 150,
    perColorCount: 25,
  },
  {
    id: '6x6',
    label: '6x6 Cube',
    shortLabel: '6x6',
    titleVi: 'Online 6x6 Cube Solver',
    subtitleVi: 'Enter all 216 stickers on the 6x6 cube. Automatically solves 4 center orbits, 2 wing-edge orbits, and all even-cube parity cases.',
    stickerCount: 216,
    perColorCount: 36,
  },
  {
    id: '7x7',
    label: '7x7 Cube',
    shortLabel: '7x7',
    titleVi: 'Online 7x7 Cube Solver',
    subtitleVi: 'Enter all 294 stickers on the 7x7 cube. Solves 6 center orbits (144 movable centers), pairs inner/outer wings to midges, and reduces to 3x3.',
    stickerCount: 294,
    perColorCount: 49,
  },
  {
    id: 'ghost',
    label: 'Ghost Cube',
    shortLabel: 'Ghost',
    titleVi: 'Online 3D Ghost Cube Solver',
    subtitleVi: 'Asymmetric diagonally sliced 3x3 shape mod. Restores all 54 pieces and aligns all 6 center orientations so the cube closes cleanly.',
    stickerCount: 54,
    perColorCount: 9,
  },
  {
    id: 'pyraminx',
    label: 'Pyraminx',
    shortLabel: 'Pyraminx',
    titleVi: 'Online Pyraminx Solver',
    subtitleVi: 'Paint all 36 triangular stickers across the 4 pyramid faces to compute the shortest step-by-step solution.',
    stickerCount: 36,
    perColorCount: 9,
  },
  {
    id: 'megaminx',
    label: 'Megaminx',
    shortLabel: 'Megaminx',
    titleVi: 'Online 12-Face Megaminx Solver',
    subtitleVi: 'Paint all 132 stickers across 12 pentagonal faces, validate physical solvability, and play back 72° turns step by step.',
    stickerCount: 132,
    perColorCount: 11,
  },
  {
    id: 'helicopter',
    label: 'Helicopter Cube',
    shortLabel: 'Helicopter',
    titleVi: 'Online Helicopter Cube Solver',
    subtitleVi: '12-axis edge-turning cube with 48 triangles (8 corners and 24 center petals). Checks petal-orbit parity and solves back to square.',
    stickerCount: 48,
    perColorCount: 8,
  },
];
