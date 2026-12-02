import type { StoredProof } from './useProofStore';

interface Props {
  proofs: StoredProof[];
  currentFingerprint: string;
  onApply: (proof: StoredProof) => void;
  onDelete: (id: string) => void;
  disabled: boolean;
}

export function ProofArchive({ proofs, currentFingerprint, onApply, onDelete, disabled }: Props) {
  return (
    <div className="proof-archive">
      <div className="proof-archive-head"><span>已确认的守恒证明</span><small>保留证明所用的规则出处</small></div>
      {proofs.length === 0 ? (
        <p className="hint proof-empty">运行检查并保存后，证明会随规则出处留在这里；改规则不影响普通演出。</p>
      ) : (
        <ul>
          {proofs.map(proof => {
            const current = proof.fingerprint === currentFingerprint;
            return (
              <li key={proof.id} className={current ? 'proof-current' : 'proof-stale'}>
                <div>
                  <strong>{windowName(proof.windowId)}</strong>
                  <small className="mono">{proof.ruleLabel}</small>
                  {!current && <em className="proof-source">规则已变更 · 出处证明仅作存档</em>}
                </div>
                <span className="proof-dims">核 {proof.kernelDimension} · 非平凡 {proof.genuineDimension}</span>
                <div className="proof-actions">
                  <button disabled={disabled} onClick={() => onApply(proof)}>载入权组</button>
                  <button aria-label="删除证明" onClick={() => onDelete(proof.id)}>×</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function windowName(id: StoredProof['windowId']): string {
  return id === 'cell' ? '单格' : id === 'moore2x2' ? '2×2 邻域' : '十字邻域';
}
