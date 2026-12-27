import {
  COLOR_CODES,
  COLORS,
  FACES,
  FACE_AXIS,
  type Color,
  type Face,
  type Turn,
} from "../../cube/types";
import { applyTurn, applyTurns, invertTurn, turnToNotation } from "../../cube/moves";
import { getPieceSet } from "../../cube/pieces";

export const CENTER_SLOTS = getPieceSet(4).centers;
export const CENTER_SLOT_COUNT = CENTER_SLOTS.length;
export const DEDGES = getPieceSet(4).dedges;

export const colorIndex = (color: Color): number => COLORS.indexOf(color);

export function moveToken(turn: Turn): string {
  return turnToNotation(turn);
}

export function makeCenterState(facelets: readonly Color[]): Uint8Array {
  const state = new Uint8Array(CENTER_SLOT_COUNT);
  CENTER_SLOTS.forEach((slot, index) => {
    state[index] = colorIndex(facelets[slot.index]);
  });
  return state;
}

export function makeCenterTarget(
  scheme: Record<Face, Color>,
): { target: Uint8Array; faceOfSlot: Uint8Array } {
  const target = new Uint8Array(CENTER_SLOT_COUNT);
  const faceOfSlot = new Uint8Array(CENTER_SLOT_COUNT);
  CENTER_SLOTS.forEach((slot, index) => {
    target[index] = colorIndex(scheme[slot.face]);
    faceOfSlot[index] = FACES.indexOf(slot.face);
  });
  return { target, faceOfSlot };
}

export function applyCenterPermutation(
  state: Uint8Array,
  permutation: Int8Array,
): Uint8Array {
  const result = new Uint8Array(state.length);
  for (let dest = 0; dest < state.length; dest += 1) {
    result[dest] = state[permutation[dest]];
  }
  return result;
}

export function centerPermutationFor(
  turn: Turn,
  slotByFacelet: Map<number, number>,
): Int8Array {
  const marked = Array.from({ length: 96 }, (_, index) => index);
  const moved = applyTurn(marked, 4, turn);
  const permutation = new Int8Array(CENTER_SLOT_COUNT);
  CENTER_SLOTS.forEach((slot, dest) => {
    const movedSlot = slotByFacelet.get(moved[slot.index]);
    if (movedSlot === undefined) {
      throw new Error(`Center slot vanished during ${moveToken(turn)}`);
    }
    permutation[dest] = movedSlot;
  });
  return permutation;
}

export function buildCenterSlotLookup(): Map<number, number> {
  const lookup = new Map<number, number>();
  CENTER_SLOTS.forEach((slot, index) => lookup.set(slot.index, index));
  return lookup;
}

export function countCenterFace(
  state: Uint8Array,
  faceOfSlot: Uint8Array,
  target: Uint8Array,
  faceIndex: number,
): number {
  let count = 0;
  for (let i = 0; i < state.length; i += 1) {
    if (faceOfSlot[i] === faceIndex && state[i] === target[i]) count += 1;
  }
  return count;
}

export function centersSolved(
  facelets: readonly Color[],
  scheme: Record<Face, Color>,
): boolean {
  for (const face of FACES) {
    const expected = scheme[face];
    for (const center of CENTER_SLOTS) {
      if (center.face === face && facelets[center.index] !== expected) {
        return false;
      }
    }
  }
  return true;
}

export function centersUniform(facelets: readonly Color[]): boolean {
  for (const face of FACES) {
    const expected = facelets[getPieceSet(4).centers.find((c) => c.face === face)!.index];
    for (const center of CENTER_SLOTS) {
      if (center.face === face && facelets[center.index] !== expected) return false;
    }
  }
  return true;
}

export function dedgePaired(facelets: readonly Color[], dedge: (typeof DEDGES)[number]): boolean {
  return (
    facelets[dedge.pairs[0][0]] === facelets[dedge.pairs[0][1]] &&
    facelets[dedge.pairs[1][0]] === facelets[dedge.pairs[1][1]]
  );
}

export function pairedDedgeCount(facelets: readonly Color[]): number {
  let count = 0;
  for (const dedge of DEDGES) {
    if (dedgePaired(facelets, dedge)) count += 1;
  }
  return count;
}

export function allEdgesPaired(facelets: readonly Color[]): boolean {
  return DEDGES.every((dedge) => dedgePaired(facelets, dedge));
}

export function turnSequence(turns: readonly Turn[]): Turn[] {
  return turns.map((turn) => ({ ...turn, layers: [...turn.layers] }));
}

export function inverseSequence(turns: readonly Turn[]): Turn[] {
  return turns
    .slice()
    .reverse()
    .map((turn) => invertTurn(turn));
}

export function algorithmKey(turns: readonly Turn[]): string {
  return turns.map(moveToken).join(" ");
}

export function applySequence(
  facelets: readonly Color[],
  turns: readonly Turn[],
): Color[] {
  return applyTurns(facelets as Color[], 4, turns);
}

export function faceAxesOf(turns: readonly Turn[]): number[] {
  return turns.map((turn) => FACE_AXIS[turn.face]);
}

export function colorCodeOf(color: Color): string {
  return COLOR_CODES[color];
}
