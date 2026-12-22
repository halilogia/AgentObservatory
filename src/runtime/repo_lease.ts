import path from 'node:path';
import fs from 'node:fs';
import { globalSqlite, canonicalRepoPath } from '../core/sqlite_store.ts';
import type { RepoLease, RepoLeaseMode, SqliteStore } from '../core/sqlite_store.ts';
import { WorktreeManager, globalWorktreeManager } from './worktree_manager.ts';
import { runGit } from './worktree_git.ts';

/** Görev başına lease isteği. 'auto': repoda başka yazıcı yoksa yerinde, varsa worktree. */
export type RepoLeaseRequestMode = 'auto' | 'in_place' | 'worktree' | 'read_only';

export interface BeginTaskLeaseOptions {
  repoPath: string;
  taskId: string;
  agent: string;
  mode?: RepoLeaseRequestMode;
  ttlMs?: number;
  now?: number;
}

export interface TaskLeaseDecision {
  granted: boolean;
  /** 'none' → lease yok (salt okuma). */
  mode: RepoLeaseMode | 'none';
  /** Ajanın çalışacağı gerçek dizin (worktree ise worktree yolu). */
  cwd: string;
  lease: RepoLease | null;
  worktreeCreated: boolean;
  reason?: string;
  blockedBy?: RepoLease | null;
}

export const DEFAULT_LEASE_TTL_MS = 60_000;
export const DEFAULT_HEARTBEAT_MS = 10_000;

export class RepoLeaseManager {
  private store: SqliteStore;
  private worktrees: WorktreeManager;

  constructor(store: SqliteStore = globalSqlite, worktrees: WorktreeManager = globalWorktreeManager) {
    this.store = store;
    this.worktrees = worktrees;
  }

