import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import type { WorktreeCreateResult, WorktreeInfo } from './worktree_types.ts';

/** Default centralized root directory for isolated agent worktrees (outside project folders). */
export function defaultWorktreeRoot(): string {
  if (process.env.OBSERVATORY_WORKTREES_ROOT) {
    return path.resolve(process.env.OBSERVATORY_WORKTREES_ROOT);
  }
  return path.join(os.homedir(), '.agent-observatory', 'worktrees');
}

/** Deponun kopya klasörü: `<kök>/<ad>-<özet>`. Aynı adlı dallar projeler arasında çakışmaz, temizlik başka projeye uzanmaz. */
export function repoWorktreeDir(repoPath: string): string {
  // Listenin ilk satırı her zaman ana depodur: alt klasörden veya kopyadan çağrılsa da aynı yere çıkar
  const main = path.resolve(listWorktrees(repoPath)[0]?.worktreePath ?? repoPath);
  const hash = crypto.createHash('sha1').update(main.toLowerCase()).digest('hex').slice(0, 8);
  return path.join(defaultWorktreeRoot(), `${path.basename(main)}-${hash}`);
}

/** Rejects git refs/branches starting with '-' or containing control chars to prevent flag injection. */
function assertSafeGitRef(ref: string, label = 'ref'): string {
  const v = String(ref || '').trim();
  if (!v || v.startsWith('-') || /[\x00-\x1f\x7f]/.test(v)) {
    throw new Error(`Geçersiz git ${label}: ${v}`);
  }
  return v;
}

/**
 * Runs a git command in the target repo directory safely.
 */
export function runGit(repoPath: string, args: string[], options: { timeoutMs?: number } = {}): string {
  const timeout = options.timeoutMs || 30000;
  try {
    const output = execFileSync('git', args, {
      cwd: repoPath,
      encoding: 'utf8',
      timeout,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    });
    return output.trim();
  } catch (err: any) {
    const stderr = err.stderr ? String(err.stderr).trim() : err.message;
    throw new Error(`Git komutu başarısız (${args.join(' ')}): ${stderr}`);
  }
}

/** Worktree ise ana depoyu, değilse kendisini döndürür (merge hedefi daima ana depodur). */
export function mainRepoOf(repoPath: string): string {
  const resolved = path.resolve(repoPath);
  try {
    const common = runGit(resolved, ['rev-parse', '--git-common-dir']);
    const commonAbs = path.resolve(resolved, common);
    return path.basename(commonAbs).toLowerCase() === '.git' ? path.dirname(commonAbs) : resolved;
  } catch (err: any) {
    process.stderr.write(`[WorktreeManager] Ana depo çözülemedi (${resolved}): ${err.message}\n`);
    return resolved;
  }
}

/**
 * Verifies if the path is a valid Git repository.
 */
export function isGitRepo(repoPath: string): boolean {
  try {
    const res = runGit(repoPath, ['rev-parse', '--is-inside-work-tree']);
    return res === 'true';
  } catch {
    return false;
  }
}

/**
 * Gets current HEAD commit SHA.
 */
export function getHeadSha(repoPath: string, ref: string = 'HEAD'): string {
  return runGit(repoPath, ['rev-parse', assertSafeGitRef(ref, 'ref')]);
}

/**
 * Gets current checked out branch name (or 'HEAD' if detached).
 */
export function getCurrentBranch(repoPath: string): string {
  try {
    return runGit(repoPath, ['rev-parse', '--abbrev-ref', 'HEAD']);
  } catch {
    return 'HEAD';
  }
}

/**
 * Lists all active worktrees using `git worktree list --porcelain`.
 */
