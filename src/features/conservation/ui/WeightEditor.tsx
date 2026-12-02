import type { WindowSpec } from '../lib/windows';
import { PatternIcon } from './PatternIcon';

interface Props {
  spec: WindowSpec;
  weights: number[];
  bounds: { min: number; max: number };
  provenWeights: number[] | null;
  disabled: boolean;
  onEdit: (pattern: number, value: number) => void;
}

export function WeightEditor({ spec, weights, bounds, provenWeights, disabled, onEdit }: Props) {
  const count = 1 << spec.cells.length;
  return (
    <div className="weight-editor">
      <div className="weight-editor-head">
        <span>局部图案权组</span>
        <small>空图案权固定为 0 · 整数，范围 [{bounds.min}, {bounds.max}]</small>
      </div>
      <div className={`weight-grid weight-grid-${spec.id}`}>
        {Array.from({ length: count }, (_, pattern) => {
          const isEmpty = pattern === 0;
          const matchesProven = provenWeights ? provenWeights[pattern] === weights[pattern] : false;
          return (
            <label key={pattern} className={`weight-cell ${isEmpty ? 'is-empty' : ''}`}>
              <PatternIcon spec={spec} pattern={pattern} />
              <input
                type="number"
                inputMode="numeric"
                aria-label={`图案 ${pattern} 的整数权`}
                value={weights[pattern] ?? 0}
                min={bounds.min}
                max={bounds.max}
                disabled={disabled || isEmpty}
                onChange={event => onEdit(pattern, Number(event.target.value))}
              />
              {provenWeights && !isEmpty && (
                <em className={matchesProven ? 'match' : 'differ'} title="已证明权组">
                  {provenWeights[pattern]}
                </em>
              )}
            </label>
          );
        })}
      </div>
    </div>
  );
}
