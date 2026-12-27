import {
  FACES,
  type Color,
  type CubeState,
  type Face,
  type Order,
  type Solution,
  type SolveStep,
  type SolverMove,
} from "../cube/types";
import {
  applyTurns,
  formatAlgorithm,
} from "../cube/moves";
import { describeTurn, descriptionForPhase } from "../cube/describe";
import { faceletColor, isSolvedFacelets } from "../cube/state";
import { validate3 } from "../validation/validate3";
import { validate4 } from "../validation/validate4";
import { ensureKociemba, solve3Normalized } from "./kociemba";
import { solveCenters4 } from "./four/centers";
import { solveEdges4 } from "./four/edges";
import { solveReduced3x3 } from "./four/project";
import type { ValidationIssue } from "../validation/types";

export type SolverProgressStage =
  | "validating"
  | "centers"
  | "edges"
  | "parity"
  | "threeByThree"
  | "verifying";

export interface SolverProgress {
  stage: SolverProgressStage;
  label: string;
}

export class SolverError extends Error {
  readonly issues: ValidationIssue[];

  constructor(message: string, issues: ValidationIssue[] = []) {
    super(message);
    this.name = "SolverError";
    this.issues = issues;
  }
}

export interface SolverOptions {
  onProgress?: (progress: SolverProgress) => void;
}

function normalize3(facelets: readonly Color[]): Face[] {
  const colorToFace = new Map<Color, Face>();
  for (const face of FACES) {
    colorToFace.set(faceletColor(facelets, 3, face, 1, 1), face);
  }
  return facelets.map((color) => {
    const face = colorToFace.get(color);
    if (!face) throw new SolverError("3×3 中心块颜色不完整");
    return face;
  });
}

function simplifySolverMoves(moves: readonly SolverMove[]): SolverMove[] {
  const result: SolverMove[] = [];
  for (const move of moves) {
    const prev = result[result.length - 1];
    const sameLayers =
      prev &&
      prev.turn.face === move.turn.face &&
      prev.turn.layers.length === move.turn.layers.length &&
      prev.turn.layers.every((layer) => move.turn.layers.includes(layer));
    if (!prev || !sameLayers) {
      result.push({
        ...move,
        turn: { ...move.turn, layers: [...move.turn.layers] },
      });
      continue;
    }
    const total =
      (((prev.turn.turns === -1 ? 3 : prev.turn.turns) +
        (move.turn.turns === -1 ? 3 : move.turn.turns)) %
        4 +
        4) %
      4;
    result.pop();
    if (total !== 0) {
      result.push({
        ...prev,
        turn: {
          face: move.turn.face,
          layers: [...move.turn.layers],
          turns: total === 3 ? -1 : (total as 1 | 2),
        },
      });
    }
  }
  return result;
}

function toSteps(
  order: Order,
  moves: readonly SolverMove[],
): SolveStep[] {
  return moves.map((move, index) => {
    const description = describeTurn(move.turn, order, move.phase);
    return {
      ...move,
      id: `step-${index + 1}`,
      index: index + 1,
      notation: description.notation,
      faceLabel: description.faceLabel,
      layerLabel: description.layerLabel,
      directionLabel: description.directionLabel,
      phaseLabel: description.phaseLabel,
      description: descriptionForPhase(
        move.turn,
        order,
        move.phase,
      ),
    };
  });
}

function ensureNotSolved(state: CubeState): void {
  if (isSolvedFacelets(state.facelets, state.order)) {
    throw new SolverError("魔方已经还原，无需生成步骤。");
  }
}

async function solve3(
  state: CubeState,
  options: SolverOptions,
): Promise<Solution> {
  options.onProgress?.({ stage: "validating", label: "正在校验 3×3 状态" });
  const validation = validate3(state.facelets);
  if (!validation.ok) {
    throw new SolverError("当前 3×3 状态不合法", validation.issues);
  }

  options.onProgress?.({ stage: "threeByThree", label: "正在计算快速解法" });
  await ensureKociemba();
  const normalized = normalize3(state.facelets);
  const solution = solve3Normalized(normalized);
  const candidate: SolverMove[] = solution.turns.map((turn, index) => ({
    turn,
    phase: "threeByThree",
    sequenceId: `kociemba-${index + 1}`,
  }));
  const simplified = simplifySolverMoves(candidate);
  const turns = simplified.map((move) => move.turn);
  const final = applyTurns(state.facelets as Color[], 3, turns);

  options.onProgress?.({ stage: "verifying", label: "正在验证还原步骤" });
  if (!isSolvedFacelets(final, 3)) {
    throw new SolverError("内部错误：生成的 3×3 步骤未能还原魔方。");
  }

  return {
    method: "Kociemba 两阶段快速解法",
    baseFacelets: state.facelets.slice(),
    steps: toSteps(3, simplified),
  };
}

async function solve4(
  state: CubeState,
  options: SolverOptions,
): Promise<Solution> {
  options.onProgress?.({ stage: "validating", label: "正在校验 4×4 状态" });
  const validation = validate4(state.facelets);
  if (!validation.ok || !validation.scheme) {
    throw new SolverError("当前 4×4 状态不合法", validation.issues);
  }
  const scheme = validation.scheme;

  options.onProgress?.({ stage: "centers", label: "正在归位中心块" });
  let centers: ReturnType<typeof solveCenters4>;
  let edges: ReturnType<typeof solveEdges4>;
  try {
    centers = solveCenters4(state.facelets, scheme);
    options.onProgress?.({ stage: "edges", label: "正在配对棱块" });
    edges = solveEdges4(centers.facelets, scheme);
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : "降阶搜索未完成";
    throw new SolverError(
      `颜色数量与块结构已通过校验，但 4×4 降阶未能完成：${detail}。` +
        "该状态可能是不可达的，也可能超出了当前降阶求解器的搜索范围。",
    );
  }

  options.onProgress?.({ stage: "parity", label: "正在检查奇偶并进入三阶阶段" });
  const reduced = await solveReduced3x3(edges.facelets, scheme, [
    ...centers.moves,
    ...edges.moves,
  ]);

  const simplified = simplifySolverMoves(reduced.moves);
  const turns = simplified.map((move) => move.turn);

  options.onProgress?.({ stage: "verifying", label: "正在验证完整还原步骤" });
  const final = applyTurns(state.facelets as Color[], 4, turns);
  if (!isSolvedFacelets(final, 4)) {
    throw new SolverError("内部错误：生成的 4×4 步骤未能还原魔方。");
  }

  return {
    method: "降阶法 + Kociemba 三阶阶段",
    baseFacelets: state.facelets.slice(),
    steps: toSteps(4, simplified),
  };
}

export async function solveCube(
  state: CubeState,
  options: SolverOptions = {},
): Promise<Solution> {
  ensureNotSolved(state);
  const solution =
    state.order === 3
      ? await solve3(state, options)
      : await solve4(state, options);
  options.onProgress?.({ stage: "verifying", label: "还原步骤已生成" });
  return solution;
}

export function solutionNotation(solution: Solution): string {
  return formatAlgorithm(solution.steps.map((step) => step.turn));
}
