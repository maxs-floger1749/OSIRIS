import { describe, expect, it } from 'vitest';
import { evaluateMerge, permissionsForRole, validateBranchName, validateRepositoryName, validateWorkflow } from './forge-policy';
import type { ForgeMergeContext, ForgeWorkflow } from './forge-types';
const context: ForgeMergeContext = {
  actorId: 'maintainer-1', actorRole: 'maintainer', actorPermissions: permissionsForRole('maintainer'),
  repository: { id: 'repo-1', ownerId: 'owner-1', namespace: 'osiris', name: 'core', visibility: 'private', defaultBranch: 'main', archived: false, createdAt: '2026-12-19T00:00:00Z' },
  targetBranch: { name: 'main', headCommit: 'abc123', protected: true, requiredChecks: ['ci', 'security'], requiredApprovals: 1 },
  pullRequest: { id: 'pr-1', repositoryId: 'repo-1', sourceBranch: 'feature/safe', targetBranch: 'main', headCommit: 'def456', state: 'open', checks: [{ name: 'ci', state: 'success' }, { name: 'security', state: 'success' }], reviews: [{ reviewerId: 'reviewer-2', state: 'approved' }], authorId: 'developer-1', mergeable: true },
};
const workflow: ForgeWorkflow = { id: 'ci', repositoryId: 'repo-1', name: 'CI', triggers: ['pull_request'], permissions: ['repo:read'], usesThirdPartyActions: true, pinnedActions: true, hasUntrustedCodeExecution: true, secretNames: [], timeoutMinutes: 20 };
describe('OSIRIS Forge policy', () => {
  it('grants least-privilege role permissions', () => { expect(permissionsForRole('viewer')).toEqual(['repo:read']); expect(permissionsForRole('reviewer')).not.toContain('pull_request:merge'); });
  it('validates repository and branch names', () => { expect(validateRepositoryName('osiris', 'forge').valid).toBe(true); expect(validateRepositoryName('../private', 'forge').valid).toBe(false); expect(validateBranchName('feature/forge-core').valid).toBe(true); expect(validateBranchName('feature/../main').valid).toBe(false); });
  it('allows merge only after required checks and independent approval', () => { expect(evaluateMerge(context).allowed).toBe(true); expect(evaluateMerge({ ...context, pullRequest: { ...context.pullRequest, checks: [{ name: 'ci', state: 'success' }] } }).allowed).toBe(false); });
  it('does not count the pull request author approval', () => { const result = evaluateMerge({ ...context, pullRequest: { ...context.pullRequest, reviews: [{ reviewerId: 'developer-1', state: 'approved' }] } }); expect(result.allowed).toBe(false); expect(result.reasons).toContain('Required independent approvals are missing.'); });
  it('rejects unsafe workflow permissions and unpinned third-party actions', () => { expect(validateWorkflow(workflow).valid).toBe(true); expect(validateWorkflow({ ...workflow, pinnedActions: false }).valid).toBe(false); expect(validateWorkflow({ ...workflow, permissions: ['repo:write'] }).valid).toBe(false); });
  it('rejects invalid secret references without accepting secret values', () => { expect(validateWorkflow({ ...workflow, secretNames: ['OSIRIS_API_KEY'] }).valid).toBe(true); expect(validateWorkflow({ ...workflow, secretNames: ['actual-secret-value'] }).valid).toBe(false); });
});
