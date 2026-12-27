import { RotateCcw, Shuffle, Cpu } from "lucide-react";
import type { AppPhase } from "../app/store";
import type { Order } from "../domain/cube/types";

interface TopBarProps {
  order: Order;
  phase: AppPhase;
  solverReady: boolean;
  onOrderChange(order: Order): void;
  onScramble(): void;
  onReset(): void;
}

export function TopBar({
  order,
  phase,
  solverReady,
  onOrderChange,
  onScramble,
  onReset,
}: TopBarProps) {
  const busy =
    phase === "animating" || phase === "solving" || phase === "scrambling";

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="brand-copy">
          <h1>魔方工坊</h1>
          <p>CUBELAB · 本地还原实验室</p>
        </div>
      </div>

      <div className="order-switch" role="group" aria-label="选择魔方阶数">
        {([3, 4] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={value === order ? "active" : ""}
            onClick={() => onOrderChange(value)}
            disabled={busy}
            data-testid={`order-${value}`}
            aria-pressed={value === order}
          >
            <span className="order-number">{value}×{value}</span>
            <span className="order-caption">
              {value === 3 ? "经典" : "降阶"}
            </span>
          </button>
        ))}
      </div>

      <div className="topbar-actions">
        <div
          className={`solver-status ${solverReady ? "ready" : "warming"}`}
          title={
            solverReady
              ? "本地求解引擎已就绪"
              : "本地求解引擎正在后台预热"
          }
        >
          <Cpu size={14} />
          <span>{solverReady ? "求解引擎就绪" : "引擎预热中"}</span>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onScramble}
          disabled={busy}
          data-testid="scramble"
        >
          <Shuffle size={17} />
          <span>随机打乱</span>
        </button>
        <button
          type="button"
          className="btn btn-icon"
          onClick={onReset}
          disabled={busy}
          title="重置为已还原"
          aria-label="重置为已还原"
          data-testid="reset"
        >
          <RotateCcw size={18} />
        </button>
      </div>
    </header>
  );
}
