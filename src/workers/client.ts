import type {
  SolveRequest,
  WorkerResponse,
} from "./protocol";
import type { Color, Order, Solution } from "../domain/cube/types";
import type { SolverProgressStage } from "../domain/solver/solve";
import type { ValidationIssue } from "../domain/validation/types";

export interface SolverProgressInfo {
  stage: SolverProgressStage;
  label: string;
}

export class SolverClientError extends Error {
  readonly issues: ValidationIssue[];

  constructor(message: string, issues: ValidationIssue[] = []) {
    super(message);
    this.name = "SolverClientError";
    this.issues = issues;
  }
}

interface Pending {
  resolve: (solution: Solution) => void;
  reject: (error: Error) => void;
  onProgress?: (progress: SolverProgressInfo) => void;
  timer: number;
}

export class SolverClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private ready = false;
  private readyListeners = new Set<(ready: boolean) => void>();

  constructor() {
    this.spawn();
  }

  get isReady(): boolean {
    return this.ready;
  }

  onReadyChange(listener: (ready: boolean) => void): () => void {
    this.readyListeners.add(listener);
    listener(this.ready);
    return () => this.readyListeners.delete(listener);
  }

  solve(
    order: Order,
    facelets: readonly Color[],
    onProgress?: (progress: SolverProgressInfo) => void,
  ): Promise<Solution> {
    if (!this.worker) this.spawn();
    const worker = this.worker;
    if (!worker) {
      return Promise.reject(new SolverClientError("求解器 Worker 不可用"));
    }
    const id = this.nextId;
    this.nextId += 1;
    const request: SolveRequest = {
      type: "solve",
      id,
      order,
      facelets: facelets.slice(),
    };
    return new Promise<Solution>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        const pending = this.pending.get(id);
        if (!pending) return;
        this.pending.delete(id);
        pending.reject(
          new SolverClientError(
            "求解超时。已停止本次计算，请重试或重置魔方。",
          ),
        );
        this.resetWorker();
      }, 30_000);
      this.pending.set(id, { resolve, reject, onProgress, timer });
      worker.postMessage(request);
    });
  }

  terminate(): void {
    this.worker?.terminate();
    this.worker = null;
    this.failAll(new SolverClientError("求解器已关闭"));
  }

  private spawn(): void {
    this.ready = false;
    this.notifyReady();
    const worker = new Worker(new URL("./solver.worker.ts", import.meta.url), {
      type: "module",
    });
    this.worker = worker;
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      this.handleMessage(event.data);
    };
    worker.onerror = (event) => {
      const message = event.message || "求解器 Worker 发生错误";
      this.failAll(new SolverClientError(message));
      this.ready = false;
      this.notifyReady();
    };
  }

  private handleMessage(message: WorkerResponse): void {
    if (message.type === "ready") {
      this.ready = true;
      this.notifyReady();
      return;
    }
    if (message.type === "fatal") {
      this.ready = false;
      this.notifyReady();
      this.failAll(new SolverClientError(message.message));
      return;
    }
    if (message.type === "progress") {
      this.pending.get(message.id)?.onProgress?.({
        stage: message.stage,
        label: message.label,
      });
      return;
    }
    const pending = this.pending.get(message.id);
    if (!pending) return;
    this.pending.delete(message.id);
    window.clearTimeout(pending.timer);
    if (message.ok) {
      pending.resolve(message.solution);
    } else {
      pending.reject(new SolverClientError(message.message, message.issues));
    }
  }

  private failAll(error: Error): void {
    for (const pending of this.pending.values()) {
      window.clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }

  private resetWorker(): void {
    this.worker?.terminate();
    this.worker = null;
    this.failAll(new SolverClientError("求解器已重启"));
    this.spawn();
  }

  private notifyReady(): void {
    for (const listener of this.readyListeners) listener(this.ready);
  }
}
