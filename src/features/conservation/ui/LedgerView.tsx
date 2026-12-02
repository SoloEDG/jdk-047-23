import type { LedgerState } from './useConservation';

interface Props {
  ledger: LedgerState;
  boundary: 'wrap' | 'wall';
}

// Generation-by-generation account. For a proven conserved substance the
// domain change and outward flux must cancel every generation on a wall; on a
// wrap torus the flux is zero and the total simply stays constant.
export function LedgerView({ ledger, boundary }: Props) {
  const recent = ledger.frames.slice(-8);
  const allClosed = ledger.frames.every(f => f.closed);
  return (
    <div className="ledger-view">
      <div className="ledger-summary">
        <span className={allClosed ? 'ledger-ok' : 'ledger-open'}>
          {allClosed ? '逐代合账闭合' : '存在未闭合差额'}
        </span>
        <small>{boundary === 'wall' ? '边缘外全为空 · 域内变化 + 跨边流出 = 0' : '环绕相接 · 环面无外流，总量恒定'}</small>
      </div>
      <div className="ledger-table" role="table">
        <div className="ledger-row ledger-head" role="row">
          <span>代</span><span>域内前</span><span>域内后</span><span>变化</span><span>跨边流出</span><span>核对</span>
        </div>
        {recent.map(frame => (
          <div className="ledger-row" role="row" key={frame.generation}>
            <span className="mono">{frame.generation}</span>
            <span className="mono">{frame.domainBefore}</span>
            <span className="mono">{frame.domainAfter}</span>
            <span className={`mono ${frame.domainDelta === 0 ? 'zero' : ''}`}>{frame.domainDelta}</span>
            <span className="mono">{boundary === 'wall' ? frame.outwardFlux : 0}</span>
            <span className={frame.closed ? 'ledger-ok' : 'ledger-open'}>{frame.closed ? '✓' : `残差 ${frame.globalResidual}`}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
