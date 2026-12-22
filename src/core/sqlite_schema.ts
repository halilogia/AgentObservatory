import type { DatabaseSync, StatementSync } from 'node:sqlite';

/** Initializes SQLite pragmas, tables, indexes, and safe column migrations. */
export function initSqliteSchema(db: DatabaseSync, prep: (sql: string) => StatementSync): void {
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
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
      error TEXT,
      is_ephemeral INTEGER DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
    CREATE INDEX IF NOT EXISTS idx_tasks_start_time ON tasks(start_time DESC);
    CREATE INDEX IF NOT EXISTS idx_tasks_session ON tasks(session_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_ephem_start ON tasks(is_ephemeral, start_time DESC);

    -- ajan başka bir ajanı başlattı ama alt görev henüz kaydedilmedi: alt görev gelince parent_task_id buradan bağlanır
    CREATE TABLE IF NOT EXISTS spawn_intents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_task_id TEXT NOT NULL,
      agent TEXT,
      prompt_key TEXT NOT NULL,
      ts INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_spawn_intents_ts ON spawn_intents(ts);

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
    const cols = prep(`PRAGMA table_info(${table})`).all() as any[];
    if (!cols.some((c) => c.name === 'parent_task_id')) {
      try {
        db.exec(`ALTER TABLE ${table} ADD COLUMN parent_task_id TEXT`);
      } catch {
        // Column may have been added concurrently by another process
      }
    }
  }

  const taskCols = prep('PRAGMA table_info(tasks)').all() as any[];
  if (!taskCols.some((c) => c.name === 'is_ephemeral')) {
    try {
      db.exec('ALTER TABLE tasks ADD COLUMN is_ephemeral INTEGER DEFAULT 0');
      db.exec('UPDATE tasks SET is_ephemeral = 0 WHERE is_ephemeral IS NULL');
    } catch {
      // Kolon zaten eşzamanlı eklenmiş olabilir
    }
  }
}
