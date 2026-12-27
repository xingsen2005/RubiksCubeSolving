import Cube from "cubejs";
import type { Face, Turn } from "../cube/types";
import { parseMove } from "../cube/moves";

let initialized = false;
let initPromise: Promise<void> | null = null;

export function ensureKociemba(): Promise<void> {
  if (initialized) return Promise.resolve();
  if (!initPromise) {
    initPromise = new Promise<void>((resolve, reject) => {
      try {
        // cubejs performs the two-phase table build synchronously.
        Cube.initSolver();
        initialized = true;
        resolve();
      } catch (error) {
        initPromise = null;
        reject(error);
      }
    });
  }
  return initPromise;
}

export function isKociembaReady(): boolean {
  return initialized;
}

export function solve3Normalized(normalized: readonly Face[]): {
  algorithm: string;
  turns: Turn[];
} {
  if (!initialized) {
    throw new Error("Kociemba solver has not been initialized");
  }
  if (normalized.length !== 54) {
    throw new Error(`Expected 54 facelets, got ${normalized.length}`);
  }
  const cube = Cube.fromString(normalized.join(""));
  const algorithm = cube.solve();
  if (!algorithm) throw new Error("Kociemba returned an empty solution");
  const turns = algorithm
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => parseMove(token, 3));
  return { algorithm, turns };
}
