import {
  FACES,
  type Color,
  type Face,
  type SolverMove,
  type Turn,
} from "../../cube/types";
import { applyTurn, invertTurn } from "../../cube/moves";
import {
  applyCenterPermutation,
  buildCenterSlotLookup,
  centerPermutationFor,
  countCenterFace,
  makeCenterState,
  makeCenterTarget,
} from "./shared";

const FACE_TOKENS: Turn[] = [];
for (const face of FACES) {
  for (const turns of [1, -1, 2] as const) {
    FACE_TOKENS.push({ face, layers: [0], turns });
  }
}

const WIDE_TOKENS: Turn[] = [];
for (const face of FACES) {
  for (const turns of [1, -1, 2] as const) {
    WIDE_TOKENS.push({ face, layers: [0, 1], turns });
  }
}

const ALL_TOKENS = [...FACE_TOKENS, ...WIDE_TOKENS];
const SLOT_LOOKUP = buildCenterSlotLookup();

interface SearchMove {
  turn: Turn;
  permutation: Int8Array;
}

const TOKEN_PERMUTATIONS = new Map<string, Int8Array>();
for (const turn of ALL_TOKENS) {
  TOKEN_PERMUTATIONS.set(tokenKey(turn), centerPermutationFor(turn, SLOT_LOOKUP));
}

function tokenKey(turn: Turn): string {
  return `${turn.face}|${turn.layers.join("+")}|${turn.turns}`;
}

function searchMove(turn: Turn): SearchMove {
  const key = tokenKey(turn);
  return { turn, permutation: TOKEN_PERMUTATIONS.get(key)! };
}

const SEARCH_FACE_MOVES = FACE_TOKENS.map(searchMove);
const SEARCH_WIDE_MOVES = WIDE_TOKENS.map(searchMove);
const SEARCH_ALL_MOVES = ALL_TOKENS.map(searchMove);

function setupSequences(): SearchMove[][] {
  const result: SearchMove[][] = [[]];
  const first = SEARCH_FACE_MOVES.map((move) => [move]);
  result.push(...first);
  for (const prefix of first) {
    for (const move of SEARCH_FACE_MOVES) {
      if (prefix[prefix.length - 1].turn.face === move.turn.face) continue;
      result.push([...prefix, move]);
    }
  }
  return result;
}

const SETUPS = setupSequences();

function applyMoves(state: Uint8Array, moves: readonly SearchMove[]): Uint8Array {
  let current = state;
  for (const move of moves) {
    current = applyCenterPermutation(current, move.permutation);
  }
  return current;
}

function countOnFace(
  state: Uint8Array,
  faceOfSlot: Uint8Array,
  target: Uint8Array,
  faceIndex: number,
): number {
  return countCenterFace(state, faceOfSlot, target, faceIndex);
}

function completedFacesOk(
  state: Uint8Array,
  faceOfSlot: Uint8Array,
  target: Uint8Array,
  completed: readonly number[],
): boolean {
  return completed.every(
    (faceIndex) =>
      countOnFace(state, faceOfSlot, target, faceIndex) === 4,
  );
}

function goalReached(
  state: Uint8Array,
  faceOfSlot: Uint8Array,
  target: Uint8Array,
  faceIndex: number,
  base: number,
  completed: readonly number[],
): boolean {
  return (
    countOnFace(state, faceOfSlot, target, faceIndex) > base &&
    completedFacesOk(state, faceOfSlot, target, completed)
  );
}

function searchPlain(
  state: Uint8Array,
  faceOfSlot: Uint8Array,
  target: Uint8Array,
  faceIndex: number,
  base: number,
  completed: readonly number[],
  maxDepth: number,
): Turn[] | null {
  const path: SearchMove[] = [];
  let found: SearchMove[] | null = null;

  const dfs = (current: Uint8Array, depth: number): boolean => {
    if (depth === maxDepth) {
      if (goalReached(current, faceOfSlot, target, faceIndex, base, completed)) {
        found = path.slice();
        return true;
      }
      return false;
    }
    for (const move of SEARCH_ALL_MOVES) {
      const previous = path[path.length - 1];
      if (previous && previous.turn.face === move.turn.face) continue;
      path.push(move);
      if (dfs(applyCenterPermutation(current, move.permutation), depth + 1)) {
        return true;
      }
      path.pop();
    }
    return false;
  };

  for (let depth = 1; depth <= maxDepth; depth += 1) {
    path.length = 0;
    if (dfs(state, depth)) break;
  }
  const matches = found as SearchMove[] | null;
  return matches ? matches.map((move) => move.turn) : null;
}

function searchInsertion(
  state: Uint8Array,
  faceOfSlot: Uint8Array,
  target: Uint8Array,
  faceIndex: number,
  base: number,
  completed: readonly number[],
  withTrail: boolean,
): Turn[] | null {
  for (const setup of SETUPS) {
    const setupState = applyMoves(state, setup);
    for (const wide of SEARCH_WIDE_MOVES) {
      const afterWide = applyCenterPermutation(setupState, wide.permutation);
      const inverseWide = searchMove(invertTurn(wide.turn));
      for (const face of SEARCH_FACE_MOVES) {
        if (face.turn.face === wide.turn.face) continue;
        const afterFace = applyCenterPermutation(afterWide, face.permutation);
        const afterInverse = applyCenterPermutation(
          afterFace,
          inverseWide.permutation,
        );
        const sequence = [...setup, wide, face, inverseWide];
        if (
          !withTrail &&
          goalReached(
            afterInverse,
            faceOfSlot,
            target,
            faceIndex,
            base,
            completed,
          )
        ) {
          return sequence.map((move) => move.turn);
        }
        if (!withTrail) continue;
        for (const trail of SEARCH_FACE_MOVES) {
          const afterTrail = applyCenterPermutation(
            afterInverse,
            trail.permutation,
          );
          if (
            goalReached(
              afterTrail,
              faceOfSlot,
              target,
              faceIndex,
              base,
              completed,
            )
          ) {
            return [...sequence, trail].map((move) => move.turn);
          }
        }
      }
    }
  }
  return null;
}