  /**
   * Görev başlamadan önce yazma sahipliğini belirler.
   * Kural: repo başına tek yerinde yazar; ikinci yazar git ise worktree'ye, değilse reddedilir.
   */
  beginTask(options: BeginTaskLeaseOptions): TaskLeaseDecision {
    const repoPath = path.resolve(options.repoPath);
    const mode: RepoLeaseRequestMode = options.mode ?? 'auto';
    const ttlMs = options.ttlMs ?? DEFAULT_LEASE_TTL_MS;

    if (mode === 'read_only') {
      return { granted: true, mode: 'none', cwd: repoPath, lease: null, worktreeCreated: false };
    }

    const isGit = this.worktrees.isGitRepo(repoPath);
    const leaseRepoPath = isGit ? this.worktrees.mainRepoOf(repoPath) : repoPath;

    // Zaten ayrı bir kopyada (ör. run_fleet) başlayan görev orada çalışır; ana deponun yazma hakkını tutmaz.
    const ownWorktree = isGit ? this.linkedWorktreeOf(repoPath, leaseRepoPath) : null;
    if (ownWorktree) {
      const lease = this.store.acquireRepoLease({
        repoPath: leaseRepoPath,
        taskId: options.taskId,
        agent: options.agent,
        mode: 'worktree',
        worktreePath: ownWorktree,
        branch: this.worktrees.getCurrentBranch(repoPath),
        baseSha: this.safeHeadSha(repoPath),
        ttlMs,
        now: options.now
      });
      if (lease.granted) {
        return { granted: true, mode: 'worktree', cwd: repoPath, lease: lease.lease, worktreeCreated: false };
      }
      if (mode === 'in_place') {
        return {
          granted: false,
          mode: 'in_place',
          cwd: repoPath,
          lease: null,
          worktreeCreated: false,
          reason: `Bu çalışma kopyasında başka bir görev yazıyor (task ${lease.blockedBy?.taskId ?? 'bilinmiyor'}).`,
          blockedBy: lease.blockedBy
        };
      }
      // Kopyada başka yazar var: aşağıda, kopyanın bulunduğu noktadan yeni bir kopya açılır
    }

    if (!ownWorktree && (mode === 'auto' || mode === 'in_place')) {
      const attempt = this.store.acquireRepoLease({
        repoPath: leaseRepoPath,
        taskId: options.taskId,
        agent: options.agent,
        mode: 'in_place',
        baseSha: isGit ? this.safeHeadSha(leaseRepoPath) : null,
        ttlMs,
        now: options.now
      });
      if (attempt.granted) {
        return { granted: true, mode: 'in_place', cwd: repoPath, lease: attempt.lease, worktreeCreated: false };
      }
      if (mode === 'in_place') {
        return {
          granted: false,
          mode: 'in_place',
          cwd: repoPath,
          lease: null,
          worktreeCreated: false,
          reason: `Repo zaten yazma sahibi tarafından kullanılıyor (task ${attempt.blockedBy?.taskId ?? 'bilinmiyor'}).`,
          blockedBy: attempt.blockedBy
        };
      }
      if (!isGit) {
        return {
          granted: false,
          mode: 'in_place',
          cwd: repoPath,
          lease: null,
          worktreeCreated: false,
          reason: 'Git deposu değil ve başka bir yazıcı var: izolasyon mümkün değil, görev reddedildi.',
          blockedBy: attempt.blockedBy
        };
      }
    }

    if (!isGit) {
      return {
        granted: false,
        mode: 'worktree',
        cwd: repoPath,
        lease: null,
        worktreeCreated: false,
        reason: 'Git deposu değil: worktree izolasyonu mümkün değil.'
      };
    }

    // İzole çalışma: her zaman yeni worktree + kendi lease satırı.
    const baseSha = this.safeHeadSha(ownWorktree ?? leaseRepoPath);
    const created = this.worktrees.createAgentWorktree(leaseRepoPath, options.taskId, ownWorktree ? baseSha ?? undefined : undefined);
    const canonicalWtPath = canonicalRepoPath(created.worktreePath);
    this.linkWorktreeDependencies(leaseRepoPath, canonicalWtPath);
    const lease = this.store.acquireRepoLease({
      repoPath: leaseRepoPath,
      taskId: options.taskId,
      agent: options.agent,
      mode: 'worktree',
      worktreePath: canonicalWtPath,
      branch: created.branch,
      baseSha,
      ttlMs,
      now: options.now
    });

    if (!lease.granted || !lease.lease) {
      // Worktree açıldı ama kaydı tutulamadı: geri al, yarım izolasyon bırakma.
      try {
        this.worktrees.removeWorktree(leaseRepoPath, canonicalWtPath, true);
      } catch (cleanupErr: any) {
        process.stderr.write(`[RepoLease] Yarım worktree geri alınamadı (${canonicalWtPath}): ${cleanupErr.message}\n`);
      }
      return {
        granted: false,
        mode: 'worktree',
        cwd: repoPath,
        lease: null,
        worktreeCreated: false,
        reason: 'Worktree lease kaydı oluşturulamadı.',
        blockedBy: lease.blockedBy
      };
    }

    return {
      granted: true,
      mode: 'worktree',
      cwd: canonicalWtPath,
      lease: lease.lease,
      worktreeCreated: created.created
    };
  }

  /** Klasör, ana deponun dışındaki kayıtlı bir kopyanın içindeyse o kopyanın kökü. */
  private linkedWorktreeOf(repoPath: string, mainRepo: string): string | null {
    const root = canonicalRepoPath(runGit(repoPath, ['rev-parse', '--show-toplevel']));
    return root.toLowerCase() === canonicalRepoPath(mainRepo).toLowerCase() ? null : root;
  }

  /** 10 sn'de bir çağrılır; yanlış fencing token kabul edilmez. */
  heartbeat(taskId: string, ttlMs = DEFAULT_LEASE_TTL_MS): boolean {
    const lease = this.store.getRepoLeaseByTask(taskId);
    if (!lease) return false;
    return this.store.heartbeatRepoLease(lease.leaseId, lease.fencingToken, ttlMs);
  }

