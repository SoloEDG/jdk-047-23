import type { Rule } from '../../../shared/types';
import { ruleLabel } from '../../rules/lib/rule';

// Stable fingerprint of the exact rule a proof was established for. When the
// rule later changes, stored proofs keep this source label so the UI can show
// they no longer apply to the current rule.
export function ruleFingerprint(rule: Rule): string {
  return `${ruleLabel(rule)}|${rule.boundary}`;
}
