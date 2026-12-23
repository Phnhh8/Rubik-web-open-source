import SolverWorker from './solver.worker.ts?worker';
import { AnySticker, PuzzleType } from './puzzleTypes';
import { SolutionPhase, SolveResult } from './solutionTypes';

interface PendingRequest {
  resolve: (result: SolveResult<string>) => void;
  reject: (reason: Error) => void;
}

class CubeSolverClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();
  private readyPromise: Promise<void> | null = null;

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new SolverWorker();
      this.worker.onmessage = (
        event: MessageEvent<{
          id: number;
          ok: boolean;
          moves?: string[];
          phases?: SolutionPhase[];
          error?: string;
        }>,
      ) => {
        const { id, ok, moves, phases, error } = event.data;
        const req = this.pending.get(id);
        if (!req) return;
        this.pending.delete(id);
        if (ok) {
          req.resolve({ moves: moves ?? [], phases: phases ?? [] });
        } else {
          req.reject(new Error(error ?? 'Unable to solve this cube state.'));
        }
      };
      this.worker.onerror = (err) => {
        for (const [, req] of this.pending) {
          req.reject(new Error(err.message || 'Solver worker encountered an error.'));
        }
        this.pending.clear();
      };
    }
    return this.worker;
  }

  warmup(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = new Promise<void>((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, {
        resolve: () => resolve(),
        reject,
      });
      this.getWorker().postMessage({ id, type: 'init' });
    });
    return this.readyPromise;
  }

  solvePuzzle(
    puzzle: PuzzleType,
    stickers: AnySticker[],
    centerOri?: [number, number, number, number, number, number],
  ): Promise<SolveResult<string>> {
    return new Promise<SolveResult<string>>((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.getWorker().postMessage({ id, type: 'solve', puzzle, stickers, centerOri });
    });
  }
}

export const solverClient = new CubeSolverClient();
