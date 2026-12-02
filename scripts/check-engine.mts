// Engine validation run from the project source (untrusted-free, our own code).
import { WINDOWS } from '../src/features/conservation/lib/windows.ts';
import { checkConservation, findWitness } from '../src/features/conservation/lib/checker.ts';
import { buildLocalSystem } from '../src/features/conservation/lib/enumerate.ts';
import { genuineConservedSpace } from '../src/features/conservation/lib/checker.ts';
import { computeLedgerFrame, domainTotal } from '../src/features/conservation/lib/flux.ts';
import type { Rule } from '../src/shared/types.ts';

const rules: Record<string, Rule> = {
  life: { birth: [3], survive: [2, 3], boundary: 'wall' },
  highlife: { birth: [3, 6], survive: [2, 3], boundary: 'wall' },
  seeds: { birth: [2], survive: [], boundary: 'wall' },
  daynight: { birth: [3, 6, 7, 8], survive: [3, 4, 6, 7, 8], boundary: 'wall' },
  identity: { birth: [], survive: [0, 1, 2, 3, 4, 5, 6, 7, 8], boundary: 'wall' },
  alldead: { birth: [], survive: [], boundary: 'wall' },
};

let failures = 0;
const assert = (cond: boolean, msg: string) => {
  if (!cond) { failures++; console.log('  FAIL:', msg); }
};

for (const window of ['cell', 'moore2x2', 'cross'] as const) {
  const spec = WINDOWS[window];
  console.log(`\n== window ${window} (${spec.name}) patterns=${1 << spec.cells.length} ==`);
  for (const [name, rule] of Object.entries(rules)) {
    const system = buildLocalSystem(rule, spec, 3);
    const space = genuineConservedSpace(system);
    const result = checkConservation(rule, spec, { min: -12, max: 12 });
    console.log(
      `${name.padEnd(9)} ker=${String(space.kernelDimension).padStart(2)} genuine=${String(space.genuineDimension).padStart(2)} verdict=${result.verdict.padEnd(10)} witness=${result.witness ? `Δ${result.witness.delta}@${result.witness.boxSize}` : 'none'}`,
    );
    if (name === 'identity') assert(result.verdict === 'proven', `${window}/${name} should be proven`);
    if (name !== 'identity') assert(result.verdict === 'disproven', `${window}/${name} should be disproven, got ${result.verdict}`);
  }
}

// Population conservation: identity must keep every total; Life must produce a witness.
{
  const cell = WINDOWS.cell;
  const identity = rules.identity;
  const life = rules.life;
  const idResult = checkConservation(identity, cell, { min: -5, max: 5 });
  assert(idResult.verdict === 'proven' && idResult.weights[1] !== 0, 'identity population conserved');
  const lifeWitness = findWitness(life, cell, [0, 1]);
  assert(!!lifeWitness && lifeWitness.delta !== 0, 'Life population witness found');
  console.log('\nLife population witness box:', lifeWitness?.boxSize, 'delta:', lifeWitness?.delta);
}

