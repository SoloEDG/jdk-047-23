import type { Rule } from '../../../shared/types';
import { ruleLabel } from '../../rules/lib/rule';
import { WINDOW_ORDER, WINDOWS } from '../lib/windows';
import type { ConservationWitness } from '../lib/checker';
import type { ConservationController } from './useConservation';
import type { StoredProof, useProofStore } from './useProofStore';
import { VerdictBadge } from './VerdictBadge';
import { WeightEditor } from './WeightEditor';
import { WitnessCard } from './WitnessCard';
import { LedgerView } from './LedgerView';
import { ProofArchive } from './ProofArchive';

interface Props {
  rule: Rule;
  controller: ConservationController;
  proofStore: ReturnType<typeof useProofStore>;
  disabled: boolean;
  onPlayWitness: (witness: ConservationWitness) => void;
}

export function ConservationPanel({ rule, controller, proofStore, disabled, onPlayWitness }: Props) {
  const { result, window, bounds, explicitWeights } = controller;
  const editingWeights = explicitWeights ?? new Array<number>(1 << window.cells.length).fill(0);
  const provenWeights = result?.verdict === 'proven' ? result.weights : null;

  return (
    <section className="panel conservation-panel" aria-label="局部守恒量检查">
      <div className="section-heading">
        <div>
          <h2>局部守恒量检查</h2>
          <p className="hint">对有限邻域图案赋整数权，按完整局部条件寻找守恒物质</p>
        </div>
        <span className="mono rule-code">{ruleLabel(rule)}</span>
      </div>

      <fieldset className="window-field" disabled={disabled}>
        <legend>检验窗口</legend>
        <div className="window-buttons">
          {WINDOW_ORDER.map(id => (
            <button
              key={id}
              aria-pressed={controller.windowId === id}
              className={controller.windowId === id ? 'selected' : ''}
              onClick={() => controller.setWindowId(id)}
            >
              {WINDOWS[id].name}
              <small>{1 << WINDOWS[id].cells.length} 图案</small>
            </button>
          ))}
        </div>
        <p className="hint window-desc">{window.description}</p>
      </fieldset>

      <div className="bounds-row">
        <label>权值下限<input type="number" aria-label="权值下限" disabled={disabled} value={bounds.min} onChange={e => controller.setBounds({ ...bounds, min: Number(e.target.value) })} /></label>
        <label>权值上限<input type="number" aria-label="权值上限" disabled={disabled} value={bounds.max} onChange={e => controller.setBounds({ ...bounds, max: Number(e.target.value) })} /></label>
        <button className="ghost" disabled={disabled} onClick={() => controller.setExplicitWeights(null)}>自动寻找权组</button>
      </div>

      <WeightEditor
        spec={window}
        weights={editingWeights}
        bounds={bounds}
        provenWeights={provenWeights}
        disabled={disabled}
        onEdit={controller.editWeight}
      />

      <div className="check-row">
        <button className="check-button" disabled={disabled || controller.status === 'checking'} onClick={controller.runCheck}>
          {controller.status === 'checking' ? '检验中…' : explicitWeights ? '检验该权组' : '寻找非平凡守恒权组'}
        </button>
        {result && <VerdictBadge verdict={result.verdict} />}
      </div>

      {result && (
        <div className="result-body">
          {controller.stale && (
            <p className="stale-warning" role="status">规则已在检验后修改，以下结论针对旧规则；重新运行检查以判定当前规则。</p>
          )}
          <p className="result-note">{result.note}</p>
          <p className="hint result-math">
            枚举 {result.configsChecked} 个 {result.boxSize}×{result.boxSize} 有限盒（完备局部条件）· 平衡核维 {result.kernelDimension} · 剔除恒零协边界后非平凡维 {result.genuineDimension}
          </p>

          {result.verdict === 'proven' && (
            <div className="proven-actions">
              <button disabled={disabled} onClick={() => proofStore.saveProof(result, controller.fingerprint, controller.ruleText)}>
                保存证明（含规则出处）
              </button>
              <button className="ghost" disabled={disabled || !controller.ledger} onClick={controller.resetLedger}>
                清空逐代核对
              </button>
            </div>
          )}

          {result.verdict === 'proven' && controller.ledger && (
            <LedgerView ledger={controller.ledger} boundary={rule.boundary} />
          )}

          {result.witness && (
            <WitnessCard witness={result.witness} disabled={disabled} onPlay={onPlayWitness} />
          )}
        </div>
      )}

      <ProofArchive
        proofs={proofStore.proofs}
        currentFingerprint={controller.fingerprint}
        disabled={disabled}
        onApply={(proof: StoredProof) => {
          controller.setWindowId(proof.windowId);
          controller.setExplicitWeights(proof.weights);
          controller.setBounds(proof.bounds);
        }}
        onDelete={proofStore.removeProof}
      />
    </section>
  );
}