  /** Görev biter: lease kapanır, worktree inceleme/kabul için yerinde bırakılır. */
  finish(taskId: string, reason = 'görev tamamlandı'): RepoLease | null {
    const lease = this.store.getRepoLeaseByTask(taskId);
    if (!lease) return null;
    return this.store.releaseRepoLease(lease.leaseId, reason);
  }

  /** Açık temizlik: worktree'yi siler ve lease'i kapatır. Otomatik çağrılmaz. */
  cleanup(leaseId: string, options: { removeWorktree?: boolean; force?: boolean; reason?: string } = {}): { lease: RepoLease | null; worktreeRemoved: boolean } {
    const lease = this.store.getRepoLease(leaseId);
    if (!lease) return { lease: null, worktreeRemoved: false };

    let worktreeRemoved = false;
    if (lease.worktreePath && options.removeWorktree !== false) {
      const targetWt = canonicalRepoPath(lease.worktreePath);
      try {
        this.worktrees.removeWorktree(lease.repoPath, targetWt, options.force !== false);
        worktreeRemoved = true;
      } catch (removeErr: any) {
        process.stderr.write(`[RepoLease] Worktree silinemedi (${targetWt}): ${removeErr.message}\n`);
        worktreeRemoved = false;
      }
    }
    if (lease.branch) {
      try {
        this.worktrees.deleteBranch(lease.repoPath, lease.branch, true);
      } catch (branchErr: any) {
        process.stderr.write(`[RepoLease] Dal silinemedi (${lease.branch}): ${branchErr.message}\n`);
      }
    }
    const released = this.store.releaseRepoLease(lease.leaseId, options.reason ?? 'elle temizlendi');
    return { lease: released, worktreeRemoved };
  }

  /** Karantinadaki (TTL'i dolmuş) lease'i devralmadan kapatır. */
  releaseStale(leaseId: string, reason = 'karantina elle kapatıldı'): RepoLease | null {
    return this.store.releaseRepoLease(leaseId, reason);
  }

  /**
   * Worktree'de bağımlılık klasörü yok (git ignored). OBSERVATORY_WORKTREE_LINK_DEPS=1 ise
   * node_modules/.venv/vendor ana depodan junction ile bağlanır: kurulum maliyeti yok, sürüm karışma riski var.
   */
  private linkWorktreeDependencies(repoPath: string, worktreePath: string): void {
    if (process.env.OBSERVATORY_WORKTREE_LINK_DEPS !== '1') return;
    for (const name of ['node_modules', '.venv', 'vendor']) {
      const source = path.join(repoPath, name);
      const target = path.join(worktreePath, name);
      if (!fs.existsSync(source) || fs.existsSync(target)) continue;
      try {
        fs.symlinkSync(source, target, process.platform === 'win32' ? 'junction' : 'dir');
      } catch (linkErr: any) {
        process.stderr.write(`[RepoLease] ${name} bağlanamadı (${target}): ${linkErr.message}\n`);
      }
    }
  }

  repoStatus(repoPath: string): {
    repoPath: string;
    mainRepo: string;
    isGit: boolean;
    writer: RepoLease | null;
    leases: RepoLease[];
    worktrees: ReturnType<WorktreeManager['listWorktrees']>;
  } {
    const resolved = path.resolve(repoPath);
    const isGit = this.worktrees.isGitRepo(resolved);
    const mainRepo = isGit ? this.worktrees.mainRepoOf(resolved) : resolved;
    return {
      repoPath: resolved,
      mainRepo,
      isGit,
      writer: this.store.getRepoWriterLease(resolved),
      leases: this.store.listRepoLeases({ repoPath: resolved }),
      worktrees: isGit ? this.worktrees.listWorktrees(mainRepo) : []
    };
  }

  private safeHeadSha(repoPath: string): string | null {    try {
      return this.worktrees.getHeadSha(repoPath);
    } catch (shaErr: any) {
      process.stderr.write(`[RepoLease] HEAD SHA okunamadı (${repoPath}): ${shaErr.message}\n`);
      return null;
    }
  }
}

export const globalRepoLeaseManager = new RepoLeaseManager();
