export interface SolutionPhase {
  name: string;
  start: number;
  count: number;
}

export interface SolveResult<M extends string = string> {
  moves: M[];
  phases: SolutionPhase[];
}

export function buildPhasedSolution<M extends string>(
  rawPhases: { name: string; moves: M[] }[],
  simplifyFn: (seq: M[]) => M[],
): SolveResult<M> {
  const moves: M[] = [];
  const phases: SolutionPhase[] = [];
  for (const phase of rawPhases) {
    const simplified = simplifyFn(phase.moves);
    if (simplified.length === 0) continue;
    phases.push({
      name: phase.name,
      start: moves.length,
      count: simplified.length,
    });
    moves.push(...simplified);
  }
  return { moves, phases };
}
