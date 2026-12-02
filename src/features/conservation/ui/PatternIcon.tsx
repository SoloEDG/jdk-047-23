import type { WindowSpec } from '../lib/windows';

interface Props {
  spec: WindowSpec;
  pattern: number;
  size?: number;
}

// Renders a local pattern as a small grid aligned to the window's bounding box.
export function PatternIcon({ spec, pattern, size = 26 }: Props) {
  const xs = spec.cells.map(([x]) => x);
  const ys = spec.cells.map(([, y]) => y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const cols = maxX - minX + 1;
  const rows = maxY - minY + 1;
  const cell = size / Math.max(cols, rows);
  return (
    <span
      className="pattern-icon"
      style={{ width: cols * cell, height: rows * cell }}
      role="img"
      aria-label={`图案 ${pattern}`}
    >
      {spec.cells.map(([dx, dy], bit) => {
        const on = (pattern >> bit) & 1;
        return (
          <i
            key={bit}
            className={on ? 'on' : 'off'}
            style={{
              left: (dx - minX) * cell,
              top: (dy - minY) * cell,
              width: cell - 1.5,
              height: cell - 1.5,
            }}
          />
        );
      })}
    </span>
  );
}
