import Cube from "cubejs";
import { FACES, FACE_LABELS, type Face } from "../cube/types";
import { getPieceSet } from "../cube/pieces";
import type { Analysis3, ValidationIssue } from "./types";

const pieces = getPieceSet(3);
const solvedNormalized: Face[] = FACES.flatMap((face) =>
  Array.from({ length: 9 }, () => face),
);

export function cyclicKey(values: readonly string[]): string {
  const rotations: string[] = [];
  for (let i = 0; i < values.length; i += 1) {
    rotations.push(values.slice(i).concat(values.slice(0, i)).join(""));
  }
  return rotations.sort()[0];
}

export function sortedKey(values: readonly string[]): string {
  return values.slice().sort().join("");
}

const cornerKeyToId = new Map<string, number>();
pieces.corners.forEach((corner, index) => {
  const key = cyclicKey(corner.indices.map((facelet) => solvedNormalized[facelet]));
  cornerKeyToId.set(key, index);
});

const edgeKeyToId = new Map<string, number>();
pieces.edges.forEach((edge, index) => {
  const key = sortedKey(edge.indices.map((facelet) => solvedNormalized[facelet]));
  edgeKeyToId.set(key, index);
});

function permutationParity(permutation: readonly number[]): 0 | 1 {
  let inversions = 0;
  for (let i = 0; i < permutation.length; i += 1) {
    for (let j = i + 1; j < permutation.length; j += 1) {
      if (permutation[i] > permutation[j]) inversions += 1;
    }
  }
  return (inversions % 2) as 0 | 1;
}

function faceList(values: readonly Face[]): string {
  return values.map((face) => FACE_LABELS[face]).join("-");
}

export function analyze3Normalized(normalized: readonly Face[]): Analysis3 {
  if (normalized.length !== 54) {
    throw new Error(`Expected 54 facelets, got ${normalized.length}`);
  }
  const issues: ValidationIssue[] = [];
  const cornerKeysSeen = new Map<string, number[]>();
  const edgeKeysSeen = new Map<string, number[]>();
  const cornerIds: number[] = [];
  const edgeIds: number[] = [];
  let invalidPieces = false;

  for (const corner of pieces.corners) {
    const values = corner.indices.map((index) => normalized[index]);
    const key = cyclicKey(values);
    const id = cornerKeyToId.get(key);
    if (id === undefined) {
      invalidPieces = true;
      issues.push({
        code: "corner-invalid",
        message: `角块（${faceList(values)}）的颜色组合不存在。`,
        faceletIndices: corner.indices,
      });
    } else if (cornerKeysSeen.has(key)) {
      invalidPieces = true;
      issues.push({
        code: "corner-duplicate",
        message: `角块（${faceList(values)}）出现了两次。`,
        faceletIndices: [...(cornerKeysSeen.get(key) ?? []), ...corner.indices],
      });
    } else {
      cornerKeysSeen.set(key, corner.indices);
      cornerIds.push(id);
    }
  }

  for (const edge of pieces.edges) {
    const values = edge.indices.map((index) => normalized[index]);
    const key = sortedKey(values);
    const id = edgeKeyToId.get(key);
    if (id === undefined) {
      invalidPieces = true;
      issues.push({
        code: "edge-invalid",
        message: `棱块（${faceList(values)}）的颜色组合不存在。`,
        faceletIndices: edge.indices,
      });
    } else if (edgeKeysSeen.has(key)) {
      invalidPieces = true;
      issues.push({
        code: "edge-duplicate",
        message: `棱块（${faceList(values)}）出现了两次，其中一个可能被翻转。`,
        faceletIndices: [...(edgeKeysSeen.get(key) ?? []), ...edge.indices],
      });
    } else {
      edgeKeysSeen.set(key, edge.indices);
      edgeIds.push(id);
    }
  }

  let cornerOrientationSum = 0;
  let edgeOrientationSum = 0;
  let cornerPermutationParity: 0 | 1 = 0;
  let edgePermutationParity: 0 | 1 = 0;

  // cubejs is the same cubie model used by the solver. Using its parsed
  // orientation/permutation data keeps validation and solving on one
  // convention.
  if (!invalidPieces && cornerIds.length === 8 && edgeIds.length === 12) {
    try {
      const parsed = Cube.fromString(normalized.join("")).toJSON();
      const validCornerPieces =
        parsed.cp.length === 8 &&
        new Set(parsed.cp).size === 8 &&
        parsed.cp.every((value) => value >= 0 && value <= 7);
      const validEdgePieces =
        parsed.ep.length === 12 &&
        new Set(parsed.ep).size === 12 &&
        parsed.ep.every((value) => value >= 0 && value <= 11);
      if (!validCornerPieces || !validEdgePieces) {
        invalidPieces = true;
        issues.push({
          code: "unknown",
          message: "当前颜色组合无法对应到一组完整的角块和棱块。",
        });
      } else {
        cornerOrientationSum =
          parsed.co.reduce((sum, value) => sum + value, 0) % 3;
        edgeOrientationSum =
          parsed.eo.reduce((sum, value) => sum + value, 0) % 2;
        cornerPermutationParity = permutationParity(parsed.cp);
        edgePermutationParity = permutationParity(parsed.ep);
      }
    } catch {
      invalidPieces = true;
      issues.push({
        code: "unknown",
        message: "当前贴纸组合无法被解析为合法魔方状态。",
      });
    }
  }

  const cornerTwist = cornerOrientationSum !== 0;
  const edgeFlip = edgeOrientationSum !== 0;
  const parityMismatch =
    !invalidPieces &&
    cornerIds.length === 8 &&
    edgeIds.length === 12 &&
    cornerPermutationParity !== edgePermutationParity;

  if (cornerTwist && !invalidPieces) {
    issues.push({
      code: "corner-twist",
      message: "有一个角块被单独扭转，无法通过合法转动还原。",
    });
  }
  if (edgeFlip && !invalidPieces) {
    issues.push({
      code: "edge-flip",
      message: "有一个棱块被翻转，无法通过合法转动还原。",
    });
  }
  if (parityMismatch) {
    issues.push({
      code: "permutation-parity",
      message: "两个块的位置被互换，这在 3×3 上无法通过合法转动得到。",
    });
  }

  return {
    ok: issues.length === 0,
    issues,
    cornerOrientationSum,
    edgeOrientationSum,
    cornerPermutationParity,
    edgePermutationParity,
    flags: {
      invalidPieces,
      cornerTwist,
      edgeFlip,
      permutationParity: parityMismatch,
    },
  };
}
