import { create } from "zustand";
import {
  COLORS,
  type Color,
  type Order,
  type Solution,
} from "../domain/cube/types";
import { solvedFacelets } from "../domain/cube/state";
import type { SolverProgressStage } from "../domain/solver/solve";
import type { ValidationIssue } from "../domain/validation/types";

export type AppPhase =
  | "idle"
  | "scrambling"
  | "solving"
  | "animating"
  | "ready"
  | "completed"
  | "error";

export interface EditRecord {
  index: number;
  previous: Color;
}

export interface Session {
  facelets: Color[];
  solution: Solution | null;
  applied: number;
  history: EditRecord[];
}

interface Toast {
  id: number;
  message: string;
  tone: "info" | "success" | "error";
}

interface ProgressInfo {
  stage: SolverProgressStage;
  label: string;
}

interface SolverFailure {
  message: string;
  issues: ValidationIssue[];
}

interface CubeStore {
  order: Order;
  sessions: Record<Order, Session>;
  phase: AppPhase;
  editMode: boolean;
  selectedColor: Color;
  solverReady: boolean;
  progress: ProgressInfo | null;
  failure: SolverFailure | null;
  toast: Toast | null;
  scrambleProgress: { current: number; total: number } | null;

  setOrder(order: Order): void;
  setFacelet(index: number, color: Color): void;
  undoEdit(): void;
  reset(): void;
  startScramble(): void;
  setScrambleProgress(current: number, total: number): void;
  finishScramble(facelets: Color[]): void;
  beginSolve(): void;
  finishSolve(solution: Solution): void;
  failSolve(message: string, issues?: ValidationIssue[]): void;
  clearFailure(): void;
  startAnimation(): void;
  cancelAnimation(): void;
  commitNext(facelets: Color[]): void;
  commitPrevious(facelets: Color[]): void;
  returnToStart(): void;
  leaveSolutionForEdit(): void;
  toggleEditMode(): void;
  setEditMode(enabled: boolean): void;
  selectColor(color: Color): void;
  setSolverReady(ready: boolean): void;
  setProgress(progress: ProgressInfo | null): void;
  showToast(message: string, tone?: Toast["tone"]): void;
  dismissToast(): void;
}

function createSession(order: Order): Session {
  return {
    facelets: solvedFacelets(order),
    solution: null,
    applied: 0,
    history: [],
  };
}

function phaseFor(session: Session): AppPhase {
  if (!session.solution) return "idle";
  return session.applied >= session.solution.steps.length
    ? "completed"
    : "ready";
}

function currentSession(state: CubeStore): Session {
  return state.sessions[state.order];
}

let toastId = 1;

