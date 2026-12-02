import type { Rule } from '../../../shared/types';
import { Frac, integerize } from './fraction';
import { nullSpaceBasis, rankModPrime } from './linear';
import {
  buildLocalSystem,
  deltaForConfig,
  evolveBox,
  type LocalSystem,
} from './enumerate';
import type { WindowSpec } from './windows';

export type Verdict = 'proven' | 'disproven' | 'undecided';

export interface WeightBounds {
  min: number;
  max: number;
}

export interface ConservationWitness {
  // Compact box of cells (side boxSize) embedded into the live grid.
  boxSize: number;
  cells: number[];
  // Next generation of the same box, used to highlight the first break.
  nextCells: number[];
  anchor: { x: number; y: number };
  delta: number;
  // First cell (box-local coordinates) whose state changes.
  firstFailure: { x: number; y: number; kind: 'birth' | 'death' } | null;
  // Human-readable explanation of the first failing local term.
  detail: string;
}

export interface ConservationResult {
  verdict: Verdict;
  windowId: WindowSpec['id'];
  bounds: WeightBounds;
  // Primitive integer weights indexed by pattern (index 0 is the empty pattern).
  weights: number[];
  // Dimension of the full balance null space and of genuine directions after
  // removing identically-zero (coboundary) local functions.
  kernelDimension: number;
  genuineDimension: number;
  configsChecked: number;
  boxSize: number;
  witness: ConservationWitness | null;
  note: string;
}

interface GenuineSpace {
  // Integer basis of genuine conserved weights (pattern-indexed, w[0]=0).
  basis: number[][];
  kernelDimension: number;
  genuineDimension: number;
}

// Compute genuine conserved directions: ker(balance) / (ker balance ∩ ker null).
export function genuineConservedSpace(system: LocalSystem): GenuineSpace {
  const { balanceRows, nullRows, variables } = system;
  const kernel = nullSpaceBasis(balanceRows, variables);
  const stacked = [...balanceRows, ...nullRows];
  const rankBalance = rankModPrime(balanceRows, variables);
  const rankStacked = rankModPrime(stacked, variables);
  const genuineDimension = rankStacked - rankBalance;

  // Project kernel basis onto the genuine quotient: drop generators that live
  // in the null-function subspace. A generator is coboundary iff it satisfies
  // every null row exactly.
  const integerKernel = kernel.map(v => integerize(v));
  const basis: number[][] = [];
  for (const candidate of integerKernel) {
    const isCoboundary = nullRows.every(row => {
      let sum = 0;
      for (let i = 0; i < variables; i++) sum += row[i] * candidate[i];
      return sum === 0;
    });
    if (!isCoboundary) basis.push(withEmptyPattern(candidate));
  }
  return {
    basis,
    kernelDimension: kernel.length,
    genuineDimension,
  };
}

function withEmptyPattern(weights: number[]): number[] {
  return [0, ...weights];
}

function withinBounds(weights: number[], bounds: WeightBounds): boolean {
  return weights.every(w => Number.isInteger(w) && w >= bounds.min && w <= bounds.max);
}

// Search bounded integer combinations of the genuine basis. The null-space
// basis from exact RREF is rational; after integerization each generator is
// primitive, so small integer coefficients enumerate the physically meaningful
// bounded weight groups. A node cap keeps the UI responsive; hitting it yields
// an explicit "undecided" rather than a false claim.
function searchBounded(basis: number[][], bounds: WeightBounds, nodeCap = 200_000): { found: number[] | null; capped: boolean } {
  if (basis.length === 0) return { found: null, capped: false };
  const width = basis[0].length;
  let nodes = 0;
  let capped = false;

  function dfs(index: number, acc: number[]): number[] | null {
    if (++nodes > nodeCap) { capped = true; return null; }
    if (index === basis.length) {
      return acc.some(v => v !== 0) && withinBounds(acc, bounds) ? acc : null;
    }
    // Coefficients are limited by how much each generator can move any weight.
    const generator = basis[index];
    const maxAbs = Math.max(1, ...generator.map(v => Math.abs(v)));
    const limit = Math.max(Math.abs(bounds.min), Math.abs(bounds.max));
    const coefficientRange = Math.min(limit, Math.ceil(limit / maxAbs) + 1);
    for (let coefficient = -coefficientRange; coefficient <= coefficientRange; coefficient++) {
      const next = acc.map((v, i) => v + coefficient * generator[i]);
      if (!withinBounds(next, bounds) && coefficient !== 0) {
        // Partial sums can still return into range only for later generators;
        // prune when a coordinate already exceeds the reachable correction.
        const overshoot = next.some(v => v < bounds.min - limit || v > bounds.max + limit);
        if (overshoot) continue;
      }
      const result = dfs(index + 1, next);
      if (result) return result;
    }
    return null;
  }

  const start = new Array<number>(width).fill(0);
  const found = dfs(0, start);
  return { found, capped };
}

