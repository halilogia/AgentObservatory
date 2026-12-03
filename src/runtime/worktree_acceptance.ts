import { execSync } from 'node:child_process';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AcceptanceGateResult } from './worktree_types.ts';
import {
  createWorktree,
  deleteBranch,
  getCurrentBranch,
  getHeadSha,
  mergeBranch,
  removeWorktree,
  runGit
} from './worktree_git.ts';

export interface AcceptBranchOptions {
  repoPath: string;
  sourceBranch: string;
  targetBranch?: string;
  verificationCommand: string;
  timeoutMs?: number;
}

/**
 * Tests a source branch in a disposable worktree based on the target branch,
 * then merges it into the target only after merge and verification succeed.
 */
export function acceptBranch(options: AcceptBranchOptions): AcceptanceGateResult {
  const repoPath = path.resolve(options.repoPath);
  const targetBranch = options.targetBranch ?? getCurrentBranch(repoPath);
  if (!options.verificationCommand.trim()) {
    return { accepted: false, verificationPassed: false, merged: false, error: 'Doğrulama komutu zorunludur.' };
  }
  if (getCurrentBranch(repoPath) !== targetBranch) {
    return { accepted: false, verificationPassed: false, merged: false, error: `Hedef branch checkout değil: ${targetBranch}` };
  }
  if (runGit(repoPath, ['status', '--porcelain'])) {
    return { accepted: false, verificationPassed: false, merged: false, error: 'Hedef çalışma ağacı temiz değil.' };
  }
  const targetSha = getHeadSha(repoPath);

  const gateBranch = `observatory/gate-${crypto.randomBytes(6).toString('hex')}`;
  const gatePath = path.resolve(repoPath, '..', '.observatory-worktrees', gateBranch.replaceAll('/', '-'));
  let gateCreated = false;
  try {
    createWorktree(repoPath, gateBranch, gatePath, targetBranch);
    gateCreated = true;
    const merge = mergeBranch(gatePath, options.sourceBranch, 'observatory: acceptance gate candidate');
    if (!merge.success) {
      return { accepted: false, verificationPassed: false, merged: false, conflictFiles: merge.conflictFiles, error: merge.error };
    }

    try {
      execSync(options.verificationCommand, {
        cwd: gatePath,
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: options.timeoutMs ?? 120_000,
        windowsHide: true
      });
    } catch (error: any) {
      const detail = error.stderr ? String(error.stderr).trim() : error.message;
      return { accepted: false, verificationPassed: false, merged: false, error: `Acceptance doğrulaması başarısız: ${detail}` };
    }

    if (
      getCurrentBranch(repoPath) !== targetBranch ||
      getHeadSha(repoPath) !== targetSha ||
      runGit(repoPath, ['status', '--porcelain'])
    ) {
      return { accepted: false, verificationPassed: true, merged: false, error: 'Doğrulama sırasında hedef branch veya çalışma ağacı değişti.' };
    }

    const finalMerge = mergeBranch(repoPath, options.sourceBranch, `observatory: accept ${options.sourceBranch}`);
    if (!finalMerge.success) {
      return { accepted: false, verificationPassed: true, merged: false, conflictFiles: finalMerge.conflictFiles, error: finalMerge.error };
    }
    return { accepted: true, verificationPassed: true, merged: true };
  } catch (error: any) {
    return { accepted: false, verificationPassed: false, merged: false, error: error.message };
  } finally {
    if (gateCreated) removeWorktree(repoPath, gatePath, true);
    try { deleteBranch(repoPath, gateBranch, true); } catch { /* gate branch may already be absent */ }
  }
}
