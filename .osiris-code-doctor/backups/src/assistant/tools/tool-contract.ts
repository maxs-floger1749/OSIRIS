import type { RiskLevel } from '../core/task-types';

export interface ToolContext {
  taskId: string;
  userId: string;
  deviceId: string;
  abortSignal: AbortSignal;
  grantedScopes: string[];
}

export interface ToolResult<T = unknown> {
  ok: boolean;
  data?: T;
  untrustedExternalData: boolean;
  sources?: Array<{ url?: string; title: string; retrievedAt: string }>;
  errorCode?: string;
  errorMessage?: string;
}

export interface ToolContract<TInput = Record<string, unknown>, TOutput = unknown> {
  name: string;
  domain: 'osint' | 'research' | 'memory' | 'documents' | 'development' | 'automation';
  description: string;
  riskLevel: RiskLevel;
  requiredScopes: string[];
  timeoutMs: number;
  execute(input: TInput, ctx: ToolContext): Promise<ToolResult<TOutput>>;
}
