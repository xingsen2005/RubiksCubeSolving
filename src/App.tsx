import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CheckCircle2, MousePointerClick, Rotate3D } from "lucide-react";
import {
  useCubeStore,
  type AppPhase,
} from "./app/store";
import { useSolver } from "./app/useSolver";
import {
  CubeViewport,
  type CubeViewportHandle,
} from "./components/CubeViewport";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { SolvePanel } from "./components/SolvePanel";
import { StatusPanel } from "./components/StatusPanel";
import { Toast } from "./components/Toast";
import { TopBar } from "./components/TopBar";
import {
  applyTurn,
  invertTurn,
} from "./domain/cube/moves";
import { generateScramble } from "./domain/cube/scramble";
import {
  isSolvedFacelets,
  solvedFacelets,
} from "./domain/cube/state";
import type { Color, Order } from "./domain/cube/types";
import { validate3 } from "./domain/validation/validate3";
import { validate4 } from "./domain/validation/validate4";
import { SolverClientError } from "./workers/client";

const E2E_FAST =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).has("e2e");
const STEP_DURATION = E2E_FAST ? 2 : 390;

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: "default" | "danger";
  action: () => void;
}

export default function App() {
  const order = useCubeStore((state) => state.order);
  const sessions = useCubeStore((state) => state.sessions);
  const phase = useCubeStore((state) => state.phase);
  const editMode = useCubeStore((state) => state.editMode);
  const selectedColor = useCubeStore((state) => state.selectedColor);
  const solverReady = useCubeStore((state) => state.solverReady);
  const progress = useCubeStore((state) => state.progress);
  const failure = useCubeStore((state) => state.failure);
  const toast = useCubeStore((state) => state.toast);
  const scrambleProgress = useCubeStore((state) => state.scrambleProgress);

  const setOrder = useCubeStore((state) => state.setOrder);
  const undoEdit = useCubeStore((state) => state.undoEdit);
  const reset = useCubeStore((state) => state.reset);
  const startScramble = useCubeStore((state) => state.startScramble);
  const setScrambleProgress = useCubeStore(
    (state) => state.setScrambleProgress,
  );
  const finishScramble = useCubeStore((state) => state.finishScramble);
  const finishSolve = useCubeStore((state) => state.finishSolve);
  const failSolve = useCubeStore((state) => state.failSolve);
  const clearFailure = useCubeStore((state) => state.clearFailure);
  const cancelAnimation = useCubeStore((state) => state.cancelAnimation);
  const commitNext = useCubeStore((state) => state.commitNext);
  const commitPrevious = useCubeStore((state) => state.commitPrevious);
  const returnToStart = useCubeStore((state) => state.returnToStart);
  const setEditMode = useCubeStore((state) => state.setEditMode);
  const selectColor = useCubeStore((state) => state.selectColor);
  const showToast = useCubeStore((state) => state.showToast);
  const dismissToast = useCubeStore((state) => state.dismissToast);

  const sceneRef = useRef<CubeViewportHandle>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const { solve } = useSolver();

  const session = sessions[order];
  const facelets = session.facelets;
  const solution = session.solution;
  const applied = session.applied;
  const busy =
    phase === "animating" ||
    phase === "solving" ||
    phase === "scrambling";

  const validation = useMemo(() => {
    return order === 3 ? validate3(facelets) : validate4(facelets);
  }, [order, facelets]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => dismissToast(), 3400);
    return () => window.clearTimeout(timer);
  }, [toast, dismissToast]);

  const runSolver = useCallback(
    async (targetOrder: Order, targetFacelets: Color[]) => {
      try {
        const generated = await solve(
          targetOrder,
          targetFacelets,
          (nextProgress) => {
            useCubeStore.getState().setProgress(nextProgress);
          },
        );
        finishSolve(generated);
      } catch (error) {
        const issues =
          error instanceof SolverClientError ? error.issues : [];
        const message =
          error instanceof Error ? error.message : "求解失败：未知错误";
        failSolve(message, issues);
      }
    },
    [solve, finishSolve, failSolve],
  );

  const handleStickerClick = useCallback(
    (index: number) => {
      const state = useCubeStore.getState();
      if (state.phase !== "idle" || !state.editMode) return;
      state.setFacelet(index, state.selectedColor);
    },
    [],
  );

  const handleOrderChange = useCallback(
    (nextOrder: Order) => {
      if (busy) return;
      setOrder(nextOrder);
    },
    [busy, setOrder],
  );

  const handleGenerate = useCallback(() => {
    const state = useCubeStore.getState();
    if (state.phase !== "idle" || !validation.ok || validation.solved) return;
    const current = state.sessions[state.order];
    state.beginSolve();
    if (useCubeStore.getState().phase !== "solving") return;
    void runSolver(state.order, current.facelets.slice());
  }, [validation, runSolver]);

  const handleNext = useCallback(async () => {
    const state = useCubeStore.getState();
    if (state.phase !== "ready" || !state.sessions[state.order].solution) {
      return;
    }
    const current = state.sessions[state.order];
    const step = current.solution?.steps[current.applied];
    if (!step || !sceneRef.current) return;
    state.startAnimation();
    if (useCubeStore.getState().phase !== "animating") return;
    try {
      await sceneRef.current.animateTurn(step.turn, STEP_DURATION);
      const nextFacelets = applyTurn(
        current.facelets,
        state.order,
        step.turn,
      );
      commitNext(nextFacelets);
    } catch {
      cancelAnimation();
      showToast("转动未完成，请重试", "error");
    }
  }, [cancelAnimation, commitNext, showToast]);

  const handlePrevious = useCallback(async () => {
    const state = useCubeStore.getState();
    if (state.phase !== "ready" || !state.sessions[state.order].solution) {
      return;
    }
    const current = state.sessions[state.order];
    if (current.applied <= 0) return;
    const step = current.solution?.steps[current.applied - 1];
    if (!step || !sceneRef.current) return;
    const inverse = invertTurn(step.turn);
    state.startAnimation();
    if (useCubeStore.getState().phase !== "animating") return;
    try {
      await sceneRef.current.animateTurn(inverse, STEP_DURATION);
      const nextFacelets = applyTurn(current.facelets, state.order, inverse);
      commitPrevious(nextFacelets);
    } catch {
      cancelAnimation();
      showToast("转动未完成，请重试", "error");
    }
  }, [cancelAnimation, commitPrevious, showToast]);

  const handleScramble = useCallback(async () => {
    const state = useCubeStore.getState();
    if (
      state.phase === "animating" ||
      state.phase === "solving" ||
      state.phase === "scrambling"
    ) {
      return;
    }
    const targetOrder = state.order;
    const turns = generateScramble(targetOrder);
    const solved = solvedFacelets(targetOrder);
    startScramble();
    if (useCubeStore.getState().phase !== "scrambling") return;
    sceneRef.current?.rebuild({ order: targetOrder, facelets: solved });
    let current = solved;
    setScrambleProgress(0, turns.length);
    try {
      for (let index = 0; index < turns.length; index += 1) {
        setScrambleProgress(index + 1, turns.length);
        if (sceneRef.current) {
          await sceneRef.current.animateTurn(
            turns[index],
            E2E_FAST ? 1 : targetOrder === 3 ? 64 : 52,
          );
        }
        current = applyTurn(current, targetOrder, turns[index]);
      }
    } catch {
      failSolve("打乱动画中断，请重试。", []);
      return;
    }
    finishScramble(current);
    await runSolver(targetOrder, current);
  }, [
    failSolve,
    finishScramble,
    runSolver,
    setScrambleProgress,
    startScramble,
  ]);

  const performReset = useCallback(() => {
    const state = useCubeStore.getState();
    const solved = solvedFacelets(state.order);
    sceneRef.current?.rebuild({ order: state.order, facelets: solved });
    reset();
  }, [reset]);

  const handleReset = useCallback(() => {
    const state = useCubeStore.getState();
    if (
      state.phase === "animating" ||
      state.phase === "solving" ||
      state.phase === "scrambling"
    ) {
      return;
    }
    const current = state.sessions[state.order];
    const solved = isSolvedFacelets(current.facelets, state.order);
    if (!current.solution && solved && !state.editMode) {
      showToast("当前已经是已还原状态", "info");
      return;
    }
    setConfirm({
      title: "重置魔方？",
      message: "这会清除当前贴纸状态和还原步骤，把魔方恢复为已还原。",
      confirmLabel: "重置",
      tone: "danger",
      action: performReset,
    });
  }, [performReset, showToast]);

  const handleReturnToStart = useCallback(() => {
    const state = useCubeStore.getState();
    const current = state.sessions[state.order];
    if (!current.solution || state.phase === "animating") return;
    sceneRef.current?.rebuild({
      order: state.order,
      facelets: current.solution.baseFacelets,
    });
    returnToStart();
  }, [returnToStart]);

  const handleEditRequest = useCallback(() => {
    const state = useCubeStore.getState();
    if (
      state.phase === "animating" ||
      state.phase === "solving" ||
      state.phase === "scrambling"
    ) {
      return;
    }
    if (state.sessions[state.order].solution) {
      setConfirm({
        title: "重新编辑魔方？",
        message:
          "当前还原方案会被丢弃。魔方会保留在画面中的状态，并进入贴纸编辑模式。",
        confirmLabel: "重新编辑",
        action: () => {
          useCubeStore.getState().leaveSolutionForEdit();
        },
      });
      return;
    }
    if (state.phase === "error") clearFailure();
    setEditMode(!state.editMode);
  }, [clearFailure, setEditMode]);

  const handleEditSolution = useCallback(() => {
    setConfirm({
      title: "重新编辑魔方？",
      message:
        "当前还原方案会被丢弃。魔方会保留在画面中的状态，并进入贴纸编辑模式。",
      confirmLabel: "重新编辑",
      action: () => {
        useCubeStore.getState().leaveSolutionForEdit();
      },
    });
  }, []);

  const handleRetry = useCallback(() => {
    const state = useCubeStore.getState();
    if (state.phase !== "error") return;
    if (!validation.ok || validation.solved) {
      state.clearFailure();
      return;
    }
    const current = state.sessions[state.order];
    state.beginSolve();
    if (useCubeStore.getState().phase !== "solving") return;
    void runSolver(state.order, current.facelets.slice());
  }, [runSolver, validation]);

  const nextRef = useRef(handleNext);
  const previousRef = useRef(handlePrevious);
  nextRef.current = handleNext;
  previousRef.current = handlePrevious;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        void nextRef.current();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        void previousRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const phaseLabel: Record<AppPhase, string> = {
    idle: editMode ? "贴纸编辑" : "自由观察",
    scrambling: "打乱中",
    solving: "分析中",
    animating: "转动中",
    ready: "逐步还原",
    completed: "还原完成",
    error: "需要处理",
  };

  return (
    <div className="app-shell">
      <TopBar
        order={order}
        phase={phase}
        solverReady={solverReady}
        onOrderChange={handleOrderChange}
        onScramble={() => void handleScramble()}
        onReset={handleReset}
      />

      <main className="workspace">
        <section className="viewport-card">
          <CubeViewport
            ref={sceneRef}
            order={order}
            facelets={facelets}
            editMode={editMode}
            onStickerClick={handleStickerClick}
          />

          <div className="viewport-top">
            <span className="viewport-chip strong">
              {order}×{order}
            </span>
            <span className="viewport-chip">{phaseLabel[phase]}</span>
          </div>

          <div className="viewport-bottom">
            <div className="interaction-hint">
              <MousePointerClick size={15} />
              <span>
                {editMode
                  ? "点击贴纸改色 · 拖动旋转 · 滚轮缩放"
                  : "拖动旋转视角 · 滚轮缩放"}
              </span>
            </div>
            <button
              type="button"
              className="view-reset"
              onClick={() => sceneRef.current?.resetView()}
              title="恢复默认视角"
            >
              <Rotate3D size={16} />
              视角复位
            </button>
          </div>

          {validation.solved && !solution && phase === "idle" && (
            <div className="solved-float">
              <CheckCircle2 size={17} />
              已还原
            </div>
          )}

          {phase === "scrambling" && (
            <div className="viewport-progress">
              <span>打乱中</span>
              <strong>
                {scrambleProgress?.current ?? 0} /{" "}
                {scrambleProgress?.total ?? "…"}
              </strong>
            </div>
          )}

          {phase === "solving" && (
            <div className="viewport-progress">
              <span>本地分析</span>
              <strong>{progress?.label ?? "准备中"}</strong>
            </div>
          )}
        </section>

        <aside className="right-rail">
          <StatusPanel
            order={order}
            phase={phase}
            validation={validation}
            hasSolution={Boolean(solution)}
            editMode={editMode}
            selectedColor={selectedColor}
            historyLength={session.history.length}
            onToggleEdit={handleEditRequest}
            onEditSolution={handleEditSolution}
            onSelectColor={selectColor}
            onUndo={undoEdit}
          />
          <SolvePanel
            order={order}
            phase={phase}
            validation={validation}
            solution={solution}
            applied={applied}
            solverReady={solverReady}
            progress={progress}
            scrambleProgress={scrambleProgress}
            failure={failure}
            onGenerate={handleGenerate}
            onNext={() => void handleNext()}
            onPrevious={() => void handlePrevious()}
            onReturnToStart={handleReturnToStart}
            onRetry={handleRetry}
            onScramble={() => void handleScramble()}
          />
        </aside>
      </main>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title ?? ""}
        message={confirm?.message ?? ""}
        confirmLabel={confirm?.confirmLabel}
        tone={confirm?.tone}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const action = confirm?.action;
          setConfirm(null);
          action?.();
        }}
      />

      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          tone={toast.tone}
          onDismiss={dismissToast}
        />
      )}
    </div>
  );
}
