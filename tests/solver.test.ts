import { describe, expect, it } from "vitest";
import { applyTurns } from "../src/domain/cube/moves";
import { isSolvedFacelets, solvedFacelets } from "../src/domain/cube/state";
import type { Order } from "../src/domain/cube/types";
import { projectTo3x3Normalized } from "../src/domain/solver/four/project";
import { solveCube } from "../src/domain/solver/solve";
import { validate4 } from "../src/domain/validation/validate4";
import { scrambledFacelets } from "./helpers";
import type { Color } from "../src/domain/cube/types";

async function checkRandom(order: Order, count: number): Promise<void> {
  for (let i = 0; i < count; i += 1) {
    const facelets = scrambledFacelets(order, 1000 + i + order * 100);
    const solution = await solveCube({ order, facelets });
    expect(solution.steps.length).toBeGreaterThan(0);
    expect(solution.steps.every((step) => step.index > 0)).toBe(true);
    const result = applyTurns(
      facelets,
      order,
      solution.steps.map((step) => step.turn),
    );
    expect(isSolvedFacelets(result, order)).toBe(true);
  }
}

describe("solver regressions", () => {
  it("solves 25 random 3x3 states", async () => {
    await checkRandom(3, 25);
  });

  it("solves 12 random 4x4 states", async () => {
    await checkRandom(4, 12);
  });

  it("solves states with a relabelled colour scheme", async () => {
    const map: Record<Color, Color> = {
      white: "yellow",
      yellow: "white",
      red: "orange",
      orange: "red",
      blue: "green",
      green: "blue",
    };
    for (const order of [3, 4] as const) {
      const facelets = scrambledFacelets(order, 9000 + order).map(
        (color) => map[color],
      );
      const solution = await solveCube({ order, facelets });
      const result = applyTurns(
        facelets,
        order,
        solution.steps.map((step) => step.turn),
      );
      expect(isSolvedFacelets(result, order)).toBe(true);
    }
  });

  it("projects a solved reduced 4x4 to a solved virtual 3x3", () => {
    const validation = validate4(solvedFacelets(4));
    expect(validation.ok).toBe(true);
    const projected = projectTo3x3Normalized(
      solvedFacelets(4),
      validation.scheme!,
    );
    for (let face = 0; face < 6; face += 1) {
      const values = projected.slice(face * 9, face * 9 + 9);
      expect(new Set(values).size).toBe(1);
    }
  });
});
