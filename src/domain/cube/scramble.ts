import {
  FACE_AXIS,
  FACES,
  type Face,
  type Order,
  type Turn,
} from "./types";
import { applyTurns } from "./moves";
import { isSolvedFacelets, solvedFacelets } from "./state";

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}

export function generateScramble(
  order: Order,
  random: () => number = Math.random,
): Turn[] {
  const targetLength = order === 3 ? 20 : 40;
  const turns: Turn[] = [];
  let lastAxis = -1;
  let lastFace: Face | null = null;

  let attempts = 0;
  while (turns.length < targetLength && attempts < 200) {
    attempts += 1;
    const face = pick(FACES, random);
    const axis = FACE_AXIS[face];
    if (axis === lastAxis) continue;
    if (face === lastFace) continue;
    const wide = order === 4 && random() < 0.45;
    const turnsAmount = pick([1, -1, 2] as const, random);
    turns.push({
      face,
      layers: wide ? [0, 1] : [0],
      turns: turnsAmount,
    });
    lastAxis = axis;
    lastFace = face;
  }

  const result = applyTurns(solvedFacelets(order), order, turns);
  if (isSolvedFacelets(result, order)) {
    turns.push({ face: "R", layers: [0], turns: 1 });
  }
  return turns;
}

export function scrambleNotation(turns: readonly Turn[]): string {
  return turns
    .map((turn) => {
      const suffix = turn.turns === 2 ? "2" : turn.turns === -1 ? "'" : "";
      return `${turn.face}${turn.layers.length > 1 ? "w" : ""}${suffix}`;
    })
    .join(" ");
}
