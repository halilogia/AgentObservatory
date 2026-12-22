import path from 'node:path';
import fs from 'node:fs';
import { globalSqlite, canonicalRepoPath } from '../core/sqlite_store.ts';
import type { ReconcileOptions, ReconcileSummary } from './worktree_types.ts';
import { defaultWorktreeRoot, removeWorktree, repoWorktreeDir, runGit } from './worktree_git.ts';

/**
 * Discovers directories containing `.observatory-worktrees` across given roots or parent workspaces.
 */
export function discoverWorktreeRoots(customRoots?: string[]): string[] {
  const results = new Set<string>();

  const checkAndAdd = (candidate: string) => {
    try {
      if (!candidate || !fs.existsSync(candidate)) return;
      const stat = fs.statSync(candidate);
      if (!stat.isDirectory()) return;

      if (path.basename(candidate) === '.observatory-worktrees') {
        results.add(path.resolve(candidate));
        return;
      }

      const childWt = path.join(candidate, '.observatory-worktrees');
      if (fs.existsSync(childWt) && fs.statSync(childWt).isDirectory()) {
        results.add(path.resolve(childWt));
      }

      const siblingWt = path.join(candidate, '..', '.observatory-worktrees');
      if (fs.existsSync(siblingWt) && fs.statSync(siblingWt).isDirectory()) {
        results.add(path.resolve(siblingWt));
      }
    } catch {}
  };

  if (customRoots && customRoots.length > 0) {
    for (const r of customRoots) {
      checkAndAdd(r);
      // Belirli depo istendi: merkezî kökte yalnız o deponun klasörüne bakılır, diğer projelere dokunulmaz
      try {
        const own = repoWorktreeDir(r);
        if (fs.existsSync(own)) results.add(own);
      } catch { /* git deposu değil */ }
    }
    return Array.from(results);
  }

  // Default discovery:
  // 1. Current working directory and parent
  const cwd = process.cwd();
  checkAndAdd(cwd);
  checkAndAdd(path.resolve(cwd, '..'));

  // 2. Scan up to 3 parent directories and their immediate subdirectories
  let current = cwd;
  for (let depth = 0; depth < 3; depth++) {
    const parent = path.dirname(current);
    if (!parent || parent === current) break;
    checkAndAdd(parent);

    try {
      const subs = fs.readdirSync(parent);
      for (const sub of subs) {
        const subPath = path.join(parent, sub);
        try {
          const stat = fs.statSync(subPath);
          if (stat.isDirectory()) {
            const subWt = path.join(subPath, '.observatory-worktrees');
            if (fs.existsSync(subWt) && fs.statSync(subWt).isDirectory()) {
              results.add(path.resolve(subWt));
            }
          }
        } catch {}
      }
    } catch {}

    current = parent;
  }

  // 3. Centralized root: one subdirectory per repository
  const centralRoot = defaultWorktreeRoot();
  try {
    for (const entry of fs.readdirSync(centralRoot, { withFileTypes: true })) {
      if (entry.isDirectory()) results.add(path.join(centralRoot, entry.name));
    }
  } catch { /* henüz hiç kopya açılmadı */ }

  return Array.from(results);
}

function listActiveLeaseWorktrees(): Set<string> {
  const activeLeaseWorktrees = new Set<string>();
  try {
    const leases = globalSqlite.listRepoLeases({ includeReleased: false, limit: 10_000 });
    const now = Date.now();
    for (const l of leases) {
      if (l.status === 'active' && l.expiresAt > now && l.worktreePath) {
        activeLeaseWorktrees.add(path.resolve(l.worktreePath).toLowerCase());
      }
    }
  } catch {}
  return activeLeaseWorktrees;
}

