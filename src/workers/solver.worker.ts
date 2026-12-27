import type { WorkerRequest, WorkerResponse, SolveRequest } from "./protocol";
import { ensureKociemba } from "../domain/solver/kociemba";
import { solveCube, SolverError } from "../domain/solver/solve";

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse): void;
}

const scope = self as unknown as WorkerScope;
let initError: string | null = null;

const ready = ensureKociemba()
  .then(() => {
    scope.postMessage({ type: "ready" });
  })
  .catch((error: unknown) => {
    initError =
      error instanceof Error ? error.message : "求解器初始化失败";
    scope.postMessage({ type: "fatal", message: initError });
  });

async function handleSolve(request: SolveRequest): Promise<void> {
  await ready;
  if (initError) {
    scope.postMessage({
      type: "result",
      id: request.id,
      ok: false,
      message: `求解器初始化失败：${initError}`,
      issues: [],
    });
    return;
  }

  try {
    const solution = await solveCube(
      { order: request.order, facelets: request.facelets },
      {
        onProgress: (progress) => {
          scope.postMessage({
            type: "progress",
            id: request.id,
            stage: progress.stage,
            label: progress.label,
          });
        },
      },
    );
    scope.postMessage({
      type: "result",
      id: request.id,
      ok: true,
      solution,
    });
  } catch (error) {
    if (error instanceof SolverError) {
      scope.postMessage({
        type: "result",
        id: request.id,
        ok: false,
        message: error.message,
        issues: error.issues,
      });
    } else {
      scope.postMessage({
        type: "result",
        id: request.id,
        ok: false,
        message:
          error instanceof Error
            ? `求解失败：${error.message}`
            : "求解失败：未知错误",
        issues: [],
      });
    }
  }
}

scope.onmessage = (event: MessageEvent<WorkerRequest>): void => {
  const request = event.data;
  if (!request || request.type !== "solve") return;
  void handleSolve(request);
};
