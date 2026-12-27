import { ArrowRight, Sparkles } from "lucide-react";
import type { SolveStep } from "../domain/cube/types";

interface StepCardProps {
  step: SolveStep | null;
  nextStep: SolveStep | null;
  applied: number;
  total: number;
  completed: boolean;
}

export function StepCard({
  step,
  nextStep,
  applied,
  total,
  completed,
}: StepCardProps) {
  const shown = step ?? nextStep;
  const isNext = !step && Boolean(nextStep);
  const stepNumber = step ? applied : Math.min(applied + 1, total);

  if (!shown) {
    return (
      <div className="step-card empty">
        <Sparkles size={20} />
        <span>正在准备步骤</span>
      </div>
    );
  }

  return (
    <div className={`step-card ${completed ? "is-complete" : ""}`}>
      <div className="step-card-top">
        <div>
          <span className="eyebrow">
            {completed ? "还原完成" : isNext ? "下一步" : "当前步"}
          </span>
          <div className="step-index">
            第 {stepNumber} 步 <span>/ {total}</span>
          </div>
        </div>
        <span className="phase-chip">{shown.phaseLabel}</span>
      </div>

      <div className="step-main">
        <div className="step-notation">{shown.notation}</div>
        <div className="step-motion">
          <div>
            <span>转动面</span>
            <strong>{shown.faceLabel}</strong>
          </div>
          <ArrowRight size={15} className="motion-arrow" />
          <div>
            <span>转动层</span>
            <strong>{shown.layerLabel}</strong>
          </div>
          <ArrowRight size={15} className="motion-arrow" />
          <div>
            <span>方向</span>
            <strong>{shown.directionLabel}</strong>
          </div>
        </div>
      </div>

      <p className="step-description">{shown.description}</p>

      <div className="direction-note">
        顺时针 = 从该面外侧正对该面观察。
      </div>
    </div>
  );
}
