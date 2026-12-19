import type { ForgeMergeContext, ForgePermission, ForgeRole, ForgeWorkflow } from './forge-types';
const ROLE_PERMISSIONS: Record<ForgeRole, ForgePermission[]> = {
  owner: ['repo:read', 'repo:write', 'branch:write', 'pull_request:review', 'pull_request:merge', 'issue:write', 'release:publish', 'package:publish', 'workflow:run', 'secret:manage', 'admin:manage'],
  maintainer: ['repo:read', 'repo:write', 'branch:write', 'pull_request:review', 'pull_request:merge', 'issue:write', 'release:publish', 'package:publish', 'workflow:run'],
  developer: ['repo:read', 'repo:write', 'branch:write', 'pull_request:review', 'issue:write'],
  reviewer: ['repo:read', 'pull_request:review'],
  viewer: ['repo:read'],
};
export function permissionsForRole(role: ForgeRole): ForgePermission[] { return [...ROLE_PERMISSIONS[role]]; }
export function validateRepositoryName(namespace: string, name: string): { valid: boolean; reason?: string } {
  const pattern = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,98}[a-zA-Z0-9])?$/;
  if (!pattern.test(namespace) || !pattern.test(name)) return { valid: false, reason: 'Namespace and repository name must be 1-100 URL-safe characters.' };
  return { valid: true };
}
export function validateBranchName(name: string): { valid: boolean; reason?: string } {
  if (!name || name.length > 240 || name.startsWith('-') || name.startsWith('/') || name.endsWith('/') || name.includes('..') || name.includes('\\') || name.includes(' ') || name.includes('~') || name.includes('^') || name.includes(':') || name.includes('?') || name.includes('*') || name.includes('[') || name.includes('@{') || name.endsWith('.')) return { valid: false, reason: 'Branch name violates the safe Git ref-name subset.' };
  return { valid: true };
}
export function evaluateMerge(context: ForgeMergeContext): { allowed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!context.actorPermissions.includes('pull_request:merge')) reasons.push('Actor lacks pull_request:merge permission.');
  if (context.repository.archived) reasons.push('Archived repositories cannot accept merges.');
  if (context.pullRequest.state !== 'open') reasons.push('Pull request is not open.');
  if (!context.pullRequest.mergeable) reasons.push('Pull request has unresolved merge conflicts.');
  if (context.pullRequest.targetBranch !== context.targetBranch.name) reasons.push('Target branch context does not match the pull request.');
  const successful = new Set(context.pullRequest.checks.filter((check) => check.state === 'success').map((check) => check.name));
  for (const required of context.targetBranch.requiredChecks) if (!successful.has(required)) reasons.push('Required check is missing or not successful: ' + required + '.');
  const approvals = new Set(context.pullRequest.reviews.filter((review) => review.state === 'approved' && review.reviewerId !== context.pullRequest.authorId).map((review) => review.reviewerId));
  if (approvals.size < context.targetBranch.requiredApprovals) reasons.push('Required independent approvals are missing.');
  return { allowed: reasons.length === 0, reasons };
}
export function validateWorkflow(workflow: ForgeWorkflow): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!workflow.id || !workflow.repositoryId || !workflow.name.trim()) reasons.push('Workflow identity is incomplete.');
  if (!workflow.triggers.length) reasons.push('At least one explicit trigger is required.');
  if (!Number.isInteger(workflow.timeoutMinutes) || workflow.timeoutMinutes < 1 || workflow.timeoutMinutes > 360) reasons.push('Workflow timeout must be between 1 and 360 minutes.');
  if (workflow.usesThirdPartyActions && !workflow.pinnedActions) reasons.push('Third-party actions must be pinned to immutable revisions.');
  if (workflow.hasUntrustedCodeExecution && workflow.permissions.some((permission) => permission !== 'repo:read')) reasons.push('Workflows executing untrusted code must use read-only repository permissions.');
  if (workflow.permissions.includes('secret:manage') && workflow.hasUntrustedCodeExecution) reasons.push('Secret-management permission cannot be combined with untrusted code execution.');
  if (new Set(workflow.secretNames).size !== workflow.secretNames.length) reasons.push('Secret references must be unique.');
  if (workflow.secretNames.some((name) => !/^[A-Z][A-Z0-9_]{1,63}$/.test(name))) reasons.push('Secret references must use environment-variable names, never secret values.');
  return { valid: reasons.length === 0, reasons };
}