// Find the smallest exhaustive-box configuration whose total changes under
// the supplied candidate weights.
export function findWitness(
  rule: Rule,
  spec: WindowSpec,
  weights: number[],
  maxBox = 4,
): ConservationWitness | null {
  for (const boxSize of [3, Math.min(4, maxBox)]) {
    const total = 1 << (boxSize * boxSize);
    for (let code = 0; code < total; code++) {
      const g = new Int8Array(boxSize * boxSize);
      for (let i = 0; i < g.length; i++) g[i] = (code >> i) & 1;
      const delta = deltaForConfig(g, boxSize, rule, spec, weights);
      if (delta !== 0) {
        const next = evolveBox(g, boxSize, rule);
        let firstFailure: ConservationWitness['firstFailure'] = null;
        for (let i = 0; i < next.length; i++) {
          if (next[i] !== g[i]) {
            firstFailure = { x: i % boxSize, y: Math.floor(i / boxSize), kind: next[i] ? 'birth' : 'death' };
            break;
          }
        }
        return {
          boxSize,
          cells: Array.from(g),
          nextCells: Array.from(next),
          anchor: { x: 0, y: 0 },
          delta,
          firstFailure,
          detail: `在 ${boxSize}×${boxSize} 有限盒上，权值总量变化 ΔQ = ${delta}，不满足局部平衡。`,
        };
      }
    }
  }
  return null;
}

// Check whether an explicit user-supplied weight vector is conserved.
export function evaluateWeights(
  rule: Rule,
  spec: WindowSpec,
  weights: number[],
  system: LocalSystem,
): { satisfies: boolean; maxResidual: number; witness: ConservationWitness | null } {
  const candidate = weights.slice(1);
  let maxResidual = 0;
  for (const row of system.balanceRows) {
    let residual = 0;
    for (let i = 0; i < row.length; i++) residual += row[i] * (candidate[i] ?? 0);
    maxResidual = Math.max(maxResidual, Math.abs(residual));
  }
  if (maxResidual === 0) return { satisfies: true, maxResidual: 0, witness: null };
  return { satisfies: false, maxResidual, witness: findWitness(rule, spec, weights) };
}

export function checkConservation(
  rule: Rule,
  spec: WindowSpec,
  bounds: WeightBounds,
  explicitWeights?: number[],
): ConservationResult {
  const system = buildLocalSystem(rule, spec, 3);
  const space = genuineConservedSpace(system);

  const base = {
    windowId: spec.id,
    bounds,
    kernelDimension: space.kernelDimension,
    genuineDimension: space.genuineDimension,
    configsChecked: system.configsChecked,
    boxSize: system.boxSize,
  };

  // Explicit candidate supplied by the user: test it directly.
  if (explicitWeights) {
    const weights = [...explicitWeights];
    weights[0] = 0;
    const { satisfies, maxResidual, witness } = evaluateWeights(rule, spec, weights, system);
    if (satisfies && withinBounds(weights, bounds)) {
      return { ...base, verdict: 'proven', weights, witness: null, note: '该权组通过全部局部平衡方程，且落在给定权值范围内。' };
    }
    if (satisfies) {
      return { ...base, verdict: 'undecided', weights, witness: null, note: '权组满足守恒方程，但超出给定权值范围。' };
    }
    return {
      ...base,
      verdict: 'disproven',
      weights,
      witness,
      note: `权组不满足局部平衡，最大残差 ${maxResidual}；已构造最小破坏见证。`,
    };
  }

  // No explicit weights: look for any bounded nontrivial genuine group.
  if (space.genuineDimension === 0) {
    // No conserved substance exists in this window; demonstrate on population.
    const fallback = new Array<number>(system.patterns).fill(0);
    for (let p = 1; p < system.patterns; p++) fallback[p] = 1;
    const witness = findWitness(rule, spec, fallback);
    return {
      ...base,
      verdict: 'disproven',
      weights: fallback,
      witness,
      note: '完整局部条件下不存在非平凡守恒权组；以均匀权（活图案计数）给出破坏见证。',
    };
  }

  const { found, capped } = searchBounded(space.basis, bounds);
  if (found) {
    return {
      ...base,
      verdict: 'proven',
      weights: found,
      witness: null,
      note: `在权值范围 [${bounds.min}, ${bounds.max}] 内找到非平凡整数权组，已通过全部 ${system.configsChecked} 个有限盒局部条件。`,
    };
  }
  if (capped) {
    return {
      ...base,
      verdict: 'undecided',
      weights: space.basis[0] ?? new Array<number>(system.patterns).fill(0),
      witness: null,
      note: '存在守恒方向，但受限搜索触达节点上限，未能在给定范围内确认整数权组。',
    };
  }
  return {
    ...base,
    verdict: 'undecided',
    weights: space.basis[0] ?? new Array<number>(system.patterns).fill(0),
    witness: null,
    note: `存在 ${space.genuineDimension} 个守恒方向，但没有落在 [${bounds.min}, ${bounds.max}] 内的非平凡整数权组；放宽范围后可重新判定。`,
  };
}

// Residual of one exact balance row under a candidate, for diagnostics.
export function exactResidual(row: number[], weights: number[]): Frac {
  let sum = Frac.zero;
  for (let i = 0; i < row.length; i++) sum = sum.add(Frac.of(row[i]).mul(Frac.of(weights[i + 1] ?? 0)));
  return sum;
}
