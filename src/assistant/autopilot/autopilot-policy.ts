import type { AutopilotPlan, AutopilotStep, AutopilotDecision } from './autopilot-types';
export function validateAutopilotPlan(plan: AutopilotPlan): string[] {
 const errors: string[] = [];
 if (!plan.id.trim() || !plan.goal.trim()) errors.push('Plan id and goal are required.');
 if (!Number.isInteger(plan.maxSteps) || plan.maxSteps < 1 || plan.maxSteps > 100) errors.push('maxSteps must be between 1 and 100.');
 if (!Number.isFinite(plan.maxDurationMs) || plan.maxDurationMs <= 0) errors.push('maxDurationMs must be positive.');
 if (plan.steps.length === 0 || plan.steps.length > plan.maxSteps) errors.push('Step count is outside the plan budget.');
 const ids = new Set<string>();
 for (const step of plan.steps) { if (!step.id.trim() || ids.has(step.id)) errors.push('Step ids must be non-empty and unique.'); ids.add(step.id); if (!step.title.trim() || !step.capability.trim()) errors.push(`Step ${step.id} needs a title and capability.`); if (!Array.isArray(step.requiredScopes) || step.requiredScopes.some(scope => !scope.trim())) errors.push(`Step ${step.id} has invalid scopes.`); if (step.dependsOn.includes(step.id)) errors.push(`Step ${step.id} cannot depend on itself.`); }
 for (const step of plan.steps) for (const dependency of step.dependsOn) if (!plan.steps.some(candidate => candidate.id === dependency)) errors.push(`Unknown dependency ${dependency} in ${step.id}.`);
 const visiting = new Set<string>(), visited = new Set<string>(), byId = new Map(plan.steps.map(step => [step.id, step]));
 const visit = (id: string): void => { if (visiting.has(id)) { errors.push('Plan dependency graph contains a cycle.'); return; } if (visited.has(id)) return; visiting.add(id); for (const dep of byId.get(id)?.dependsOn ?? []) visit(dep); visiting.delete(id); visited.add(id); };
 for (const id of ids) visit(id);
 return [...new Set(errors)];
}
export function assessAutopilotStep(step: AutopilotStep, grantedScopes: string[], explicitApproval = false): AutopilotDecision {
 const reasons = step.requiredScopes.filter(scope => !grantedScopes.includes(scope)).map(scope => `Missing scope: ${scope}`);
 const requiresApproval = step.risk !== 'read' || !step.reversible;
 if (requiresApproval && !explicitApproval) reasons.push('Fresh owner approval is required for this action.');
 return { allowed: reasons.length === 0, requiresApproval, reasons };
}
export function getReadyAutopilotSteps(plan: AutopilotPlan): AutopilotStep[] {
 return plan.steps.filter(step => step.status === 'pending' && step.dependsOn.every(id => plan.steps.find(candidate => candidate.id === id)?.status === 'completed'));
}
