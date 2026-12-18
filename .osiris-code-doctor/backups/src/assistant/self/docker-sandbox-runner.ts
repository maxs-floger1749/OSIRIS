import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { DevSandboxRunner, ImprovementProposal } from './improvement-engine';

const execFileAsync = promisify(execFile);

export class LocalVerifiedDevRunner implements DevSandboxRunner {
  constructor(private readonly repoRoot: string) {}

  async createBranch(branchName: string): Promise<void> {
    if (!/^[a-zA-Z0-9/_-]+$/.test(branchName)) {
      throw new Error(`Invalid branch name: ${branchName}`);
    }
    await execFileAsync('git', ['checkout', '-B', branchName], { cwd: this.repoRoot });
  }

  async applyPatch(targetFiles: string[], patchContent: string): Promise<void> {
    if (targetFiles.length !== 1) {
      throw new Error('Patch application expects exactly one target file');
    }
    const target = resolve(this.repoRoot, targetFiles[0]);
    if (!target.startsWith(resolve(this.repoRoot))) {
      throw new Error('Path traversal blocked');
    }
    await writeFile(target, patchContent, 'utf8');
  }

  async runTypecheckAndTests(): Promise<{ ok: boolean; summary: string }> {
    try {
      await execFileAsync('npx', ['tsc', '--noEmit'], { cwd: this.repoRoot, timeout: 120_000 });
      await execFileAsync('npx', ['vitest', 'run'], { cwd: this.repoRoot, timeout: 120_000 });
      return { ok: true, summary: 'tsc and vitest passed' };
    } catch (err) {
      return { ok: false, summary: err instanceof Error ? err.message : String(err) };
    }
  }

  async openPullRequest(proposal: ImprovementProposal): Promise<{ prUrl: string }> {
    const { stdout } = await execFileAsync(
      'gh',
      ['pr', 'create', '--title', proposal.title, '--body', proposal.rationale, '--head', proposal.branchName],
      { cwd: this.repoRoot },
    );
    return { prUrl: stdout.trim() };
  }
}
