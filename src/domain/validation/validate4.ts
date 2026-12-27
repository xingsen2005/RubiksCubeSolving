import {
  COLORS,
  COLOR_CODES,
  COLOR_LABELS,
  FACES,
  type Color,
  type Face,
} from "../cube/types";
import { countColors, isSolvedFacelets } from "../cube/state";
import { getPieceSet } from "../cube/pieces";
import { cyclicKey } from "./analysis3";
import type { ValidationIssue, ValidationResult } from "./types";

const pieces = getPieceSet(4);

interface SchemeSignature {
  corners: string;
  wings: string;
}

const signatures = new Map<string, SchemeSignature>();
const allCornerKeys = new Set<string>();
const allWingKeys = new Set<string>();

function schemeKey(scheme: Record<Face, Color>): string {
  return FACES.map((face) => COLOR_CODES[scheme[face]]).join("");
}

function solutionFacelets(scheme: Record<Face, Color>): Color[] {
  return FACES.flatMap((face) =>
    Array.from({ length: 16 }, () => scheme[face]),
  );
}

function buildSignature(scheme: Record<Face, Color>): SchemeSignature {
  const key = schemeKey(scheme);
  const cached = signatures.get(key);
  if (cached) return cached;
  const solved = solutionFacelets(scheme);
  const corners = pieces.corners
    .map((corner) =>
      cyclicKey(corner.indices.map((index) => COLOR_CODES[solved[index]])),
    )
    .sort()
    .join("|");
  const wings = pieces.wings
    .map((wing) =>
      wing.indices.map((index) => COLOR_CODES[solved[index]]).join(""),
    )
    .sort()
    .join("|");
  const signature = { corners, wings };
  signatures.set(key, signature);
  return signature;
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [items.slice()];
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += 1) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const perm of permutations(rest)) result.push([items[i], ...perm]);
  }
  return result;
}

let allSchemes: Record<Face, Color>[] | null = null;

function schemes(): Record<Face, Color>[] {
  if (allSchemes) return allSchemes;
  allSchemes = permutations(COLORS).map((colors) =>
    Object.fromEntries(FACES.map((face, index) => [face, colors[index]])),
  ) as Record<Face, Color>[];
  for (const scheme of allSchemes) {
    const signature = buildSignature(scheme);
    for (const key of signature.corners.split("|")) allCornerKeys.add(key);
    for (const key of signature.wings.split("|")) allWingKeys.add(key);
  }
  return allSchemes;
}

function inputSignature(facelets: readonly Color[]): {
  corners: string;
  wings: string;
} {
  const corners = pieces.corners
    .map((corner) =>
      cyclicKey(corner.indices.map((index) => COLOR_CODES[facelets[index]])),
    )
    .sort()
    .join("|");
  const wings = pieces.wings
    .map((wing) =>
      wing.indices.map((index) => COLOR_CODES[facelets[index]]).join(""),
    )
    .sort()
    .join("|");
  return { corners, wings };
}

function centerMatchCount(
  facelets: readonly Color[],
  scheme: Record<Face, Color>,
): number {
  let count = 0;
  for (const center of pieces.centers) {
    if (facelets[center.index] === scheme[center.face]) count += 1;
  }
  return count;
}

function cornerTwist(
  facelets: readonly Color[],
  scheme: Record<Face, Color>,
): number {
  const colorToFace = new Map<Color, Face>();
  for (const face of FACES) colorToFace.set(scheme[face], face);
  let sum = 0;
  for (const corner of pieces.corners) {
    const values = corner.indices.map((index) => facelets[index]);
    const orientation = values.findIndex(
      (color) => colorToFace.get(color) === "U" || colorToFace.get(color) === "D",
    );
    if (orientation >= 0) sum += orientation;
  }
  return sum % 3;
}

