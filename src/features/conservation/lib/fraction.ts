// Exact rational arithmetic so conservation proofs never depend on float drift.
function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) { const t = a % b; a = b; b = t; }
  return a || 1n;
}

export class Frac {
  constructor(readonly num: bigint, readonly den: bigint = 1n) {
    if (den === 0n) throw new Error('fraction with zero denominator');
  }

  static of(n: number | bigint, d: number | bigint = 1n): Frac {
    return new Frac(BigInt(n), BigInt(d)).normalize();
  }

  static get zero(): Frac { return new Frac(0n, 1n); }
  static get one(): Frac { return new Frac(1n, 1n); }

  private normalize(): Frac {
    if (this.num === 0n) return new Frac(0n, 1n);
    const g = gcd(this.num, this.den);
    let num = this.num / g;
    let den = this.den / g;
    if (den < 0n) { num = -num; den = -den; }
    return new Frac(num, den);
  }

  isZero(): boolean { return this.num === 0n; }

  add(o: Frac): Frac { return new Frac(this.num * o.den + o.num * this.den, this.den * o.den).normalize(); }
  sub(o: Frac): Frac { return new Frac(this.num * o.den - o.num * this.den, this.den * o.den).normalize(); }
  mul(o: Frac): Frac { return new Frac(this.num * o.num, this.den * o.den).normalize(); }
  div(o: Frac): Frac {
    if (o.num === 0n) throw new Error('division by zero fraction');
    return new Frac(this.num * o.den, this.den * o.num).normalize();
  }
  neg(): Frac { return new Frac(-this.num, this.den); }

  equals(o: Frac): boolean { return this.num === o.num && this.den === o.den; }

  toNumber(): number { return Number(this.num) / Number(this.den); }

  toString(): string { return this.den === 1n ? `${this.num}` : `${this.num}/${this.den}`; }
}

export function lcmBig(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return a === 0n && b === 0n ? 1n : (a === 0n ? (b < 0n ? -b : b) : (a < 0n ? -a : a));
  return (a * b) / gcd(a, b);
}

// Turn an exact rational vector into the smallest primitive integer vector.
export function integerize(v: Frac[]): number[] {
  let den = 1n;
  for (const f of v) den = lcmBig(den, f.den);
  const ints = v.map(f => Number((f.num * den) / f.den));
  const g = ints.reduce((acc, n) => gcd(BigInt(acc), BigInt(Math.abs(n))), 0n);
  const divisor = g === 0n ? 1n : g;
  let out = ints.map(n => Number(BigInt(n) / divisor));
  // canonical sign: first nonzero entry positive
  const first = out.find(n => n !== 0);
  if (first !== undefined && first < 0) out = out.map(n => -n);
  return out;
}