export function listWorktrees(repoPath: string): WorktreeInfo[] {
  const output = runGit(repoPath, ['worktree', 'list', '--porcelain']);
  if (!output) return [];

  const worktrees: WorktreeInfo[] = [];
  const entries = output.split('\n\n');

  for (const entry of entries) {
    const lines = entry.trim().split('\n');
    if (!lines.length || !lines[0]) continue;

    let wtPath = '';
    let headSha = '';
    let branch: string | undefined;
    let isBare = false;
    let isLocked = false;
    let lockReason: string | undefined;

    for (const line of lines) {
      if (line.startsWith('worktree ')) {
        wtPath = line.substring('worktree '.length).trim();
      } else if (line.startsWith('HEAD ')) {
        headSha = line.substring('HEAD '.length).trim();
      } else if (line.startsWith('branch ')) {
        const rawRef = line.substring('branch '.length).trim();
        branch = rawRef.replace(/^refs\/heads\//, '');
      } else if (line === 'bare') {
        isBare = true;
      } else if (line.startsWith('locked')) {
        isLocked = true;
        const reason = line.substring('locked'.length).trim();
        if (reason) lockReason = reason;
      }
    }

    if (wtPath) {
      worktrees.push({
        worktreePath: path.resolve(wtPath),
        headSha,
        branch,
        isBare,
        isLocked,
        lockReason
      });
    }
  }

  return worktrees;
}

/**
 * Creates an isolated worktree for an agent/task.
 * If the branch already exists, it checks it out without `-b`.
 */
export function createWorktree(
  repoPath: string,
  branchName: string,
  targetDir?: string,
  baseRef?: string
): WorktreeCreateResult {
  const safeBranch = assertSafeGitRef(branchName, 'branch');
  const safeBase = baseRef ? assertSafeGitRef(baseRef, 'baseRef') : undefined;
  const rootRepo = path.resolve(repoPath);
  const existingWorktrees = listWorktrees(rootRepo);

  // Default targetDir is <central root>/<repo>/<branch> (see repoWorktreeDir)
  const sanitizedName = safeBranch.replace(/[^a-zA-Z0-9_\-\.]/g, '_');
  const wtPath = targetDir
    ? path.resolve(targetDir)
    : path.join(repoWorktreeDir(rootRepo), sanitizedName);

  // Check if worktree directory already exists in active worktrees
  const existingWt = existingWorktrees.find(
    (w) => path.resolve(w.worktreePath).toLowerCase() === wtPath.toLowerCase()
  );
  if (existingWt) {
    return {
      worktreePath: existingWt.worktreePath,
      branch: existingWt.branch || branchName,
      created: false
    };
  }

  // Ensure parent directory exists
  const parentDir = path.dirname(wtPath);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }

  // Check if branch already exists in repo
  let branchExists = false;
  try {
    runGit(rootRepo, ['rev-parse', '--verify', `refs/heads/${safeBranch}`]);
    branchExists = true;
  } catch {
    branchExists = false;
  }

  const args = ['worktree', 'add'];
  if (branchExists) {
    args.push(wtPath, safeBranch);
  } else {
    args.push('-b', safeBranch, wtPath);
    if (safeBase) {
      args.push(safeBase);
    }
  }

  runGit(rootRepo, args);

  return {
    worktreePath: wtPath,
    branch: safeBranch,
    created: true
  };
}

/** Creates a uniquely named branch and isolated worktree for one agent run. */
export function createAgentWorktree(repoPath: string, taskId: string, baseRef = 'HEAD'): WorktreeCreateResult {
  const slug = taskId.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 48) || 'task';
  const unique = crypto.randomBytes(5).toString('hex');
  return createWorktree(repoPath, `observatory/${slug}-${unique}`, undefined, baseRef);
}

/**
 * Merge öncesi çakışma ön denetimi: `git merge-tree --write-tree` ile geçici bir birleştirme
 * hesaplanır, çalışma ağacına ve dallara dokunulmaz.
 */
export function checkConflicts(options: {
  repoPath: string;
  sourceBranch: string;
  targetBranch?: string;
}): { clean: boolean; conflictFiles: string[]; error?: string } {
  const repoPath = path.resolve(options.repoPath);
  const target = assertSafeGitRef(options.targetBranch || getCurrentBranch(repoPath), 'targetBranch');
  const source = assertSafeGitRef(options.sourceBranch, 'sourceBranch');
  try {
    execFileSync('git', ['merge-tree', '--write-tree', target, source], {
      cwd: repoPath,
      encoding: 'utf8',
      timeout: 60_000,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    });
    return { clean: true, conflictFiles: [] };
  } catch (err: any) {
    // Çakışmada git 1 döner: ilk satır ağaç kimliği, sonra "<mode> <oid> <stage>\t<yol>" satırları.
    const stdout = String(err?.stdout || '');
    const lines = stdout.split('\n').map((l) => l.trimEnd()).filter(Boolean);
    const files = new Set<string>();
    for (const line of lines.slice(1)) {
      const staged = /^\d{6} [0-9a-f]{7,64} \d\t(.+)$/.exec(line);
      if (staged) { files.add(staged[1].trim()); continue; }
      // Eski git sürümleri yol listesini düz metin olarak yazar.
      if (/^[\w./\\-]+$/.test(line) && /[./\\]/.test(line)) files.add(line);
    }
    const conflictFiles = [...files];
    const stderr = String(err?.stderr || err?.message || '').trim();
    return { clean: conflictFiles.length === 0 && !stderr, conflictFiles, error: conflictFiles.length ? undefined : stderr.slice(0, 500) };
  }
}