function purgeDeadWorktreeDir(
  wtPath: string,
  dryRun: boolean,
  errorPrefix: string,
  summary: ReconcileSummary,
  dryRunError?: string
): void {
  if (dryRun) {
    summary.deadPurgedCount++;
    summary.items.push({
      worktreePath: wtPath,
      action: 'dry_run_dead',
      uncommittedFilesCount: 0,
      ...(dryRunError !== undefined ? { error: dryRunError } : {})
    });
    return;
  }

  try {
    fs.rmSync(wtPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    summary.deadPurgedCount++;
    summary.items.push({
      worktreePath: wtPath,
      action: 'purged_dead',
      uncommittedFilesCount: 0
    });
  } catch (rmErr: any) {
    summary.errorsCount++;
    summary.items.push({
      worktreePath: wtPath,
      action: 'error',
      uncommittedFilesCount: 0,
      error: `${errorPrefix}: ${rmErr.message}`
    });
  }
}

function resolveWorktreeBranch(wtPath: string, fallback: string): string {
  let branch = '';
  try {
    branch = runGit(wtPath, ['branch', '--show-current']);
  } catch {}
  if (!branch) {
    try {
      branch = runGit(wtPath, ['rev-parse', '--abbrev-ref', 'HEAD']);
    } catch {}
  }
  return !branch || branch === 'HEAD' ? fallback : branch;
}

function removeWorktreeAndLeftoverDir(mainRepo: string, wtPath: string): void {
  const canonMain = canonicalRepoPath(mainRepo);
  const canonWt = canonicalRepoPath(wtPath);
  removeWorktree(canonMain, canonWt, true);
  if (fs.existsSync(canonWt)) {
    try {
      fs.rmSync(canonWt, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch {}
  }
}

/**
 * Scans for orphaned or abandoned agent worktrees, rescues uncommitted work to safe rescue branches,
 * removes stale worktrees, and prunes git tracking.
 */
export function reconcileOrphans(options: ReconcileOptions = {}): ReconcileSummary {
  const dryRun = options.dryRun === true;
  const autoRescue = options.autoRescue !== false;
  const rescuePrefix = options.rescuePrefix || 'rescue';
  const force = options.force === true;

  const scannedRoots = discoverWorktreeRoots(options.roots);
  const summary: ReconcileSummary = {
    scannedRoots,
    totalFound: 0,
    rescuedCount: 0,
    cleanedCount: 0,
    deadPurgedCount: 0,
    errorsCount: 0,
    items: []
  };

  const touchedRepos = new Set<string>();
  const activeLeaseWorktrees = force ? new Set<string>() : listActiveLeaseWorktrees();

  for (const wtDir of scannedRoots) {
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(wtDir);
    } catch {
      continue;
    }

    for (const entry of entries) {
      const wtPath = path.join(wtDir, entry);
      let stat: fs.Stats;
      try {
        stat = fs.statSync(wtPath);
      } catch {
        continue;
      }
      if (!stat.isDirectory()) continue;
      // Depo klasörleri kopya değildir; .git'leri yok diye ölü sayılıp silinmesin
      if (path.resolve(wtDir).toLowerCase() === defaultWorktreeRoot().toLowerCase() && !fs.existsSync(path.join(wtPath, '.git'))) continue;

      summary.totalFound++;

      // Skip if currently has an active unexpired lease
      if (activeLeaseWorktrees.has(path.resolve(wtPath).toLowerCase())) {
        summary.items.push({
          worktreePath: wtPath,
          action: 'skipped_active',
          uncommittedFilesCount: 0
        });
        continue;
      }

      // 1. Check if directory is empty
      let subFiles: string[] = [];
      try {
        subFiles = fs.readdirSync(wtPath);
      } catch {
        subFiles = [];
      }
      if (subFiles.length === 0) {
        purgeDeadWorktreeDir(wtPath, dryRun, 'Boş dizin silinemedi', summary);
        continue;
      }

      // 2. Check if .git file exists
      if (!fs.existsSync(path.join(wtPath, '.git'))) {
        purgeDeadWorktreeDir(wtPath, dryRun, 'Git bağlantısı olmayan öksüz dizin silinemedi', summary);
        continue;
      }

      // 3. Resolve git repository
      let gitCommonDir: string;
      try {
        gitCommonDir = runGit(wtPath, ['rev-parse', '--git-common-dir'], { timeoutMs: 10000 });
      } catch (gitErr: any) {
        // gitdir points to non-existent repository (e.g. repo was moved or deleted)
        purgeDeadWorktreeDir(wtPath, dryRun, 'Geçersiz git bağlantılı dizin silinemedi', summary, gitErr.message);
        continue;
      }

      const absCommon = path.resolve(wtPath, gitCommonDir);
      const mainRepo = path.basename(absCommon).toLowerCase() === '.git' ? path.dirname(absCommon) : absCommon;
      touchedRepos.add(mainRepo);

      const branch = resolveWorktreeBranch(wtPath, entry);
      const taskMatch = /(?:observatory[_-])?((?:task[_-])?[a-zA-Z0-9_-]+)/i.exec(entry);
      const taskId = taskMatch ? taskMatch[1] : entry;

      let statusOutput = '';
      try {
        statusOutput = runGit(wtPath, ['status', '--porcelain'], { timeoutMs: 15000 });
      } catch (stErr: any) {
        summary.errorsCount++;
        summary.items.push({
          worktreePath: wtPath,
          repoPath: mainRepo,
          branch,
          action: 'error',
          uncommittedFilesCount: 0,
          error: `Git status alınamadı: ${stErr.message}`
        });
        continue;
      }

      const uncommittedFiles = statusOutput
        ? statusOutput.split('\n').map((l) => l.trim()).filter(Boolean)
        : [];

      if (uncommittedFiles.length > 0) {
        const rescueBranchName = `${rescuePrefix}/${taskId}`;
        const filePaths = uncommittedFiles.map((l) => l.replace(/^[A-Z?\s]+\s+/, ''));
        if (dryRun) {
          summary.rescuedCount++;
          summary.items.push({
            worktreePath: wtPath,
            repoPath: mainRepo,
            branch,
            action: 'dry_run_rescued',
            uncommittedFilesCount: uncommittedFiles.length,
            uncommittedFiles: filePaths,
            rescueBranch: rescueBranchName
          });
        } else {
          try {
            if (autoRescue) {
              runGit(wtPath, ['add', '-A']);
              const commitMsg = `observatory: auto-rescued orphaned task ${taskId}`;
              runGit(wtPath, [
                '-c', 'user.name=Agent Observatory',
                '-c', 'user.email=observatory@local',
                'commit',
                '-m', commitMsg
              ]);
            }

            const headSha = runGit(wtPath, ['rev-parse', 'HEAD']);

            try {
              runGit(mainRepo, ['branch', '-f', rescueBranchName, headSha]);
            } catch (bErr: any) {
              if (autoRescue) {
                throw new Error(`Kurtarma dalı (${rescueBranchName}) oluşturulamadı: ${bErr.message}`);
              }
              process.stderr.write(`[WorktreeManager] Rescue branch oluşturma uyarısı (${rescueBranchName}): ${bErr.message}\n`);
            }

            removeWorktreeAndLeftoverDir(mainRepo, wtPath);

            summary.rescuedCount++;
            summary.items.push({
              worktreePath: wtPath,
              repoPath: mainRepo,
              branch,
              action: 'rescued_and_removed',
              uncommittedFilesCount: uncommittedFiles.length,
              uncommittedFiles: filePaths,
              rescuedCommitSha: headSha,
              rescueBranch: rescueBranchName
            });
          } catch (resErr: any) {
            summary.errorsCount++;
            summary.items.push({
              worktreePath: wtPath,
              repoPath: mainRepo,
              branch,
              action: 'error',
              uncommittedFilesCount: uncommittedFiles.length,
              error: `Kurtarma sırasında hata: ${resErr.message}`
            });
          }
        }
      } else if (dryRun) {
        summary.cleanedCount++;
        summary.items.push({
          worktreePath: wtPath,
          repoPath: mainRepo,
          branch,
          action: 'dry_run_clean',
          uncommittedFilesCount: 0
        });
      } else {
        try {
          removeWorktreeAndLeftoverDir(mainRepo, wtPath);
          summary.cleanedCount++;
          summary.items.push({
            worktreePath: wtPath,
            repoPath: mainRepo,
            branch,
            action: 'removed_clean',
            uncommittedFilesCount: 0
          });
        } catch (rmErr: any) {
          summary.errorsCount++;
          summary.items.push({
            worktreePath: wtPath,
            repoPath: mainRepo,
            branch,
            action: 'error',
            uncommittedFilesCount: 0,
            error: `Temizleme sırasında hata: ${rmErr.message}`
          });
        }
      }
    }

    // If not dry run, remove the .observatory-worktrees container folder if it is now empty
    if (!dryRun) {
      try {
        const remaining = fs.readdirSync(wtDir);
        if (remaining.length === 0) {
          fs.rmdirSync(wtDir);
        }
      } catch {}
    }
  }

  // Prune touched git repositories
  if (!dryRun) {
    for (const repo of touchedRepos) {
      try {
        runGit(repo, ['worktree', 'prune']);
      } catch {}
    }
  }

  return summary;
}
