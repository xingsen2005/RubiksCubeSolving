import type { Color, Order, Solution } from "../domain/cube/types";
import type { SolverProgressStage } from "../domain/solver/solve";
import type { ValidationIssue } from "../domain/validation/types";

export interface SolveRequest {
  type: "solve";
  id: number;
  order: Order;
  facelets: Color[];
}

export type WorkerRequest = SolveRequest;

export type WorkerResponse =
  | { type: "ready" }
  | { type: "fatal"; message: string }
  | {
      type: "progress";
      id: number;
      stage: SolverProgressStage;
      label: string;
    }
  | { type: "result"; id: number; ok: true; solution: Solution }
  | {
      type: "result";
      id: number;
      ok: false;
      message: string;
      issues: ValidationIssue[];
    };
