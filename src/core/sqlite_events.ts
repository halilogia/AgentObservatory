import type { StatementSync } from 'node:sqlite';
import type { TaskEvent } from './types.ts';
import { redactSecrets, redactText } from './redact.ts';
import { detectSpawn, promptKey, promptsMatch, SPAWN_WINDOW_AFTER_MS, SPAWN_WINDOW_BEFORE_MS } from './spawn_link.ts';
import {
  appendJsonArray,
  boundPayload,
  boundValue,
  MAX_ASSISTANT_TEXT_BYTES,
  TERMINAL_STATUSES,
  TRUNC_MARKER_RE,
  truncateText,
  type SqliteContext
} from './sqlite_helpers.ts';

function mapEventRow(r: any): TaskEvent {
  return {
    id: r.id,
    taskId: r.task_id,
    sessionId: r.session_id,
    agent: r.agent,
    tier: r.tier,
    type: r.type,
    data: JSON.parse(r.data || '{}'),
    timestamp: r.timestamp,
    ...(r.parent_task_id ? { parentTaskId: r.parent_task_id } : {})
  };
}

function mapEventRowWithSeq(r: any): TaskEvent & { seq: number } {
  return { seq: r.seq, ...mapEventRow(r) };
}

/** Handles event ingestion, spawn-intent linking, and event stream queries. */
export class SqliteEventsStore {
  private readonly ctx: SqliteContext;
  private stmtInsertEvt: StatementSync | null = null;
  private stmtGetParent: StatementSync | null = null;
  private stmtGetTask: StatementSync | null = null;
  private stmtInsertTask: StatementSync | null = null;
  private stmtUpdateTask: StatementSync | null = null;
  private stmtUpdateModel: StatementSync | null = null;

  constructor(ctx: SqliteContext) {
    this.ctx = ctx;
  }

  private getStmtInsertEvt() {
    return (this.stmtInsertEvt ??= this.ctx.prep(`
      INSERT OR IGNORE INTO events (id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `));
  }

  private getStmtGetParent() {
    return (this.stmtGetParent ??= this.ctx.prep('SELECT parent_task_id FROM tasks WHERE task_id = ?'));
  }

  private getStmtGetTask() {
    return (this.stmtGetTask ??= this.ctx.prep('SELECT * FROM tasks WHERE task_id = ?'));
  }

  private getStmtInsertTask() {
    return (this.stmtInsertTask ??= this.ctx.prep(`
      INSERT INTO tasks (
        task_id, session_id, agent, status, prompt, model, pid,
        start_time, end_time, duration_ms, assistant_text,
        input_tokens, cached_tokens, output_tokens, reasoning_tokens,
        tools_json, error, parent_task_id, is_ephemeral
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `));
  }

  private getStmtUpdateTask() {
    return (this.stmtUpdateTask ??= this.ctx.prep(`
      UPDATE tasks SET
        session_id = ?, status = ?, prompt = ?, model = ?, pid = ?,
        end_time = ?, duration_ms = ?, assistant_text = ?,
        input_tokens = ?, cached_tokens = ?, output_tokens = ?, reasoning_tokens = ?,
        tools_json = ?, error = ?, parent_task_id = ?, is_ephemeral = ?
      WHERE task_id = ?
    `));
  }

  private getStmtUpdateModel() {
    return (this.stmtUpdateModel ??= this.ctx.prep('UPDATE tasks SET model = ? WHERE task_id = ?'));
  }

  recordEvent(event: TaskEvent, pid?: number): void {
    if (!event || !event.taskId) return;

    this.ctx.withTransaction(() => {
      this.recordEventTx(event, pid);
    });
  }

  /** Toplu kayıt: tüm olaylar tek bir BEGIN IMMEDIATE ... COMMIT işlemi altında yazılır (kilitlenme ve fsync fırtınası önlenir). */
  recordEvents(events: TaskEvent[], pid?: number): void {
    const valid = (events || []).filter((e) => e && e.taskId);
    if (valid.length === 0) return;

    this.ctx.withTransaction(() => {
      for (const event of valid) this.recordEventTx(event, pid);
    });
  }

