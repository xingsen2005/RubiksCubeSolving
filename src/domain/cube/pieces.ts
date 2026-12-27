import { FACES, type Face, type Order } from "./types";
import {
  geometryFor,
  vectorCross,
  vectorDot,
  type FaceletGeometry,
  type Vec3,
} from "./geometry";

export interface CornerPiece {
  position: Vec3;
  indices: number[];
}

export interface EdgePiece {
  position: Vec3;
  indices: number[];
  key: string;
}

export interface WingPiece {
  position: Vec3;
  indices: number[];
  dedgeKey: string;
}

export interface Dedge {
  key: string;
  wings: number[];
  pairs: [number, number][];
  rep: [number, number];
  faces: [Face, Face];
}

export interface CenterSlot {
  face: Face;
  faceIndex: number;
  row: number;
  col: number;
  index: number;
}

export interface PieceSet {
  order: Order;
  corners: CornerPiece[];
  edges: EdgePiece[];
  wings: WingPiece[];
  dedges: Dedge[];
  centers: CenterSlot[];
}

const cache = new Map<Order, PieceSet>();

function groupByPosition(geometries: FaceletGeometry[]): FaceletGeometry[][] {
  const groups = new Map<string, FaceletGeometry[]>();
  for (const geometry of geometries) {
    const key = geometry.position.join(",");
    let group = groups.get(key);
    if (!group) {
      group = [];
      groups.set(key, group);
    }
    group.push(geometry);
  }
  return [...groups.values()];
}

function outerCount(position: Vec3, order: Order): number {
  const m = order - 1;
  return position.filter((value) => Math.abs(value) === m).length;
}

function orderedCornerIndices(group: FaceletGeometry[]): number[] {
  const first = group.find((item) => item.normal[1] !== 0) ?? group[0];
  const others = group.filter((item) => item.index !== first.index);
  if (others.length !== 2) {
    throw new Error("Corner does not have exactly three stickers");
  }
  const [a, b] = others;
  const order =
    vectorDot(
      vectorCross(first.normal, a.normal),
      b.normal,
    ) > 0
      ? [first, a, b]
      : [first, b, a];
  return order.map((item) => item.index);
}

function orderedWingIndices(group: FaceletGeometry[], order: Order): number[] {
  const m = order - 1;
  const position = group[0].position;
  const edgeAxis = position.findIndex((value) => Math.abs(value) < m);
  if (edgeAxis < 0) throw new Error("Wing does not have an inner coordinate");
  const e: Vec3 = [0, 0, 0];
  e[edgeAxis] = Math.sign(position[edgeAxis]);
  const [a, b] = group;
  return vectorDot(vectorCross(a.normal, b.normal), e) > 0
    ? [a.index, b.index]
    : [b.index, a.index];
}

function edgeKey(indices: number[], geometries: FaceletGeometry[]): string {
  return indices
    .map((index) => geometries[index].face)
    .sort()
    .join("");
}

export function dedgeKeyFor(position: Vec3, order: Order): string {
  const m = order - 1;
  const edgeAxis = position.findIndex((value) => Math.abs(value) < m);
  return position
    .map((value, axis) => (axis === edgeAxis ? 0 : value))
    .join(",");
}

export function getPieceSet(order: Order): PieceSet {
  const cached = cache.get(order);
  if (cached) return cached;

  const geometries = geometryFor(order).facelets;
  const groups = groupByPosition(geometries);
  const corners: CornerPiece[] = [];
  const edges: EdgePiece[] = [];
  const wings: WingPiece[] = [];
  const centers: CenterSlot[] = [];

  for (const group of groups) {
    const position = group[0].position;
    const count = outerCount(position, order);
    if (count === 3) {
      corners.push({
        position,
        indices: orderedCornerIndices(group),
      });
    } else if (count === 2) {
      if (order === 3) {
        const indices = group
          .slice()
          .sort((a, b) => a.face.localeCompare(b.face))
          .map((item) => item.index);
        edges.push({
          position,
          indices,
          key: edgeKey(indices, geometries),
        });
      } else {
        wings.push({
          position,
          indices: orderedWingIndices(group, order),
          dedgeKey: dedgeKeyFor(position, order),
        });
      }
    } else if (count === 1 && group.length === 1) {
      const geometry = group[0];
      centers.push({
        face: geometry.face,
        faceIndex: FACES.indexOf(geometry.face),
        row: geometry.row,
        col: geometry.col,
        index: geometry.index,
      });
    }
  }

  const dedges: Dedge[] = [];
  for (const wing of wings) {
    let dedge = dedges.find((item) => item.key === wing.dedgeKey);
    if (!dedge) {
      dedge = {
        key: wing.dedgeKey,
        wings: [],
        pairs: [],
        rep: [0, 0],
        faces: ["U", "R"],
      };
      dedges.push(dedge);
    }
    dedge.wings.push(wings.indexOf(wing));
  }

  for (const dedge of dedges) {
    if (dedge.wings.length !== 2) {
      throw new Error(`Dedge ${dedge.key} does not have two wings`);
    }
    const w0 = wings[dedge.wings[0]].indices;
    const w1 = wings[dedge.wings[1]].indices;
    const sameFace = (a: number, b: number) =>
      geometries[a].face === geometries[b].face;
    const pairs: [number, number][] = sameFace(w0[0], w1[0])
      ? [
          [w0[0], w1[0]],
          [w0[1], w1[1]],
        ]
      : [
          [w0[0], w1[1]],
          [w0[1], w1[0]],
        ];
    dedge.pairs = pairs;
    dedge.rep = [pairs[0][0], pairs[1][0]];
    dedge.faces = [
      geometries[pairs[0][0]].face,
      geometries[pairs[1][0]].face,
    ];
  }

  const result: PieceSet = {
    order,
    corners,
    edges,
    wings,
    dedges,
    centers,
  };
  cache.set(order, result);
  return result;
}

export function centerIndices(order: Order): number[] {
  return getPieceSet(order).centers.map((center) => center.index);
}

export function centerIndicesByFace(order: Order, face: Face): number[] {
  return getPieceSet(order)
    .centers.filter((center) => center.face === face)
    .map((center) => center.index);
}

export function cornerFacelets(order: Order): number[][] {
  return getPieceSet(order).corners.map((corner) => corner.indices);
}

export function edgeFacelets(order: Order): number[][] {
  return getPieceSet(order).edges.map((edge) => edge.indices);
}

export function wingFacelets(order: Order): number[][] {
  return getPieceSet(order).wings.map((wing) => wing.indices);
}

export function faceOfIndex(order: Order, index: number): Face {
  return FACES[Math.floor(index / (order * order))];
}

export function slotLabel(position: Vec3): string {
  return position.join(",");
}
