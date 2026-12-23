declare module 'cubejs' {
  class Cube {
    constructor(other?: unknown);
    static initSolver(): void;
    static fromString(facelets: string): Cube;
    static random(): Cube;
    static scramble(): string;
    static inverse(alg: string): string;
    asString(): string;
    isSolved(): boolean;
    move(alg: string): this;
    solve(maxDepth?: number): string;
    clone(): Cube;
  }
  export default Cube;
}
