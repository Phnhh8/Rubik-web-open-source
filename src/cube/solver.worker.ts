import Cube from 'cubejs';
import { StickerColor } from './cubeModel';
import { solve2x2PhasedFromStickers } from './cube2x2';
import { solve3x3PhasedFromStickers } from './cube3x3Solver';
import { solve5x5PhasedFromStickers } from './cube5x5';
import { solveNxNPhasedFromStickers } from './cubeNxN';
import { solveGhostCubePhasedFromStickers } from './ghostCube';
import { HelicopterColor, solveHelicopterPhasedFromStickers } from './helicopterCube';
import { MegaminxColor, solveMegaminxPhasedFromStickers } from './megaminx';
import { PyraminxColor, solvePyraminxPhasedFromStickers } from './pyraminx';
import { PuzzleType } from './puzzleTypes';

let initialized3x3 = false;

function ensure3x3Initialized() {
  if (!initialized3x3) {
    Cube.initSolver();
    initialized3x3 = true;
  }
}

interface WorkerRequest {
  id: number;
  type: 'init' | 'solve';
  puzzle?: PuzzleType;
  stickers?: (StickerColor | PyraminxColor | MegaminxColor)[];
  centerOri?: [number, number, number, number, number, number];
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, type, puzzle = '3x3', stickers, centerOri } = event.data;
  try {
    if (type === 'init') {
      ensure3x3Initialized();
      self.postMessage({ id, ok: true, ready: true });
      return;
    }

    if (type === 'solve' && stickers) {
      if (puzzle === '2x2') {
        const res = solve2x2PhasedFromStickers(stickers as StickerColor[]);
        self.postMessage({ id, ok: true, moves: res.moves, phases: res.phases });
        return;
      }

      if (puzzle === 'pyraminx') {
        const res = solvePyraminxPhasedFromStickers(stickers as PyraminxColor[]);
        self.postMessage({ id, ok: true, moves: res.moves, phases: res.phases });
        return;
      }

      if (puzzle === '5x5') {
        ensure3x3Initialized();
        const res = solve5x5PhasedFromStickers(stickers as StickerColor[]);
        self.postMessage({ id, ok: true, moves: res.moves, phases: res.phases });
        return;
      }

      if (puzzle === '4x4' || puzzle === '6x6' || puzzle === '7x7') {
        ensure3x3Initialized();
        const n = puzzle === '4x4' ? 4 : puzzle === '6x6' ? 6 : 7;
        const res = solveNxNPhasedFromStickers(n, stickers as StickerColor[]);
        self.postMessage({ id, ok: true, moves: res.moves, phases: res.phases });
        return;
      }

      if (puzzle === 'ghost') {
        ensure3x3Initialized();
        const res = solveGhostCubePhasedFromStickers(
          stickers as StickerColor[],
          centerOri ?? [0, 0, 0, 0, 0, 0],
        );
        self.postMessage({ id, ok: true, moves: res.moves, phases: res.phases });
        return;
      }

      if (puzzle === 'megaminx') {
        const res = solveMegaminxPhasedFromStickers(stickers as MegaminxColor[]);
        self.postMessage({ id, ok: true, moves: res.moves, phases: res.phases });
        return;
      }

      if (puzzle === 'helicopter') {
        const res = solveHelicopterPhasedFromStickers(stickers as HelicopterColor[]);
        self.postMessage({ id, ok: true, moves: res.moves, phases: res.phases });
        return;
      }

      // Default: 3x3
      ensure3x3Initialized();
      const res = solve3x3PhasedFromStickers(stickers as StickerColor[]);
      self.postMessage({ id, ok: true, moves: res.moves, phases: res.phases });
    }
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : 'Unknown error occurred while solving.',
    });
  }
};