  /** Tek olayın yazımı; çağıran tarafın açtığı işlem içinde çalışır. */
  recordEventTx(rawEvent: TaskEvent, pid?: number): void {
    // Belgeler (ui.*) kullanıcının yayınladığı içeriktir ve sürüm karşılaştırması yapılır: olduğu gibi kalır
    const event = rawEvent.type.startsWith('ui.') ? rawEvent : { ...rawEvent, data: redactSecrets(rawEvent.data) };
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
        if (parentTaskId) this.ctx.prep('UPDATE events SET parent_task_id = ? WHERE id = ?').run(parentTaskId, event.id);
      }
      const isEphemeral = event.data?.ephemeral ? 1 : 0;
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
        parentTaskId,
        isEphemeral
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
      let isEphemeral = (existing.is_ephemeral !== undefined ? Number(existing.is_ephemeral) : 0) || (event.data?.ephemeral ? 1 : 0);
      // istemi sonradan gelen görev (ilk olayı istemsizdi): bekleyen başlatma niyetine şimdi bağlanır
      if (!taskParentId && event.type === 'task.started' && event.data?.prompt && !existing.prompt) {
        taskParentId = this.claimSpawnIntent(event);
        if (taskParentId) this.ctx.prep('UPDATE events SET parent_task_id = ? WHERE task_id = ?').run(taskParentId, event.taskId);
      }

      switch (event.type) {
        case 'task.started':
          if (!isAlreadyTerminal) status = 'running';
          if (event.data.prompt) prompt = event.data.prompt;
          if (event.data.model) model = event.data.model;
          if (event.data.ephemeral) isEphemeral = 1;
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
            // Anahtar iki parçaya bölünmüş gelebilir: birleşen metnin sonu yeniden süzülür
            const joinAt = Math.max(0, assistantText.length - 400);
            assistantText = truncateText(assistantText.slice(0, joinAt) + redactText(assistantText.slice(joinAt) + (event.data.text || '')), MAX_ASSISTANT_TEXT_BYTES);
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
        toolsJson, error, taskParentId, isEphemeral,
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
    const rows = this.ctx.prep(`SELECT task_id, agent, prompt, session_id FROM tasks
      WHERE parent_task_id IS NULL AND task_id != ? AND start_time BETWEEN ? AND ?
      ORDER BY start_time ASC LIMIT 50`).all(event.taskId, event.timestamp - SPAWN_WINDOW_BEFORE_MS, event.timestamp + SPAWN_WINDOW_AFTER_MS) as any[];
    const child = rows.find((r) =>
      (!intent.agent || r.agent === intent.agent) &&
      !(parent?.session_id && r.session_id === parent.session_id) &&
      promptsMatch(promptKey(r.prompt), key) &&
      !this.isAncestor(r.task_id, event.taskId));
    if (child) {
      this.ctx.prep('UPDATE tasks SET parent_task_id = ? WHERE task_id = ? AND parent_task_id IS NULL').run(event.taskId, child.task_id);
      this.ctx.prep('UPDATE events SET parent_task_id = ? WHERE task_id = ? AND parent_task_id IS NULL').run(event.taskId, child.task_id);
      return;
    }
    this.ctx.prep('DELETE FROM spawn_intents WHERE ts < ?').run(event.timestamp - 3600_000);
    this.ctx.prep('INSERT INTO spawn_intents (parent_task_id, agent, prompt_key, ts) VALUES (?, ?, ?, ?)').run(event.taskId, intent.agent, key, event.timestamp);
  }

