import { DatabaseSync } from 'node:sqlite';
import type { StatementSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import type { TaskEvent, TaskSummary } from './types.ts';
import { detectSpawn, promptKey, promptsMatch, SPAWN_WINDOW_AFTER_MS, SPAWN_WINDOW_BEFORE_MS } from './spawn_link.ts';
import type { Mission, MissionContract, TaskNode, AgentRun, TaskStatus } from './mission_types.ts';

const TERMINAL_STATUSES = new Set(['completed', 'failed', 'cancelled']);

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
  } catch (err: any) {
    // Yol henüz yoksa (veya izin yoksa) çözümlenmiş hâliyle devam et.
    return resolved;
  }
}


/** Max bytes kept per string field (tool input/output values, etc.) to prevent WAL bloat. */
export const MAX_FIELD_BYTES = 50 * 1024;
/** Max bytes kept for a whole serialized event payload. */
export const MAX_EVENT_PAYLOAD_BYTES = 64 * 1024;
/** Max bytes accumulated in a task's assistant_text. */
export const MAX_ASSISTANT_TEXT_BYTES = 50 * 1024;

const TRUNC_MARKER_RE = /\.\.\.\[truncated \d+ bytes\]$/;

export function truncateText(text: string, maxBytes: number = MAX_FIELD_BYTES): string {
  const total = Buffer.byteLength(text, 'utf8');
  if (total <= maxBytes) return text;
  const kept = Buffer.from(text, 'utf8').subarray(0, maxBytes).toString('utf8');
  const keptBytes = Buffer.byteLength(kept, 'utf8');
  return `${kept}...[truncated ${total - keptBytes} bytes]`;
}

/** Recursively truncates oversized string values inside arbitrary JSON-like data. */
function boundValue(value: any, maxBytes: number = MAX_FIELD_BYTES, depth: number = 0): any {
  if (typeof value === 'string') return truncateText(value, maxBytes);
  if (value === null || typeof value !== 'object' || depth > 20) return value;
  if (Array.isArray(value)) return value.map((v) => boundValue(v, maxBytes, depth + 1));
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(value)) out[k] = boundValue(v, maxBytes, depth + 1);
  return out;
}

function boundPayload(data: any): string {
  const json = JSON.stringify(boundValue(data || {}));
  if (Buffer.byteLength(json, 'utf8') <= MAX_EVENT_PAYLOAD_BYTES) return json;
  return JSON.stringify({ _truncated: truncateText(json, MAX_EVENT_PAYLOAD_BYTES) });
}

/** JSON dizisi metninin sonuna öğe ekler; geçerli dizi değilse bozuk kaydı atıp yeni diziyle başlar (eski davranışla aynı). */
function appendJsonArray(json: string, item: unknown): string {
  const s = json.trim();
  const itemJson = JSON.stringify(item);
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    return inner ? `[${inner},${itemJson}]` : `[${itemJson}]`;
  }
  return `[${itemJson}]`;
}

export class SqliteStore {
  private db: DatabaseSync;
  private stmtInsertEvt: any = null;
  private stmtGetParent: any = null;
  private stmtGetTask: any = null;
  private stmtInsertTask: any = null;
  private stmtUpdateTask: any = null;
  private stmtUpdateModel: any = null;
  /** SQL metni -> hazır ifade: TUI/ingest her tick'te aynı sorguları çalıştırır, her seferinde yeniden derlenmesin. */
  private stmts = new Map<string, StatementSync>();

  private prep(sql: string): StatementSync {
    let s = this.stmts.get(sql);
    if (!s) { s = this.db.prepare(sql); this.stmts.set(sql, s); }
    return s;
  }

  private getStmtInsertEvt() {
    return (this.stmtInsertEvt ??= this.prep(`
      INSERT OR IGNORE INTO events (id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `));
  }
  private getStmtGetParent() {
    return (this.stmtGetParent ??= this.prep('SELECT parent_task_id FROM tasks WHERE task_id = ?'));
  }
  private getStmtGetTask() {
    return (this.stmtGetTask ??= this.prep('SELECT * FROM tasks WHERE task_id = ?'));
  }
  private getStmtInsertTask() {
    return (this.stmtInsertTask ??= this.prep(`
      INSERT INTO tasks (
        task_id, session_id, agent, status, prompt, model, pid,
        start_time, end_time, duration_ms, assistant_text,
        input_tokens, cached_tokens, output_tokens, reasoning_tokens,
        tools_json, error, parent_task_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `));
  }
  private getStmtUpdateTask() {
    return (this.stmtUpdateTask ??= this.prep(`
      UPDATE tasks SET
        session_id = ?, status = ?, prompt = ?, model = ?, pid = ?,
        end_time = ?, duration_ms = ?, assistant_text = ?,
        input_tokens = ?, cached_tokens = ?, output_tokens = ?, reasoning_tokens = ?,
        tools_json = ?, error = ?, parent_task_id = ?
      WHERE task_id = ?
    `));
  }
  private getStmtUpdateModel() {
    return (this.stmtUpdateModel ??= this.prep('UPDATE tasks SET model = ? WHERE task_id = ?'));
  }

