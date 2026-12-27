import { describe, expect, it } from "vitest";
import {
  applyTurn,
  applyTurns,
  formatAlgorithm,
  invertTurn,
  parseAlgorithm,
  parseMove,
  turnToNotation,
} from "../src/domain/cube/moves";
import {
  faceletAt,
  faceletIndexAtPositionNormal,
  geometryFor,
} from "../src/domain/cube/geometry";
import { getPieceSet } from "../src/domain/cube/pieces";
import {
  isSolvedFacelets,
  solvedFacelets,
} from "../src/domain/cube/state";
import { FACES, type Order, type Turn } from "../src/domain/cube/types";
import { generateScramble } from "../src/domain/cube/scramble";
import { seededRandom } from "./helpers";

describe("facelet geometry", () => {
  for (const order of [3, 4] as const) {
    it(`covers every ${order}x${order} sticker exactly once`, () => {
      const geometry = geometryFor(order);
      expect(geometry.facelets).toHaveLength(order * order * 6);
      expect(
        new Set(
          geometry.facelets.map((item) =>
            faceletIndexAtPositionNormal(
              order,
              item.position,
              item.normal,
            ),
          ),
        ).size,
      ).toBe(order * order * 6);
      expect(faceletAt(order, "U", 0, 0).face).toBe("U");
    });
  }
});

describe("piece model", () => {
  it("finds all 3x3 pieces", () => {
    const pieces = getPieceSet(3);
    expect(pieces.corners).toHaveLength(8);
    expect(pieces.edges).toHaveLength(12);
    expect(pieces.centers).toHaveLength(6);
  });

  it("finds all 4x4 pieces and dedges", () => {
    const pieces = getPieceSet(4);
    expect(pieces.corners).toHaveLength(8);
    expect(pieces.wings).toHaveLength(24);
    expect(pieces.dedges).toHaveLength(12);
    expect(pieces.centers).toHaveLength(24);
    expect(pieces.dedges.every((d) => d.wings.length === 2)).toBe(true);
  });
});

function everyMove(order: Order): Turn[] {
  const result: Turn[] = [];
  for (const face of FACES) {
    for (const turns of [1, -1, 2] as const) {
      result.push({ face, layers: [0], turns });
      if (order === 4) {
        result.push({ face, layers: [1], turns });
        result.push({ face, layers: [0, 1], turns });
      }
    }
  }
  return result;
}

describe("move engine", () => {
  for (const order of [3, 4] as const) {
    it(`applies ${order}x${order} moves with identity and inverse relationships`, () => {
      for (const move of everyMove(order)) {
        let facelets = solvedFacelets(order);
        for (let i = 0; i < 4; i += 1) {
          facelets = applyTurn(facelets, order, move);
        }
        expect(isSolvedFacelets(facelets, order)).toBe(true);

        const once = applyTurn(solvedFacelets(order), order, move);
        const undone = applyTurn(once, order, invertTurn(move));
        expect(isSolvedFacelets(undone, order)).toBe(true);
        if (move.turns !== 2) {
          const twice = applyTurn(applyTurn(solvedFacelets(order), order, move), order, move);
          const half = applyTurn(solvedFacelets(order), order, {
            ...move,
            turns: 2,
          });
          expect(faceletsEqual(twice, half)).toBe(true);
        }
      }
    });
  }

  it("round-trips notation", () => {
    const tokens = [
      "R",
      "R'",
      "R2",
      "Rw",
      "Rw'",
      "Rw2",
      "2R",
      "2R'",
      "2R2",
      "Uw2",
    ];
    for (const token of tokens) {
      const turn = parseMove(token, 4);
      expect(turnToNotation(turn)).toBe(token);
    }
    expect(formatAlgorithm(parseAlgorithm("R U' F2 Rw", 4))).toBe(
      "R U' F2 Rw",
    );
  });

  it("generates a valid order-specific scramble", () => {
    for (const order of [3, 4] as const) {
      const random = seededRandom(order);
      for (let i = 0; i < 20; i += 1) {
        const scramble = generateScramble(order, random);
        const facelets = applyTurns(solvedFacelets(order), order, scramble);
        expect(isSolvedFacelets(facelets, order)).toBe(false);
        expect(scramble.length).toBe(order === 3 ? 20 : 40);
      }
    }
  });
});

function faceletsEqual<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
