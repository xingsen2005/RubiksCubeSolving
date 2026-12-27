import {
  FACES,
  COLORS,
  FACE_LABELS,
  type Color,
  type Face,
} from "../cube/types";
import { countColors, isSolvedFacelets } from "../cube/state";
import { faceletColor } from "../cube/state";
import { analyze3Normalized } from "./analysis3";
import type { ValidationIssue, ValidationResult } from "./types";

export interface Validation3Options {
  skipCounts?: boolean;
}

export function validate3(
  facelets: readonly Color[],
  options: Validation3Options = {},
): ValidationResult {
  const counts = countColors(facelets);
  const issues: ValidationIssue[] = [];
  const solved = isSolvedFacelets(facelets, 3);

  if (!options.skipCounts) {
    for (const color of COLORS) {
      if (counts[color] !== 9) {
        issues.push({
          code: "count",
          message: `${colorName(color)}有 ${counts[color]} 张，3×3 每种颜色需要 9 张。`,
        });
      }
    }
  }

  if (issues.length > 0) {
    return { ok: false, solved, counts, issues, order: 3 };
  }

  const centerColors: Partial<Record<Face, Color>> = {};
  const colorToFace = new Map<Color, Face>();
  for (const face of FACES) {
    const color = faceletColor(facelets, 3, face, 1, 1);
    if (centerColors[face] !== undefined) continue;
    if (colorToFace.has(color)) {
      issues.push({
        code: "center",
        message: `两个中心贴纸都是${colorName(color)}；3×3 的六个中心必须互不相同。`,
      });
    } else {
      colorToFace.set(color, face);
      centerColors[face] = color;
    }
  }

  if (issues.length > 0) {
    return { ok: false, solved, counts, issues, order: 3 };
  }

  if (colorToFace.size !== 6) {
    issues.push({
      code: "center",
      message: "六个中心贴纸没有覆盖六种颜色，请检查中心块。",
    });
    return { ok: false, solved, counts, issues, order: 3 };
  }

  const normalized = facelets.map((color) => {
    const face = colorToFace.get(color);
    if (!face) throw new Error(`Missing center for color ${color}`);
    return face;
  });
  const analysis = analyze3Normalized(normalized);
  issues.push(...analysis.issues);

  return {
    ok: issues.length === 0,
    solved,
    counts,
    issues,
    order: 3,
    scheme: centerColors as Record<Face, Color>,
  };
}

export function colorName(color: Color): string {
  const names: Record<Color, string> = {
    white: "白色",
    yellow: "黄色",
    red: "红色",
    orange: "橙色",
    blue: "蓝色",
    green: "绿色",
  };
  return names[color];
}

export function faceName(face: Face): string {
  return FACE_LABELS[face];
}
