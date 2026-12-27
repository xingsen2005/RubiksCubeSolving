import { applyTurns } from "../src/domain/cube/moves";
import { isSolvedFacelets, solvedFacelets } from "../src/domain/cube/state";
import { generateScramble } from "../src/domain/cube/scramble";
import type { Color, Order } from "../src/domain/cube/types";

export function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function scrambledFacelets(order: Order, seed: number): Color[] {
  const random = seededRandom(seed);
  return applyTurns(
    solvedFacelets(order),
    order,
    generateScramble(order, random),
  );
}

export function isUniformPerFace(
  facelets: readonly Color[],
  order: Order,
): boolean {
  return isSolvedFacelets(facelets, order);
}