/**
 * Safely removes a worktree and prunes Git worktree records.
 */
export function removeWorktree(repoPath: string, worktreePath: string, force: boolean = true): void {
  const rootRepo = path.resolve(repoPath);
  const resolvedPath = path.resolve(worktreePath);
  const norm = (p: string) => path.resolve(p).toLowerCase();
  const wtRoot = defaultWorktreeRoot();
  const legacyWtRoot = path.resolve(rootRepo, '..', '.observatory-worktrees');
  const isUnderWtRoot =
    norm(resolvedPath).startsWith(norm(wtRoot) + path.sep) ||
    norm(resolvedPath).startsWith(norm(legacyWtRoot) + path.sep);
  let isRegisteredWt = false;
  try {
    isRegisteredWt = listWorktrees(rootRepo).some(
      (w) => norm(w.worktreePath) === norm(resolvedPath) && norm(w.worktreePath) !== norm(rootRepo)
    );
  } catch {
    isRegisteredWt = false;
  }
  if (norm(resolvedPath) === norm(rootRepo) || (!isRegisteredWt && !isUnderWtRoot)) {
    throw new Error(`Güvenlik: Geçersiz worktree yolu silinemez: ${resolvedPath}`);
  }

  const args = ['worktree', 'remove'];
  if (force) args.push('--force');
  args.push(resolvedPath);

  try {
    runGit(rootRepo, args);
  } catch {
    // Fallback: If git worktree remove fails, remove directory manually if exists then prune
    if (fs.existsSync(resolvedPath)) {
      try {
        fs.rmSync(resolvedPath, { recursive: true, force: true });
      } catch (dirErr: any) {
        process.stderr.write(`[WorktreeManager] Dizini silme uyarısı (${resolvedPath}): ${dirErr.message}\n`);
      }
    }
  }

  // Prune stale worktrees
  try {
    runGit(rootRepo, ['worktree', 'prune']);
  } catch (pruneErr: any) {
    process.stderr.write(`[WorktreeManager] Worktree prune uyarısı: ${pruneErr.message}\n`);
  }

  // Remove the per-repo (or legacy .observatory-worktrees) parent directory if it was cleaned out
  const parentDir = path.dirname(resolvedPath);
  if ((path.basename(parentDir) === '.observatory-worktrees' || norm(path.dirname(parentDir)) === norm(wtRoot)) && fs.existsSync(parentDir)) {
    try {
      if (fs.readdirSync(parentDir).length === 0) {
        fs.rmdirSync(parentDir);
      }
    } catch {}
  }
}

/**
 * Creates a new branch from a base ref.
 */
export function createBranch(repoPath: string, branchName: string, startPoint: string = 'HEAD'): void {
  runGit(repoPath, ['branch', '--', assertSafeGitRef(branchName, 'branch'), assertSafeGitRef(startPoint, 'startPoint')]);
}

/**
 * Deletes a branch safely.
 */
export function deleteBranch(repoPath: string, branchName: string, force: boolean = false): void {
  const flag = force ? '-D' : '-d';
  runGit(repoPath, ['branch', flag, '--', assertSafeGitRef(branchName, 'branch')]);
}

/**
 * Merges a source branch into the current checked-out branch.
 */
export function mergeBranch(
  repoPath: string,
  sourceBranch: string,
  commitMessage?: string
): { success: boolean; conflictFiles?: string[]; error?: string } {
  const args = ['merge', '--no-ff'];
  if (commitMessage) {
    args.push('-m', commitMessage);
  }
  args.push('--', assertSafeGitRef(sourceBranch, 'sourceBranch'));

  try {
    runGit(repoPath, args);
    return { success: true };
  } catch (err: any) {
    // Check conflict files
    let conflictFiles: string[] = [];
    try {
      const diffOutput = runGit(repoPath, ['diff', '--name-only', '--diff-filter=U']);
      if (diffOutput) {
        conflictFiles = diffOutput.split('\n').filter(Boolean);
      }
    } catch (diffErr: any) {
      process.stderr.write(`[WorktreeManager] Çakışma listeleme uyarısı: ${diffErr.message}\n`);
    }

    return {
      success: false,
      conflictFiles,
      error: err.message
    };
  }
}

/**
 * Aborts an in-progress merge.
 */
export function abortMerge(repoPath: string): void {
  try {
    runGit(repoPath, ['merge', '--abort']);
  } catch (abortErr: any) {
    process.stderr.write(`[WorktreeManager] Merge iptal bilgisi: ${abortErr.message}\n`);
  }
}
