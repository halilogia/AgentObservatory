import assert from 'node:assert/strict';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { createEvent } from '../src/core/types.ts';
import { parseState } from '../src/ui/chat_repl.ts';

console.log('[Test] Ephemeral / Geçici Sohbet testleri başlıyor...');

// 1. SQLite Store is_ephemeral bayrağı
{
  const store = new SqliteStore(':memory:');
  const normalTaskId = 'task_normal_1';
  const ephemTaskId = 'task_ephem_1';

  // Normal görev
  store.recordEvent(createEvent({
    taskId: normalTaskId,
    agent: 'claude',
    tier: 1,
    type: 'task.started',
    data: { prompt: 'Normal prompt', model: 'sonnet' }
  }));

  // Geçici görev
  store.recordEvent(createEvent({
    taskId: ephemTaskId,
    agent: 'claude',
    tier: 1,
    type: 'task.started',
    data: { prompt: 'Geçici prompt', model: 'sonnet', ephemeral: true }
  }));

  const recent = store.getRecentTasks(10);
  assert.equal(recent.length, 1, 'getRecentTasks yalnızca normal görevi getirmeli');
  assert.equal(recent[0].taskId, normalTaskId, 'Normal görev listelenmeli');

  // Tekil task sorgusu görev durumunu dönebilir
  const ephemTask = store.getTask(ephemTaskId);
  assert.ok(ephemTask, 'Geçici görev mevcut olmalı');
  assert.equal(ephemTask.status, 'running');

  store.close();
  console.log('✔ SQLite Store is_ephemeral izolasyonu doğrulandı');
}

// 2. CLI TUI repl state --temp bayrağı
{
  const normalState = parseState(['--agent', 'claude']);
  assert.equal(normalState.ephemeral, false, 'Varsayılan oturum kalıcı olmalı');

  const tempState = parseState(['--agent', 'claude', '--temp']);
  assert.equal(tempState.ephemeral, true, '--temp bayrağı geçici modu açmalı');

  const ephemFlagState = parseState(['--agent', 'codex', '--ephemeral']);
  assert.equal(ephemFlagState.ephemeral, true, '--ephemeral bayrağı geçici modu açmalı');

  console.log('✔ CLI REPL parseState --temp / --ephemeral bayrakları doğrulandı');
}

console.log('Tüm geçici sohbet birim testleri başarıyla geçti!');
