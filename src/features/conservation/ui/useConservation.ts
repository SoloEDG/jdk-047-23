import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Rule } from '../../../shared/types';
import { checkConservation, type ConservationResult, type WeightBounds } from '../lib/checker';
import { computeLedgerFrame, domainTotal, type LedgerFrame, type OutgoingTerm } from '../lib/flux';
import { WINDOWS, patternCount, type WindowId, type WindowSpec } from '../lib/windows';
import { ruleFingerprint } from '../lib/fingerprint';
import { ruleLabel } from '../../rules/lib/rule';

export type CheckStatus = 'idle' | 'checking' | 'done';

export interface LedgerState {
  frames: LedgerFrame[];
  outgoing: OutgoingTerm[];
  totals: { before: number; after: number }[];
}

export interface ConservationController {
  window: WindowSpec;
  windowId: WindowId;
  setWindowId: (id: WindowId) => void;
  bounds: WeightBounds;
  setBounds: (bounds: WeightBounds) => void;
  // Editable explicit weights; null means "search for a group automatically".
  explicitWeights: number[] | null;
  setExplicitWeights: (weights: number[] | null) => void;
  editWeight: (pattern: number, value: number) => void;
  status: CheckStatus;
  result: ConservationResult | null;
  fingerprint: string;
  ruleText: string;
  // Fingerprint captured when the displayed result was produced; differs from
  // the current fingerprint once the rule has been edited afterwards.
  resultFingerprint: string | null;
  stale: boolean;
  runCheck: () => void;
  ledger: LedgerState | null;
  resetLedger: () => void;
  recordGeneration: (grid: number[], size: number, rule: Rule) => void;
}

export function useConservation(rule: Rule): ConservationController {
  const [windowId, setWindowId] = useState<WindowId>('cell');
  const window = WINDOWS[windowId];
  const [bounds, setBounds] = useState<WeightBounds>({ min: -9, max: 9 });
  const patterns = patternCount(window);
  const [explicitWeights, setExplicitWeightsState] = useState<number[] | null>(null);
  const [status, setStatus] = useState<CheckStatus>('idle');
  const [result, setResult] = useState<ConservationResult | null>(null);
  const [resultFingerprint, setResultFingerprint] = useState<string | null>(null);
  const [ledger, setLedger] = useState<LedgerState | null>(null);
  const runToken = useRef(0);

  const fingerprint = ruleFingerprint(rule);
  const ruleText = ruleLabel(rule);

  // Reset edited weights when the window shape changes.
  useEffect(() => {
    setExplicitWeightsState(null);
    setStatus('idle');
  }, [windowId]);

  const setExplicitWeights = useCallback((weights: number[] | null) => {
    setExplicitWeightsState(weights);
  }, []);

  const editWeight = useCallback((pattern: number, value: number) => {
    setExplicitWeightsState(prev => {
      const base = prev ?? new Array<number>(patterns).fill(0);
      const next = [...base];
      next[pattern] = Number.isFinite(value) ? Math.trunc(value) : 0;
      next[0] = 0; // empty-pattern weight is conventionally zero
      return next;
    });
  }, [patterns]);

  const runCheck = useCallback(() => {
    const token = ++runToken.current;
    setStatus('checking');
    // Defer to a macrotask so the UI can render the checking state; the
    // exhaustive system is small (512 configs) and finishes in a frame or two.
    setTimeout(() => {
      if (token !== runToken.current) return;
      const outcome = checkConservation(rule, window, bounds, explicitWeights ?? undefined);
      setResult(outcome);
      setResultFingerprint(ruleFingerprint(rule));
      setStatus('done');
      setLedger(null);
    }, 0);
  }, [rule, window, bounds, explicitWeights]);

  const resetLedger = useCallback(() => setLedger(null), []);

  const recordGeneration = useCallback((grid: number[], size: number, activeRule: Rule) => {
    if (!result || result.verdict !== 'proven') return;
    const { frame, next, outgoing } = computeLedgerFrame(grid, size, activeRule, window, result.weights, ledgerFramesLength(ledger));
    const before = domainTotal(grid, size, window, result.weights, activeRule.boundary);
    const after = domainTotal(Array.from(next), size, window, result.weights, activeRule.boundary);
    setLedger(prev => ({
      frames: [...(prev?.frames ?? []), frame],
      outgoing: outgoing,
      totals: [...(prev?.totals ?? []), { before, after }],
    }));
  }, [result, window, ledger]);

  return useMemo(() => ({
    window,
    windowId,
    setWindowId,
    bounds,
    setBounds,
    explicitWeights,
    setExplicitWeights,
    editWeight,
    status,
    result,
    fingerprint,
    ruleText,
    resultFingerprint,
    stale: resultFingerprint !== null && resultFingerprint !== fingerprint,
    runCheck,
    ledger,
    resetLedger,
    recordGeneration,
  }), [window, windowId, bounds, explicitWeights, status, result, fingerprint, ruleText, resultFingerprint, runCheck, ledger, resetLedger, recordGeneration, setExplicitWeights, editWeight]);
}

function ledgerFramesLength(ledger: LedgerState | null): number {
  return ledger?.frames.length ?? 0;
}
