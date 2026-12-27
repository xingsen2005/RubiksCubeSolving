declare module "cubejs" {
  export interface CubeJSON {
    center: number[];
    cp: number[];
    co: number[];
    ep: number[];
    eo: number[];
  }

  export default class Cube {
    constructor(state?: Cube | CubeJSON);
    static fromString(state: string): Cube;
    static random(): Cube;
    static inverse(algorithm: string | number | number[]): string | number | number[];
    static initSolver(): void;
    static scramble(): string;
    init(state: Cube | CubeJSON): void;
    identity(): void;
    move(algorithm: string): void;
    isSolved(): boolean;
    asString(): string;
    toJSON(): CubeJSON;
    clone(): Cube;
    randomize(): void;
    solve(maxDepth?: number): string;
  }
}