export const useCubeStore = create<CubeStore>((set, get) => ({
  order: 3,
  sessions: {
    3: createSession(3),
    4: createSession(4),
  },
  phase: "idle",
  editMode: false,
  selectedColor: "white",
  solverReady: false,
  progress: null,
  failure: null,
  toast: null,
  scrambleProgress: null,

  setOrder(order) {
    const state = get();
    if (
      state.phase === "animating" ||
      state.phase === "solving" ||
      state.phase === "scrambling"
    ) {
      return;
    }
    const session = state.sessions[order];
    set({
      order,
      phase: phaseFor(session),
      editMode: false,
      failure: null,
      progress: null,
      scrambleProgress: null,
    });
  },

  setFacelet(index, color) {
    const state = get();
    if (state.phase !== "idle" || !state.editMode) return;
    const session = currentSession(state);
    if (session.solution) return;
    const previous = session.facelets[index];
    if (previous === color) return;
    const facelets = session.facelets.slice();
    facelets[index] = color;
    set({
      sessions: {
        ...state.sessions,
        [state.order]: {
          ...session,
          facelets,
          history: [...session.history, { index, previous }].slice(-50),
        },
      },
      failure: null,
    });
  },

  undoEdit() {
    const state = get();
    if (state.phase !== "idle") return;
    const session = currentSession(state);
    const record = session.history[session.history.length - 1];
    if (!record) return;
    const facelets = session.facelets.slice();
    facelets[record.index] = record.previous;
    set({
      sessions: {
        ...state.sessions,
        [state.order]: {
          ...session,
          facelets,
          history: session.history.slice(0, -1),
        },
      },
      failure: null,
    });
  },

  reset() {
    const state = get();
    if (
      state.phase === "animating" ||
      state.phase === "solving" ||
      state.phase === "scrambling"
    ) {
      return;
    }
    set({
      sessions: {
        ...state.sessions,
        [state.order]: createSession(state.order),
      },
      phase: "idle",
      editMode: false,
      failure: null,
      progress: null,
      scrambleProgress: null,
      toast: { id: toastId++, message: "魔方已重置", tone: "info" },
    });
  },

  startScramble() {
    const state = get();
    if (
      state.phase === "animating" ||
      state.phase === "solving" ||
      state.phase === "scrambling"
    ) {
      return;
    }
    set({
      sessions: {
        ...state.sessions,
        [state.order]: createSession(state.order),
      },
      phase: "scrambling",
      editMode: false,
      failure: null,
      progress: null,
      scrambleProgress: { current: 0, total: 0 },
    });
  },

  setScrambleProgress(current, total) {
    set({ scrambleProgress: { current, total } });
  },

  finishScramble(facelets) {
    const state = get();
    const session = currentSession(state);
    set({
      sessions: {
        ...state.sessions,
        [state.order]: { ...session, facelets: facelets.slice() },
      },
      phase: "solving",
      scrambleProgress: null,
    });
  },

  beginSolve() {
    const state = get();
    if (
      state.phase === "animating" ||
      state.phase === "solving" ||
      state.phase === "scrambling"
    ) {
      return;
    }
    set({
      phase: "solving",
      failure: null,
      progress: { stage: "validating", label: "正在准备求解器" },
    });
  },

  finishSolve(solution) {
    const state = get();
    const session = currentSession(state);
    set({
      sessions: {
        ...state.sessions,
        [state.order]: {
          ...session,
          facelets: solution.baseFacelets.slice(),
          solution,
          applied: 0,
          history: [],
        },
      },
      phase: "ready",
      editMode: false,
      progress: null,
      failure: null,
      toast: {
        id: toastId++,
        message: `已生成 ${solution.steps.length} 步还原方案`,
        tone: "success",
      },
    });
  },

  failSolve(message, issues = []) {
    set({
      phase: "error",
      failure: { message, issues },
      progress: null,
      scrambleProgress: null,
    });
  },

  clearFailure() {
    set({ failure: null, phase: get().sessions[get().order].solution ? "ready" : "idle" });
  },

  startAnimation() {
    if (get().phase !== "ready") return;
    set({ phase: "animating" });
  },

  cancelAnimation() {
    if (get().phase !== "animating") return;
    set({ phase: phaseFor(currentSession(get())) });
  },

  commitNext(facelets) {
    const state = get();
    const session = currentSession(state);
    if (!session.solution) return;
    const applied = Math.min(
      session.solution.steps.length,
      session.applied + 1,
    );
    set({
      sessions: {
        ...state.sessions,
        [state.order]: { ...session, facelets: facelets.slice(), applied },
      },
      phase:
        applied >= session.solution.steps.length ? "completed" : "ready",
    });
  },

  commitPrevious(facelets) {
    const state = get();
    const session = currentSession(state);
    if (!session.solution || session.applied <= 0) return;
    set({
      sessions: {
        ...state.sessions,
        [state.order]: {
          ...session,
          facelets: facelets.slice(),
          applied: session.applied - 1,
        },
      },
      phase: "ready",
    });
  },

  returnToStart() {
    const state = get();
    const session = currentSession(state);
    if (!session.solution) return;
    set({
      sessions: {
        ...state.sessions,
        [state.order]: {
          ...session,
          facelets: session.solution.baseFacelets.slice(),
          applied: 0,
        },
      },
      phase: "ready",
    });
  },

  leaveSolutionForEdit() {
    const state = get();
    const session = currentSession(state);
    set({
      sessions: {
        ...state.sessions,
        [state.order]: {
          ...session,
          solution: null,
          applied: 0,
          history: [],
        },
      },
      phase: "idle",
      editMode: true,
      failure: null,
      progress: null,
    });
  },

  toggleEditMode() {
    const state = get();
    if (state.phase !== "idle") return;
    set({ editMode: !state.editMode });
  },

  setEditMode(enabled) {
    if (get().phase !== "idle") return;
    set({ editMode: enabled });
  },

  selectColor(color) {
    if (!COLORS.includes(color)) return;
    set({ selectedColor: color });
  },

  setSolverReady(ready) {
    set({ solverReady: ready });
  },

  setProgress(progress) {
    set({ progress });
  },

  showToast(message, tone = "info") {
    set({ toast: { id: toastId++, message, tone } });
  },

  dismissToast() {
    set({ toast: null });
  },
}));
