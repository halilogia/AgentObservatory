import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import type { SqliteContext } from './sqlite_helpers.ts';

/** Repo lease modu: yerinde yazma, izole worktree ya da yalnızca okuma. */
export type RepoLeaseMode = 'in_place' | 'worktree' | 'read_only';
/** active: sahibi yaşıyor; quarantined: TTL doldu ama sahiplik devredilmedi; released: kapanmış. */
export type RepoLeaseStatus = 'active' | 'quarantined' | 'released';

export interface RepoLease {
  leaseId: string;
  repoPath: string;
  taskId: string;
  agent: string;
  mode: RepoLeaseMode;
  worktreePath: string | null;
  branch: string | null;
  baseSha: string | null;
  fencingToken: number;
  status: RepoLeaseStatus;
  acquiredAt: number;
  heartbeatAt: number;
  expiresAt: number;
  releasedAt: number | null;
  releaseReason: string | null;
}

export interface RepoLeaseAcquireInput {
  repoPath: string;
  taskId: string;
  agent: string;
  mode: RepoLeaseMode;
  worktreePath?: string | null;
  branch?: string | null;
  baseSha?: string | null;
  ttlMs?: number;
  now?: number;
}

export interface RepoLeaseAcquireResult {
  granted: boolean;
  lease: RepoLease | null;
  /** Yerinde yazma reddedildiyse sahibi olan lease. */
  blockedBy: RepoLease | null;
}

/**
 * Repo yolunu tek biçime indirir: Windows'ta 8.3 kısa ad (`HALILE~1`) ile uzun ad aynı
 * depoyu gösterebildiği için lease anahtarı kanonik yolla tutulur.
 */
export function canonicalRepoPath(repoPath: string): string {
  const resolved = path.resolve(repoPath);
  try {
    return fs.realpathSync.native(resolved);
  } catch {
    // Yol henüz yoksa (veya izin yoksa) çözümlenmiş hâliyle devam et.
    return resolved;
  }
}

/** Handles atomic repository writer leases and fencing tokens. */
export class SqliteLeasesStore {
  private readonly ctx: SqliteContext;

  constructor(ctx: SqliteContext) {
    this.ctx = ctx;
  }

  private rowToRepoLease(row: any): RepoLease {
    return {
      leaseId: row.lease_id,
      repoPath: row.repo_path,
      taskId: row.task_id,
      agent: row.agent,
      mode: row.mode,
      worktreePath: row.worktree_path ?? null,
      branch: row.branch ?? null,
      baseSha: row.base_sha ?? null,
      fencingToken: Number(row.fencing_token),
      status: row.status,
      acquiredAt: Number(row.acquired_at),
      heartbeatAt: Number(row.heartbeat_at),
      expiresAt: Number(row.expires_at),
      releasedAt: row.released_at ?? null,
      releaseReason: row.release_reason ?? null
    };
  }

  /**
   * TTL'i dolmuş lease'leri karantinaya alır. Sahiplik devredilmez ve worktree silinmez:
   * süreç hâlâ yaşıyor olabilir, bu yüzden karar insana (veya açık bir temizlik çağrısına) bırakılır.
   */
  reapRepoLeases(now: number = Date.now()): number {
    const result = this.ctx.prep(`
      UPDATE repo_leases SET status = 'quarantined', release_reason = 'lease TTL doldu; sahiplik devredilmedi'
      WHERE status = 'active' AND expires_at <= ?
    `).run(now);
    return Number(result.changes ?? 0);
  }

  /** Repo için yerinde yazma sahibi (active veya karantinada) — varsa döner. */
  getRepoWriterLease(repoPath: string): RepoLease | null {
    const row = this.ctx.prep(`
      SELECT * FROM repo_leases
      WHERE repo_path = ? AND mode = 'in_place' AND status IN ('active','quarantined')
      ORDER BY acquired_at DESC LIMIT 1
    `).get(canonicalRepoPath(repoPath)) as any;
    return row ? this.rowToRepoLease(row) : null;
  }

