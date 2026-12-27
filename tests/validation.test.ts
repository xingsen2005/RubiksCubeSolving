import { describe, expect, it } from "vitest";
import { getPieceSet } from "../src/domain/cube/pieces";
import { solvedFacelets } from "../src/domain/cube/state";
import { validate3 } from "../src/domain/validation/validate3";
import { validate4 } from "../src/domain/validation/validate4";
import type { Color } from "../src/domain/cube/types";

function withChanged(
  facelets: readonly Color[],
  index: number,
  color: Color,
): Color[] {
  const next = facelets.slice();
  next[index] = color;
  return next;
}

function swapStickers(
  facelets: readonly Color[],
  a: number,
  b: number,
): Color[] {
  const next = facelets.slice();
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

function cycleStickers(
  facelets: readonly Color[],
  indices: number[],
): Color[] {
  const next = facelets.slice();
  const colors = indices.map((index) => next[index]);
  indices.forEach((index, i) => {
    next[index] = colors[(i + 1) % colors.length];
  });
  return next;
}

describe("3x3 validation", () => {
  it("accepts solved and rejects wrong counts", () => {
    const solved = solvedFacelets(3);
    expect(validate3(solved).ok).toBe(true);
    const wrong = withChanged(solved, 0, "red");
    const result = validate3(wrong);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.code === "count")).toBe(true);
  });

  it("detects a twisted corner", () => {
    const corner = getPieceSet(3).corners[0];
    const result = validate3(cycleStickers(solvedFacelets(3), corner.indices));
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.code === "corner-twist")).toBe(
      true,
    );
  });

  it("detects a flipped edge", () => {
    const edge = getPieceSet(3).edges[0];
    const result = validate3(
      swapStickers(solvedFacelets(3), edge.indices[0], edge.indices[1]),
    );
    expect(result.ok).toBe(false);
    expect(
      result.issues.some(
        (issue) =>
          issue.code === "edge-flip" || issue.code === "edge-invalid",
      ),
    ).toBe(true);
  });

  it("detects two swapped edges", () => {
    const edges = getPieceSet(3).edges;
    let facelets = solvedFacelets(3);
    for (let i = 0; i < 2; i += 1) {
      facelets = swapStickers(
        facelets,
        edges[0].indices[i],
        edges[1].indices[i],
      );
    }
    const result = validate3(facelets);
    expect(result.ok).toBe(false);
    expect(
      result.issues.some((issue) => issue.code === "permutation-parity"),
    ).toBe(true);
  });
});

describe("4x4 validation", () => {
  it("accepts solved and rejects wrong counts", () => {
    const solved = solvedFacelets(4);
    expect(validate4(solved).ok).toBe(true);
    const wrong = withChanged(solved, 0, "red");
    const result = validate4(wrong);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.code === "count")).toBe(true);
  });

  it("detects a twisted 4x4 corner", () => {
    const corner = getPieceSet(4).corners[0];
    const result = validate4(cycleStickers(solvedFacelets(4), corner.indices));
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.code === "corner-twist")).toBe(
      true,
    );
  });

  it("detects a flipped/duplicated wing", () => {
    const wing = getPieceSet(4).wings[0];
    const result = validate4(
      swapStickers(solvedFacelets(4), wing.indices[0], wing.indices[1]),
    );
    expect(result.ok).toBe(false);
    expect(
      result.issues.some((issue) =>
        ["wing-invalid", "wing-duplicate", "scheme"].includes(issue.code),
      ),
    ).toBe(true);
  });
});