  /** Yeni görev, bekleyen bir başlatma niyetine uyuyorsa o niyetin sahibini ebeveyn olarak döndürür (niyet tüketilir). */
  private claimSpawnIntent(event: TaskEvent): string | null {
    const key = promptKey(event.data.prompt);
    if (!key) return null;
    const rows = this.ctx.prep(`SELECT i.id, i.parent_task_id, i.agent, i.prompt_key, p.session_id FROM spawn_intents i
      LEFT JOIN tasks p ON p.task_id = i.parent_task_id
      WHERE i.ts BETWEEN ? AND ? ORDER BY i.ts ASC LIMIT 50`).all(event.timestamp - SPAWN_WINDOW_AFTER_MS, event.timestamp + SPAWN_WINDOW_BEFORE_MS) as any[];
    const hit = rows.find((r) =>
      r.parent_task_id !== event.taskId &&
      (!r.agent || r.agent === event.agent) &&
      !(event.sessionId && r.session_id === event.sessionId) &&
      promptsMatch(r.prompt_key, key));
    if (!hit) return null;
    this.ctx.prep('DELETE FROM spawn_intents WHERE id = ?').run(hit.id);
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

  getTaskCwd(taskId: string): string | null {
    const row = this.ctx.prep("SELECT data FROM events WHERE task_id = ? AND type = 'task.started' LIMIT 1").get(taskId) as any;
    if (!row || !row.data) return null;
    try {
      const parsed = JSON.parse(row.data);
      return parsed.cwd || null;
    } catch {
      return null;
    }
  }

  getEvents(taskId: string): TaskEvent[] {
    const rows = this.ctx.prep('SELECT rowid AS seq, id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id FROM events WHERE task_id = ? ORDER BY rowid ASC').all(taskId) as any[];
    return rows.map(mapEventRow);
  }

  /** Bir oturumun tüm görevlerinin olayları tek kronolojik akışta (rowid sırası). */
  getEventsForSession(sessionId: string): TaskEvent[] {
    const rows = this.ctx.prep('SELECT rowid AS seq, id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id FROM events WHERE session_id = ? ORDER BY rowid ASC').all(sessionId) as any[];
    return rows.map(mapEventRow);
  }

  /**
   * Görev/oturum olaylarının en yeni `limit` tanesi (kronolojik, seq'li); afterSeq verilirse yalnızca ondan sonrakiler.
   * Ayrıntı ekranı yüz binlerce olaylı oturumda tüm geçmişi parse etmesin, canlı güncellemede yalnızca yenileri okusun diye.
   */
  getEventsTail(by: 'task' | 'session', id: string, limit: number, afterSeq = 0): Array<TaskEvent & { seq: number }> {
    const col = by === 'task' ? 'task_id' : 'session_id';
    const rows = this.ctx.prep(`SELECT rowid AS seq, id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id FROM events WHERE ${col} = ? AND rowid > ? ORDER BY rowid DESC LIMIT ?`).all(id, afterSeq, limit) as any[];
    return rows.reverse().map(mapEventRowWithSeq);
  }

  countEvents(by: 'task' | 'session', id: string): number {
    const col = by === 'task' ? 'task_id' : 'session_id';
    return Number((this.ctx.prep(`SELECT COUNT(*) AS n FROM events WHERE ${col} = ?`).get(id) as any).n);
  }

  getMaxSeq(): number {
    try {
      const row = this.ctx.prep('SELECT COALESCE(MAX(rowid), 0) AS maxSeq FROM events').get() as any;
      return row ? Number(row.maxSeq) : 0;
    } catch {
      return 0;
    }
  }

  getEventsSinceSeq(lastSeq: number): Array<TaskEvent & { seq: number }> {
    const rows = this.ctx.prep('SELECT rowid AS seq, id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id FROM events WHERE rowid > ? ORDER BY rowid ASC').all(lastSeq) as any[];
    return rows.map(mapEventRowWithSeq);
  }

  getEventsSince(lastTimestamp: number): TaskEvent[] {
    const rows = this.ctx.prep('SELECT rowid AS seq, id, task_id, session_id, agent, tier, type, data, timestamp, parent_task_id FROM events WHERE timestamp > ? ORDER BY rowid ASC').all(lastTimestamp) as any[];
    return rows.map(mapEventRow);
  }
}