  constructor(dbPath?: string) {
    if (dbPath === ':memory:') {
      this.db = new DatabaseSync(':memory:');
    } else {
      const targetPath = dbPath || path.join(os.homedir(), '.observatory', 'observatory.sqlite');
      const dir = path.dirname(targetPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      this.db = new DatabaseSync(targetPath);
    }
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        session_id TEXT,
        agent TEXT NOT NULL,
        tier INTEGER NOT NULL,
        type TEXT NOT NULL,
        data TEXT NOT NULL,
        timestamp INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_events_task ON events(task_id);
      CREATE INDEX IF NOT EXISTS idx_events_ts ON events(timestamp);
      -- oturum sohbeti (ağaç ayrıntısı) ve reapStaleTasks'taki MAX(timestamp) tam tablo taraması yapmasın
      CREATE INDEX IF NOT EXISTS idx_events_session ON events(session_id);
      CREATE INDEX IF NOT EXISTS idx_events_task_ts ON events(task_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_events_ui_document ON events(json_extract(data,'$.id'))
        WHERE type IN ('ui.published','ui.updated');
      CREATE INDEX IF NOT EXISTS idx_events_ui_document_v2 ON events(json_extract(data,'$.id'))
        WHERE type IN ('ui.published','ui.updated','ui.deleted');
      CREATE INDEX IF NOT EXISTS idx_events_ui_action ON events(json_extract(data,'$.id'), json_extract(data,'$.requestId'))
        WHERE type = 'ui.action';
      CREATE INDEX IF NOT EXISTS idx_events_ui_continuation ON events(json_extract(data,'$.id'), json_extract(data,'$.requestId'))
        WHERE type = 'ui.continuation';

      CREATE TABLE IF NOT EXISTS tasks (
        task_id TEXT PRIMARY KEY,
        session_id TEXT,
        agent TEXT NOT NULL,
        status TEXT NOT NULL,
        prompt TEXT,
        model TEXT,
        pid INTEGER,
        start_time INTEGER NOT NULL,
        end_time INTEGER,
        duration_ms INTEGER DEFAULT 0,
        assistant_text TEXT DEFAULT '',
        input_tokens INTEGER DEFAULT 0,
        cached_tokens INTEGER DEFAULT 0,
        output_tokens INTEGER DEFAULT 0,
        reasoning_tokens INTEGER DEFAULT 0,
        tools_json TEXT DEFAULT '[]',
        error TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_tasks_start_time ON tasks(start_time DESC);
      CREATE INDEX IF NOT EXISTS idx_tasks_session ON tasks(session_id);

      -- ajan başka bir ajanı başlattı ama alt görev henüz kaydedilmedi: alt görev gelince parent_task_id buradan bağlanır
      CREATE TABLE IF NOT EXISTS spawn_intents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        parent_task_id TEXT NOT NULL,
        agent TEXT,
        prompt_key TEXT NOT NULL,
        ts INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_spawn_intents_ts ON spawn_intents(ts);

      CREATE TABLE IF NOT EXISTS missions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        status TEXT NOT NULL,
        mode TEXT NOT NULL,
        repo_path TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        completed_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_missions_status ON missions(status);

      CREATE TABLE IF NOT EXISTS mission_contracts (
        id TEXT PRIMARY KEY,
        mission_id TEXT NOT NULL,
        contract_json TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_contracts_mission ON mission_contracts(mission_id);

      CREATE TABLE IF NOT EXISTS mission_tasks (
        id TEXT PRIMARY KEY,
        mission_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL,
        dependencies_json TEXT DEFAULT '[]',
        required_capabilities_json TEXT DEFAULT '[]',
        assigned_agent TEXT,
        assigned_model TEXT,
        workspace_path TEXT,
        output_artifacts_json TEXT DEFAULT '[]',
        retry_count INTEGER DEFAULT 0,
        max_retries INTEGER DEFAULT 3,
        created_at INTEGER NOT NULL,
        started_at INTEGER,
        completed_at INTEGER,
        error TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_mtasks_mission ON mission_tasks(mission_id);
      CREATE INDEX IF NOT EXISTS idx_mtasks_status ON mission_tasks(status);

      CREATE TABLE IF NOT EXISTS agent_runs (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        mission_id TEXT NOT NULL,
        agent TEXT NOT NULL,
        model TEXT NOT NULL,
        pid INTEGER,
        lease_token TEXT NOT NULL,
        lease_expires_at INTEGER NOT NULL,
        status TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        heartbeat_at INTEGER NOT NULL,
        completed_at INTEGER,
        exit_code INTEGER,
        error TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_agent_runs_task ON agent_runs(task_id);
      CREATE INDEX IF NOT EXISTS idx_agent_runs_status ON agent_runs(status);

      -- repo lease: aynı repoda tek "yerinde yazan" ajan; diğerleri worktree'ye izole edilir.
      -- Kısmi tekil indeks, yarış koşulunda ikinci yerinde yazıcıyı SQLite seviyesinde reddeder.
      CREATE TABLE IF NOT EXISTS repo_leases (
        lease_id TEXT PRIMARY KEY,
        repo_path TEXT NOT NULL,
        task_id TEXT NOT NULL,
        agent TEXT NOT NULL,
        mode TEXT NOT NULL,
        worktree_path TEXT,
        branch TEXT,
        base_sha TEXT,
        fencing_token INTEGER NOT NULL,
        status TEXT NOT NULL,
        acquired_at INTEGER NOT NULL,
        heartbeat_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        released_at INTEGER,
        release_reason TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_repo_leases_repo ON repo_leases(repo_path, status);
      CREATE INDEX IF NOT EXISTS idx_repo_leases_task ON repo_leases(task_id, status);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_repo_leases_single_writer ON repo_leases(repo_path)
        WHERE status = 'active' AND mode = 'in_place';
    `);

    // Safe migrations: parent_task_id on tasks and events
    for (const table of ['tasks', 'events']) {
      const cols = this.prep(`PRAGMA table_info(${table})`).all() as any[];
      if (!cols.some((c) => c.name === 'parent_task_id')) {
        try {
          this.db.exec(`ALTER TABLE ${table} ADD COLUMN parent_task_id TEXT`);
        } catch {
          // Column may have been added concurrently by another process
        }
      }
    }
  }

  recordEvent(event: TaskEvent, pid?: number): void {
    if (!event || !event.taskId) return;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.recordEventTx(event, pid);
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  /** Toplu kayıt: tüm olaylar tek bir BEGIN IMMEDIATE ... COMMIT işlemi altında yazılır (kilitlenme ve fsync fırtınası önlenir). */
  recordEvents(events: TaskEvent[], pid?: number): void {
    const valid = (events || []).filter((e) => e && e.taskId);
    if (valid.length === 0) return;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      for (const event of valid) this.recordEventTx(event, pid);
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  /** Tek olayın yazımı; çağıran tarafın açtığı işlem içinde çalışır. */
  private recordEventTx(event: TaskEvent, pid?: number): void {
    let parentTaskId: string | null = event.parentTaskId || event.data?.parentTaskId || null;
    if (!parentTaskId) {
      const parentRow = this.getStmtGetParent().get(event.taskId) as any;
      parentTaskId = parentRow?.parent_task_id || null;
    }
    const insertResult = this.getStmtInsertEvt().run(
      event.id,
      event.taskId,
      event.sessionId,
      event.agent,
      event.tier,
      event.type,
      boundPayload(event.data),
      event.timestamp,
      parentTaskId
    );
    const wasInserted = Number(insertResult.changes) > 0;

    // Tekrarlanan olay ve model güncellemesi yoksa doğrudan dön (SELECT * yapma)
    if (!wasInserted && !event.data?.model) return;

    // 2. Task Summary Upsert
    const existing = this.getStmtGetTask().get(event.taskId) as any;

    if (existing && !wasInserted) {
      if (!existing.model && event.data?.model) this.getStmtUpdateModel().run(String(event.data.model), event.taskId);
      return;
    }

    if (!existing) {
      if (!parentTaskId && event.data?.prompt) {
        parentTaskId = this.claimSpawnIntent(event);
        if (parentTaskId) this.prep('UPDATE events SET parent_task_id = ? WHERE id = ?').run(parentTaskId, event.id);
      }
      this.getStmtInsertTask().run(
        event.taskId,
        event.sessionId || null,
        event.agent,
        'running',
        event.data.prompt || '',
        event.data.model || '',
        pid || null,
        event.timestamp,
        null,
        0,
        '',
        0, 0, 0, 0,
        '[]',
        null,
        parentTaskId
      );
    } else {
      const isAlreadyTerminal = TERMINAL_STATUSES.has(existing.status);
      let status = existing.status;
      let prompt = existing.prompt || event.data.prompt || '';
      let model = existing.model || event.data.model || '';
      let sessionId = existing.session_id || event.sessionId || null;
      let taskPid = existing.pid || pid || null;
      let endTime = existing.end_time;
      let durationMs = existing.duration_ms;
      let assistantText = existing.assistant_text || '';
      let inputTokens = existing.input_tokens || 0;
      let cachedTokens = existing.cached_tokens || 0;
      let outputTokens = existing.output_tokens || 0;
      let reasoningTokens = existing.reasoning_tokens || 0;
      // tools_json yüzlerce KB olabilir: yalnızca tool.invoked'da dokunulur, o da parse etmeden sona eklenerek
      let toolsJson: string = existing.tools_json || '[]';
      let error = existing.error;
      let taskParentId = existing.parent_task_id || parentTaskId || null;
      // istemi sonradan gelen görev (ilk olayı istemsizdi): bekleyen başlatma niyetine şimdi bağlanır
      if (!taskParentId && event.type === 'task.started' && event.data?.prompt && !existing.prompt) {
        taskParentId = this.claimSpawnIntent(event);
        if (taskParentId) this.prep('UPDATE events SET parent_task_id = ? WHERE task_id = ?').run(taskParentId, event.taskId);
      }

      switch (event.type) {
        case 'task.started':
          if (!isAlreadyTerminal) status = 'running';
          if (event.data.prompt) prompt = event.data.prompt;
          if (event.data.model) model = event.data.model;
          break;

        case 'tool.invoked':
          toolsJson = appendJsonArray(toolsJson, {
            name: event.data.name || 'tool',
            input: boundValue(event.data.input || {}),
            timestamp: event.timestamp
          });
          break;

        case 'message.delta':
          if (!TRUNC_MARKER_RE.test(assistantText)) {
            assistantText = truncateText(assistantText + (event.data.text || ''), MAX_ASSISTANT_TEXT_BYTES);
          }
          break;

        case 'usage.updated':
          if (event.data.usage) {
            const u = event.data.usage;
            inputTokens = u.inputTokens || inputTokens;
            cachedTokens = u.cachedTokens || cachedTokens;
            outputTokens = u.outputTokens || outputTokens;
            reasoningTokens = u.reasoningTokens || reasoningTokens;
          }
          break;

        case 'task.completed':
          if (!isAlreadyTerminal) {
            status = 'completed';
            endTime = event.timestamp;
            durationMs = endTime - existing.start_time;
            if (event.data.result && !assistantText) assistantText = truncateText(String(event.data.result), MAX_ASSISTANT_TEXT_BYTES);
          }
          break;

        case 'task.failed':
          if (!isAlreadyTerminal) {
            status = 'failed';
            endTime = event.timestamp;
            durationMs = endTime - existing.start_time;
            error = event.data.error || 'Bilinmeyen hata';
          }
          break;

        case 'task.cancelled':
          if (!isAlreadyTerminal) {
            status = 'cancelled';
            endTime = event.timestamp;
            durationMs = endTime - existing.start_time;
            error = event.data.reason || 'İptal edildi';
          }
          break;
      }

      this.getStmtUpdateTask().run(
        sessionId, status, prompt, model, taskPid,
        endTime, durationMs, assistantText,
        inputTokens, cachedTokens, outputTokens, reasoningTokens,
        toolsJson, error, taskParentId,
        event.taskId
      );
    }
    if (event.type === 'tool.invoked') this.linkSpawn(event);
  }

  /** Araç çağrısı başka bir ajanı başlattıysa: kayıtlı sahipsiz alt görevi bağla, yoksa niyeti alt görev gelene kadar sakla. */
  private linkSpawn(event: TaskEvent): void {
    const intent = detectSpawn(event.data?.name, event.data?.input);
    if (!intent) return;
    const key = promptKey(intent.prompt);
    if (!key) return;
    const parent = this.getStmtGetTask().get(event.taskId) as any;
    const rows = this.prep(`SELECT task_id, agent, prompt, session_id FROM tasks
      WHERE parent_task_id IS NULL AND task_id != ? AND start_time BETWEEN ? AND ?
      ORDER BY start_time ASC LIMIT 50`).all(event.taskId, event.timestamp - SPAWN_WINDOW_BEFORE_MS, event.timestamp + SPAWN_WINDOW_AFTER_MS) as any[];
    const child = rows.find((r) =>
      (!intent.agent || r.agent === intent.agent) &&
      !(parent?.session_id && r.session_id === parent.session_id) &&
      promptsMatch(promptKey(r.prompt), key) &&
      !this.isAncestor(r.task_id, event.taskId));
    if (child) {
      this.prep('UPDATE tasks SET parent_task_id = ? WHERE task_id = ? AND parent_task_id IS NULL').run(event.taskId, child.task_id);
      this.prep('UPDATE events SET parent_task_id = ? WHERE task_id = ? AND parent_task_id IS NULL').run(event.taskId, child.task_id);
      return;
    }
    this.prep('DELETE FROM spawn_intents WHERE ts < ?').run(event.timestamp - 3600_000);
    this.prep('INSERT INTO spawn_intents (parent_task_id, agent, prompt_key, ts) VALUES (?, ?, ?, ?)').run(event.taskId, intent.agent, key, event.timestamp);
  }

  /** Yeni görev, bekleyen bir başlatma niyetine uyuyorsa o niyetin sahibini ebeveyn olarak döndürür (niyet tüketilir). */
  private claimSpawnIntent(event: TaskEvent): string | null {
    const key = promptKey(event.data.prompt);
    if (!key) return null;
    const rows = this.prep(`SELECT i.id, i.parent_task_id, i.agent, i.prompt_key, p.session_id FROM spawn_intents i
      LEFT JOIN tasks p ON p.task_id = i.parent_task_id
      WHERE i.ts BETWEEN ? AND ? ORDER BY i.ts ASC LIMIT 50`).all(event.timestamp - SPAWN_WINDOW_AFTER_MS, event.timestamp + SPAWN_WINDOW_BEFORE_MS) as any[];
    const hit = rows.find((r) =>
      r.parent_task_id !== event.taskId &&
      (!r.agent || r.agent === event.agent) &&
      !(event.sessionId && r.session_id === event.sessionId) &&
      promptsMatch(r.prompt_key, key));
    if (!hit) return null;
    this.prep('DELETE FROM spawn_intents WHERE id = ?').run(hit.id);
    return String(hit.parent_task_id);
  }

  /** `candidate`, `taskId`'nin ebeveyn zincirinde mi? (döngüsel bağ kurulmasın) */
  private isAncestor(candidate: string, taskId: string): boolean {
    let cur: string | null = taskId;
    for (let i = 0; cur && i < 16; i++) {
      if (cur === candidate) return true;
      cur = ((this.getStmtGetParent().get(cur) as any)?.parent_task_id as string) || null;
    }
    return false;
  }

  getTask(taskId: string): TaskSummary | null {
    const row = this.prep('SELECT * FROM tasks WHERE task_id = ?').get(taskId) as any;
    if (!row) return null;
    return this.mapTaskSummary(row);
  }

  /** Includes writes by this connection and other SQLite connections. */
  getTaskRevision(): string {
    const external = this.prep('PRAGMA data_version').get() as any;
    const local = this.prep('SELECT total_changes() AS n').get() as any;
    return `${external.data_version}:${local.n}`;
  }

  /** Görevin oturum kimliğini yazar (Cline gibi kimliği akışta vermeyen ajanlar için). */
  setTaskSessionId(taskId: string, sessionId: string): void {
    this.prep('UPDATE tasks SET session_id = ? WHERE task_id = ?').run(sessionId, taskId);
  }

  /** Görevin süreç kimliği (lease kapısı canlılık denetimi için). */
  getTaskPid(taskId: string): number | null {
    const row = this.prep('SELECT pid FROM tasks WHERE task_id = ?').get(taskId) as any;
    const pid = Number(row?.pid);
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  }

  /** Reconcile missing terminal events without terminating any OS process. */
  reapStaleTasks(maxAgeMs = 300000): number {
    if (!Number.isFinite(maxAgeMs) || maxAgeMs < 0) throw new RangeError('Invalid task age');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const now = Date.now();
      const rows = this.prep(`
        SELECT t.task_id, t.session_id, t.agent, t.pid,
          COALESCE((SELECT MAX(timestamp) FROM events WHERE task_id = t.task_id), t.start_time) AS last_event
        FROM tasks t WHERE status = 'running'
      `).all() as any[];
      let count = 0;
      for (const row of rows) {
        if (row.agent === 'agy' || row.agent === 'antigravity') {
          const newer = row.session_id ? this.prep('SELECT 1 FROM tasks WHERE session_id = ? AND start_time > ? LIMIT 1').get(row.session_id, row.last_event) : null;
          if (newer) {
            this.recordEventTx({
              id: 'evt_reap_' + row.task_id + '_' + now, taskId: row.task_id,
              sessionId: row.session_id, agent: row.agent, tier: 1,
              type: 'task.completed', timestamp: row.last_event || now,
              data: { exitCode: 0, reason: 'Yeni görev başladı' }
            });
            count++;
            continue;
          }
          if (now - row.last_event <= Math.max(maxAgeMs, 900000)) continue;
          this.recordEventTx({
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
        if (!exited && now - row.last_event <= maxAgeMs) continue;
        this.recordEventTx({
          id: `evt_reap_${row.task_id}_${now}`, taskId: row.task_id,
          sessionId: row.session_id, agent: row.agent, tier: 1,
          type: 'task.cancelled', timestamp: now,
          data: { reason: 'Oturum sonlandı / zaman aşımı' }
        });
        count++;
      }
      this.db.exec('COMMIT');
      return count;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  getRecentTasks(limit: number = 10): TaskSummary[] {
    const rows = this.prep('SELECT * FROM tasks ORDER BY start_time DESC LIMIT ?').all(limit) as any[];
    return rows.map((r) => this.mapTaskSummary(r));
  }

  getEvents(taskId: string): TaskEvent[] {
    const rows = this.prep('SELECT rowid AS seq, id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id FROM events WHERE task_id = ? ORDER BY rowid ASC').all(taskId) as any[];
    return rows.map((r) => ({
      id: r.id,
      taskId: r.task_id,
      sessionId: r.session_id,
      agent: r.agent,
      tier: r.tier,
      type: r.type,
      data: JSON.parse(r.data || '{}'),
      timestamp: r.timestamp,
      ...(r.parent_task_id ? { parentTaskId: r.parent_task_id } : {})
    }));
  }

  /** Bir oturumun tüm görevleri, kronolojik (eskiden yeniye). */
  getTasksForSession(sessionId: string): TaskSummary[] {
    const rows = this.prep('SELECT * FROM tasks WHERE session_id = ? ORDER BY start_time ASC, rowid ASC').all(sessionId) as any[];
    return rows.map((r) => this.mapTaskSummary(r));
  }

  /** Oturum görevlerinin hafif dökümü (büyük tools_json/assistant_text sütunları okunmaz), kronolojik. */
  getSessionTaskIndex(sessionId: string): Array<{ taskId: string; startTime: number; durationMs: number; parentTaskId: string | null }> {
    const rows = this.prep('SELECT task_id, start_time, duration_ms, parent_task_id FROM tasks WHERE session_id = ? ORDER BY start_time ASC, rowid ASC').all(sessionId) as any[];
    return rows.map((r) => ({ taskId: r.task_id, startTime: r.start_time, durationMs: r.duration_ms || 0, parentTaskId: r.parent_task_id || null }));
  }

  /** Bir oturumun tüm görevlerinin olayları tek kronolojik akışta (rowid sırası). */
  getEventsForSession(sessionId: string): TaskEvent[] {
    const rows = this.prep('SELECT rowid AS seq, id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id FROM events WHERE session_id = ? ORDER BY rowid ASC').all(sessionId) as any[];
    return rows.map((r) => ({
      id: r.id,
      taskId: r.task_id,
      sessionId: r.session_id,
      agent: r.agent,
      tier: r.tier,
      type: r.type,
      data: JSON.parse(r.data || '{}'),
      timestamp: r.timestamp,
      ...(r.parent_task_id ? { parentTaskId: r.parent_task_id } : {})
    }));
  }

  /**
   * Görev/oturum olaylarının en yeni `limit` tanesi (kronolojik, seq'li); afterSeq verilirse yalnızca ondan sonrakiler.
   * Ayrıntı ekranı yüz binlerce olaylı oturumda tüm geçmişi parse etmesin, canlı güncellemede yalnızca yenileri okusun diye.
   */
  getEventsTail(by: 'task' | 'session', id: string, limit: number, afterSeq = 0): Array<TaskEvent & { seq: number }> {
    const col = by === 'task' ? 'task_id' : 'session_id';
    const rows = this.prep(`SELECT rowid AS seq, id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id FROM events WHERE ${col} = ? AND rowid > ? ORDER BY rowid DESC LIMIT ?`).all(id, afterSeq, limit) as any[];
    return rows.reverse().map((r) => ({
      seq: r.seq,
      id: r.id,
      taskId: r.task_id,
      sessionId: r.session_id,
      agent: r.agent,
      tier: r.tier,
      type: r.type,
      data: JSON.parse(r.data || '{}'),
      timestamp: r.timestamp,
      ...(r.parent_task_id ? { parentTaskId: r.parent_task_id } : {})
    }));
  }

  countEvents(by: 'task' | 'session', id: string): number {
    const col = by === 'task' ? 'task_id' : 'session_id';
    return Number((this.prep(`SELECT COUNT(*) AS n FROM events WHERE ${col} = ?`).get(id) as any).n);
  }

  getMaxSeq(): number {
    try {
      const row = this.prep('SELECT COALESCE(MAX(rowid), 0) AS maxSeq FROM events').get() as any;
      return row ? Number(row.maxSeq) : 0;
    } catch {
      return 0;
    }
  }

  getEventsSinceSeq(lastSeq: number): Array<TaskEvent & { seq: number }> {
    const rows = this.prep('SELECT rowid AS seq, id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id FROM events WHERE rowid > ? ORDER BY rowid ASC').all(lastSeq) as any[];
    return rows.map((r) => ({
      seq: r.seq,
      id: r.id,
      taskId: r.task_id,
      sessionId: r.session_id,
      agent: r.agent,
      tier: r.tier,
      type: r.type,
      data: JSON.parse(r.data || '{}'),
      timestamp: r.timestamp,
      ...(r.parent_task_id ? { parentTaskId: r.parent_task_id } : {})
    }));
  }

  getEventsSince(lastTimestamp: number): TaskEvent[] {
    const rows = this.prep('SELECT rowid AS seq, id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id FROM events WHERE timestamp > ? ORDER BY rowid ASC').all(lastTimestamp) as any[];
    return rows.map((r) => ({
      id: r.id,
      taskId: r.task_id,
      sessionId: r.session_id,
      agent: r.agent,
      tier: r.tier,
      type: r.type,
      data: JSON.parse(r.data || '{}'),
      timestamp: r.timestamp,
      ...(r.parent_task_id ? { parentTaskId: r.parent_task_id } : {})
    }));
  }

  cancelTask(taskId: string, reason: string = 'Kullanıcı tarafından iptal edildi'): boolean {
    const row = this.prep('SELECT * FROM tasks WHERE task_id = ?').get(taskId) as any;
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
    this.recordEvent({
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

  /** task_id -> son parse edilen tools_json: ağaç her revizyonda 80 görevi okur, değişmeyen araç listesi yeniden parse edilmesin. */
  private toolsCache = new Map<string, { raw: string; tools: any[] }>();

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

  close(): void {
    this.db.close();
  }

  /** Runs a callback inside an immediate SQLite transaction. */
  withTransaction<T>(operation: (db: DatabaseSync) => T): T {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = operation(this.db);
      this.db.exec('COMMIT;');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK;');
      throw error;
    }
  }

  /** Read-only transaction: does not take the write lock that BEGIN IMMEDIATE would hold. */
  withReadTransaction<T>(operation: (db: DatabaseSync) => T): T {
    this.db.exec('BEGIN DEFERRED;');
    try {
      const result = operation(this.db);
      this.db.exec('COMMIT;');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK;');
      throw error;
    }
  }

  // --- Mission Control & Adaptive Orchestrator Domain Methods ---

  createMission(m: { id: string; title: string; status?: Mission['status']; mode: Mission['mode']; repoPath: string; createdAt?: number }): void {
    const stmt = this.prep(`
      INSERT INTO missions (id, title, status, mode, repo_path, created_at, completed_at)
      VALUES (?, ?, ?, ?, ?, ?, NULL)
    `);
    stmt.run(m.id, m.title, m.status || 'draft', m.mode, m.repoPath, m.createdAt || Date.now());
  }

  getMission(id: string): Mission | null {
    const row = this.prep('SELECT * FROM missions WHERE id = ?').get(id) as any;
    if (!row) return null;
    const contract = this.getMissionContract(id);
    const tasks = this.listMissionTasks(id);
    return {
      id: row.id,
      title: row.title,
      status: row.status,
      mode: row.mode,
      repoPath: row.repo_path,
      contract: contract || undefined,
      tasks,
      createdAt: row.created_at,
      completedAt: row.completed_at || undefined
    };
  }

  updateMissionStatus(id: string, status: Mission['status'], completedAt?: number): void {
    this.prep('UPDATE missions SET status = ?, completed_at = COALESCE(?, completed_at) WHERE id = ?').run(status, completedAt || null, id);
  }

  listMissions(limit = 50): Mission[] {
    const rows = this.prep('SELECT * FROM missions ORDER BY created_at DESC LIMIT ?').all(limit) as any[];
    return rows.map((r) => this.getMission(r.id)!).filter(Boolean);
  }

  createMissionContract(c: MissionContract): void {
    const stmt = this.prep(`
      INSERT OR REPLACE INTO mission_contracts (id, mission_id, contract_json, version, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run(c.id, c.missionId, JSON.stringify(c), 1, c.createdAt || Date.now());
  }

  getMissionContract(missionId: string): MissionContract | null {
    const row = this.prep('SELECT contract_json FROM mission_contracts WHERE mission_id = ? ORDER BY version DESC LIMIT 1').get(missionId) as any;
    if (!row) return null;
    try { return JSON.parse(row.contract_json); } catch { return null; }
  }

  createMissionTask(t: TaskNode): void {
    const stmt = this.prep(`
      INSERT INTO mission_tasks (
        id, mission_id, title, description, status,
        dependencies_json, required_capabilities_json,
        assigned_agent, assigned_model, workspace_path,
        output_artifacts_json, retry_count, max_retries,
        created_at, started_at, completed_at, error
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      t.id, t.missionId, t.title, t.description, t.status,
      JSON.stringify(t.dependencies || []), JSON.stringify(t.requiredCapabilities || []),
      t.assignedAgent || null, t.assignedModel || null, t.workspacePath || null,
      JSON.stringify(t.outputArtifacts || []), t.retryCount || 0, t.maxRetries ?? 3,
      t.createdAt || Date.now(), t.startedAt || null, t.completedAt || null, t.error || null
    );
  }

  getMissionTask(id: string): TaskNode | null {
    const row = this.prep('SELECT * FROM mission_tasks WHERE id = ?').get(id) as any;
    if (!row) return null;
    return {
      id: row.id,
      missionId: row.mission_id,
      title: row.title,
      description: row.description,
      status: row.status,
      dependencies: JSON.parse(row.dependencies_json || '[]'),
      requiredCapabilities: JSON.parse(row.required_capabilities_json || '[]'),
      assignedAgent: row.assigned_agent || undefined,
      assignedModel: row.assigned_model || undefined,
      workspacePath: row.workspace_path || undefined,
      outputArtifacts: JSON.parse(row.output_artifacts_json || '[]'),
      retryCount: row.retry_count || 0,
      maxRetries: row.max_retries || 3,
      createdAt: row.created_at,
      startedAt: row.started_at || undefined,
      completedAt: row.completed_at || undefined,
      error: row.error || undefined
    };
  }

  updateMissionTaskStatus(id: string, status: TaskStatus, updates: Partial<TaskNode> = {}): void {
    const existing = this.getMissionTask(id);
    if (!existing) return;
    const stmt = this.prep(`
      UPDATE mission_tasks SET
        status = ?,
        assigned_agent = COALESCE(?, assigned_agent),
        assigned_model = COALESCE(?, assigned_model),
        workspace_path = COALESCE(?, workspace_path),
        started_at = COALESCE(?, started_at),
        completed_at = COALESCE(?, completed_at),
        error = COALESCE(?, error),
        retry_count = COALESCE(?, retry_count)
      WHERE id = ?
    `);
    stmt.run(
      status,
      updates.assignedAgent || null,
      updates.assignedModel || null,
      updates.workspacePath || null,
      updates.startedAt || (status === 'running' ? Date.now() : null),
      updates.completedAt || (['completed', 'failed'].includes(status) ? Date.now() : null),
      updates.error || null,
      updates.retryCount !== undefined ? updates.retryCount : null,
      id
    );
  }

  listMissionTasks(missionId: string): TaskNode[] {
    const rows = this.prep('SELECT id FROM mission_tasks WHERE mission_id = ? ORDER BY created_at ASC').all(missionId) as any[];
    return rows.map((r) => this.getMissionTask(r.id)!).filter(Boolean);
  }

  createAgentRun(r: AgentRun): void {
    const stmt = this.prep(`
      INSERT INTO agent_runs (
        id, task_id, mission_id, agent, model, pid,
        lease_token, lease_expires_at, status,
        started_at, heartbeat_at, completed_at, exit_code, error
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      r.id, r.taskId, r.missionId, r.agent, r.model, r.pid || null,
      r.leaseToken, r.leaseExpiresAt, r.status,
      r.startedAt || Date.now(), r.heartbeatAt || Date.now(),
      r.completedAt || null, r.exitCode ?? null, r.error || null
    );
  }

  heartbeatAgentRun(id: string, now = Date.now()): void {
    this.prep('UPDATE agent_runs SET heartbeat_at = ? WHERE id = ?').run(now, id);
  }

  completeAgentRun(id: string, status: AgentRun['status'], exitCode?: number, error?: string): void {
    this.prep(`
      UPDATE agent_runs SET status = ?, completed_at = ?, exit_code = ?, error = ?
      WHERE id = ?
    `).run(status, Date.now(), exitCode ?? null, error || null, id);
  }

  // ---------------------------------------------------------------- repo leases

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
    const result = this.prep(`
      UPDATE repo_leases SET status = 'quarantined', release_reason = 'lease TTL doldu; sahiplik devredilmedi'
      WHERE status = 'active' AND expires_at <= ?
    `).run(now);
    return Number(result.changes ?? 0);
  }

  /** Repo için yerinde yazma sahibi (active veya karantinada) — varsa döner. */
  getRepoWriterLease(repoPath: string): RepoLease | null {
    const row = this.prep(`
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

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.reapRepoLeases(now);

      if (input.mode === 'in_place') {
        const owner = this.getRepoWriterLease(repoPath);
        if (owner) {
          this.db.exec('COMMIT;');
          return { granted: false, lease: null, blockedBy: owner };
        }
      }

      const maxRow = this.prep('SELECT MAX(fencing_token) AS t FROM repo_leases WHERE repo_path = ?').get(repoPath) as any;
      const fencingToken = Number(maxRow?.t ?? 0) + 1;

      this.prep(`
        INSERT INTO repo_leases (
          lease_id, repo_path, task_id, agent, mode, worktree_path, branch, base_sha,
          fencing_token, status, acquired_at, heartbeat_at, expires_at, released_at, release_reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, NULL, NULL)
      `).run(
        leaseId, repoPath, input.taskId, input.agent, input.mode,
        input.worktreePath ?? null, input.branch ?? null, input.baseSha ?? null,
        fencingToken, now, now, now + ttlMs
      );

      const row = this.prep('SELECT * FROM repo_leases WHERE lease_id = ?').get(leaseId) as any;
      this.db.exec('COMMIT;');
      return { granted: true, lease: this.rowToRepoLease(row), blockedBy: null };
    } catch (err: any) {
      this.db.exec('ROLLBACK;');
      // Kısmi tekil indeks ihlali: başka bir süreç araya girdi.
      if (String(err?.message || '').includes('UNIQUE')) {
        return { granted: false, lease: null, blockedBy: this.getRepoWriterLease(repoPath) };
      }
      throw err;
    }
  }

  /** Heartbeat yalnızca doğru fencing token ile kabul edilir (eski sahip yazmaya devam edemez). */
  heartbeatRepoLease(leaseId: string, fencingToken: number, ttlMs = 60_000, now = Date.now()): boolean {
    const result = this.prep(`
      UPDATE repo_leases SET heartbeat_at = ?, expires_at = ?
      WHERE lease_id = ? AND fencing_token = ? AND status = 'active'
    `).run(now, now + ttlMs, leaseId, fencingToken);
    return Number(result.changes ?? 0) > 0;
  }

  /** Lease'i kapatır; worktree varsa silmez (kabul kapısı/inceleme için kalır). */
  releaseRepoLease(leaseId: string, reason = 'görev tamamlandı', now = Date.now()): RepoLease | null {
    this.prep(`
      UPDATE repo_leases SET status = 'released', released_at = ?, release_reason = ?
      WHERE lease_id = ? AND status IN ('active','quarantined')
    `).run(now, reason, leaseId);
    const row = this.prep('SELECT * FROM repo_leases WHERE lease_id = ?').get(leaseId) as any;
    return row ? this.rowToRepoLease(row) : null;
  }

  getRepoLeaseByTask(taskId: string): RepoLease | null {
    const row = this.prep(`
      SELECT * FROM repo_leases WHERE task_id = ? AND status = 'active'
      ORDER BY acquired_at DESC LIMIT 1
    `).get(taskId) as any;
    return row ? this.rowToRepoLease(row) : null;
  }

  getRepoLease(leaseId: string): RepoLease | null {
    const row = this.prep('SELECT * FROM repo_leases WHERE lease_id = ?').get(leaseId) as any;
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
      rows = this.prep(`SELECT * FROM repo_leases
        WHERE (repo_path = ? OR substr(repo_path, 1, ?) = ?)${statusClause}
        ORDER BY acquired_at DESC LIMIT ?`).all(root, prefix.length, prefix, limit);
    } else {
      rows = this.prep(`SELECT * FROM repo_leases WHERE 1=1${statusClause} ORDER BY acquired_at DESC LIMIT ?`).all(limit);
    }
    return (rows as any[]).map((r) => this.rowToRepoLease(r));
  }
}

export const globalSqlite = new SqliteStore(process.env.OBSERVATORY_DB);
