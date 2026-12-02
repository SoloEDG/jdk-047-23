import type { Rule } from '../../../shared/types';
import type { WindowSpec } from './windows';

// Moore neighbourhood offsets in the canonical order used by bit masks.
const NEIGHBOURS: readonly (readonly [number, number])[] = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0],           [1, 0],
  [-1, 1],  [0, 1],  [1, 1],
];

const HALO = 2;

// Lookup table: next cell state indexed by [current state][neighbour count].
function transitionTable(rule: Rule): [Uint8Array, Uint8Array] {
  const dead = new Uint8Array(9);
  const alive = new Uint8Array(9);
  for (let count = 0; count <= 8; count++) {
    dead[count] = rule.birth.includes(count) ? 1 : 0;
    alive[count] = rule.survive.includes(count) ? 1 : 0;
  }
  return [dead, alive];
}

// A padded grid covers plane coordinates [-HALO, L-1+HALO].
interface Padded {
  data: Int8Array;
  side: number;
  L: number;
}

function padSource(g: Int8Array, L: number): Padded {
  const side = L + 2 * HALO;
  const data = new Int8Array(side * side);
  for (let y = 0; y < L; y++) {
    for (let x = 0; x < L; x++) data[(y + HALO) * side + (x + HALO)] = g[y * L + x];
  }
  return { data, side, L };
}

function at(p: Padded, planeX: number, planeY: number): number {
  const ax = planeX + HALO;
  const ay = planeY + HALO;
  if (ax < 0 || ay < 0 || ax >= p.side || ay >= p.side) return 0;
  return p.data[ay * p.side + ax];
}

// One synchronous CA step on the infinite plane (outside treated as empty).
// The result keeps the same padded extent; its live support can extend one
// ring beyond the source support.
function evolveStep(source: Padded, rule: Rule): Padded {
  const [dead, alive] = transitionTable(rule);
  const next = new Int8Array(source.side * source.side);
  const { L, side } = source;
  for (let y = -HALO + 1; y <= L + HALO - 2; y++) {
    for (let x = -HALO + 1; x <= L + HALO - 2; x++) {
      let count = 0;
      for (const [dx, dy] of NEIGHBOURS) count += at(source, x + dx, y + dy);
      const state = at(source, x, y);
      next[(y + HALO) * side + (x + HALO)] = (state ? alive : dead)[count];
    }
  }
  return { data: next, side, L };
}

function patternAt(grid: Padded, anchorX: number, anchorY: number, spec: WindowSpec): number {
  let pattern = 0;
  spec.cells.forEach(([dx, dy], bit) => {
    if (at(grid, anchorX + dx, anchorY + dy) === 1) pattern |= 1 << bit;
  });
  return pattern;
}

// Enumerate every LxL source configuration as a packed integer.
function forEachConfig(L: number, visit: (g: Int8Array, code: number) => void): void {
  const total = 1 << (L * L);
  const g = new Int8Array(L * L);
  for (let code = 0; code < total; code++) {
    for (let i = 0; i < L * L; i++) g[i] = (code >> i) & 1;
    visit(g, code);
  }
}

export interface BalanceOptions {
  // 'plane' treats the outside as empty (infinite-plane / wall interior);
  // 'wrap' identifies opposite edges (used only for whole-domain ledgers).
  mode: 'plane';
  exhaustiveBox: number;
}

// One local balance equation row. Column 0 (the all-zero pattern) is omitted
// because its weight is fixed to zero by convention; variable index = pattern-1.
function balanceRow(g: Int8Array, L: number, rule: Rule, spec: WindowSpec, variables: number): number[] {
  const source = padSource(g, L);
  const next = evolveStep(source, rule);
  const row = new Array<number>(variables).fill(0);
  const radius = spec.radius;
  // Old summation: anchors whose window still meets the source box.
  for (let y = -radius; y <= L - 1 + radius; y++) {
    for (let x = -radius; x <= L - 1 + radius; x++) {
      const pattern = patternAt(source, x, y, spec);
      if (pattern !== 0) row[pattern - 1] -= 1;
    }
  }
  // New summation: g' live support can reach one additional ring.
  for (let y = -radius - 1; y <= L + radius; y++) {
    for (let x = -radius - 1; x <= L + radius; x++) {
      const pattern = patternAt(next, x, y, spec);
      if (pattern !== 0) row[pattern - 1] += 1;
    }
  }
  return row;
}