function diagnosePieces(facelets: readonly Color[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const cornerSeen = new Map<string, number[]>();
  for (const corner of pieces.corners) {
    const values = corner.indices.map((index) => facelets[index]);
    const key = cyclicKey(values.map((color) => COLOR_CODES[color]));
    if (new Set(values).size < 3) {
      issues.push({
        code: "corner-invalid",
        message: `角块（${values.map((c) => COLOR_LABELS[c]).join("-")}）有重复颜色。`,
        faceletIndices: corner.indices,
      });
    } else if (!allCornerKeys.has(key)) {
      issues.push({
        code: "corner-invalid",
        message: `角块（${values.map((c) => COLOR_LABELS[c]).join("-")}）的颜色组合不存在。`,
        faceletIndices: corner.indices,
      });
    } else if (cornerSeen.has(key)) {
      issues.push({
        code: "corner-duplicate",
        message: `角块（${values.map((c) => COLOR_LABELS[c]).join("-")}）出现了两次。`,
        faceletIndices: [...(cornerSeen.get(key) ?? []), ...corner.indices],
      });
    } else {
      cornerSeen.set(key, corner.indices);
    }
  }

  const wingSeen = new Map<string, number[]>();
  for (const wing of pieces.wings) {
    const values = wing.indices.map((index) => facelets[index]);
    const key = values.map((color) => COLOR_CODES[color]).join("");
    if (new Set(values).size < 2) {
      issues.push({
        code: "wing-invalid",
        message: `棱翼（${values.map((c) => COLOR_LABELS[c]).join("-")}）有重复颜色。`,
        faceletIndices: wing.indices,
      });
    } else if (!allWingKeys.has(key)) {
      issues.push({
        code: "wing-invalid",
        message: `棱翼（${values.map((c) => COLOR_LABELS[c]).join("-")}）的颜色组合或方向不存在。`,
        faceletIndices: wing.indices,
      });
    } else if (wingSeen.has(key)) {
      issues.push({
        code: "wing-duplicate",
        message: `棱翼（${values.map((c) => COLOR_LABELS[c]).join("-")}）重复出现，其中一个可能被翻转。`,
        faceletIndices: [...(wingSeen.get(key) ?? []), ...wing.indices],
      });
    } else {
      wingSeen.set(key, wing.indices);
    }
  }
  return issues;
}

export function solveColorName(color: Color): string {
  return COLOR_LABELS[color];
}

export function validate4(facelets: readonly Color[]): ValidationResult {
  const counts = countColors(facelets);
  const issues: ValidationIssue[] = [];
  const solved = isSolvedFacelets(facelets, 4);

  for (const color of COLORS) {
    if (counts[color] !== 16) {
      issues.push({
        code: "count",
        message: `${COLOR_LABELS[color]}有 ${counts[color]} 张，4×4 每种颜色需要 16 张。`,
      });
    }
  }
  if (issues.length > 0) {
    return { ok: false, solved, counts, issues, order: 4 };
  }

  const input = inputSignature(facelets);
  const matches = schemes().filter((scheme) => {
    const signature = buildSignature(scheme);
    return (
      signature.corners === input.corners &&
      signature.wings === input.wings
    );
  });

  if (matches.length === 0) {
    const diagnoses = diagnosePieces(facelets);
    if (diagnoses.length === 0) {
      issues.push({
        code: "scheme",
        message: "这些颜色无法匹配任何合法的 4×4 配色方案。",
      });
    } else {
      issues.push(...diagnoses);
    }
    return { ok: false, solved, counts, issues, order: 4 };
  }

  const whiteDown = matches.filter((scheme) => scheme.D === "white");
  const candidates = whiteDown.length > 0 ? whiteDown : matches;
  const scheme = candidates.reduce((best, current) => {
    return centerMatchCount(facelets, current) >
      centerMatchCount(facelets, best)
      ? current
      : best;
  });

  if (cornerTwist(facelets, scheme) !== 0) {
    issues.push({
      code: "corner-twist",
      message: "有一个角块被单独扭转，无法通过合法转动还原。",
    });
  }

  return {
    ok: issues.length === 0,
    solved,
    counts,
    issues,
    order: 4,
    scheme,
  };
}
