import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type { AppPhase } from "../app/store";
import type {
  Order,
  Solution,
  SolveStep,
} from "../domain/cube/types";
import type { ValidationResult } from "../domain/validation/types";
import type { SolverProgressInfo } from "../workers/client";
import { StepCard } from "./StepCard";
import { StepList } from "./StepList";

interface SolvePanelProps {
  order: Order;
  phase: AppPhase;
  validation: ValidationResult;
  solution: Solution | null;
  applied: number;
  solverReady: boolean;
  progress: SolverProgressInfo | null;
  scrambleProgress: { current: number; total: number } | null;
  failure: { message: string; issues: { message: string }[] } | null;
  onGenerate(): void;
  onNext(): void;
  onPrevious(): void;
  onReturnToStart(): void;
  onRetry(): void;
  onScramble(): void;
}

const STAGES = [
  { key: "validating", label: "校验状态" },
  { key: "centers", label: "中心块" },
  { key: "edges", label: "棱块配对" },
  { key: "parity", label: "奇偶修正" },
  { key: "threeByThree", label: "三阶计算" },
  { key: "verifying", label: "最终验证" },
] as const;

export function SolvePanel({
  order,
  phase,
  validation,
  solution,
  applied,
  solverReady,
  progress,
  scrambleProgress,
  failure,
  onGenerate,
  onNext,
  onPrevious,
  onReturnToStart,
  onRetry,
  onScramble,
}: SolvePanelProps) {
  const busy =
    phase === "animating" || phase === "solving" || phase === "scrambling";

  if (phase === "scrambling") {
    const current = scrambleProgress?.current ?? 0;
    const total = scrambleProgress?.total ?? 0;
    return (
      <section className="card solve-panel">
        <div className="loading-state" data-testid="scrambling-state">
          <LoaderCircle className="spin" size={32} />
          <span className="eyebrow">SCRAMBLING</span>
          <h2>正在随机打乱</h2>
          <p>
            {total > 0 ? `转动 ${current} / ${total}` : "正在生成打乱序列"}
          </p>
          <div className="progress-track">
            <span
              style={{
                width: `${total > 0 ? (current / total) * 100 : 8}%`,
              }}
            />
          </div>
        </div>
      </section>
    );
  }

  if (phase === "solving") {
    const currentStage = progress?.stage ?? "validating";
    const visibleStages =
      order === 3
        ? STAGES.filter(
            (stage) =>
              stage.key === "validating" ||
              stage.key === "threeByThree" ||
              stage.key === "verifying",
          )
        : STAGES;
    const currentIndex = visibleStages.findIndex(
      (item) => item.key === currentStage,
    );
    return (
      <section className="card solve-panel">
        <div className="loading-state" data-testid="solving-state">
          <LoaderCircle className="spin" size={32} />
          <span className="eyebrow">SOLVING LOCALLY</span>
          <h2>{progress?.label ?? "正在计算还原步骤"}</h2>
          <p>
            {solverReady
              ? "所有计算都在本机完成，不需要网络。"
              : "求解引擎首次预热需要几秒钟，请稍候。"}
          </p>
          <div className="stage-list">
            {visibleStages.map((stage, index) => {
              return (
                <div
                  key={stage.key}
                  className={`stage ${index < currentIndex ? "done" : ""} ${index === currentIndex ? "active" : ""}`}
                >
                  <span className="stage-dot" />
                  {stage.label}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  if (phase === "error") {
    return (
      <section className="card solve-panel">
        <div className="error-state" role="alert" data-testid="solve-error">
          <AlertTriangle size={28} />
          <span className="eyebrow">SOLVER STOPPED</span>
          <h2>无法生成还原步骤</h2>
          <p>{failure?.message ?? "当前状态无法解析。"}</p>
          {failure && failure.issues.length > 0 && (
            <ul className="error-list">
              {failure.issues.slice(0, 5).map((issue, index) => (
                <li key={index}>{issue.message}</li>
              ))}
            </ul>
          )}
          <div className="error-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onRetry}
              data-testid="retry-solve"
            >
              <RotateCcw size={16} />
              重试
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onScramble}
            >
              重新打乱
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!solution) {
    const solved = validation.solved;
    const invalid = !validation.ok;
    const disabled = solved || invalid || busy;
    return (
      <section className="card solve-panel">
        <div className="solve-cta">
          <div className="cta-heading">
            <span className="eyebrow">NEXT STEP</span>
            <h2>生成还原步骤</h2>
            <p>
              {solved
                ? "魔方已经还原。打乱它，或编辑贴纸创建自定义状态。"
                : invalid
                  ? "请先修正右侧标记的状态问题，再生成步骤。"
                  : "根据当前状态在本地计算完整步骤。每一步都会对应一次明确的层转动。"}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-large"
            onClick={onGenerate}
            disabled={disabled}
            data-testid="generate-solution"
          >
            <Sparkles size={19} />
            生成还原步骤
          </button>
          {!solverReady && !disabled && (
            <p className="solver-hint">
              求解引擎仍在预热，点击后任务会排队执行。
            </p>
          )}
          <div className="method-note">
            <span>{order === 3 ? "Kociemba 两阶段" : "降阶法 + Kociemba"}</span>
            <span>{order === 3 ? "短解，约 20 步" : "中心块 / 棱块 / 奇偶"}</span>
          </div>
        </div>
      </section>
    );
  }

  const steps = solution.steps;
  const total = steps.length;
  const currentStep: SolveStep | null = applied > 0 ? steps[applied - 1] : null;
  const nextStep: SolveStep | null = applied < total ? steps[applied] : null;
  const completed = applied >= total;
  const percent = total > 0 ? (applied / total) * 100 : 0;

  return (
    <section className="card solve-panel has-solution">
      <div className="solve-panel-head">
        <div>
          <span className="eyebrow">GUIDED SOLVE</span>
          <h2>逐步还原</h2>
        </div>
        <span className="step-count-badge">
          {applied} / {total}
        </span>
      </div>

      {completed && (
        <div className="success-banner" data-testid="solve-complete">
          <CheckCircle2 size={22} />
          <div>
            <strong>还原完成</strong>
            <span>共执行 {total} 步。你可以再次打乱、回到起点或重新编辑。</span>
          </div>
        </div>
      )}

      <StepCard
        step={currentStep}
        nextStep={nextStep}
        applied={applied}
        total={total}
        completed={completed}
      />

      <div className="progress-block">
        <div className="progress-meta">
          <span>还原进度</span>
          <span>{Math.round(percent)}%</span>
        </div>
        <div className="progress-track">
          <span style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div className="step-list-heading">
        <span>完整步骤</span>
        <span>{solution.method}</span>
      </div>
      <StepList steps={steps} applied={applied} animating={busy} />

      <div className="playback-controls">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onPrevious}
          disabled={applied <= 0 || busy}
          data-testid="previous-step"
        >
          <ChevronLeft size={18} />
          上一步
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onNext}
          disabled={applied >= total || busy}
          data-testid="next-step"
        >
          {completed ? (
            <>
              <CheckCircle2 size={18} />
              已完成
            </>
          ) : (
            <>
              下一步
              <ChevronRight size={18} />
            </>
          )}
        </button>
      </div>

      <div className="playback-footer">
        <button
          type="button"
          className="text-button"
          onClick={onReturnToStart}
          disabled={busy}
        >
          <ArrowLeft size={14} />
          回到起点
        </button>
        <span>
          <ArrowRight size={13} />
          方向从对应面外侧观察
        </span>
      </div>
    </section>
  );
}
