import type {
  AcceptanceGateResult,
  ReconcileOptions,
  ReconcileSummary,
  WorktreeCreateResult,
  WorktreeInfo
} from './worktree_types.ts';
import {
  abortMerge,
  checkConflicts,
  createAgentWorktree,
  createBranch,
  createWorktree,
  deleteBranch,
  getCurrentBranch,
  getHeadSha,
  isGitRepo,
  listWorktrees,
  mainRepoOf,
  mergeBranch,
  removeWorktree
} from './worktree_git.ts';
import { acceptBranch } from './worktree_acceptance.ts';
import { discoverWorktreeRoots, reconcileOrphans } from './worktree_reconciler.ts';

export type {
  WorktreeInfo,
  WorktreeCreateResult,
  AcceptanceGateResult,
  ReconcileOptions,
  ReconcileItemResult,
  ReconcileSummary
} from './worktree_types.ts';

/**
 * Facade coordinating Git worktree lifecycle, branch acceptance gate, and orphan reconciliation.
 */
export class WorktreeManager {
  /** Creates a uniquely named branch and isolated worktree for one agent run. */
  createAgentWorktree(repoPath: string, taskId: string, baseRef = 'HEAD'): WorktreeCreateResult {
    return createAgentWorktree(repoPath, taskId, baseRef);
  }

  /**
   * Tests a source branch in a disposable worktree based on the target branch,
   * then merges it into the target only after merge and verification succeed.
   */
  acceptBranch(options: {
    repoPath: string;
    sourceBranch: string;
    targetBranch?: string;
    verificationCommand: string;
    timeoutMs?: number;
  }): AcceptanceGateResult {
    return acceptBranch(options);
  }

  /** Worktree ise ana depoyu, değilse kendisini döndürür (merge hedefi daima ana depodur). */
  mainRepoOf(repoPath: string): string {
    return mainRepoOf(repoPath);
  }

  /**
   * Verifies if the path is a valid Git repository.
   */
  isGitRepo(repoPath: string): boolean {
    return isGitRepo(repoPath);
  }

  /**
   * Gets current HEAD commit SHA.
   */
  getHeadSha(repoPath: string, ref: string = 'HEAD'): string {
    return getHeadSha(repoPath, ref);
  }

  /**
   * Gets current checked out branch name (or 'HEAD' if detached).
   */
  getCurrentBranch(repoPath: string): string {
    return getCurrentBranch(repoPath);
  }

  /**
   * Lists all active worktrees using `git worktree list --porcelain`.
   */
  listWorktrees(repoPath: string): WorktreeInfo[] {
    return listWorktrees(repoPath);
  }

  /**
   * Creates an isolated worktree for an agent/task.
   * If the branch already exists, it checks it out without `-b`.
   */
  createWorktree(
    repoPath: string,
    branchName: string,
    targetDir?: string,
    baseRef?: string
  ): WorktreeCreateResult {
    return createWorktree(repoPath, branchName, targetDir, baseRef);
  }

  /**
   * Merge öncesi çakışma ön denetimi: `git merge-tree --write-tree` ile geçici bir birleştirme
   * hesaplanır, çalışma ağacına ve dallara dokunulmaz.
   */
  checkConflicts(options: {
    repoPath: string;
    sourceBranch: string;
    targetBranch?: string;
  }): { clean: boolean; conflictFiles: string[]; error?: string } {
    return checkConflicts(options);
  }

  /**
   * Safely removes a worktree and prunes Git worktree records.
   */
  removeWorktree(repoPath: string, worktreePath: string, force: boolean = true): void {
    removeWorktree(repoPath, worktreePath, force);
  }

  /**
   * Creates a new branch from a base ref.
   */
  createBranch(repoPath: string, branchName: string, startPoint: string = 'HEAD'): void {
    createBranch(repoPath, branchName, startPoint);
  }

  /**
   * Deletes a branch safely.
   */
  deleteBranch(repoPath: string, branchName: string, force: boolean = false): void {
    deleteBranch(repoPath, branchName, force);
  }

  /**
   * Merges a source branch into the current checked-out branch.
   */
  mergeBranch(
    repoPath: string,
    sourceBranch: string,
    commitMessage?: string
  ): { success: boolean; conflictFiles?: string[]; error?: string } {
    return mergeBranch(repoPath, sourceBranch, commitMessage);
  }

  /**
   * Aborts an in-progress merge.
   */
  abortMerge(repoPath: string): void {
    abortMerge(repoPath);
  }

  /**
   * Discovers directories containing `.observatory-worktrees` across given roots or parent workspaces.
   */
  discoverWorktreeRoots(customRoots?: string[]): string[] {
    return discoverWorktreeRoots(customRoots);
  }

  /**
   * Scans for orphaned or abandoned agent worktrees, rescues uncommitted work to safe rescue branches,
   * removes stale worktrees, and prunes git tracking.
   */
  reconcileOrphans(options: ReconcileOptions = {}): ReconcileSummary {
    return reconcileOrphans(options);
  }
}

export const globalWorktreeManager = new WorktreeManager();
