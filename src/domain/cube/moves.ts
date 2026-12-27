import {
  FACE_AXIS,
  FACES,
  FACE_SIGN,
  type Face,
  type Order,
  type Turn,
} from "./types";
import {
  faceletIndexAtPositionNormal,
  layerCoordinate,
  rotateVector,
  type Vec3,
} from "./geometry";

interface MovePermutation {
  pull: Int16Array;
  push: Int16Array;
}

const permutationCache = new Map<string, MovePermutation>();

export function turnKey(turn: Turn): string {
  return `${turn.face}:${turn.layers.join("+")}:${turn.turns}`;
}

export function validateTurn(turn: Turn, order: Order): boolean {
  if (!FACES.includes(turn.face)) return false;
  if (turn.turns !== 1 && turn.turns !== -1 && turn.turns !== 2) return false;
  if (!Array.isArray(turn.layers) || turn.layers.length === 0) return false;
  const unique = new Set(turn.layers);
  if (unique.size !== turn.layers.length) return false;
  const maxDepth = Math.ceil(order / 2) - 1;
  return turn.layers.every(
    (depth) => Number.isInteger(depth) && depth >= 0 && depth <= maxDepth,
  );
}

export function getMovePermutation(order: Order, turn: Turn): MovePermutation {
  if (!validateTurn(turn, order)) {
    throw new Error(`Invalid turn for ${order}x${order}: ${JSON.stringify(turn)}`);
  }
  const key = `${order}|${turnKey(turn)}`;
  const cached = permutationCache.get(key);
  if (cached) return cached;

  const axis = FACE_AXIS[turn.face];
  const sign = FACE_SIGN[turn.face];
  const q = (((sign > 0 ? -1 : 1) * turn.turns) % 4 + 4) % 4;
  const layerCoordinates = new Set(
    turn.layers.map((depth) => layerCoordinate(order, turn.face, depth)),
  );
  const count = order * order * 6;
  const pull = new Int16Array(count);
  const push = new Int16Array(count);

  for (let src = 0; src < count; src += 1) {
    const face = FACES[Math.floor(src / (order * order))];
    const local = src % (order * order);
    const row = Math.floor(local / order);
    const col = local % order;
    const geometry = {
      position: getPosition(order, face, row, col),
      normal: getNormal(face),
    };

    let dest = src;
    if (layerCoordinates.has(geometry.position[axis])) {
      const newPosition = rotateVector(geometry.position, axis, q);
      const newNormal = rotateVector(geometry.normal, axis, q);
      const mapped = faceletIndexAtPositionNormal(
        order,
        newPosition,
        newNormal,
      );
      if (mapped === undefined) {
        throw new Error(
          `Could not map rotated facelet on ${order}x${order}: ${turnKey(turn)}`,
        );
      }
      dest = mapped;
    }
    push[src] = dest;
    pull[dest] = src;
  }

  const permutation = { pull, push };
  permutationCache.set(key, permutation);
  return permutation;
}

function getPosition(
  order: Order,
  face: Face,
  row: number,
  col: number,
): Vec3 {
  const m = order - 1;
  const a = -m + 2 * col;
  const b = m - 2 * row;
  switch (face) {
    case "U":
      return [a, m, -m + 2 * row];
    case "D":
      return [a, -m, m - 2 * row];
    case "F":
      return [a, b, m];
    case "B":
      return [m - 2 * col, b, -m];
    case "R":
      return [m, b, m - 2 * col];
    case "L":
      return [-m, b, -m + 2 * col];
  }
}

function getNormal(face: Face): Vec3 {
  switch (face) {
    case "U":
      return [0, 1, 0];
    case "D":
      return [0, -1, 0];
    case "F":
      return [0, 0, 1];
    case "B":
      return [0, 0, -1];
    case "R":
      return [1, 0, 0];
    case "L":
      return [-1, 0, 0];
  }
}

export function applyTurnCodes(
  codes: Uint8Array,
  order: Order,
  turn: Turn,
): Uint8Array {
  const { pull } = getMovePermutation(order, turn);
  const out = new Uint8Array(codes.length);
  for (let i = 0; i < codes.length; i += 1) out[i] = codes[pull[i]];
  return out;
}

export function applyTurn<T>(items: T[], order: Order, turn: Turn): T[] {
  const { pull } = getMovePermutation(order, turn);
  const out = new Array<T>(items.length);
  for (let i = 0; i < items.length; i += 1) out[i] = items[pull[i]];
  return out;
}

