import { DatabaseSync } from 'node:sqlite';
import type { StatementSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import type { TaskEvent, TaskSummary } from './types.ts';
import type { Mission, MissionContract, TaskNode, AgentRun, TaskStatus } from './mission_types.ts';
import { initSqliteSchema } from './sqlite_schema.ts';
import {
  MAX_FIELD_BYTES,
  MAX_EVENT_PAYLOAD_BYTES,
  MAX_ASSISTANT_TEXT_BYTES,
  truncateText,
  type SqliteContext
} from './sqlite_helpers.ts';
import { SqliteEventsStore } from './sqlite_events.ts';
import { SqliteTasksStore } from './sqlite_tasks.ts';
import { SqliteMissionsStore } from './sqlite_missions.ts';
import {
  SqliteLeasesStore,
  canonicalRepoPath,
  type RepoLeaseMode,
  type RepoLeaseStatus,
  type RepoLease,
  type RepoLeaseAcquireInput,
  type RepoLeaseAcquireResult
} from './sqlite_leases.ts';

export type {
  RepoLeaseMode,
  RepoLeaseStatus,
  RepoLease,
  RepoLeaseAcquireInput,
  RepoLeaseAcquireResult
};
export {
  canonicalRepoPath,
  MAX_FIELD_BYTES,
  MAX_EVENT_PAYLOAD_BYTES,
  MAX_ASSISTANT_TEXT_BYTES,
  truncateText
};

/**
 * Thin facade over cohesive SQLite domain stores (events, tasks, missions, repo leases).
 */
export class SqliteStore {
  private db: DatabaseSync;
  /** SQL metni -> hazır ifade: TUI/ingest her tick'te aynı sorguları çalıştırır, her seferinde yeniden derlenmesin. */
  private stmts = new Map<string, StatementSync>();
  private readonly eventsStore: SqliteEventsStore;
  private readonly tasksStore: SqliteTasksStore;
  private readonly missionsStore: SqliteMissionsStore;
  private readonly leasesStore: SqliteLeasesStore;

  private prep(sql: string): StatementSync {
    let s = this.stmts.get(sql);
    if (!s) {
      s = this.db.prepare(sql);
      this.stmts.set(sql, s);
    }
    return s;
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

    initSqliteSchema(this.db, (sql) => this.prep(sql));

    const ctx: SqliteContext = {
      db: this.db,
      prep: (sql) => this.prep(sql),
      withTransaction: (op) => this.withTransaction(op),
      withReadTransaction: (op) => this.withReadTransaction(op)
    };

    this.eventsStore = new SqliteEventsStore(ctx);
    this.tasksStore = new SqliteTasksStore(ctx, this.eventsStore);
    this.missionsStore = new SqliteMissionsStore(ctx);
    this.leasesStore = new SqliteLeasesStore(ctx);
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
      try { this.db.exec('ROLLBACK;'); } catch { /* already rolled back */ }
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
      try { this.db.exec('ROLLBACK;'); } catch { /* already rolled back */ }
      throw error;
    }
  }

  // --- Events & Ingestion ---

  recordEvent(event: TaskEvent, pid?: number): void {
    this.eventsStore.recordEvent(event, pid);
  }

  /** Toplu kayıt: tüm olaylar tek bir BEGIN IMMEDIATE ... COMMIT işlemi altında yazılır (kilitlenme ve fsync fırtınası önlenir). */
  recordEvents(events: TaskEvent[], pid?: number): void {
    this.eventsStore.recordEvents(events, pid);
  }

  getTaskCwd(taskId: string): string | null {
    return this.eventsStore.getTaskCwd(taskId);
  }

  getEvents(taskId: string): TaskEvent[] {
    return this.eventsStore.getEvents(taskId);
  }

  /** Bir oturumun tüm görevlerinin olayları tek kronolojik akışta (rowid sırası). */
  getEventsForSession(sessionId: string): TaskEvent[] {
    return this.eventsStore.getEventsForSession(sessionId);
  }

  /**
   * Görev/oturum olaylarının en yeni `limit` tanesi (kronolojik, seq'li); afterSeq verilirse yalnızca ondan sonrakiler.
   * Ayrıntı ekranı yüz binlerce olaylı oturumda tüm geçmişi parse etmesin, canlı güncellemede yalnızca yenileri okusun diye.
   */
  getEventsTail(by: 'task' | 'session', id: string, limit: number, afterSeq = 0): Array<TaskEvent & { seq: number }> {
    return this.eventsStore.getEventsTail(by, id, limit, afterSeq);
  }

  countEvents(by: 'task' | 'session', id: string): number {
    return this.eventsStore.countEvents(by, id);
  }

  getMaxSeq(): number {
    return this.eventsStore.getMaxSeq();
  }

  getEventsSinceSeq(lastSeq: number): Array<TaskEvent & { seq: number }> {
    return this.eventsStore.getEventsSinceSeq(lastSeq);
  }

  getEventsSince(lastTimestamp: number): TaskEvent[] {
    return this.eventsStore.getEventsSince(lastTimestamp);
  }

  // --- Tasks & Sessions ---

  getTask(taskId: string): TaskSummary | null {
    return this.tasksStore.getTask(taskId);
  }

  /** Includes writes by this connection and other SQLite connections. */
  getTaskRevision(): string {
    return this.tasksStore.getTaskRevision();
  }

  /** Görevin oturum kimliğini yazar (Cline gibi kimliği akışta vermeyen ajanlar için). */
  setTaskSessionId(taskId: string, sessionId: string): void {
    this.tasksStore.setTaskSessionId(taskId, sessionId);
  }

  /** Görevin süreç kimliği (lease kapısı canlılık denetimi için). */
  getTaskPid(taskId: string): number | null {
    return this.tasksStore.getTaskPid(taskId);
  }

  /** Reconcile missing terminal events without terminating any OS process. */
  reapStaleTasks(maxAgeMs = 300000): number {
    return this.tasksStore.reapStaleTasks(maxAgeMs);
  }

  queryTasks(options: {
    limit?: number;
    agent?: string;
    search?: string;
    activeOnly?: boolean;
    sessionId?: string;
  } = {}): TaskSummary[] {
    return this.tasksStore.queryTasks(options);
  }

  getRecentTasks(limit: number = 10): TaskSummary[] {
    return this.tasksStore.getRecentTasks(limit);
  }

  /** Bir oturumun tüm görevleri, kronolojik (eskiden yeniye). */
  getTasksForSession(sessionId: string): TaskSummary[] {
    return this.tasksStore.getTasksForSession(sessionId);
  }

  /** Oturum görevlerinin hafif dökümü (büyük tools_json/assistant_text sütunları okunmaz), kronolojik. */
  getSessionTaskIndex(sessionId: string): Array<{ taskId: string; startTime: number; durationMs: number; parentTaskId: string | null }> {
    return this.tasksStore.getSessionTaskIndex(sessionId);
  }

  cancelTask(taskId: string, reason: string = 'Kullanıcı tarafından iptal edildi'): boolean {
    return this.tasksStore.cancelTask(taskId, reason);
  }

  // --- Mission Control & Adaptive Orchestrator Domain Methods ---

  createMission(m: { id: string; title: string; status?: Mission['status']; mode: Mission['mode']; repoPath: string; createdAt?: number }): void {
    this.missionsStore.createMission(m);
  }

  getMission(id: string): Mission | null {
    return this.missionsStore.getMission(id);
  }

  updateMissionStatus(id: string, status: Mission['status'], completedAt?: number): void {
    this.missionsStore.updateMissionStatus(id, status, completedAt);
  }

  listMissions(limit = 50): Mission[] {
    return this.missionsStore.listMissions(limit);
  }

  createMissionContract(c: MissionContract): void {
    this.missionsStore.createMissionContract(c);
  }

  getMissionContract(missionId: string): MissionContract | null {
    return this.missionsStore.getMissionContract(missionId);
  }

  createMissionTask(t: TaskNode): void {
    this.missionsStore.createMissionTask(t);
  }

  getMissionTask(id: string): TaskNode | null {
    return this.missionsStore.getMissionTask(id);
  }

  updateMissionTaskStatus(id: string, status: TaskStatus, updates: Partial<TaskNode> = {}): void {
    this.missionsStore.updateMissionTaskStatus(id, status, updates);
  }

  listMissionTasks(missionId: string): TaskNode[] {
    return this.missionsStore.listMissionTasks(missionId);
  }

  createAgentRun(r: AgentRun): void {
    this.missionsStore.createAgentRun(r);
  }

  heartbeatAgentRun(id: string, now = Date.now()): void {
    this.missionsStore.heartbeatAgentRun(id, now);
  }

  completeAgentRun(id: string, status: AgentRun['status'], exitCode?: number, error?: string): void {
    this.missionsStore.completeAgentRun(id, status, exitCode, error);
  }

  // --- Repo Leases ---

  reapRepoLeases(now: number = Date.now()): number {
    return this.leasesStore.reapRepoLeases(now);
  }

  getRepoWriterLease(repoPath: string): RepoLease | null {
    return this.leasesStore.getRepoWriterLease(repoPath);
  }

  acquireRepoLease(input: RepoLeaseAcquireInput): RepoLeaseAcquireResult {
    return this.leasesStore.acquireRepoLease(input);
  }

  heartbeatRepoLease(leaseId: string, fencingToken: number, ttlMs = 60_000, now = Date.now()): boolean {
    return this.leasesStore.heartbeatRepoLease(leaseId, fencingToken, ttlMs, now);
  }

  releaseRepoLease(leaseId: string, reason = 'görev tamamlandı', now = Date.now()): RepoLease | null {
    return this.leasesStore.releaseRepoLease(leaseId, reason, now);
  }

  getRepoLeaseByTask(taskId: string): RepoLease | null {
    return this.leasesStore.getRepoLeaseByTask(taskId);
  }

  getRepoLease(leaseId: string): RepoLease | null {
    return this.leasesStore.getRepoLease(leaseId);
  }

  listRepoLeases(options: { repoPath?: string; includeReleased?: boolean; limit?: number } = {}): RepoLease[] {
    return this.leasesStore.listRepoLeases(options);
  }
}

export const globalSqlite = new SqliteStore(process.env.OBSERVATORY_DB);
