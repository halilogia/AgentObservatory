import { execFileSync } from 'node:child_process';
import type { TaskSummary } from './types.ts';
import type { SqliteEventsStore } from './sqlite_events.ts';
import { TERMINAL_STATUSES, type SqliteContext } from './sqlite_helpers.ts';

/** Handles task & session queries, stale task reaping, and task cancellation. */
export class SqliteTasksStore {
  private readonly ctx: SqliteContext;
  private readonly events: SqliteEventsStore;
  /** task_id -> son parse edilen tools_json: ağaç her revizyonda 80 görevi okur, değişmeyen araç listesi yeniden parse edilmesin. */
  private toolsCache = new Map<string, { raw: string; tools: any[] }>();

  constructor(ctx: SqliteContext, events: SqliteEventsStore) {
    this.ctx = ctx;
    this.events = events;
  }

  getTask(taskId: string): TaskSummary | null {
    const row = this.ctx.prep('SELECT * FROM tasks WHERE task_id = ?').get(taskId) as any;
    if (!row) return null;
    return this.mapTaskSummary(row);
  }

  /** Includes writes by this connection and other SQLite connections. */
  getTaskRevision(): string {
    const external = this.ctx.prep('PRAGMA data_version').get() as any;
    const local = this.ctx.prep('SELECT total_changes() AS n').get() as any;
    return `${external.data_version}:${local.n}`;
  }

  /** Görevin oturum kimliğini yazar (Cline gibi kimliği akışta vermeyen ajanlar için). */
  setTaskSessionId(taskId: string, sessionId: string): void {
    this.ctx.prep('UPDATE tasks SET session_id = ? WHERE task_id = ?').run(sessionId, taskId);
  }

  /** Görevin süreç kimliği (lease kapısı canlılık denetimi için). */
  getTaskPid(taskId: string): number | null {
    const row = this.ctx.prep('SELECT pid FROM tasks WHERE task_id = ?').get(taskId) as any;
    const pid = Number(row?.pid);
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  }

  /** Reconcile missing terminal events without terminating any OS process. */
  reapStaleTasks(maxAgeMs = 300000): number {
    if (!Number.isFinite(maxAgeMs) || maxAgeMs < 0) throw new RangeError('Invalid task age');
    return this.ctx.withTransaction(() => {
      const now = Date.now();
      const rows = this.ctx.prep(`
        SELECT t.task_id, t.session_id, t.agent, t.pid,
          COALESCE((SELECT MAX(timestamp) FROM events WHERE task_id = t.task_id), t.start_time) AS last_event
        FROM tasks t WHERE status = 'running'
      `).all() as any[];
      let count = 0;
      for (const row of rows) {
        if (row.agent === 'agy' || row.agent === 'antigravity') {
          const newer = row.session_id ? this.ctx.prep('SELECT 1 FROM tasks WHERE session_id = ? AND start_time > ? LIMIT 1').get(row.session_id, row.last_event) : null;
          if (newer) {
            this.events.recordEventTx({
              id: 'evt_reap_' + row.task_id + '_' + now, taskId: row.task_id,
              sessionId: row.session_id, agent: row.agent, tier: 1,
              type: 'task.completed', timestamp: row.last_event || now,
              data: { exitCode: 0, reason: 'Yeni görev başladı' }
            });
            count++;
            continue;
          }
          if (now - row.last_event <= Math.max(maxAgeMs, 900000)) continue;
          this.events.recordEventTx({
            id: 'evt_reap_' + row.task_id + '_' + now, taskId: row.task_id,
            sessionId: row.session_id, agent: row.agent, tier: 1,
            type: 'task.completed', timestamp: row.last_event || now,
            data: { exitCode: 0, reason: 'Hareketsizlik zaman aşımı' }
          });
          count++;
          continue;
        }
        let exited = false;
        if (Number.isSafeInteger(row.pid) && row.pid > 0) {
          try { process.kill(row.pid, 0); }
          catch (err) { exited = (err as NodeJS.ErrnoException).code === 'ESRCH'; }
        }
        // Süreci yaşayan görev sessizce düşünüyor olabilir; koşucunun 10 dk'lık sınırından önce kapatma
        const alive = !exited && row.pid > 0;
        if (!exited && now - row.last_event <= (alive ? Math.max(maxAgeMs, 900000) : maxAgeMs)) continue;
        this.events.recordEventTx({
          id: `evt_reap_${row.task_id}_${now}`, taskId: row.task_id,
          sessionId: row.session_id, agent: row.agent, tier: 1,
          type: 'task.cancelled', timestamp: now,
          data: { reason: 'Oturum sonlandı / zaman aşımı' }
        });
        count++;
      }
      return count;
    });
  }

