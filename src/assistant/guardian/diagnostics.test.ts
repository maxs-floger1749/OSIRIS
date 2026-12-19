import { describe, expect, it } from 'vitest';
import { createRemediationProposal, validateDiagnosticFinding } from './diagnostics';
const finding = { id: 'f1', domain: 'runtime' as const, severity: 'warning' as const, title: 'Slow worker', detail: 'Worker latency increased.', evidence: ['metrics:worker-latency'], detectedAt: '2026-01-01T00:00:00Z' };
describe('guardian diagnostics', () => {
 it('requires evidence-backed findings', () => expect(validateDiagnosticFinding(finding)).toEqual([]));
 it('requires approval for state-changing remediation', () => { const proposal = createRemediationProposal(finding, ['restart worker'], 'Restore previous process version.'); expect(proposal.requiresApproval).toBe(true); });
});