export function applyTurns<T>(
  items: T[],
  order: Order,
  turns: readonly Turn[],
): T[] {
  let current = items;
  for (const turn of turns) current = applyTurn(current, order, turn);
  return current;
}

export function invertTurn(turn: Turn): Turn {
  return {
    ...turn,
    layers: [...turn.layers],
    turns: turn.turns === 2 ? 2 : ((-turn.turns * 1) as 1 | -1),
  };
}

export function invertTurns(turns: readonly Turn[]): Turn[] {
  return turns
    .slice()
    .reverse()
    .map((turn) => invertTurn(turn));
}

export function turnToNotation(turn: Turn): string {
  const suffix = turn.turns === 2 ? "2" : turn.turns === -1 ? "'" : "";
  if (turn.layers.length === 1 && turn.layers[0] === 0) {
    return `${turn.face}${suffix}`;
  }
  if (
    turn.layers.length === 2 &&
    turn.layers.includes(0) &&
    turn.layers.includes(1)
  ) {
    return `${turn.face}w${suffix}`;
  }
  if (turn.layers.length === 1 && turn.layers[0] === 1) {
    return `2${turn.face}${suffix}`;
  }
  return `${turn.layers.map((depth) => depth + 1).join("-")}${turn.face}${suffix}`;
}

export function parseMove(token: string, order: Order): Turn {
  const normalized = token.trim();
  if (!normalized) throw new Error("Empty move");

  const outer = /^([URFDLB])(w)?(2)?(')?$/.exec(normalized);
  if (outer) {
    const face = outer[1] as Face;
    const wide = Boolean(outer[2]);
    const half = Boolean(outer[3]);
    const inverse = Boolean(outer[4]);
    if (wide && order < 4) {
      throw new Error(`Wide move only valid on 4x4+: ${normalized}`);
    }
    return {
      face,
      layers: wide ? [0, 1] : [0],
      turns: half ? 2 : inverse ? -1 : 1,
    };
  }

  const inner = /^([2-9])([URFDLB])(2)?(')?$/.exec(normalized);
  if (inner) {
    const depth = Number(inner[1]) - 1;
    const face = inner[2] as Face;
    const half = Boolean(inner[3]);
    const inverse = Boolean(inner[4]);
    if (order < 4 || depth < 1 || depth > Math.ceil(order / 2) - 1) {
      throw new Error(`Inner move invalid for ${order}x${order}: ${normalized}`);
    }
    return {
      face,
      layers: [depth],
      turns: half ? 2 : inverse ? -1 : 1,
    };
  }

  throw new Error(`Unsupported move: ${normalized}`);
}

export function parseAlgorithm(algorithm: string, order: Order): Turn[] {
  return algorithm
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => parseMove(token, order));
}

export function formatAlgorithm(turns: readonly Turn[]): string {
  return turns.map(turnToNotation).join(" ");
}

export function sameTurn(a: Turn, b: Turn): boolean {
  return (
    a.face === b.face &&
    a.turns === b.turns &&
    a.layers.length === b.layers.length &&
    a.layers.every((layer) => b.layers.includes(layer))
  );
}

export function simplifyTurns(turns: readonly Turn[]): Turn[] {
  const result: Turn[] = [];
  for (const turn of turns) {
    const prev = result[result.length - 1];
    const sameLayers =
      prev &&
      prev.face === turn.face &&
      prev.layers.length === turn.layers.length &&
      prev.layers.every((layer) => turn.layers.includes(layer));
    if (!prev || !sameLayers) {
      result.push({ ...turn, layers: [...turn.layers] });
      continue;
    }
    const total =
      (((prev.turns === -1 ? 3 : prev.turns) +
        (turn.turns === -1 ? 3 : turn.turns)) %
        4 +
        4) %
      4;
    result.pop();
    if (total !== 0) {
      result.push({
        face: turn.face,
        layers: [...turn.layers],
        turns: total === 3 ? -1 : (total as 1 | 2),
      });
    }
  }
  return result;
}

export function oppositeFace(face: Face): Face {
  switch (face) {
    case "U":
      return "D";
    case "D":
      return "U";
    case "R":
      return "L";
    case "L":
      return "R";
    case "F":
      return "B";
    case "B":
      return "F";
  }
}

export function isFaceMove(turn: Turn): boolean {
  return turn.layers.length === 1 && turn.layers[0] === 0;
}

export function isWideMove(turn: Turn): boolean {
  return turn.layers.length === 2 && turn.layers.includes(0) && turn.layers.includes(1);
}

export function isInnerMove(turn: Turn): boolean {
  return turn.layers.length === 1 && turn.layers[0] > 0;
}
