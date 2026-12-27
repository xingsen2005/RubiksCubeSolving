import { Check, ChevronRight, Play } from "lucide-react";
import { useEffect, useRef } from "react";
import {
  PHASE_LABELS,
  type Phase,
  type SolveStep,
} from "../domain/cube/types";

interface StepListProps {
  steps: SolveStep[];
  applied: number;
  animating: boolean;
}

interface PhaseGroup {
  phase: Phase;
  steps: SolveStep[];
}

function groupSteps(steps: SolveStep[]): PhaseGroup[] {
  const groups: PhaseGroup[] = [];
  for (const step of steps) {
    const last = groups[groups.length - 1];
    if (!last || last.phase !== step.phase) {
      groups.push({ phase: step.phase, steps: [step] });
    } else {
      last.steps.push(step);
    }
  }
  return groups;
}

export function StepList({ steps, applied, animating }: StepListProps) {
  const activeRef = useRef<HTMLDivElement | null>(null);
  const groups = groupSteps(steps);

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      block: "nearest",
      behavior: animating ? "auto" : "smooth",
    });
  }, [applied, animating]);

  return (
    <div className="step-list" data-testid="step-list" role="list">
      {groups.map((group) => (
        <section key={group.phase} className="step-group">
          <div className="step-group-head">
            <span>{PHASE_LABELS[group.phase]}</span>
            <span>
              {group.steps[0].index}–{group.steps[group.steps.length - 1].index}
            </span>
          </div>
          {group.steps.map((step) => {
            const done = step.index <= applied;
            const current = step.index === applied;
            const next = step.index === applied + 1;
            return (
              <div
                key={step.id}
                ref={current || (!current && next && applied === 0) ? activeRef : undefined}
                className={`step-row ${done ? "done" : ""} ${current ? "current" : ""} ${next ? "next" : ""}`}
                data-testid="step-row"
                aria-current={current ? "step" : undefined}
                role="listitem"
              >
                <span className="step-row-status">
                  {done ? (
                    <Check size={13} />
                  ) : next ? (
                    <Play size={12} fill="currentColor" />
                  ) : (
                    <ChevronRight size={13} />
                  )}
                </span>
                <span className="step-row-number">
                  {String(step.index).padStart(2, "0")}
                </span>
                <span className="step-row-notation">{step.notation}</span>
                <span className="step-row-meta">
                  {step.faceLabel} · {step.layerLabel}
                </span>
                <span className="step-row-direction">
                  {step.directionLabel}
                </span>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
