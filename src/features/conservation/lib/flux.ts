import type { Grid, Rule } from '../../../shared/types';
import { HALO, evolveStep, padSource, patternAt } from './enumerate';
import type { WindowSpec } from './windows';

// Domain ledger for a bounded finite grid.
//
// For a local function f with weights w, define the local balance at anchor p:
//   b_p = f(pattern of g' at p) - f(pattern of g at p).
// On the infinite plane, if f is conserved then the telescoping sum over every
// anchor vanishes:  sum_p b_p = 0. Splitting anchors into the domain D and its
// complement gives the closed account
//   ΔQ_D + J_out = 0,   ΔQ_D = sum_{p in D} b_p,   J_out = sum_{p not in D} b_p.
// With wall boundaries the outside is empty, so J_out is a real outward loss.
// With wrap boundaries the grid is a torus: nothing leaves, J_out is zero and
// conservation simply means ΔQ_D = 0.
// If f is not conserved, sum_p b_p is a nonzero GLOBAL residual and the account
// stays open by exactly that amount — which we report rather than hide.
export interface LedgerFrame {
  generation: number;
  domainBefore: number;
  domainAfter: number;
  domainDelta: number;
  outwardFlux: number;
  globalResidual: number;
  closed: boolean;
}

export interface OutgoingTerm {
  x: number;
  y: number;
  amount: number;
}

export interface LedgerResult {
  frame: LedgerFrame;
  next: Int8Array;
  outgoing: OutgoingTerm[];
}

type Padded = ReturnType<typeof padSource>;

function stripHalo(stepped: Padded, size: number): Int8Array {
  const out = new Int8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) out[y * size + x] = stepped.data[(y + HALO) * stepped.side + (x + HALO)];
  }
  return out;
}

// Q_D: total local-function weight over anchors inside the domain only.
function domainWeight(domain: Int8Array, size: number, spec: WindowSpec, weights: number[], boundary: Rule['boundary']): number {
  let total = 0;
  const read = (x: number, y: number): number => {
    if (boundary === 'wrap') {
      const wx = (x + size) % size;
      const wy = (y + size) % size;
      return domain[wy * size + wx];
    }
    if (x < 0 || y < 0 || x >= size || y >= size) return 0;
    return domain[y * size + x];
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let pattern = 0;
      spec.cells.forEach(([dx, dy], bit) => {
        if (read(x + dx, y + dy) === 1) pattern |= 1 << bit;
      });
      total += weights[pattern] ?? 0;
    }
  }
  return total;
}

export function computeLedgerFrame(
  grid: Grid,
  size: number,
  rule: Rule,
  spec: WindowSpec,
  weights: number[],
  generation: number,
): LedgerResult {
  const g = Int8Array.from(grid);
  const source = padSource(g, size);
  const stepped = evolveStep(source, rule);
  const next = stripHalo(stepped, size);
  const radius = spec.radius;

  const before = domainWeight(g, size, spec, weights, rule.boundary);
  const after = domainWeight(next, size, spec, weights, rule.boundary);
  const domainDelta = after - before;

  const outgoing: OutgoingTerm[] = [];
  let outwardFlux = 0;
  let globalResidual = 0;

  // Anchors at which any local term can be nonzero span the padded plane:
  // g' live support reaches one ring beyond g, and a window of radius R can
  // meet that support from a further R away.
  const low = -radius - 1;
  const high = size + radius;
  for (let y = low; y <= high; y++) {
    for (let x = low; x <= high; x++) {
      const oldPattern = patternAt(source, x, y, spec);
      const newPattern = patternAt(stepped, x, y, spec);
      const balance = (weights[newPattern] ?? 0) - (weights[oldPattern] ?? 0);
      if (balance === 0) continue;
      globalResidual += balance;
      const inside = x >= 0 && y >= 0 && x < size && y < size;
      if (!inside && rule.boundary === 'wall') {
        outwardFlux += balance;
        outgoing.push({ x, y, amount: balance });
      }
    }
  }

  // On a torus no anchor is "outside"; the whole residual is the domain change.
  if (rule.boundary === 'wrap') outwardFlux = 0;

  const closed = domainDelta + outwardFlux === 0;
  return {
    frame: { generation, domainBefore: before, domainAfter: after, domainDelta, outwardFlux, globalResidual, closed },
    next,
    outgoing,
  };
}

// Whole-domain total (used for wrap accounting and generation-by-generation
// proof checking).
export function domainTotal(grid: Grid, size: number, spec: WindowSpec, weights: number[], boundary: Rule['boundary']): number {
  return domainWeight(Int8Array.from(grid), size, spec, weights, boundary);
}
