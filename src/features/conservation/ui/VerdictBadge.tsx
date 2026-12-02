import type { Verdict } from '../lib/checker';

const COPY: Record<Verdict, { label: string; hint: string }> = {
  proven: { label: '已证明守恒', hint: '通过全部有限盒局部条件' },
  disproven: { label: '已找到破坏见证', hint: '存在使总量改变的有限图案' },
  undecided: { label: '仍未判定', hint: '受权值范围或搜索上限限制' },
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const meta = COPY[verdict];
  return (
    <div className={`verdict-badge verdict-${verdict}`} role="status">
      <strong>{meta.label}</strong>
      <small>{meta.hint}</small>
    </div>
  );
}
