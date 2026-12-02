import { Frac } from './fraction';

// Reduced row echelon form over exact rationals; returns pivoted columns.
export function rref(matrix: Frac[][]): { rank: number; pivots: number[] } {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  let r = 0;
  const pivots: number[] = [];
  for (let c = 0; c < cols && r < rows; c++) {
    let p = -1;
    for (let i = r; i < rows; i++) {
      if (!matrix[i][c].isZero()) { p = i; break; }
    }
    if (p < 0) continue;
    const tmp = matrix[r];
    matrix[r] = matrix[p];
    matrix[p] = tmp;
    const pivotValue = matrix[r][c];
    for (let j = 0; j < cols; j++) matrix[r][j] = matrix[r][j].div(pivotValue);
    for (let i = 0; i < rows; i++) {
      if (i === r || matrix[i][c].isZero()) continue;
      const factor = matrix[i][c];
      for (let j = 0; j < cols; j++) matrix[i][j] = matrix[i][j].sub(factor.mul(matrix[r][j]));
    }
    pivots.push(c);
    r++;
  }
  return { rank: r, pivots };
}

// Null-space basis of A x = 0. Each returned vector has length cols.
export function nullSpaceBasis(rows: number[][], cols: number): Frac[][] {
  if (rows.length === 0) {
    return Array.from({ length: cols }, (_, free) =>
      Array.from({ length: cols }, (_, c) => (c === free ? Frac.one : Frac.zero)));
  }
  const matrix = rows.map(r => r.map(v => Frac.of(v)));
  const { rank, pivots } = rref(matrix);
  const freeCols: number[] = [];
  for (let c = 0; c < cols; c++) if (!pivots.includes(c)) freeCols.push(c);
  const basis: Frac[][] = [];
  for (const free of freeCols) {
    const v: Frac[] = Array.from({ length: cols }, () => Frac.zero);
    v[free] = Frac.one;
    for (let r = 0; r < rank; r++) v[pivots[r]] = matrix[r][free].neg();
    basis.push(v);
  }
  return basis;
}

// Rank over a small prime field (fast, used only for the bounded integer
// feasibility pre-check and diagnostics). Coefficients stay well inside the
// safe integer product range for this modulus.
const PRIME = 1_000_003;
function modInverse(a: number): number {
  let [oldR, r] = [((a % PRIME) + PRIME) % PRIME, PRIME];
  let [oldS, s] = [1, 0];
  while (r !== 0) {
    const q = Math.floor(oldR / r);
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  return ((oldS % PRIME) + PRIME) % PRIME;
}

export function rankModPrime(rows: number[][], cols: number): number {
  const basis = new Map<number, number[]>();
  for (const source of rows) {
    let cur = source.map(v => ((v % PRIME) + PRIME) % PRIME);
    for (;;) {
      const pivot = cur.findIndex(v => v !== 0);
      if (pivot < 0) break;
      const existing = basis.get(pivot);
      if (!existing) { basis.set(pivot, cur); break; }
      const factor = (cur[pivot] * modInverse(existing[pivot])) % PRIME;
      cur = cur.map((v, i) => ((v - factor * existing[i]) % PRIME + PRIME) % PRIME);
    }
  }
  void cols;
  return basis.size;
}
