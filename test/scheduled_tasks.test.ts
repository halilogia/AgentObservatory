import assert from 'node:assert';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  calculateNextRun,
  createScheduledTask,
  getScheduledTasks,
  deleteScheduledTask,
  updateScheduledTask,
  executeScheduledTask,
  checkAndRunDueTasks,
  recoverInterruptedTasks,
  parseWhen
} from '../src/core/scheduled_tasks.ts';
import { buildTaskXml } from '../src/runtime/windows_schedule.ts';

// Kullanıcının gerçek görev listesine ve Windows'a dokunma
process.env.OBSERVATORY_SCHEDULE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'obs-sched-'));
process.on('exit', () => fs.rmSync(process.env.OBSERVATORY_SCHEDULE_DIR!, { recursive: true, force: true }));
const cwd = process.cwd();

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
    cwd,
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
    cwd,
    scheduleType: 'once',
    scheduledTime: '2026-11-17T02:00',
    loopUntilRateLimit: true
  });

  assert.equal(t.model, 'claude-fable-5-2');
  assert.equal(t.loopUntilRateLimit, true);
  assert.equal(t.loopCount, 0);

  deleteScheduledTask(t.id);
});

const once = (agent = 'agy') => createScheduledTask({ title: 't', agent, prompt: 'iş', cwd, scheduleType: 'once', scheduledTime: '2026-01-01T10:00' });
const fakeRunner = (status: string, calls: any[]) => ({
  startTask: (o: any) => {
    calls.push(o);
    return { taskId: 'task_x', promise: Promise.resolve({ status, agent: o.agent, assistantText: 'yanıt', error: status === 'failed' ? 'neden' : null }) };
  }
});

test('her ajan gerçekten koşucudan geçer; başarı ve hata olduğu gibi yazılır', async () => {
  const calls: any[] = [];
  const a = once(), b = once('codex');
  assert.equal(await executeScheduledTask(a, { force: false, runner: fakeRunner('completed', calls) }), true);
  assert.equal(await executeScheduledTask(b, { force: false, runner: fakeRunner('failed', calls) }), false);
  assert.deepEqual(calls.map((c) => [c.agent, c.dangerouslySkipPermissions]), [['agy', false], ['codex', false]]);
  const [ra, rb] = [a, b].map((x) => getScheduledTasks().find((t) => t.id === x.id)!);
  assert.deepEqual([ra.status, ra.lastResult, ra.lastTaskId], ['COMPLETED', 'yanıt', 'task_x']);
  assert.equal(rb.status, 'FAILED');
  assert.match(rb.lastResult!, /neden/);
});

test('aynı görev iki kez çalışmaz, yarıda kalan görev kurtarılır', async () => {
  const calls: any[] = [];
  const t = once();
  const r = await Promise.all([1, 2].map(() => executeScheduledTask(t, { force: false, runner: fakeRunner('completed', calls) })));
  assert.deepEqual([r.filter((x) => x === null).length, calls.length], [1, 1]);
  updateScheduledTask(t.id, { status: 'RUNNING', runnerPid: 2 ** 30 });
  recoverInterruptedTasks();
  assert.equal(getScheduledTasks().find((x) => x.id === t.id)!.status, 'FAILED');
  await checkAndRunDueTasks();
});

test('zaman metni ve hatalı girdiler', () => {
  const now = new Date(2026, 11, 22, 15, 0);
  assert.equal(parseWhen('yarın 14:00', now), '2026-12-23T14:00');
  assert.equal(parseWhen('14:00', now), '2026-12-23T14:00');
  assert.equal(parseWhen('2026-12-31 09:05', now), '2026-12-31T09:05');
  for (const bad of ['bugün 14:00', '2026-02-31 10:00', '25:00', 'akşam']) assert.throws(() => parseWhen(bad, now));
  assert.throws(() => createScheduledTask({ title: 'x', agent: 'copilot', prompt: 'x', cwd }));
  assert.throws(() => createScheduledTask({ title: 'x', prompt: 'x' }), /cwd/);
});

test('Windows kaydı doğru günü ve saati taşır', () => {
  const t = createScheduledTask({ title: 'a & b', agent: 'agy', prompt: 'x', cwd, scheduleType: 'weekly', weekday: 3, timeOfDay: '09:30' });
  const xml = buildTaskXml(t, 'PC\\u');
  assert.match(xml, /T09:30:00<\/StartBoundary>.*<Wednesday \/>/s);
  assert.match(xml, /a &amp; b/);
  assert.ok(xml.includes('schedule run ' + t.id));
});
