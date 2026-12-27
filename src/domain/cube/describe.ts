import {
  FACE_LABELS,
  PHASE_LABELS,
  type Order,
  type Phase,
  type Turn,
} from "./types";
import { turnToNotation } from "./moves";

export interface TurnDescription {
  notation: string;
  faceLabel: string;
  layerLabel: string;
  directionLabel: string;
  phaseLabel: string;
  description: string;
}

export function layerLabelFor(turn: Turn, order: Order): string {
  if (turn.layers.length >= 2 || (turn.layers.includes(0) && turn.layers.includes(1))) {
    return order === 4 ? "两层" : "外层";
  }
  if (turn.layers[0] === 0) return "外层";
  return "内层";
}

export function directionLabelFor(turn: Turn): string {
  if (turn.turns === 2) return "180°";
  return turn.turns === 1 ? "顺时针 90°" : "逆时针 90°";
}

export function phaseDescription(phase: Phase): string {
  return PHASE_LABELS[phase];
}

export function describeTurn(turn: Turn, order: Order, phase: Phase): TurnDescription {
  const faceLabel = FACE_LABELS[turn.face];
  const layerLabel = layerLabelFor(turn, order);
  const directionLabel = directionLabelFor(turn);
  const notation = turnToNotation(turn);
  return {
    notation,
    faceLabel,
    layerLabel,
    directionLabel,
    phaseLabel: phaseDescription(phase),
    description:
      turn.turns === 2
        ? `将${faceLabel}${layerLabel}转动 180°。`
        : `将${faceLabel}${layerLabel}${turn.turns === 1 ? "顺时针" : "逆时针"}转动 90°。`,
  };
}

export function descriptionForPhase(
  turn: Turn,
  order: Order,
  phase: Phase,
): string {
  const base = describeTurn(turn, order, phase);
  if (phase === "centers") {
    return `${base.description} 这一步用于把目标色块送入对应的中心区域。`;
  }
  if (phase === "edges") {
    return `${base.description} 这一步用于配对棱块，同时保持已完成的中心块。`;
  }
  if (phase === "parity") {
    return `${base.description} 这是 4×4 奇偶修正算法中的一步。`;
  }
  return `${base.description} 这是快速三阶解法中的一步。`;
}