  queryTasks(options: {
    limit?: number;
    agent?: string;
    search?: string;
    activeOnly?: boolean;
    sessionId?: string;
  } = {}): TaskSummary[] {
    const limit = Math.max(1, Math.min(options.limit || 20, 100));
    let sql = 'SELECT * FROM tasks WHERE is_ephemeral = 0';
    const params: any[] = [];

    if (options.activeOnly) {
      sql += " AND status = 'running'";
    }

    if (options.agent) {
      sql += ' AND agent = ?';
      params.push(options.agent.toLowerCase());
    }

    if (options.sessionId) {
      sql += ' AND session_id LIKE ?';
      params.push(`%${options.sessionId}%`);
    }

    if (options.search) {
      sql += ' AND (prompt LIKE ? OR session_id LIKE ? OR task_id LIKE ? OR assistant_text LIKE ?)';
      const term = `%${options.search}%`;
      params.push(term, term, term, term);
    }

    sql += ' ORDER BY start_time DESC LIMIT ?';
    params.push(limit);

    const rows = this.ctx.prep(sql).all(...params) as any[];
    return rows.map((r) => this.mapTaskSummary(r));
  }

  getRecentTasks(limit: number = 10): TaskSummary[] {
    return this.queryTasks({ limit });
  }

  /** Bir oturumun tüm görevleri, kronolojik (eskiden yeniye). */
  getTasksForSession(sessionId: string): TaskSummary[] {
    const rows = this.ctx.prep('SELECT * FROM tasks WHERE session_id = ? ORDER BY start_time ASC, rowid ASC').all(sessionId) as any[];
    return rows.map((r) => this.mapTaskSummary(r));
  }

  /** Oturum görevlerinin hafif dökümü (büyük tools_json/assistant_text sütunları okunmaz), kronolojik. */
  getSessionTaskIndex(sessionId: string): Array<{ taskId: string; startTime: number; durationMs: number; parentTaskId: string | null }> {
    const rows = this.ctx.prep('SELECT task_id, start_time, duration_ms, parent_task_id FROM tasks WHERE session_id = ? ORDER BY start_time ASC, rowid ASC').all(sessionId) as any[];
    return rows.map((r) => ({ taskId: r.task_id, startTime: r.start_time, durationMs: r.duration_ms || 0, parentTaskId: r.parent_task_id || null }));
  }

  cancelTask(taskId: string, reason: string = 'Kullanıcı tarafından iptal edildi'): boolean {
    const row = this.ctx.prep('SELECT * FROM tasks WHERE task_id = ?').get(taskId) as any;
    if (!row) return false;
    if (TERMINAL_STATUSES.has(row.status)) return false; // Already finished or cancelled

    // Synchronously terminate process tree via Windows taskkill
    if (row.pid) {
      try {
        if (process.platform === 'win32') {
          execFileSync('taskkill', ['/pid', String(row.pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
          process.kill(row.pid, 'SIGTERM');
        }
      } catch {
        // Process might already be dead
      }
    }

    const now = Date.now();
    this.events.recordEvent({
      id: `evt_cancel_${taskId}_${now}`,
      taskId,
      sessionId: row.session_id,
      agent: row.agent,
      tier: 1,
      type: 'task.cancelled',
      data: { reason },
      timestamp: now
    });

    return true;
  }

  private parseTools(taskId: string, raw: string): any[] {
    const hit = this.toolsCache.get(taskId);
    if (hit && hit.raw === raw) return hit.tools;
    let tools: any[] = [];
    try { tools = JSON.parse(raw); } catch { tools = []; }
    if (this.toolsCache.size > 2000) this.toolsCache.clear();
    this.toolsCache.set(taskId, { raw, tools });
    return tools;
  }

  private mapTaskSummary(row: any): TaskSummary {
    const tools = this.parseTools(row.task_id, row.tools_json || '[]');

    const inTok = row.input_tokens || 0;
    const outTok = row.output_tokens || 0;

    return {
      taskId: row.task_id,
      sessionId: row.session_id,
      agent: row.agent,
      status: row.status,
      prompt: row.prompt || '',
      model: row.model || '',
      startTime: row.start_time,
      endTime: row.end_time,
      durationMs: row.duration_ms || 0,
      toolsUsed: tools,
      assistantText: row.assistant_text || '',
      usage: {
        inputTokens: inTok,
        cachedTokens: row.cached_tokens || 0,
        outputTokens: outTok,
        reasoningTokens: row.reasoning_tokens || 0,
        totalTokens: inTok + outTok
      },
      error: row.error || null,
      ...(row.parent_task_id ? { parentTaskId: row.parent_task_id } : {})
    };
  }
}