  /** Atomik lease edinimi: tek yazma sahibi kuralı SQLite kısmi tekil indeksiyle korunur. */
  acquireRepoLease(input: RepoLeaseAcquireInput): RepoLeaseAcquireResult {
    const now = input.now ?? Date.now();
    const ttlMs = input.ttlMs ?? 60_000;
    const repoPath = canonicalRepoPath(input.repoPath);
    const leaseId = 'lease_' + crypto.randomBytes(8).toString('hex');

    this.ctx.db.exec('BEGIN IMMEDIATE;');
    try {
      this.reapRepoLeases(now);

      if (input.mode === 'in_place') {
        const owner = this.getRepoWriterLease(repoPath);
        if (owner) {
          this.ctx.db.exec('COMMIT;');
          return { granted: false, lease: null, blockedBy: owner };
        }
      }

      // Aynı kopyada iki yazar olmasın
      if (input.mode === 'worktree' && input.worktreePath) {
        const holder = this.ctx.prep("SELECT * FROM repo_leases WHERE status = 'active' AND mode = 'worktree' AND worktree_path = ? COLLATE NOCASE LIMIT 1").get(input.worktreePath) as any;
        if (holder) {
          this.ctx.db.exec('COMMIT;');
          return { granted: false, lease: null, blockedBy: this.rowToRepoLease(holder) };
        }
      }

      const maxRow = this.ctx.prep('SELECT MAX(fencing_token) AS t FROM repo_leases WHERE repo_path = ?').get(repoPath) as any;
      const fencingToken = Number(maxRow?.t ?? 0) + 1;

      this.ctx.prep(`
        INSERT INTO repo_leases (
          lease_id, repo_path, task_id, agent, mode, worktree_path, branch, base_sha,
          fencing_token, status, acquired_at, heartbeat_at, expires_at, released_at, release_reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, NULL, NULL)
      `).run(
        leaseId, repoPath, input.taskId, input.agent, input.mode,
        input.worktreePath ?? null, input.branch ?? null, input.baseSha ?? null,
        fencingToken, now, now, now + ttlMs
      );

      const row = this.ctx.prep('SELECT * FROM repo_leases WHERE lease_id = ?').get(leaseId) as any;
      this.ctx.db.exec('COMMIT;');
      return { granted: true, lease: this.rowToRepoLease(row), blockedBy: null };
    } catch (err: any) {
      this.ctx.db.exec('ROLLBACK;');
      // Kısmi tekil indeks ihlali: başka bir süreç araya girdi.
      if (String(err?.message || '').includes('UNIQUE')) {
        return { granted: false, lease: null, blockedBy: this.getRepoWriterLease(repoPath) };
      }
      throw err;
    }
  }

  /** Heartbeat yalnızca doğru fencing token ile kabul edilir (eski sahip yazmaya devam edemez). */
  heartbeatRepoLease(leaseId: string, fencingToken: number, ttlMs = 60_000, now = Date.now()): boolean {
    const result = this.ctx.prep(`
      UPDATE repo_leases SET heartbeat_at = ?, expires_at = ?
      WHERE lease_id = ? AND fencing_token = ? AND status = 'active'
    `).run(now, now + ttlMs, leaseId, fencingToken);
    return Number(result.changes ?? 0) > 0;
  }

  /** Lease'i kapatır; worktree varsa silmez (kabul kapısı/inceleme için kalır). */
  releaseRepoLease(leaseId: string, reason = 'görev tamamlandı', now = Date.now()): RepoLease | null {
    this.ctx.prep(`
      UPDATE repo_leases SET status = 'released', released_at = ?, release_reason = ?
      WHERE lease_id = ? AND status IN ('active','quarantined')
    `).run(now, reason, leaseId);
    const row = this.ctx.prep('SELECT * FROM repo_leases WHERE lease_id = ?').get(leaseId) as any;
    return row ? this.rowToRepoLease(row) : null;
  }

  getRepoLeaseByTask(taskId: string): RepoLease | null {
    const row = this.ctx.prep(`
      SELECT * FROM repo_leases WHERE task_id = ? AND status = 'active'
      ORDER BY acquired_at DESC LIMIT 1
    `).get(taskId) as any;
    return row ? this.rowToRepoLease(row) : null;
  }

  getRepoLease(leaseId: string): RepoLease | null {
    const row = this.ctx.prep('SELECT * FROM repo_leases WHERE lease_id = ?').get(leaseId) as any;
    return row ? this.rowToRepoLease(row) : null;
  }

  listRepoLeases(options: { repoPath?: string; includeReleased?: boolean; limit?: number } = {}): RepoLease[] {
    const limit = options.limit ?? 50;
    const includeReleased = options.includeReleased === true;
    const statusClause = includeReleased ? '' : " AND status IN ('active','quarantined')";
    let rows: any[];
    if (options.repoPath) {
      // Depo + o deponun worktree'lerindeki lease'ler birlikte listelenir (izole görevler görünür kalsın).
      const root = canonicalRepoPath(options.repoPath);
      const prefix = root.endsWith(path.sep) ? root : root + path.sep;
      rows = this.ctx.prep(`SELECT * FROM repo_leases
        WHERE (repo_path = ? OR substr(repo_path, 1, ?) = ?)${statusClause}
        ORDER BY acquired_at DESC LIMIT ?`).all(root, prefix.length, prefix, limit);
    } else {
      rows = this.ctx.prep(`SELECT * FROM repo_leases WHERE 1=1${statusClause} ORDER BY acquired_at DESC LIMIT ?`).all(limit);
    }
    return (rows as any[]).map((r) => this.rowToRepoLease(r));
  }
}