function solveOneCenterFace(
  facelets: readonly Color[],
  centerState: Uint8Array,
  scheme: Record<Face, Color>,
  face: Face,
  completed: number[],
  sequencePrefix: string,
): { facelets: Color[]; centerState: Uint8Array; moves: SolverMove[] } {
  const faceIndex = FACES.indexOf(face);
  const { target, faceOfSlot } = makeCenterTarget(scheme);
  let currentFacelets = facelets.slice();
  let currentState = centerState;
  const moves: SolverMove[] = [];
  let guard = 0;
  let sequence = 0;

  while (
    countOnFace(currentState, faceOfSlot, target, faceIndex) < 4 &&
    guard < 80
  ) {
    guard += 1;
    const base = countOnFace(currentState, faceOfSlot, target, faceIndex);
    const found =
      searchPlain(
        currentState,
        faceOfSlot,
        target,
        faceIndex,
        base,
        completed,
        3,
      ) ??
      searchInsertion(
        currentState,
        faceOfSlot,
        target,
        faceIndex,
        base,
        completed,
        false,
      ) ??
      searchInsertion(
        currentState,
        faceOfSlot,
        target,
        faceIndex,
        base,
        completed,
        true,
      );
    if (!found || found.length === 0) {
      throw new Error(`无法继续完成 ${face} 面中心块`);
    }
    sequence += 1;
    const sequenceId = `${sequencePrefix}-${face}-${sequence}`;
    for (const turn of found) {
      currentFacelets = applyTurn(currentFacelets as Color[], 4, turn);
      currentState = applyCenterPermutation(
        currentState,
        tokenPermutation(turn),
      );
      moves.push({ turn, phase: "centers", sequenceId });
    }
    const next = countOnFace(currentState, faceOfSlot, target, faceIndex);
    if (next <= base) {
      throw new Error(`中心块搜索没有推进 ${face} 面`);
    }
  }

  if (guard >= 80) throw new Error(`中心块搜索超过步数限制：${face}`);
  if (countOnFace(currentState, faceOfSlot, target, faceIndex) !== 4) {
    throw new Error(`中心块未完成：${face}`);
  }
  return { facelets: currentFacelets, centerState: currentState, moves };
}

function tokenPermutation(turn: Turn): Int8Array {
  const key = tokenKey(turn);
  const permutation = TOKEN_PERMUTATIONS.get(key);
  if (!permutation) throw new Error(`No center permutation for ${key}`);
  return permutation;
}

function faceOrderVariants(
  facelets: readonly Color[],
  scheme: Record<Face, Color>,
  first: Face,
  second: Face,
): Face[][] {
  const { target, faceOfSlot } = makeCenterTarget(scheme);
  const centerState = makeCenterState(facelets);
  const remaining = FACES.filter((face) => face !== first && face !== second);
  const score = (face: Face) =>
    countOnFace(centerState, faceOfSlot, target, FACES.indexOf(face));
  const byScore = remaining
    .slice()
    .sort((a, b) => score(b) - score(a));
  const staticOrder = remaining.slice();
  return [
    [first, second, ...byScore],
    [first, second, ...staticOrder],
    [second, first, ...byScore],
  ];
}

export interface CentersResult {
  facelets: Color[];
  moves: SolverMove[];
}

export function solveCenters4(
  facelets: readonly Color[],
  scheme: Record<Face, Color>,
): CentersResult {
  const variants = faceOrderVariants(facelets, scheme, "D", "U");
  let lastError: unknown = null;

  for (let variant = 0; variant < variants.length; variant += 1) {
    try {
      let current = facelets.slice();
      let centerState = makeCenterState(current);
      const completed: number[] = [];
      const moves: SolverMove[] = [];

      for (const face of variants[variant]) {
        const faceIndex = FACES.indexOf(face);
        const { target, faceOfSlot } = makeCenterTarget(scheme);
        if (
          countOnFace(centerState, faceOfSlot, target, faceIndex) === 4
        ) {
          completed.push(faceIndex);
          continue;
        }
        const result = solveOneCenterFace(
          current,
          centerState,
          scheme,
          face,
          completed,
          `centers-v${variant}`,
        );
        current = result.facelets;
        centerState = result.centerState;
        moves.push(...result.moves);
        completed.push(faceIndex);
      }

      const { target, faceOfSlot } = makeCenterTarget(scheme);
      if (
        !completed.every(
          (faceIndex) =>
            countOnFace(centerState, faceOfSlot, target, faceIndex) === 4,
        )
      ) {
        throw new Error("中心块最终校验失败");
      }
      return { facelets: current, moves };
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("无法完成 4×4 中心块");
}
