import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Pencil,
  Undo2,
} from "lucide-react";
import {
  COLORS,
  COLOR_HEX,
  COLOR_LABELS,
  type Color,
  type Order,
} from "../domain/cube/types";
import type { ValidationResult } from "../domain/validation/types";
import type { AppPhase } from "../app/store";
import { ColorCounts } from "./ColorCounts";

interface StatusPanelProps {
  order: Order;
  phase: AppPhase;
  validation: ValidationResult;
  hasSolution: boolean;
  editMode: boolean;
  selectedColor: Color;
  historyLength: number;
  onToggleEdit(): void;
  onEditSolution(): void;
  onSelectColor(color: Color): void;
  onUndo(): void;
}

export function StatusPanel({
  order,
  phase,
  validation,
  hasSolution,
  editMode,
  selectedColor,
  historyLength,
  onToggleEdit,
  onEditSolution,
  onSelectColor,
  onUndo,
}: StatusPanelProps) {
  const busy =
    phase === "animating" || phase === "solving" || phase === "scrambling";
  const issues = hasSolution ? [] : validation.issues;
  const solved = validation.solved && !hasSolution;
  const transientLabel =
    phase === "scrambling"
      ? "打乱中"
      : phase === "solving"
        ? "分析中"
        : phase === "animating"
          ? "转动中"
          : null;
  const statusLabel =
    transientLabel ??
    (hasSolution
      ? phase === "completed"
        ? "已完成"
        : "还原中"
      : solved
        ? "已还原"
        : issues.length > 0
          ? "待修正"
          : "可还原");
  const statusTone = hasSolution
    ? phase === "completed"
      ? "success"
      : "active"
    : transientLabel
      ? "active"
      : solved
      ? "success"
      : issues.length > 0
        ? "danger"
        : "active";

  return (
    <section className="card status-panel">
      <div className="card-heading">
        <div>
          <span className="eyebrow">CUBE STATE</span>
          <h2>{order}×{order} 当前状态</h2>
        </div>
        <span className={`status-pill ${statusTone}`}>{statusLabel}</span>
      </div>

      <ColorCounts counts={validation.counts} expected={order * order} />

      {issues.length > 0 && (
        <div className="issue-box" role="alert">
          <div className="issue-title">
            <AlertTriangle size={16} />
            <span>当前状态无法还原</span>
          </div>
          <ul>
            {issues.slice(0, 5).map((issue, index) => (
              <li key={`${issue.code}-${index}`}>{issue.message}</li>
            ))}
          </ul>
          {issues.length > 5 && (
            <p className="issue-more">还有 {issues.length - 5} 条问题</p>
          )}
        </div>
      )}

      {solved && !hasSolution && !transientLabel && (
        <div className="solved-note">
          <CheckCircle2 size={16} />
          <span>六个面已经同色。可以打乱，或编辑贴纸设置自定义状态。</span>
        </div>
      )}

      <div className="edit-section">
        <div className="section-row">
          <div>
            <h3>贴纸编辑</h3>
            <p>只修改被点击的一张外层贴纸。</p>
          </div>
          {hasSolution ? (
            <button
              type="button"
              className="btn btn-secondary btn-small"
              onClick={onEditSolution}
              disabled={busy}
              data-testid="edit-solution"
            >
              <Pencil size={15} />
              重新编辑
            </button>
          ) : (
            <button
              type="button"
              className={`btn btn-secondary btn-small ${editMode ? "is-active" : ""}`}
              onClick={onToggleEdit}
              disabled={busy}
              data-testid="edit-toggle"
              aria-pressed={editMode}
            >
              {editMode ? <Check size={15} /> : <Pencil size={15} />}
              {editMode ? "完成编辑" : "编辑贴纸"}
            </button>
          )}
        </div>

        {editMode && !hasSolution && (
          <div className="edit-tools">
            <div className="palette" aria-label="选择贴纸颜色">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`palette-color ${selectedColor === color ? "selected" : ""}`}
                  onClick={() => onSelectColor(color)}
                  data-testid={`color-${color}`}
                  aria-pressed={selectedColor === color}
                  title={COLOR_LABELS[color]}
                >
                  <span
                    className="palette-swatch"
                    style={{ backgroundColor: COLOR_HEX[color] }}
                  />
                  <span>{COLOR_LABELS[color]}</span>
                </button>
              ))}
            </div>
            <div className="edit-footer">
              <span>选颜色后点击 3D 贴纸；拖动仍可旋转视角。</span>
              <button
                type="button"
                className="text-button"
                onClick={onUndo}
                disabled={historyLength === 0}
              >
                <Undo2 size={14} />
                撤销改色
              </button>
            </div>
          </div>
        )}

        {hasSolution && (
          <p className="muted-note">
            还原方案已生成。若要修改贴纸，将放弃当前步骤并从画面状态重新开始。
          </p>
        )}
      </div>
    </section>
  );
}
