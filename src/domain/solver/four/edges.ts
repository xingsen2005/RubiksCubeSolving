import {
  type Color,
  type Face,
  type SolverMove,
  type Turn,
} from "../../cube/types";
import { applyTurns, formatAlgorithm, parseAlgorithm } from "../../cube/moves";
import {
  allEdgesPaired,
  centersSolved,
  pairedDedgeCount,
} from "./shared";

const FLIP = "R U R' F R' F' R";
const FLIP_LEFT = "L' U' L F' L F L'";

function wrap(slice: string, inner: string): string {
  const inverse = slice.endsWith("'") ? slice.slice(0, -1) : `${slice}'`;
  return `${slice} ${inner} ${inverse}`;
}

const PAIRING_ALGORITHMS: { name: string; algorithm: Turn[] }[] = [];
for (const slice of ["Uw", "Uw'", "Dw", "Dw'", "Rw", "Rw'", "Lw", "Lw'"]) {
  PAIRING_ALGORITHMS.push({
    name: `${slice} pairing`,
    algorithm: parseAlgorithm(wrap(slice, FLIP), 4),
  });
  PAIRING_ALGORITHMS.push({
    name: `${slice} pairing (mirror)`,
    algorithm: parseAlgorithm(wrap(slice, FLIP_LEFT), 4),
  });
}
PAIRING_ALGORITHMS.push(
  {
    name: "Dw pairing",
    algorithm: parseAlgorithm("Dw R F' U R' F Dw'", 4),
  },
  {
    name: "Dw pairing (mirror)",
    algorithm: parseAlgorithm("Dw' L' F U' L F' Dw", 4),
  },
  {
    name: "Uw pairing",
    algorithm: parseAlgorithm("Uw R U R' F R' F' R Uw'", 4),
  },
  {
    name: "Uw pairing (mirror)",
    algorithm: parseAlgorithm("Uw' L' U' L F' L F L' Uw", 4),
  },
);

const OUTER_FACES: Face[] = ["U", "R", "F", "D", "L", "B"];
const OUTER_MOVES: Turn[] = [];
for (const face of OUTER_FACES) {
  for (const turns of [1, -1, 2] as const) {
    OUTER_MOVES.push({ face, layers: [0], turns });
  }
}

function setupSequences(maxDepth: number): Turn[][] {
  const result: Turn[][] = [[]];
  let frontier: Turn[][] = [[]];
  for (let depth = 1; depth <= maxDepth; depth += 1) {
    const next: Turn[][] = [];
    for (const prefix of frontier) {
      const last = prefix[prefix.length - 1];
      for (const move of OUTER_MOVES) {
        if (last && last.face === move.face) continue;
        next.push([...prefix, move]);
      }
    }
    result.push(...next);
    frontier = next;
  }
  return result;
}

const SETUPS_BY_DEPTH = [
  setupSequences(0),
  setupSequences(1),
  setupSequences(2),
  setupSequences(3),
];

function centersAreSolved(
  facelets: readonly Color[],
  scheme: Record<Face, Color>,
): boolean {
  return centersSolved(facelets, scheme);
}

interface FoundEdgeSequence {
  moves: Turn[];
  name: string;
}

function findEdgeSequence(
  facelets: readonly Color[],
  scheme: Record<Face, Color>,
  basePaired: number,
  maxSetupDepth: number,
): FoundEdgeSequence | null {
  for (let depth = 0; depth <= maxSetupDepth; depth += 1) {
    for (const setup of SETUPS_BY_DEPTH[depth]) {
      const setupState = setup.length
        ? applyTurns(facelets as Color[], 4, setup)
        : (facelets as Color[]);
      for (const candidate of PAIRING_ALGORITHMS) {
        const result = applyTurns(setupState, 4, candidate.algorithm);
        if (
          pairedDedgeCount(result) > basePaired &&
          centersAreSolved(result, scheme)
        ) {
          return {
            moves: [...setup, ...candidate.algorithm],
            name: candidate.name,
          };
        }
      }
    }
  }
  return null;
}

export interface EdgesResult {
  facelets: Color[];
  moves: SolverMove[];
}

export function solveEdges4(
  facelets: readonly Color[],
  scheme: Record<Face, Color>,
): EdgesResult {
  let current = facelets.slice();
  let paired = pairedDedgeCount(current);
  const moves: SolverMove[] = [];
  let guard = 0;
  let sequence = 0;

  while (paired < 12 && guard < 80) {
    guard += 1;
    const found =
      findEdgeSequence(current, scheme, paired, 2) ??
      findEdgeSequence(current, scheme, paired, 3);
    if (!found) {
      throw new Error(
        `无法继续配对棱块（${paired}/12）。状态可能不可达，或需要更深的 setup。`,
      );
    }
    sequence += 1;
    const sequenceId = `edges-${sequence}`;
    for (const turn of found.moves) {
      current = applyTurns(current, 4, [turn]);
      moves.push({ turn, phase: "edges", sequenceId });
    }
    const nextPaired = pairedDedgeCount(current);
    if (nextPaired <= paired) {
      throw new Error("棱块配对搜索没有推进");
    }
    paired = nextPaired;
  }

  if (guard >= 80) throw new Error("棱块配对超过步数限制");
  if (!allEdgesPaired(current)) throw new Error("棱块未全部配对");
  if (!centersAreSolved(current, scheme)) throw new Error("棱块配对破坏了中心块");

  return { facelets: current, moves };
}

export function pairingAlgorithmNames(): string[] {
  return PAIRING_ALGORITHMS.map((item) => item.name);
}

export function pairedCountForDebug(facelets: readonly Color[]): number {
  return pairedDedgeCount(facelets);
}

export function algText(turns: readonly Turn[]): string {
  return formatAlgorithm(turns);
}
