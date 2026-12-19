export type AutopilotRisk = 'read' | 'write' | 'external' | 'critical';
export type AutopilotStepStatus = 'pending' | 'ready' | 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'blocked';
export interface AutopilotStep { id: string; title: string; capability: string; input: Record<string, unknown>; dependsOn: string[]; requiredScopes: string[]; risk: AutopilotRisk; status: AutopilotStepStatus; reversible: boolean; }
export interface AutopilotPlan { id: string; goal: string; createdAt: string; steps: AutopilotStep[]; maxSteps: number; maxDurationMs: number; }
export interface AutopilotDecision { allowed: boolean; requiresApproval: boolean; reasons: string[]; }
