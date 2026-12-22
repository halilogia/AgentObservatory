// Temizlik yalnız eski ayrıntıyı siler: özetler, belgeler, yeni ve çalışan görevler kalır.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cleanupDue, deleteOldEvents, previewCleanup } from '../src/commands/cleanup.ts';
import { initSqliteSchema } from '../src/core/sqlite_schema.ts';

const db = new DatabaseSync(':memory:');
initSqliteSchema(db, (sql) => db.prepare(sql));
const ev = db.prepare("INSERT INTO events (id, task_id, agent, tier, type, data, timestamp) VALUES (?, ?, 'agy', 1, ?, '{}', ?)");
const task = db.prepare("INSERT INTO tasks (task_id, agent, status, start_time) VALUES (?, 'agy', ?, 1)");
task.run('bitti', 'completed');
task.run('suruyor', 'running');
for (let i = 0; i < 7; i++) ev.run('eski' + i, 'bitti', 'tool.completed', 10);
ev.run('basla', 'bitti', 'task.started', 10);
ev.run('belge', 'bitti', 'ui.published', 10);
ev.run('canli', 'suruyor', 'tool.completed', 10);
ev.run('yeni', 'bitti', 'tool.completed', 500);

assert.deepEqual(previewCleanup(db, 100), { events: 7, bytes: 14 });
assert.equal(deleteOldEvents(db, 100, 3), 7);
assert.deepEqual(db.prepare('SELECT id FROM events ORDER BY id').all().map((r: any) => r.id), ['basla', 'belge', 'canli', 'yeni']);
assert.equal((db.prepare('SELECT COUNT(*) AS n FROM tasks').get() as any).n, 2);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'obs-clean-'));
const stamp = path.join(dir, 's');
assert.deepEqual([cleanupDue(stamp), cleanupDue(stamp), cleanupDue(stamp, Date.now() + 90000000)], [true, false, true]);
fs.rmSync(dir, { recursive: true, force: true });
console.log('cleanup OK');
