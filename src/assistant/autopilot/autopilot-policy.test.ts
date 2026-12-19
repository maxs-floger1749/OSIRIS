import { describe, expect, it } from 'vitest';
import { assessAutopilotStep, getReadyAutopilotSteps, validateAutopilotPlan } from './autopilot-policy';
import type { AutopilotPlan } from './autopilot-types';
const plan: AutopilotPlan = { id: 'p1', goal: 'Prepare report', createdAt: '2026-01-01T00:00:00Z', maxSteps: 3, maxDurationMs: 10000, steps: [
 { id: 'a', title: 'Collect', capability: 'research.search', input: {}, dependsOn: [], requiredScopes: ['research:read'], risk: 'read', status: 'pending', reversible: true },
 { id: 'b', title: 'Publish', capability: 'documents.publish', input: {}, dependsOn: ['a'], requiredScopes: ['documents:write'], risk: 'external', status: 'pending', reversible: false },
]};
describe('autopilot policy', () => {
 it('accepts a valid acyclic plan', () => expect(validateAutopilotPlan(plan)).toEqual([]));
 it('rejects dependency cycles', () => expect(validateAutopilotPlan({ ...plan, steps: plan.steps.map(s => s.id === 'a' ? { ...s, dependsOn: ['b'] } : s) })).toContain('Plan dependency graph contains a cycle.'));
 it('requires fresh approval and scope for external effects', () => { const decision = assessAutopilotStep(plan.steps[1], ['documents:write']); expect(decision.allowed).toBe(false); expect(decision.requiresApproval).toBe(true); });
 it('returns only steps whose dependencies completed', () => expect(getReadyAutopilotSteps(plan).map(s => s.id)).toEqual(['a']));
});
