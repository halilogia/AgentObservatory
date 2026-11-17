import assert from 'node:assert';
import test from 'node:test';
import {
  calculateNextRun,
  createScheduledTask,
  getScheduledTasks,
  deleteScheduledTask,
  updateScheduledTask
} from '../src/core/scheduled_tasks.ts';

test('calculateNextRun calculates Tuesday 13:30 correctly', () => {
  // Mock current time: Monday 2026-11-16 10:00:00 (Day 1)
  const monday = new Date('2026-11-16T10:00:00');
  const nextTuesdayIso = calculateNextRun('weekly', undefined, 2, '13:30', monday);
  const nextTuesday = new Date(nextTuesdayIso);

  assert.equal(nextTuesday.getDay(), 2, 'Target should be Tuesday (Day 2)');
  assert.equal(nextTuesday.getHours(), 13, 'Target hour should be 13');
  assert.equal(nextTuesday.getMinutes(), 30, 'Target minute should be 30');
  assert.equal(nextTuesday.getDate(), 17, 'Target date should be Nov 17');
});

test('calculateNextRun for specific date (once) preserves target time', () => {
  const targetIso = '2026-11-20T15:45';
  const res = calculateNextRun('once', targetIso);
  const d = new Date(res);
  assert.equal(d.getDate(), 20);
  assert.equal(d.getHours(), 15);
  assert.equal(d.getMinutes(), 45);
});

test('create, update and delete scheduled task persists safely', () => {
  const t = createScheduledTask({
    title: 'Unit Test Salı Claude Görevi',
    agent: 'claude',
    prompt: 'PixelVFX Boss AI test et',
    scheduleType: 'weekly',
    weekday: 2,
    timeOfDay: '13:30'
  });

  assert.ok(t.id.startsWith('sched_'));
  assert.equal(t.title, 'Unit Test Salı Claude Görevi');
  assert.equal(t.agent, 'claude');
  assert.equal(t.status, 'PENDING');

  const tasks = getScheduledTasks();
  assert.ok(tasks.some(x => x.id === t.id));

  // Update
  updateScheduledTask(t.id, { title: 'Güncellenmiş Başlık' });
  const updated = getScheduledTasks().find(x => x.id === t.id);
  assert.equal(updated?.title, 'Güncellenmiş Başlık');

  // Clean up
  const deleted = deleteScheduledTask(t.id);
  assert.equal(deleted, true);
  assert.ok(!getScheduledTasks().some(x => x.id === t.id));
});

test('createScheduledTask supports model and loopUntilRateLimit flags', () => {
  const t = createScheduledTask({
    title: 'Fable 5.2 Loop Test',
    agent: 'claude',
    model: 'claude-fable-5-2',
    prompt: 'Overnight auto loop test',
    scheduleType: 'once',
    scheduledTime: '2026-11-17T02:00',
    loopUntilRateLimit: true
  });

  assert.equal(t.model, 'claude-fable-5-2');
  assert.equal(t.loopUntilRateLimit, true);
  assert.equal(t.loopCount, 0);

  deleteScheduledTask(t.id);
});
