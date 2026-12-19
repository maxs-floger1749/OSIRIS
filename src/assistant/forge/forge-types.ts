export type ForgeVisibility = 'public' | 'private' | 'internal';
export type ForgeRole = 'owner' | 'maintainer' | 'developer' | 'reviewer' | 'viewer';
export type ForgePermission = 'repo:read' | 'repo:write' | 'branch:write' | 'pull_request:review' | 'pull_request:merge' | 'issue:write' | 'release:publish' | 'package:publish' | 'workflow:run' | 'secret:manage' | 'admin:manage';
export type ForgeCheckState = 'queued' | 'running' | 'success' | 'failure' | 'cancelled' | 'skipped';
export type ForgeReviewState = 'approved' | 'changes_requested' | 'commented' | 'pending';
export interface ForgeRepository { id: string; ownerId: string; namespace: string; name: string; description?: string; visibility: ForgeVisibility; defaultBranch: string; archived: boolean; createdAt: string; }
export interface ForgeBranch { name: string; headCommit: string; protected: boolean; requiredChecks: string[]; requiredApprovals: number; }
export interface ForgePullRequest { id: string; repositoryId: string; sourceBranch: string; targetBranch: string; headCommit: string; state: 'open' | 'closed' | 'merged'; checks: Array<{ name: string; state: ForgeCheckState }>; reviews: Array<{ reviewerId: string; state: ForgeReviewState }>; authorId: string; mergeable: boolean; }
export interface ForgeWorkflow { id: string; repositoryId: string; name: string; triggers: string[]; permissions: ForgePermission[]; usesThirdPartyActions: boolean; pinnedActions: boolean; hasUntrustedCodeExecution: boolean; secretNames: string[]; timeoutMinutes: number; }
export interface ForgeAuditEvent { actorId: string; action: string; resourceId: string; occurredAt: string; outcome: 'allowed' | 'denied'; reason?: string; }
export interface ForgeMergeContext { actorId: string; actorRole: ForgeRole; actorPermissions: ForgePermission[]; repository: ForgeRepository; targetBranch: ForgeBranch; pullRequest: ForgePullRequest; }
