export interface WorktreeInfo {
  worktreePath: string;
  headSha: string;
  branch?: string;
  isBare: boolean;
  isLocked: boolean;
  lockReason?: string;
}

export interface WorktreeCreateResult {
  worktreePath: string;
  branch: string;
  created: boolean;
}

export interface AcceptanceGateResult {
  accepted: boolean;
  verificationPassed: boolean;
  merged: boolean;
  conflictFiles?: string[];
  error?: string;
}

export interface ReconcileOptions {
  /** Explicit directory or directories to search for `.observatory-worktrees` or repos. */
  roots?: string[];
  /** If true, simulates reconciliation without creating commits or removing directories. */
  dryRun?: boolean;
  /** Automatically stage and commit uncommitted changes. Defaults to true. */
  autoRescue?: boolean;
  /** Rescue branch prefix. Defaults to 'rescue'. */
  rescuePrefix?: string;
  /** Force removal even if active lease appears present. Defaults to false. */
  force?: boolean;
}

export interface ReconcileItemResult {
  worktreePath: string;
  repoPath?: string;
  branch?: string;
  action:
    | 'rescued_and_removed'
    | 'removed_clean'
    | 'purged_dead'
    | 'dry_run_rescued'
    | 'dry_run_clean'
    | 'dry_run_dead'
    | 'skipped_active'
    | 'error';
  uncommittedFilesCount: number;
  uncommittedFiles?: string[];
  rescuedCommitSha?: string;
  rescueBranch?: string;
  error?: string;
}

export interface ReconcileSummary {
  scannedRoots: string[];
  totalFound: number;
  rescuedCount: number;
  cleanedCount: number;
  deadPurgedCount: number;
  errorsCount: number;
  items: ReconcileItemResult[];
}