// Rule-independent "identically zero local function" system: totals of f over
// a finite configuration must vanish for every configuration. These are the
// coboundary / re-labelling degrees of freedom that never describe a substance.
function nullRow(g: Int8Array, L: number, spec: WindowSpec, variables: number): number[] {
  const source = padSource(g, L);
  const row = new Array<number>(variables).fill(0);
  const radius = spec.radius;
  for (let y = -radius; y <= L - 1 + radius; y++) {
    for (let x = -radius; x <= L - 1 + radius; x++) {
      const pattern = patternAt(source, x, y, spec);
      if (pattern !== 0) row[pattern - 1] += 1;
    }
  }
  return row;
}

function dedupe(rows: number[][]): number[][] {
  const seen = new Set<string>();
  const out: number[][] = [];
  for (const row of rows) {
    const key = row.join(',');
    if (!seen.has(key)) { seen.add(key); out.push(row); }
  }
  return out;
}

export interface LocalSystem {
  // Conservation balance rows (rule dependent).
  balanceRows: number[][];
  // Identically-zero function rows (rule independent).
  nullRows: number[][];
  variables: number;
  patterns: number;
  boxSize: number;
  configsChecked: number;
}

// Build the complete local linear system. Exhaustive enumeration of a box of
// side `boxSize` covers every local transition that can occur in any finite
// configuration, so the resulting conditions are necessary AND sufficient.
export function buildLocalSystem(rule: Rule, spec: WindowSpec, boxSize = 3): LocalSystem {
  const patterns = 1 << spec.cells.length;
  const variables = patterns - 1;
  const balance: number[][] = [];
  const nulls: number[][] = [];
  forEachConfig(boxSize, g => {
    balance.push(balanceRow(g, boxSize, rule, spec, variables));
    nulls.push(nullRow(g, boxSize, spec, variables));
  });
  return {
    balanceRows: dedupe(balance),
    nullRows: dedupe(nulls),
    variables,
    patterns,
    boxSize,
    configsChecked: 1 << (boxSize * boxSize),
  };
}

// Evaluate a candidate integer weight vector against a single config. Returns
// the change dQ = Q(g') - Q(g) using the same support regions as the system.
export function deltaForConfig(g: Int8Array, L: number, rule: Rule, spec: WindowSpec, weights: number[]): number {
  const patterns = 1 << spec.cells.length;
  const row = balanceRow(g, L, rule, spec, patterns - 1);
  let delta = 0;
  for (let i = 0; i < row.length; i++) delta += row[i] * (weights[i + 1] ?? 0);
  return delta;
}

// Total Q of an already padded grid over all anchors whose window meets it.
export function totalWeight(grid: Padded, spec: WindowSpec, weights: number[]): number {
  let total = 0;
  const { side } = grid;
  for (let ay = 0; ay < side; ay++) {
    for (let ax = 0; ax < side; ax++) {
      const pattern = patternAt(grid, ax - HALO, ay - HALO, spec);
      if (pattern !== 0) total += weights[pattern] ?? 0;
    }
  }
  return total;
}

export { padSource, evolveStep, patternAt, HALO, NEIGHBOURS };

// Plain one-step evolution of a compact LxL box with empty outside, returning
// the same-size next grid (the outer ring can change via the halo).
export function evolveBox(g: Int8Array, L: number, rule: Rule): Int8Array {
  const padded = padSource(g, L);
  const stepped = evolveStep(padded, rule);
  const out = new Int8Array(L * L);
  for (let y = 0; y < L; y++) {
    for (let x = 0; x < L; x++) out[y * L + x] = stepped.data[(y + HALO) * stepped.side + (x + HALO)];
  }
  return out;
}
