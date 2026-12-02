import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConservationResult } from '../lib/checker';
import type { WindowId } from '../lib/windows';

// A proof retained across rule edits. It stores the exact rule fingerprint it
// was established for, so changing the rule never silently invalidates it.
export interface StoredProof {
  id: string;
  windowId: WindowId;
  fingerprint: string;
  ruleLabel: string;
  weights: number[];
  bounds: { min: number; max: number };
  kernelDimension: number;
  genuineDimension: number;
  configsChecked: number;
  boxSize: number;
  note: string;
  created: string;
}

const STORAGE_KEY = 'cellular-band-conservation-proofs-v1';
const MAX_PROOFS = 12;

function loadProofs(): { proofs: StoredProof[]; error: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { proofs: [], error: '' };
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || value.length > MAX_PROOFS) throw new Error('bad archive');
    const proofs: StoredProof[] = [];
    for (const item of value) {
      if (!item || typeof item !== 'object') throw new Error('bad proof');
      const p = item as Record<string, unknown>;
      if (typeof p.id !== 'string' || typeof p.windowId !== 'string' || typeof p.fingerprint !== 'string'
        || !Array.isArray(p.weights) || !p.weights.every(n => typeof n === 'number' && Number.isInteger(n))) {
        throw new Error('bad proof fields');
      }
      proofs.push(item as StoredProof);
    }
    return { proofs, error: '' };
  } catch {
    return { proofs: [], error: '守恒证明档案无法读取，已从空档案开始。' };
  }
}

export function useProofStore() {
  const initial = useRef<{ proofs: StoredProof[]; error: string } | null>(null);
  initial.current ??= loadProofs();
  const [proofs, setProofs] = useState<StoredProof[]>(initial.current.proofs);
  const [error, setError] = useState(initial.current.error);
  const current = useRef(proofs);
  current.current = proofs;

  const persist = useCallback((next: StoredProof[]) => {
    current.current = next;
    setProofs(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(0, MAX_PROOFS)));
      setError('');
    } catch {
      setError('本地空间不足，证明仍在本次会话中保留。');
    }
  }, []);

  const saveProof = useCallback((result: ConservationResult, fingerprint: string, label: string): StoredProof => {
    const proof: StoredProof = {
      id: crypto.randomUUID(),
      windowId: result.windowId,
      fingerprint,
      ruleLabel: label,
      weights: [...result.weights],
      bounds: { ...result.bounds },
      kernelDimension: result.kernelDimension,
      genuineDimension: result.genuineDimension,
      configsChecked: result.configsChecked,
      boxSize: result.boxSize,
      note: result.note,
      created: new Date().toISOString(),
    };
    persist([proof, ...current.current].slice(0, MAX_PROOFS));
    return proof;
  }, [persist]);

  const removeProof = useCallback((id: string) => {
    persist(current.current.filter(p => p.id !== id));
  }, [persist]);

  useEffect(() => {
    current.current = proofs;
  }, [proofs]);

  return { proofs, error, saveProof, removeProof };
}
