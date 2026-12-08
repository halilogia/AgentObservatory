// Gerçek CLI çıktısıyla adaptör testi: test/fixtures/*.jsonl dosyaları gerçek çalıştırmalardan alındı
// ("Reply with exactly: OK"). Adaptörler bu satırları okuyup yanıtı ve token bilgisini çıkarabilmeli.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EventStore } from '../src/core/event_store.ts';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { createEvent } from '../src/core/types.ts';
import { BaseAdapter } from '../src/adapters/base_adapter.ts';
import { AgyAdapter } from '../src/adapters/agy_adapter.ts';
import { CodexAdapter } from '../src/adapters/codex_adapter.ts';
import { OpenCodeAdapter } from '../src/adapters/opencode_adapter.ts';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

function replay(name: string, adapter: BaseAdapter, file: string) {
  const store = new EventStore({ sqliteStore: new SqliteStore(':memory:') });
  const taskId = 'task_fixture_' + name;
  store.recordEvent(createEvent({ taskId, agent: adapter.name, type: 'task.started', data: { prompt: 'Reply with exactly: OK' } }));
  for (const line of fs.readFileSync(path.join(dir, file), 'utf8').split('\n')) {
    if (line.trim()) adapter.handleStdoutLine(line, taskId, store);
  }
  adapter.handleExit(0, taskId, store, '');
  return store.getTask(taskId)!;
}

console.log('Gerçek çıktı fixture testleri...');
for (const [name, adapter, file] of [
  ['agy', new AgyAdapter(), 'agy.jsonl'],
  ['codex', new CodexAdapter(), 'codex.jsonl'],
  ['opencode', new OpenCodeAdapter(), 'opencode.jsonl']
] as const) {
  const task = replay(name, adapter, file);
  assert.strictEqual(task.status, 'completed', `${name}: görev completed olmalı`);
  assert.strictEqual(task.assistantText.trim(), 'OK', `${name}: yanıt tam olarak "OK" olmalı (gelen: ${JSON.stringify(task.assistantText)})`);
  console.log(`✔ ${name}: yanıt "OK", durum completed`);
}

// Hata türü ayrımı (kota ≠ bozuk)
import { classifyFailure } from '../src/core/failure.ts';
assert.deepStrictEqual(classifyFailure('Error 429: usage limit reached, try again in 20 minutes'), { kind: 'rate_limit', cooldownMs: 20 * 60000 });
assert.strictEqual(classifyFailure("The 'gpt-6.1-sol' model is not supported when using Codex with a ChatGPT account").kind, 'model_unsupported');
assert.strictEqual(classifyFailure('No active credentials for provider: codex').kind, 'auth');
assert.strictEqual(classifyFailure('hello').kind, 'unknown');
console.log('✔ hata sınıflandırma: rate_limit / model_unsupported / auth / unknown');

// OpenCode izin politikası: read-only => plan ajanı; yazma => edit açık, bash kapalı; otomatik onay bayrağı YOK
const oc = new OpenCodeAdapter();
const ocRead = oc.buildCommand({ prompt: 'x', sandbox: 'read-only' });
assert.ok(ocRead.args.includes('--agent') && ocRead.args.includes('plan'), 'read-only OpenCode plan ajanını kullanmalı');
assert.ok(!ocRead.env.OPENCODE_CONFIG_CONTENT, 'read-only için izin yapılandırması gerekmez');
const ocWrite = oc.buildCommand({ prompt: 'x', sandbox: 'workspace-write', dangerouslySkipPermissions: true });
assert.ok(!ocWrite.args.includes('--auto') && !ocWrite.args.includes('--dangerously-skip-permissions'), 'OpenCode otomatik onay bayrağı almamalı');
const ocPerm = JSON.parse(ocWrite.env.OPENCODE_CONFIG_CONTENT as string).permission;
assert.deepStrictEqual(ocPerm, { edit: 'allow', bash: 'deny', webfetch: 'deny' }, 'yazma kipinde edit açık, bash/webfetch kapalı');
console.log('✔ opencode izin politikası');

// agent_runner başarısızlık yolları da errorKind taşımalı (süreç başlatılamadı => spawn_failed)
import { AgentRunner } from '../src/runtime/agent_runner.ts';
import { failureData } from '../src/core/failure.ts';
assert.strictEqual(classifyFailure('spawn EINVAL').kind, 'spawn_failed');
assert.strictEqual(failureData('429 rate limit').errorKind, 'rate_limit');
class MissingBinaryAdapter extends BaseAdapter {
  constructor() { super('agy'); }
  buildCommand() { return { exe: 'C:\yok\olmayan\agy.exe', args: [], cwd: process.cwd(), env: process.env }; }
  handleStdoutLine() {}
}
{
  const store = new EventStore({ sqliteStore: new SqliteStore(':memory:') });
  const runner = new AgentRunner(store);
  runner.registerAdapter(new MissingBinaryAdapter());
  await runner.runTask({ agent: 'agy', prompt: 'x', cwd: process.cwd(), timeoutSeconds: 10 } as any).catch(() => undefined);
  const taskId = store.getRecentTasks(1)[0]?.taskId;
  assert.ok(taskId, 'başarısız görev kaydedilmeli');
  const failEvent = store.getEvents(taskId).find((e) => e.type === 'task.failed');
  assert.ok(failEvent, 'task.failed olayı olmalı');
  assert.strictEqual((failEvent!.data as any).errorKind, 'spawn_failed', 'runner yolu errorKind taşımalı');
}
console.log('✔ runner başarısızlık yolu: errorKind');