// Flux closed account on a wall boundary 24x24 grid. Closure is only
// guaranteed for a PROVEN conserved local function; use the identity rule,
// under which population (cell weight 1) is genuinely conserved.
{
  const size = 24;
  const grid = new Array<number>(size * size).fill(0);
  let state = 7;
  const rand = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  for (let i = 0; i < grid.length; i++) grid[i] = rand() < 0.28 ? 1 : 0;
  const spec = WINDOWS.cell;
  const weights = [0, 1];

  const idRule: Rule = { birth: [], survive: [0, 1, 2, 3, 4, 5, 6, 7, 8], boundary: 'wall' };
  const idLedger = computeLedgerFrame(grid, size, idRule, spec, weights, 0);
  console.log('\nidentity wall ledger (conserved):', idLedger.frame);
  assert(idLedger.frame.closed, 'conserved wall ledger closes: domain delta + outward flux = 0');
  assert(idLedger.frame.domainDelta === -idLedger.frame.outwardFlux, 'flux is minus domain change');
  const idBefore = grid.reduce((a, b) => a + b, 0);
  const idAfter = idLedger.next.reduce((a, b) => a + b, 0);
  assert(idLedger.frame.domainBefore === idBefore && idLedger.frame.domainAfter === idAfter, 'identity populations match');

  // Non-conserved substance (Life population): the ledger stays open and the
  // residual equals the global non-conservation — an honest discrepancy.
  const lifeRule: Rule = { birth: [3], survive: [2, 3], boundary: 'wall' };
  const lifeLedger = computeLedgerFrame(grid, size, lifeRule, spec, weights, 0);
  console.log('life wall ledger (not conserved):', lifeLedger.frame);
  assert(!lifeLedger.frame.closed, 'non-conserved substance keeps an open residual');
  const lifeAfter = lifeLedger.next.reduce((a, b) => a + b, 0);
  assert(lifeLedger.frame.domainAfter === lifeAfter, 'life populations match');

  // Search for a population-conserving rule with real dynamics and check the
  // wall boundary account including a nonzero outward flux.
  const conservedRule = findPopulationConservingRule();
  if (conservedRule) {
    const touch = new Array<number>(size * size).fill(0);
    touch[0] = 1; touch[1] = 1; touch[size] = 1; touch[size + 1] = 1;
    touch[2] = 1; touch[size * 2] = 1;
    const ledger = computeLedgerFrame(touch, size, conservedRule, spec, weights, 0);
    console.log('nontrivial conserved rule wall ledger:', ledger.frame, 'outgoing terms:', ledger.outgoing.length);
    assert(ledger.frame.closed, 'nontrivial conserved rule closes the boundary account');
    assert(ledger.frame.domainDelta === -ledger.frame.outwardFlux, 'outward flux matches domain change');
    assert(ledger.frame.globalResidual === 0, 'conserved substance has zero global residual');
  }
}

// Search outer-totalistic rules for a population-conserving rule with real
// dynamics. Per 3x3 config we keep neighbour-count histograms of dead cells
// (candidates for birth) and live cells (candidates for death) as 9-bit masks.
// A rule conserves population on every config iff for every config:
//   popcount(deadMask & B) == popcount(liveMask & (ALL ^ S)).
function findPopulationConservingRule(): Rule | null {
  interface Hist { dead: number; live: number }
  const hists: Hist[] = [];
  for (let code = 0; code < 512; code++) {
    const g = new Int8Array(9);
    for (let i = 0; i < 9; i++) g[i] = (code >> i) & 1;
    let dead = 0;
    let live = 0;
    for (let cy = 0; cy < 3; cy++) {
      for (let cx = 0; cx < 3; cx++) {
        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const x = cx + dx;
            const y = cy + dy;
            if (x >= 0 && y >= 0 && x < 3 && y < 3) count += g[y * 3 + x];
          }
        }
        const bit = 1 << count;
        if (g[cy * 3 + cx]) live |= bit; else dead |= bit;
      }
    }
    hists.push({ dead, live });
  }
  const ALL = (1 << 9) - 1;
  for (let sMask = 0; sMask <= ALL; sMask++) {
    if (sMask === ALL) continue; // identity: no dynamics
    const deathMask = ALL ^ sMask;
    for (let bMask = 0; bMask <= ALL; bMask++) {
      let ok = true;
      for (const { dead, live } of hists) {
        if (popcount(dead & bMask) !== popcount(live & deathMask)) { ok = false; break; }
      }
      if (ok) {
        const birth: number[] = [];
        const survive: number[] = [];
        for (let c = 0; c <= 8; c++) {
          if ((bMask >> c) & 1) birth.push(c);
          if ((sMask >> c) & 1) survive.push(c);
        }
        return { birth, survive, boundary: 'wall' };
      }
    }
  }
  return null;
}

function popcount(x: number): number {
  x = x - ((x >> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >> 2) & 0x33333333);
  return (((x + (x >> 4)) & 0x0f0f0f0f) * 0x01010101) >> 24;
}

// Explicit user weights that fail must yield disproven with witness.
{
  const result = checkConservation(rules.life, WINDOWS.cross, { min: -9, max: 9 }, new Array(32).fill(1));
  assert(result.verdict === 'disproven' && !!result.witness, 'explicit all-ones cross weights disproven with witness');
  console.log('\nexplicit cross all-ones:', result.verdict, result.note);
}

console.log(failures === 0 ? '\nALL ENGINE CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
