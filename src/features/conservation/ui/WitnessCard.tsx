import type { ConservationWitness } from '../lib/checker';

interface Props {
  witness: ConservationWitness;
  disabled: boolean;
  onPlay: (witness: ConservationWitness) => void;
}

// Compact visual of the witness box with the first failing cell highlighted.
export function WitnessCard({ witness, disabled, onPlay }: Props) {
  const { boxSize, cells, nextCells, firstFailure } = witness;
  return (
    <div className="witness-card">
      <div className="witness-grids">
        <WitnessBox title="初态" cells={cells} size={boxSize} highlight={firstFailure} />
        <span className="witness-arrow">→</span>
        <WitnessBox title="下一代" cells={nextCells} size={boxSize} highlight={firstFailure} />
      </div>
      <div className="witness-meta">
        <p>{witness.detail}</p>
        {firstFailure && (
          <p className="hint">
            首个破坏格：({firstFailure.x + 1}, {firstFailure.y + 1}) · {firstFailure.kind === 'birth' ? '出生' : '消亡'}，将触发对应乐器事件。
          </p>
        )}
        <button className="witness-play" disabled={disabled} onClick={() => onPlay(witness)}>
          送入网格实际演奏
        </button>
      </div>
    </div>
  );
}

function WitnessBox({
  title,
  cells,
  size,
  highlight,
}: {
  title: string;
  cells: number[];
  size: number;
  highlight: ConservationWitness['firstFailure'];
}) {
  return (
    <figure className="witness-box">
      <figcaption>{title}</figcaption>
      <div className="witness-cells" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
        {cells.map((value, i) => {
          const x = i % size;
          const y = Math.floor(i / size);
          const isHighlight = highlight && highlight.x === x && highlight.y === y;
          return <i key={i} className={`${value ? 'alive' : 'dead'} ${isHighlight ? 'first-fail' : ''}`} />;
        })}
      </div>
    </figure>
  );
}
