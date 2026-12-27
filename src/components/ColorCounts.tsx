import {
  COLORS,
  COLOR_HEX,
  COLOR_LABELS,
  type Color,
} from "../domain/cube/types";

interface ColorCountsProps {
  counts: Record<Color, number>;
  expected: number;
}

export function ColorCounts({ counts, expected }: ColorCountsProps) {
  return (
    <div className="color-counts" aria-label="各颜色贴纸数量">
      {COLORS.map((color) => {
        const count = counts[color];
        const invalid = count !== expected;
        return (
          <div
            className={`color-count ${invalid ? "invalid" : ""}`}
            key={color}
          >
            <span
              className="color-dot"
              style={{ backgroundColor: COLOR_HEX[color] }}
            />
            <span className="color-count-name">{COLOR_LABELS[color]}</span>
            <span className="color-count-value">
              {count}
              <small>/{expected}</small>
            </span>
          </div>
        );
      })}
    </div>
  );
}
