import type { Color, Face, Order } from "../cube/types";

export type ValidationCode =
  | "count"
  | "center"
  | "corner-invalid"
  | "corner-duplicate"
  | "edge-invalid"
  | "edge-duplicate"
  | "wing-invalid"
  | "wing-duplicate"
  | "corner-twist"
  | "edge-flip"
  | "permutation-parity"
  | "scheme"
  | "solved"
  | "unknown";

export interface ValidationIssue {
  code: ValidationCode;
  message: string;
  faceletIndices?: number[];
}

export interface ValidationResult {
  ok: boolean;
  solved: boolean;
  counts: Record<Color, number>;
  issues: ValidationIssue[];
  order: Order;
  scheme?: Record<Face, Color>;
}

export interface Analysis3 {
  ok: boolean;
  issues: ValidationIssue[];
  cornerOrientationSum: number;
  edgeOrientationSum: number;
  cornerPermutationParity: 0 | 1;
  edgePermutationParity: 0 | 1;
  flags: {
    invalidPieces: boolean;
    cornerTwist: boolean;
    edgeFlip: boolean;
    permutationParity: boolean;
  };
}
