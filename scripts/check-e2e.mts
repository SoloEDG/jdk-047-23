// End-to-end behaviour checks for the conservation feature (no DOM).
import { WINDOWS } from '../src/features/conservation/lib/windows.ts';
import { checkConservation } from '../src/features/conservation/lib/checker.ts';
import { computeLedgerFrame, domainTotal } from '../src/features/conservation/lib/flux.ts';
import type { Rule } from '../src/shared/types.ts';

let failures = 0;
const assert = (cond: boolean, msg: string) => { if (!cond) { failures++; console.log('  FAIL:', msg); } else console.log('  ok:', msg); };

// 1. Explicit bounded weights out of range -> undecided even if conserved.
{
  const identity: Rule = { birth: [], survive: [0, 1, 2, 3, 4, 5, 6, 7, 8], boundary: 'wall' };
  const inRange = checkConservation(identity, WINDOWS.cell, { min: -1, max: 1 }, [0, 1]);
  const outOfRange = checkConservation(identity, WINDOWS.cell, { min: 0, max: 0 }, [0, 1]);
  assert(inRange.verdict === 'proven', 'in-range conserved population is proven');
  assert(outOfRange.verdict === 'undecided', 'out-of-range conserved weights are undecided, not falsely proven');
}

// 2. Bounds that exclude every nontrivial group yield undecided for a window
//    with genuine directions (identity on cross), not a wrong disproof.
{
  const identity: Rule = { birth: [], survive: [0, 1, 2, 3, 4, 5, 6, 7, 8], boundary: 'wall' };
  const result = checkConservation(identity, WINDOWS.cross, { min: 0, max: 0 });
  assert(result.verdict === 'undecided', 'zero-only bounds on a window with conserved directions is undecided');
  const loose = checkConservation(identity, WINDOWS.cross, { min: -20, max: 20 });
  assert(loose.verdict === 'proven', 'loose bounds find a genuine conserved cross weight group');
}

// 3. Multi-generation wall ledger closes for a proven conserved substance and
//    the displayed totals match the direct domain total every generation.
{
  const size = 12;
  const identity: Rule = { birth: [], survive: [0, 1, 2, 3, 4, 5, 6, 7, 8], boundary: 'wall' };
  const spec = WINDOWS.cell;
  const weights = [0, 1];
  let grid = new Array<number>(size * size).fill(0);
  let state = 99;
  const rand = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  for (let i = 0; i < grid.length; i++) grid[i] = rand() < 0.3 ? 1 : 0;
  for (let gen = 0; gen < 6; gen++) {
    const result = computeLedgerFrame(grid, size, identity, spec, weights, gen);
    assert(result.frame.closed, `generation ${gen} wall account closes`);
    assert(result.frame.globalResidual === 0, `generation ${gen} has no global residual`);
    const directBefore = domainTotal(grid, size, spec, weights, 'wall');
    const directAfter = domainTotal(Array.from(result.next), size, spec, weights, 'wall');
    assert(directBefore === result.frame.domainBefore && directAfter === result.frame.domainAfter, `generation ${gen} totals match direct evaluation`);
    grid = Array.from(result.next);
  }
}

// 4. Witness playback data is self-consistent: nextCells is the real one-step
//    evolution of cells and firstFailure points at an actual change.
{
  const life: Rule = { birth: [3], survive: [2, 3], boundary: 'wall' };
  const result = checkConservation(life, WINDOWS.cell, { min: -9, max: 9 });
  const witness = result.witness;
  assert(!!witness, 'Life produces a witness');
  if (witness) {
    assert(witness.nextCells.length === witness.cells.length, 'witness boxes have equal size');
    assert(!!witness.firstFailure, 'witness records a first failing cell');
    const f = witness.firstFailure!;
    const idx = f.y * witness.boxSize + f.x;
    assert(witness.nextCells[idx] !== witness.cells[idx], 'first failure is a genuinely changed cell');
    assert((f.kind === 'birth') === (witness.nextCells[idx] === 1), 'failure kind matches transition direction');
  }
}

// 5. Wrap boundary exposes no outward flux even when totals move.
{
  const size = 10;
  const life: Rule = { birth: [3], survive: [2, 3], boundary: 'wrap' };
  const grid = new Array<number>(size * size).fill(0);
  for (let i = 0; i < 30; i++) grid[(i * 7) % grid.length] = 1;
  const result = computeLedgerFrame(grid, size, life, WINDOWS.cell, [0, 1], 0);
  assert(result.frame.outwardFlux === 0, 'wrap boundary reports zero outward flux');
  assert(result.outgoing.length === 0, 'wrap boundary has no outgoing edge terms');
}

console.log(failures === 0 ? '\nALL E2E CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
