import {
  CODE_COLORS,
  COLOR_CODES,
  COLORS,
  DEFAULT_SCHEME,
  FACES,
  type Color,
  type CubeState,
  type Face,
  type Order,
  type Turn,
} from "./types";
import { applyTurns } from "./moves";

export function solvedFacelets(order: Order): Color[] {
  const facelets: Color[] = [];
  for (const face of FACES) {
    const color = DEFAULT_SCHEME[face];
    for (let i = 0; i < order * order; i += 1) facelets.push(color);
  }
  return facelets;
}

export function solvedState(order: Order): CubeState {
  return { order, facelets: solvedFacelets(order) };
}

export function faceletsToCodes(facelets: readonly Color[]): Uint8Array {
  const codes = new Uint8Array(facelets.length);
  for (let i = 0; i < facelets.length; i += 1) {
    const code = COLOR_CODES[facelets[i]];
    if (!code) throw new Error(`Unknown color: ${facelets[i]}`);
    codes[i] = "WYRGBO".indexOf(code);
  }
  return codes;
}

export function codesToFacelets(codes: Uint8Array): Color[] {
  const result: Color[] = [];
  for (const code of codes) {
    const letter = "WYRGBO"[code];
    if (!letter) throw new Error(`Unknown color code: ${code}`);
    result.push(CODE_COLORS[letter]);
  }
  return result;
}

export function countColors(facelets: readonly Color[]): Record<Color, number> {
  const counts = Object.fromEntries(COLORS.map((color) => [color, 0])) as Record<
    Color,
    number
  >;
  for (const color of facelets) counts[color] += 1;
  return counts;
}

export function isSolvedFacelets(facelets: readonly Color[], order: Order): boolean {
  const perFace = order * order;
  for (let face = 0; face < 6; face += 1) {
    const start = face * perFace;
    const color = facelets[start];
    for (let i = 1; i < perFace; i += 1) {
      if (facelets[start + i] !== color) return false;
    }
  }
  return true;
}

export function faceletColor(
  facelets: readonly Color[],
  order: Order,
  face: Face,
  row: number,
  col: number,
): Color {
  return facelets[FACES.indexOf(face) * order * order + row * order + col];
}

export function setFaceletColor(
  facelets: readonly Color[],
  index: number,
  color: Color,
): Color[] {
  const next = facelets.slice();
  next[index] = color;
  return next;
}

export function applyMoveToFacelets(
  facelets: readonly Color[],
  order: Order,
  turn: Turn,
): Color[] {
  return applyTurns(facelets as Color[], order, [turn]);
}

export function applyAlgorithmToFacelets(
  facelets: readonly Color[],
  order: Order,
  turns: readonly Turn[],
): Color[] {
  return applyTurns(facelets as Color[], order, turns);
}

export function isSolvedState(state: CubeState): boolean {
  return isSolvedFacelets(state.facelets, state.order);
}

export function faceletString(facelets: readonly Color[]): string {
  return facelets.map((color) => COLOR_CODES[color]).join("");
}

export function centerColors(
  facelets: readonly Color[],
  order: Order,
): Record<Face, Color> {
  const mid = (order - 1) / 2;
  return Object.fromEntries(
    FACES.map((face) => [face, faceletColor(facelets, order, face, mid, mid)]),
  ) as Record<Face, Color>;
}
