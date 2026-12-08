import test from 'node:test';
import assert from 'node:assert/strict';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { EventStore } from '../src/core/event_store.ts';
import { StateMachine } from '../src/core/state_machine.ts';
import type { TaskNode } from '../src/core/mission_types.ts';

test('StateMachine applies atomic task transitions, leases, heartbeats and crash recovery', () => {
  const store = new SqliteStore(':memory:');
  try {
    store.createMission({ id: 'm1', title: 'mission', mode: 'planned', repoPath: process.cwd() });
    const task: TaskNode = {
      id: 't1', missionId: 'm1', title: 'task', description: '', status: 'pending', dependencies: [],
      requiredCapabilities: [], outputArtifacts: [], retryCount: 0, maxRetries: 0, createdAt: 1
    };
    store.createMissionTask(task);
    assert.equal(store.getMissionTask('t1')?.maxRetries, 0, 'maxRetries=0 korunmalı');
    const machine = new StateMachine(store);

    assert.throws(() => machine.transition('t1', 'completed'), /Geçersiz/);
    const run = machine.startRun({ taskId: 't1', agent: 'codex', model: 'test', now: 1_000, leaseDurationMs: 100 });
    assert.equal(store.getMissionTask('t1')?.status, 'running');
    assert.ok(run.leaseToken.length >= 32);
    assert.equal(machine.heartbeat(run.id, 'wrong-token', 100, 1_050), false);
    assert.equal(machine.heartbeat(run.id, run.leaseToken, 100, 1_050), true);
    assert.deepEqual(machine.recoverExpired(500, 1_549), []);
    assert.deepEqual(machine.recoverExpired(500, 1_550), ['t1']);
    assert.equal(store.getMissionTask('t1')?.status, 'interrupted');
    assert.deepEqual(machine.recoverExpired(500, 2_000), []);
    const retry = machine.startRun({ taskId: 't1', agent: 'codex', now: 2_001 });
    assert.equal(machine.completeRun(run.id, run.leaseToken, true, undefined, 2_005), false, 'Eski/zamanı geçmiş lease tamamlayamaz');
    assert.equal(machine.completeRun(retry.id, retry.leaseToken, true, undefined, 2_010), true, 'Geçerli lease başarıyla tamamlar');
    assert.equal(store.getMissionTask('t1')?.status, 'completed');
    assert.notEqual(run.leaseToken, retry.leaseToken);

    store.updateMissionTaskStatus('t1', 'failed', { error: 'boom' });
    assert.equal(store.getMissionTask('t1')?.error, 'boom');
    store.updateMissionTaskStatus('t1', 'pending', { error: undefined });
    assert.equal(store.getMissionTask('t1')?.error, undefined, 'error temizlenebilmeli');
  } finally {
    store.close();
  }
});

test('EventStore.cancelTask updates in-memory task status and emits task.cancelled', () => {
  const sqlite = new SqliteStore(':memory:');
  const eventStore = new EventStore({ sqliteStore: sqlite });
  try {
    eventStore.recordEvent({
      id: 'evt_1',
      taskId: 'task_mem_cancel',
      sessionId: 'sess_1',
      agent: 'claude',
      tier: 1,
      type: 'task.started',
      data: { prompt: 'hello' },
      timestamp: 1000
    });
    assert.equal(eventStore.getTask('task_mem_cancel')?.status, 'running');

    let emittedType = '';
    eventStore.once('task:task_mem_cancel', (ev) => { emittedType = ev.type; });
    assert.equal(eventStore.cancelTask('task_mem_cancel', 'test iptal'), true);
    assert.equal(eventStore.getTask('task_mem_cancel')?.status, 'cancelled');
    assert.equal(eventStore.getTask('task_mem_cancel')?.error, 'test iptal');
    assert.equal(emittedType, 'task.cancelled');
  } finally {
    sqlite.close();
  }
});
