import Cube from 'cubejs';
import {
  isSolvedState,
  MoveNotation,
  parseMoves,
  StickerColor,
  validateCubeState,
} from './cubeModel';
import { buildPhasedSolution, SolveResult } from './solutionTypes';

function isG1Move(move: MoveNotation): boolean {
  const f = move[0];
  if (f === 'U' || f === 'D') return true;
  return move.endsWith('2');
}

export function solve3x3PhasedFromStickers(
  stickers: StickerColor[],
): SolveResult<MoveNotation> {
  if (isSolvedState(stickers)) return { moves: [], phases: [] };

  const val = validateCubeState(stickers);
  if (!val.valid || !val.faceletString) {
    throw new Error(val.error ?? "Invalid 3x3 Rubik's Cube state.");
  }

  const cube = Cube.fromString(val.faceletString);
  if (cube.isSolved()) return { moves: [], phases: [] };

  const moves = parseMoves(cube.solve());
  let g1Start = moves.length;
  while (g1Start > 0 && isG1Move(moves[g1Start - 1])) {
    g1Start--;
  }

  if (g1Start === 0 || g1Start === moves.length) {
    return buildPhasedSolution([{ name: 'Kociemba Finish', moves }], (s) => s);
  }

  return buildPhasedSolution(
    [
      { name: 'Phase 1 · G1 Reduction', moves: moves.slice(0, g1Start) },
      { name: 'Phase 2 · G1 Finish', moves: moves.slice(g1Start) },
    ],
    (s) => s,
  );
}