// Codex "try again at 2:29 AM": bir sonraki yerel 02:29'a kadar bekleme
{
  const now = new Date(2026, 9, 24, 0, 20, 0);
  const r = classifyFailure("You've hit your usage limit. try again at 2:29 AM.", now);
  assert.strictEqual(r.kind, 'rate_limit');
  assert.strictEqual(r.cooldownMs, (2 * 60 + 9) * 60000, '00:20 -> 02:29 = 2 sa 9 dk');
  const pm = classifyFailure('rate limit, try again at 1:05 PM', new Date(2026, 9, 24, 14, 0, 0));
  assert.strictEqual(pm.cooldownMs, (23 * 60 + 5) * 60000, 'geçmiş saat ertesi güne sarkar');
  console.log('✔ kota bitiş saati ayrıştırma');
}

// OpenCodeAdapter usage normalization + FreebuffAdapter tool.name + CodexAdapter turn_context/turn.failed + lease cleanup
import { FreebuffAdapter } from '../src/adapters/freebuff_adapter.ts';
import { globalRepoLeaseManager } from '../src/runtime/repo_lease.ts';
{
  const store = new EventStore({ sqliteStore: new SqliteStore(':memory:') });
  const ocAdapter = new OpenCodeAdapter();
  const tid = 'task_oc_usage';
  store.recordEvent(createEvent({ taskId: tid, agent: 'opencode', type: 'task.started', data: { prompt: 'x' } }));
  ocAdapter.handleStdoutLine(JSON.stringify({
    type: 'step_finish',
    part: { tokens: { input: 42, output: 11, reasoning: 3, cache: { read: 7 } } }
  }), tid, store);
  ocAdapter.handleExit(0, tid, store, '');
  const ocTask = store.getTask(tid)!;
  assert.strictEqual(ocTask.usage.inputTokens, 42);
  assert.strictEqual(ocTask.usage.outputTokens, 11);
  assert.strictEqual(ocTask.usage.cachedTokens, 7);
  assert.strictEqual(ocTask.usage.reasoningTokens, 3);

  const fb = new FreebuffAdapter();
  const fbTid = 'task_fb_tool';
  store.recordEvent(createEvent({ taskId: fbTid, agent: 'freebuff', type: 'task.started', data: { prompt: 'x' } }));
  fb.handleStdoutLine(JSON.stringify({ type: 'tool_use', name: 'Read', input: { path: 'a.ts' } }), fbTid, store);
  const fbInvoked = store.getEvents(fbTid).find((e) => e.type === 'tool.invoked')!;
  assert.strictEqual((fbInvoked.data as any).name, 'Read');
  assert.strictEqual((fbInvoked.data as any).tool, undefined);

  const cx = new CodexAdapter();
  const cxTid = 'task_cx_model';
  store.recordEvent(createEvent({ taskId: cxTid, agent: 'codex', type: 'task.started', data: { prompt: 'x', model: 'custom-model' } }));
  cx.handleStdoutLine(JSON.stringify({ type: 'turn_context' }), cxTid, store);
  assert.strictEqual(store.getTask(cxTid)!.model, 'custom-model', 'turn_context without model must not overwrite explicit model');
  cx.handleStdoutLine(JSON.stringify({ type: 'turn.failed', error: { message: 'Error 429: rate limit' } }), cxTid, store);
  const cxFail = store.getEvents(cxTid).find((e) => e.type === 'task.failed')!;
  assert.strictEqual((cxFail.data as any).errorKind, 'rate_limit');

  const runner = new AgentRunner(store);
  const beforeLeases = globalRepoLeaseManager.repoStatus(process.cwd()).leases.length;
  assert.throws(() => runner.startTask({ agent: 'freebuff', prompt: 'x', cwd: process.cwd(), repoLease: 'in_place' }));
  assert.strictEqual(globalRepoLeaseManager.repoStatus(process.cwd()).leases.length, beforeLeases, 'buildCommand throw must release repoLease');
  console.log('✔ adapter normalization, codex turn_context/turn.failed, and lease cleanup');
}
