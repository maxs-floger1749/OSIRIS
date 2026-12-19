export type TaskStatus =
  | 'queued'
  | 'planning'
  | 'running'
  | 'awaiting_approval'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type RiskLevel = 'read' | 'write' | 'external_action' | 'critical';

export type ClientPlatform = 'android' | 'desktop' | 'web';

export interface ExecutionBudget {
  maxSteps: number;
  maxToolCallsPerStep: number;
  maxTotalTokens: number;
  timeoutMs: number;
  maxExternalRequests: number;
}

export interface ApprovalRequest {
  approvalId: string;
  taskId: string;
  stepId: string;
  riskLevel: Exclude<RiskLevel, 'read'>;
  actionTitle: string;
  targetResource: string;
  summary: string;
  expiresAt: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  decidedByDeviceId?: string;
  decidedAt?: string;
}

export interface TaskStep {
  stepId: string;
  order: number;
  title: string;
  toolName?: string;
  actionInput?: Record<string, unknown>;
  status: 'pending' | 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'skipped';
  startedAt?: string;
  finishedAt?: string;
  error?: string;
}

export interface AssistantTask {
  taskId: string;
  projectId?: string;
  userId: string;
  originDeviceId: string;
  originPlatform: ClientPlatform;
  inputMode: 'text' | 'voice';
  prompt: string;
  status: TaskStatus;
  budget: ExecutionBudget;
  grantedScopes: string[];
  steps: TaskStep[];
  pendingApproval?: ApprovalRequest;
  resultSummary?: string;
  artifactUrls?: string[];
  createdAt: string;
  updatedAt: string;
  version: number;
}
