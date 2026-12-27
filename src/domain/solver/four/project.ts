import {
  FACES,
  type Color,
  type Face,
  type SolverMove,
  type Turn,
} from "../../cube/types";
import {
  faceletIndexAtPositionNormal,
  geometryFor,
  type Vec3,
} from "../../cube/geometry";
import { applyTurns } from "../../cube/moves";
import { isSolvedFacelets } from "../../cube/state";
import { analyze3Normalized } from "../../validation/analysis3";
import {
  ensureKociemba,
  solve3Normalized,
} from "../kociemba";
import {
  allEdgesPaired,
  centersSolved,
  turnSequence,
} from "./shared";

const OLL_PARITY = "Rw2 B2 U2 Lw U2 Rw' U2 Rw U2 F2 Rw F2 Lw' B2 Rw2";
const PLL_PARITY = "Rw2 R2 U2 Rw2 R2 Uw2 Rw2 R2 Uw2 U2";

function coord3To4(value: number): number {
  if (value === 2) return 3;
  if (value === -2) return -3;
  return 1;
}

function mapPoint(point: Vec3): Vec3 {
  return [coord3To4(point[0]), coord3To4(point[1]), coord3To4(point[2])];
}

/**
 * Project a reduced 4×4 into a normalized 3×3 facelet string.
 * Centers are assumed solved; corner/edge representatives are selected
 * deterministically from the matching outer layers.
 */
export function projectTo3x3Normalized(
  facelets: readonly Color[],
  scheme: Record<Face, Color>,
): Face[] {
  const colorToFace = new Map<Color, Face>();
  for (const face of FACES) colorToFace.set(scheme[face], face);
  const source = geometryFor(3).facelets;
  const result: Face[] = [];

  for (const virtual of source) {
    const point = mapPoint(virtual.position);
    const actualIndex = faceletIndexAtPositionNormal(
      4,
      point,
      virtual.normal,
    );
    if (actualIndex === undefined) {
      throw new Error(
        `Could not map virtual 3x3 facelet ${virtual.face}${virtual.row}${virtual.col}`,
      );
    }
    const color = facelets[actualIndex];
    const face = colorToFace.get(color);
    if (!face) throw new Error(`Color ${color} is not in the inferred scheme`);
    result.push(face);
  }

  return result;
}

function parseTurns(algorithm: string): Turn[] {
  return algorithm
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const match = /^([URFDLB])(w)?(2)?(')?$/.exec(token);
      if (!match) throw new Error(`Bad parity move ${token}`);
      return {
        face: match[1] as Face,
        layers: match[2] ? [0, 1] : [0],
        turns: match[3] ? 2 : match[4] ? -1 : 1,
      } as Turn;
    });
}

const OLL_TURNS = parseTurns(OLL_PARITY);
const PLL_TURNS = parseTurns(PLL_PARITY);

function appendMoves(
  moves: SolverMove[],
  turns: readonly Turn[],
  sequenceId: string,
  phase: "parity" | "threeByThree",
): void {
  for (const turn of turnSequence(turns)) {
    moves.push({ turn, phase, sequenceId });
  }
}

export async function solveReduced3x3(
  facelets: readonly Color[],
  scheme: Record<Face, Color>,
  startingMoves: SolverMove[],
): Promise<{ facelets: Color[]; moves: SolverMove[] }> {
  if (!centersSolved(facelets, scheme)) {
    throw new Error("降阶阶段开始时中心块未完成");
  }
  if (!allEdgesPaired(facelets)) {
    throw new Error("降阶阶段开始时棱块未全部配对");
  }

  await ensureKociemba();
  let current = facelets.slice();
  const moves = [...startingMoves];
  let parityApplied = 0;

  for (let iteration = 0; iteration < 4; iteration += 1) {
    const virtual = projectTo3x3Normalized(current, scheme);
    const analysis = analyze3Normalized(virtual);

    if (analysis.flags.invalidPieces || analysis.flags.cornerTwist) {
      throw new Error(
        analysis.issues[0]?.message ?? "虚拟 3×3 状态不合法",
      );
    }

    if (analysis.flags.edgeFlip) {
      parityApplied += 1;
      appendMoves(moves, OLL_TURNS, `parity-oll-${parityApplied}`, "parity");
      current = applyTurns(current as Color[], 4, OLL_TURNS);
      if (!centersSolved(current, scheme) || !allEdgesPaired(current)) {
        throw new Error("OLL 奇偶修正破坏了中心块或棱块配对");
      }
      continue;
    }

    if (analysis.flags.permutationParity) {
      parityApplied += 1;
      appendMoves(moves, PLL_TURNS, `parity-pll-${parityApplied}`, "parity");
      current = applyTurns(current as Color[], 4, PLL_TURNS);
      if (!centersSolved(current, scheme) || !allEdgesPaired(current)) {
        throw new Error("PLL 奇偶修正破坏了中心块或棱块配对");
      }
      continue;
    }

    if (!analysis.ok) {
      throw new Error(analysis.issues[0]?.message ?? "虚拟 3×3 状态不合法");
    }

    if (!centersSolved(current, scheme) || !allEdgesPaired(current)) {
      throw new Error("奇偶修正破坏了中心块或棱块配对");
    }

    const solution = solve3Normalized(virtual);
    for (const turn of solution.turns) {
      current = applyTurns(current, 4, [turn]);
      moves.push({
        turn,
        phase: "threeByThree",
        sequenceId: "kociemba",
      });
    }

    if (!isSolvedFacelets(current, 4)) {
      throw new Error("三阶阶段完成后魔方未还原");
    }
    return { facelets: current, moves };
  }

  throw new Error("奇偶修正次数过多，仍无法进入三阶阶段");
}

export function parityAlgorithms(): { oll: Turn[]; pll: Turn[] } {
  return {
    oll: OLL_TURNS.map((turn) => ({ ...turn, layers: [...turn.layers] })),
    pll: PLL_TURNS.map((turn) => ({ ...turn, layers: [...turn.layers] })),
  };
}
