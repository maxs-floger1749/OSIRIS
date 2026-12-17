export interface ImprovementProposal {
  proposalId: string;
  category: 'code_patch' | 'new_tool' | 'procedure_update' | 'knowledge_update';
  title: string;
  rationale: string;
  targetFiles: string[];
  branchName: string;
}

export interface DevSandboxRunner {
  createBranch(branchName: string): Promise<void>;
  applyPatch(targetFiles: string[], patchContent: string): Promise<void>;
  runTypecheckAndTests(): Promise<{ ok: boolean; summary: string }>;
  openPullRequest(proposal: ImprovementProposal): Promise<{ prUrl: string }>;
}

const PROTECTED_PATH_PREFIXES = [
  'src/assistant/security/',
  'src/lib/ssrf-guard.ts',
  'SECURITY.md',
  '.github/workflows/',
];

export class SelfImprovementEngine {
  isPathProtected(filePath: string): boolean {
    const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
    return PROTECTED_PATH_PREFIXES.some((prefix) => normalized.startsWith(prefix));
  }

  async prepareVerifiedImprovement(
    proposal: ImprovementProposal,
    patchContent: string,
    runner: DevSandboxRunner,
    ownerApprovedPr: boolean,
  ): Promise<{ status: 'awaiting_owner_approval' | 'pr_created' | 'rejected'; reason?: string; prUrl?: string }> {
    const blocked = proposal.targetFiles.filter((f) => this.isPathProtected(f));
    if (blocked.length > 0) {
      return {
        status: 'rejected',
        reason: `Автоматическое изменение защищённых файлов запрещено: ${blocked.join(', ')}`,
      };
    }

    await runner.createBranch(proposal.branchName);
    await runner.applyPatch(proposal.targetFiles, patchContent);
    const check = await runner.runTypecheckAndTests();

    if (!check.ok) {
      return {
        status: 'rejected',
        reason: `Проверки не пройдены: ${check.summary}`,
      };
    }

    if (!ownerApprovedPr) {
      return { status: 'awaiting_owner_approval' };
    }

    const { prUrl } = await runner.openPullRequest(proposal);
    return { status: 'pr_created', prUrl };
  }
}
