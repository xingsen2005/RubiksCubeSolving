import {
  FACES,
  FACE_AXIS,
  FACE_SIGN,
  type Face,
  type Order,
} from "./types";

export type Vec3 = [number, number, number];

export interface FaceletGeometry {
  index: number;
  face: Face;
  row: number;
  col: number;
  position: Vec3;
  normal: Vec3;
}

interface GeometryCache {
  facelets: FaceletGeometry[];
  byPositionNormal: Map<string, number>;
  byFacePosition: Map<string, number>;
}

const cache = new Map<Order, GeometryCache>();

export function positionNormalKey(position: Vec3, normal: Vec3): string {
  return `${position.join(",")}|${normal.join(",")}`;
}

export function facePositionKey(face: Face, position: Vec3): string {
  return `${face}:${position.join(",")}`;
}

export function rotateVector(
  vector: Vec3,
  axis: 0 | 1 | 2,
  quarterTurns: number,
): Vec3 {
  let [x, y, z] = vector;
  const q = ((quarterTurns % 4) + 4) % 4;
  for (let i = 0; i < q; i += 1) {
    if (axis === 0) {
      [x, y, z] = [x, -z, y];
    } else if (axis === 1) {
      [x, y, z] = [z, y, -x];
    } else {
      [x, y, z] = [-y, x, z];
    }
  }
  return [x, y, z];
}

export function faceFromNormal(normal: Vec3): Face {
  if (normal[0] === 1) return "R";
  if (normal[0] === -1) return "L";
  if (normal[1] === 1) return "U";
  if (normal[1] === -1) return "D";
  if (normal[2] === 1) return "F";
  if (normal[2] === -1) return "B";
  throw new Error(`Invalid face normal: ${normal.join(",")}`);
}

export function geometryFor(order: Order): GeometryCache {
  const cached = cache.get(order);
  if (cached) return cached;

  const m = order - 1;
  const facelets: FaceletGeometry[] = [];

  FACES.forEach((face, faceIndex) => {
    for (let row = 0; row < order; row += 1) {
      for (let col = 0; col < order; col += 1) {
        const index = faceIndex * order * order + row * order + col;
        let position: Vec3;
        let normal: Vec3;
        const a = -m + 2 * col;
        const b = m - 2 * row;

        switch (face) {
          case "U":
            position = [a, m, -m + 2 * row];
            normal = [0, 1, 0];
            break;
          case "D":
            position = [a, -m, m - 2 * row];
            normal = [0, -1, 0];
            break;
          case "F":
            position = [a, b, m];
            normal = [0, 0, 1];
            break;
          case "B":
            position = [m - 2 * col, b, -m];
            normal = [0, 0, -1];
            break;
          case "R":
            position = [m, b, m - 2 * col];
            normal = [1, 0, 0];
            break;
          case "L":
            position = [-m, b, -m + 2 * col];
            normal = [-1, 0, 0];
            break;
        }

        facelets.push({ index, face, row, col, position, normal });
      }
    }
  });

  const byPositionNormal = new Map<string, number>();
  const byFacePosition = new Map<string, number>();
  for (const f of facelets) {
    byPositionNormal.set(positionNormalKey(f.position, f.normal), f.index);
    byFacePosition.set(facePositionKey(f.face, f.position), f.index);
  }

  const geometry = { facelets, byPositionNormal, byFacePosition };
  cache.set(order, geometry);
  return geometry;
}

export function faceletAt(
  order: Order,
  face: Face,
  row: number,
  col: number,
): FaceletGeometry {
  if (row < 0 || row >= order || col < 0 || col >= order) {
    throw new Error(`Facelet out of range: ${face}${row},${col}`);
  }
  return geometryFor(order).facelets[
    FACES.indexOf(face) * order * order + row * order + col
  ];
}

export function faceletIndexAtPositionNormal(
  order: Order,
  position: Vec3,
  normal: Vec3,
): number | undefined {
  return geometryFor(order).byPositionNormal.get(
    positionNormalKey(position, normal),
  );
}

export function faceletIndexAtFacePosition(
  order: Order,
  face: Face,
  position: Vec3,
): number | undefined {
  return geometryFor(order).byFacePosition.get(facePositionKey(face, position));
}

export function layerCoordinate(
  order: Order,
  face: Face,
  depth: number,
): number {
  const m = order - 1;
  return FACE_SIGN[face] * (m - 2 * depth);
}

export function isOnLayer(
  order: Order,
  face: Face,
  depth: number,
  position: Vec3,
): boolean {
  if (depth < 0 || depth >= Math.ceil(order / 2)) return false;
  return position[FACE_AXIS[face]] === layerCoordinate(order, face, depth);
}

export function isOuterFacelet(geometry: FaceletGeometry, order: Order): boolean {
  const m = order - 1;
  return geometry.normal.some((value, axis) => {
    return value !== 0 && geometry.position[axis] === value * m;
  });
}

export function cubieCoordinates(order: Order): Vec3[] {
  const m = order - 1;
  const coords: number[] = [];
  for (let value = -m; value <= m; value += 2) coords.push(value);
  const result: Vec3[] = [];
  for (const x of coords) {
    for (const y of coords) {
      for (const z of coords) result.push([x, y, z]);
    }
  }
  return result;
}

export function isSurfaceCubie(position: Vec3, order: Order): boolean {
  const m = order - 1;
  return position.some((value) => Math.abs(value) === m);
}

export function vectorEquals(a: Vec3, b: Vec3): boolean {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

export function vectorDot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vectorCross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
