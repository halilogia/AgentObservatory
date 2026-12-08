// Tier 3: elle başlatılan Claude / Codex / OpenCode / Antigravity oturumlarının kayıt dosyalarından olay üretimi.
// Satır biçimleri gerçek dosyalardan (2026-10-23) alındı; içerikler kısaltıldı.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { AntigravityLineParser, conversationIdFromPath, extractAntigravityPrompt } from '../src/ingest/antigravity.ts';
import { ClaudeLineParser } from '../src/ingest/claude.ts';
import { CodexLineParser } from '../src/ingest/codex.ts';
import { OpenCodeDbSource } from '../src/ingest/opencode.ts';
import { isInjectedText, toTaskEvent } from '../src/ingest/core.ts';
import type { ExtEvent } from '../src/ingest/core.ts';

const feed = (p: { push(l: string, k: string): ExtEvent[] }, lines: object[]) =>
  lines.flatMap((o, i) => p.push(JSON.stringify(o), 'f.jsonl:' + i * 100));
const types = (evs: ExtEvent[]) => evs.map((e) => e.type);

// ---------- Claude ----------
const SID = '024d25c1-eb9f-4ea6-b393-7be53dbd1624';
const claudeLines = [
  { type: 'queue-operation', sessionId: SID },
  { type: 'user', sessionId: SID, cwd: 'C:\\proje', timestamp: '2026-10-23T19:00:00.000Z', isSidechain: false,
    message: { role: 'user', content: [{ type: 'text', text: '<system-reminder>\ngizli bağlam\n</system-reminder>' }, { type: 'text', text: 'Dosyayı oku' }] } },
  { type: 'assistant', sessionId: SID, timestamp: '2026-10-23T19:00:01.000Z', isSidechain: false,
    message: { id: 'msg_1', stop_reason: 'tool_use', usage: { input_tokens: 10, output_tokens: 5 }, content: [{ type: 'tool_use', id: 'toolu_1', name: 'Read', input: { file_path: 'a.ts' } }] } },
  { type: 'assistant', sessionId: SID, timestamp: '2026-10-23T19:00:01.500Z', isSidechain: true,
    message: { id: 'msg_s', stop_reason: 'end_turn', content: [{ type: 'text', text: 'alt ajan sesi' }] } },
  { type: 'user', sessionId: SID, timestamp: '2026-10-23T19:00:02.000Z', isSidechain: false,
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: [{ type: 'text', text: 'satır1\nsatır2' }] }] } },
  { type: 'assistant', sessionId: SID, timestamp: '2026-10-23T19:00:03.000Z', isSidechain: false,
    message: { id: 'msg_2', stop_reason: 'end_turn', usage: { input_tokens: 20, output_tokens: 7 }, content: [{ type: 'text', text: 'Tamam.' }] } },
  { type: 'user', sessionId: SID, timestamp: '2026-10-23T19:01:00.000Z', isSidechain: false, message: { role: 'user', content: 'ikinci istem' } }
];
const cl = feed(new ClaudeLineParser(), claudeLines);
assert.deepStrictEqual(types(cl), ['task.started', 'tool.invoked', 'usage.updated', 'tool.completed', 'message.delta', 'usage.updated', 'task.completed', 'task.started'], 'claude olay sırası');
assert.strictEqual(cl[0].data.prompt, 'Dosyayı oku', 'sistem bağlamı istemden ayıklanmalı');
assert.strictEqual(cl[0].taskId, 'ext_claude_024d25c1eb_1');
assert.strictEqual(cl[7].taskId, 'ext_claude_024d25c1eb_2', 'her kullanıcı istemi yeni görev');
assert.strictEqual(cl[3].data.output, 'satır1\nsatır2');
assert.ok(!cl.some((e) => JSON.stringify(e.data).includes('alt ajan')), 'alt ajan (sidechain) satırları atlanmalı');
assert.strictEqual(feed(new ClaudeLineParser(() => true), claudeLines).length, 0, 'Observatory zaten kaydettiyse atlanmalı');

// ---------- Codex ----------
const cxHead = [
  { timestamp: '2026-10-24T00:00:00.000Z', type: 'session_meta', payload: { id: '01a16a92-07db-7d02-b188-1e5dcd8e2666', cwd: 'C:\\swt' } },
  { timestamp: '2026-10-24T00:00:00.100Z', type: 'turn_context', payload: { cwd: 'C:\\swt', model: 'gpt-6-astra' } },
  { timestamp: '2026-10-24T00:00:00.200Z', type: 'response_item', payload: { type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'talimat' }] } },
  { timestamp: '2026-10-24T00:00:00.300Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<recommended_plugins>\nliste\n</recommended_plugins>' }] } },
  { timestamp: '2026-10-24T00:00:00.400Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Testi çalıştır' }] } }
];
const cxOk = feed(new CodexLineParser(), [
  ...cxHead,
  { timestamp: '2026-10-24T00:00:01.000Z', type: 'response_item', payload: { type: 'function_call', name: 'shell', call_id: 'c1', arguments: '{"command":"npm test"}' } },
  { timestamp: '2026-10-24T00:00:02.000Z', type: 'response_item', payload: { type: 'function_call_output', call_id: 'c1', output: [{ type: 'input_text', text: 'OK 9 tests' }] } },
  { timestamp: '2026-10-24T00:00:03.000Z', type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Geçti.' }] } },
  { timestamp: '2026-10-24T00:00:03.100Z', type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 100, output_tokens: 9 } } } },
  { timestamp: '2026-10-24T00:00:03.200Z', type: 'event_msg', payload: { type: 'task_complete', last_agent_message: 'Geçti.' } }
]);
assert.deepStrictEqual(types(cxOk), ['task.started', 'tool.invoked', 'tool.completed', 'message.delta', 'usage.updated', 'task.completed'], 'codex olay sırası (enjekte edilen bağlam istem sayılmamalı)');
assert.strictEqual(cxOk[0].data.prompt, 'Testi çalıştır');
assert.deepStrictEqual(cxOk[1].data.input, { command: 'npm test' }, 'arguments JSON olarak çözülmeli');
assert.strictEqual(cxOk[2].data.output, 'OK 9 tests');

const cxLimit = feed(new CodexLineParser(), [
  ...cxHead,
  { timestamp: '2026-10-24T00:00:02.000Z', type: 'event_msg', payload: { type: 'task_complete', error: { message: "You've hit your usage limit. try again at 2:29 AM." } } }
]);
assert.strictEqual(cxLimit[cxLimit.length - 1].type, 'task.failed', 'kota hatası task.failed olmalı');
assert.strictEqual((cxLimit[cxLimit.length - 1].data as any).errorKind, 'rate_limit');

const cxGuardian = feed(new CodexLineParser(), [
  cxHead[0],
  { type: 'event_msg', payload: { type: 'task_started', turn_attribution: { turn_trigger: 'guardian_review' } } },
  ...cxHead.slice(1)
]);
assert.strictEqual(cxGuardian.length, 0, 'koruyucu inceleme alt oturumu atlanmalı');

// ---------- OpenCode (geçici SQLite) ----------
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'obs-oc-'));
const dbPath = path.join(dir, 'opencode.db');
const w = new DatabaseSync(dbPath);
w.exec(`CREATE TABLE session (id TEXT PRIMARY KEY, directory TEXT);
        CREATE TABLE message (id TEXT PRIMARY KEY, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT);
        CREATE TABLE part (id TEXT PRIMARY KEY, message_id TEXT, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT);`);
w.prepare('INSERT INTO session VALUES (?, ?)').run('ses_abcdef123456', 'C:/swt');
const msg = w.prepare('INSERT INTO message VALUES (?, ?, ?, ?, ?)');
const part = w.prepare('INSERT INTO part VALUES (?, ?, ?, ?, ?, ?)');
msg.run('m1', 'ses_abcdef123456', 1, 1, JSON.stringify({ role: 'user' }));
msg.run('m2', 'ses_abcdef123456', 2, 2, JSON.stringify({ role: 'assistant' }));
part.run('p1', 'm1', 'ses_abcdef123456', 1, 1000, JSON.stringify({ type: 'text', text: 'a.txt oku' }));
part.run('p2', 'm2', 'ses_abcdef123456', 2, 2000, JSON.stringify({ type: 'tool', tool: 'read', callID: 'call1', state: { status: 'completed', input: { filePath: 'a.txt' }, output: 'hello' } }));
part.run('p3', 'm2', 'ses_abcdef123456', 3, 3000, JSON.stringify({ type: 'text', text: 'hello', time: { end: 3000 } }));
part.run('p4', 'm2', 'ses_abcdef123456', 4, 4000, JSON.stringify({ type: 'step-finish', reason: 'stop', tokens: { input: 50, output: 3 } }));
w.close();
const oc = new OpenCodeDbSource(() => false, 0, dbPath);
const ocEv = oc.poll();
assert.deepStrictEqual(types(ocEv), ['task.started', 'tool.invoked', 'tool.completed', 'message.delta', 'usage.updated', 'task.completed'], 'opencode olay sırası');
assert.strictEqual(ocEv[0].taskId, 'ext_opencode_sesabcdef1_1');
assert.strictEqual(oc.poll().length, 0, 'ikinci yoklamada yeni olay yok');
oc.close();

// A new user message closes the old turn; multiple text parts are one turn.
const writer = new DatabaseSync(dbPath);
writer.prepare('DELETE FROM part').run();
writer.prepare('DELETE FROM message').run();
for (const [id, time] of [['u1', 5000], ['u2', 6000]] as const) {
  writer.prepare('INSERT INTO message VALUES (?, ?, ?, ?, ?)').run(id, 'ses_abcdef123456', time, time, JSON.stringify({ role: 'user' }));
  writer.prepare('INSERT INTO part VALUES (?, ?, ?, ?, ?, ?)').run(id, id, 'ses_abcdef123456', time, time, JSON.stringify({ type: 'text', text: id }));
}
writer.prepare('INSERT INTO part VALUES (?, ?, ?, ?, ?, ?)').run('u2-extra', 'u2', 'ses_abcdef123456', 6001, 6001, JSON.stringify({ type: 'text', text: 'more' }));
const turns = new OpenCodeDbSource(() => false, 0, dbPath);
const turnEvents = turns.poll();
assert.deepStrictEqual(types(turnEvents), ['task.started', 'task.cancelled', 'task.started']);
assert.strictEqual(turnEvents[0].taskId, turnEvents[1].taskId);
assert.notStrictEqual(turnEvents[1].taskId, turnEvents[2].taskId);
turns.close();
writer.close();

// ---------- OpenCode v2 şeması (session_v2 / session_message) ----------
// OpenCode 2.x eski session/message/part tablolarını dondurup yeni tablolara yazıyor; ingest ikisini de okuyabilmeli.
const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'obs-oc2-'));
const dbPath2 = path.join(dir2, 'opencode.db');
const w2 = new DatabaseSync(dbPath2);
w2.exec(`CREATE TABLE session_v2 (id TEXT PRIMARY KEY, directory TEXT, model TEXT, time_created INTEGER, time_updated INTEGER);
         CREATE TABLE session_message (id TEXT PRIMARY KEY, session_id TEXT, type TEXT, seq INTEGER, time_created INTEGER, time_updated INTEGER, data TEXT);`);
w2.prepare('INSERT INTO session_v2 VALUES (?, ?, ?, ?, ?)').run(
  'ses_v2abcdef123', 'C:/proj', JSON.stringify({ id: 'deepseek-v4.1-flash', providerID: 'opencode-go' }), 1000, 9000);
const sm = w2.prepare('INSERT INTO session_message VALUES (?, ?, ?, ?, ?, ?, ?)');
sm.run('u1', 'ses_v2abcdef123', 'user', 1, 1000, 1000, JSON.stringify({ time: { created: 1000 }, text: 'BG-OC-V2', files: [], agents: [] }));
sm.run('a1', 'ses_v2abcdef123', 'assistant', 2, 2000, 2500, JSON.stringify({
  time: { created: 2000, streamed: 2500 }, agent: 'build', model: { id: 'deepseek-v4.1-flash', providerID: 'opencode-go' },
  finish: 'tool-calls', tokens: { input: 10, output: 5 },
  content: [{ type: 'tool', id: 'call1', name: 'read', state: { status: 'completed', input: { filePath: 'a.txt' }, output: 'hello' } }]
}));
sm.run('a2', 'ses_v2abcdef123', 'assistant', 3, 3000, 4000, JSON.stringify({
  time: { created: 3000, streamed: 4000, completed: 4500 }, model: { id: 'deepseek-v4.1-flash', providerID: 'opencode-go' },
  finish: 'stop', tokens: { input: 20, output: 6 }, content: [{ type: 'text', text: 'bitti' }]
}));
sm.run('i1', 'ses_v2abcdef123', 'idle', 4, 5000, 5000, JSON.stringify({ time: { created: 5000 }, outcome: 'succeeded' }));
w2.close();

const oc2 = new OpenCodeDbSource(() => false, 0, dbPath2);
const v2Ev = oc2.poll();
assert.deepStrictEqual(
  types(v2Ev),
  ['task.started', 'usage.updated', 'tool.invoked', 'tool.completed', 'usage.updated', 'message.delta', 'task.completed'],
  'opencode v2 olay sırası'
);
assert.strictEqual(v2Ev[0].taskId, 'ext_opencode_sesv2abcde_1', 'v2 görev kimliği');
assert.strictEqual((v2Ev[0].data as any).prompt, 'BG-OC-V2');
assert.strictEqual((v2Ev[0].data as any).cwd, 'C:/proj', 'v2 proje dizini session_v2.directory');
assert.strictEqual((v2Ev[0].data as any).model, 'opencode-go/deepseek-v4.1-flash', 'v2 model kimliği');
assert.strictEqual(oc2.poll().length, 0, 'v2 ikinci yoklamada yeni olay yok');
// Canlı akış: v2 geri doldurma tükendikten sonra yalnızca yeni satırlar okunur.
const w3 = new DatabaseSync(dbPath2);
w3.prepare('INSERT INTO session_message VALUES (?, ?, ?, ?, ?, ?, ?)').run(
  'u2', 'ses_v2abcdef123', 'user', 5, 10000, 10000, JSON.stringify({ time: { created: 10000 }, text: 'yeni tur', files: [], agents: [] }));
w3.close();
const liveEv = oc2.poll();
assert.deepStrictEqual(types(liveEv), ['task.started'], 'v2 canlı tur başlangıcı');
assert.strictEqual(liveEv[0].taskId, 'ext_opencode_sesv2abcde_2');
oc2.close();

// Missing terminal events use latest activity, not task creation time.
const staleStore = new SqliteStore(':memory:');
const reapNow = Date.now();
const add = (taskId: string, timestamp: number, type: ExtEvent['type'] = 'task.started', pid?: number) =>
  staleStore.recordEvent(toTaskEvent({ taskId, sessionId: 'synthetic', agent: 'opencode', type, data: {}, ts: timestamp, seed: `${taskId}:${timestamp}:${type}` }), pid);
add('stale', reapNow - 400000);
add('active', reapNow - 400000);
add('active', reapNow, 'message.delta');
add('alive', reapNow, 'task.started', process.pid);
add('done', reapNow - 400000);
add('done', reapNow - 399000, 'task.completed');
const revisionBefore = staleStore.getTaskRevision();
assert.strictEqual(staleStore.reapStaleTasks(), 1);
assert.strictEqual(staleStore.getTask('stale')?.status, 'cancelled');
assert.strictEqual(staleStore.getTask('stale')?.error, 'Oturum sonlandı / zaman aşımı');
assert.ok(staleStore.getTask('stale')!.durationMs >= 400000);
assert.strictEqual(staleStore.getEvents('stale').at(-1)?.type, 'task.cancelled');
assert.notStrictEqual(staleStore.getTaskRevision(), revisionBefore);
assert.strictEqual(staleStore.reapStaleTasks(), 0);
assert.strictEqual(staleStore.getTask('active')?.status, 'running');
assert.strictEqual(staleStore.getTask('alive')?.status, 'running');
assert.strictEqual(staleStore.getTask('done')?.status, 'completed');
assert.throws(() => staleStore.reapStaleTasks(-1), RangeError);
// ESRCH cancels immediately; EPERM must not be interpreted as process death.
const originalKill = process.kill;
try {
  process.kill = (() => { throw Object.assign(new Error('denied'), { code: 'EPERM' }); }) as typeof process.kill;
  assert.strictEqual(staleStore.reapStaleTasks(), 0);
  process.kill = (() => { throw Object.assign(new Error('gone'), { code: 'ESRCH' }); }) as typeof process.kill;
  assert.strictEqual(staleStore.reapStaleTasks(), 1);
  assert.strictEqual(staleStore.getTask('alive')?.status, 'cancelled');
} finally { process.kill = originalKill; }

// ---------- Antigravity (agy) ----------
const AGY_SID = 'f2594543-f830-4347-be57-5c5aa15a4450';
const agyLines = [
  { type: 'USER_INPUT', content: 'Testleri çalıştır', cwd: 'C:\\agy-proje', timestamp: '2026-10-28T10:00:00.000Z' },
  { type: 'PLANNER_RESPONSE', timestamp: '2026-10-28T10:00:01.000Z', input_tokens: 12, output_tokens: 3,
    content: 'Testleri başlatıyorum.', tool_calls: [{ id: 't1', name: 'run_command', args: { CommandLine: 'npm test' } }] },
  { type: 'GENERIC', timestamp: '2026-10-28T10:00:02.000Z', tool_use_id: 't1', content: 'OK 40 tests' },
  { type: 'PLANNER_RESPONSE', timestamp: '2026-10-28T10:00:03.000Z', input_tokens: 20, output_tokens: 5, content: 'Bitti.' }
];
const ag = feed(new AntigravityLineParser(() => false, AGY_SID), agyLines);
assert.deepStrictEqual(types(ag), ['task.started', 'tool.invoked', 'usage.updated', 'message.delta', 'tool.completed', 'usage.updated', 'message.delta', 'task.completed'], 'agy olay sırası');
assert.strictEqual(ag[0].data.prompt, 'Testleri çalıştır');
assert.strictEqual(ag[0].data.cwd, 'C:\\agy-proje');
assert.strictEqual(ag[0].data.model, 'gemini-3.8-flash');
assert.deepStrictEqual(ag[1].data.input, { CommandLine: 'npm test' }, 'tool.args aynen aktarılmalı');
assert.strictEqual(ag[4].data.toolUseId, 't1');
assert.strictEqual(ag[4].data.output, 'OK 40 tests');
assert.strictEqual((ag[2].data as any).input_tokens, 12);
assert.strictEqual(conversationIdFromPath('C:\\brain\\' + AGY_SID + '\\.system_generated\\logs\\transcript.jsonl'), AGY_SID, 'oturum kimliği yoldan çıkarılmalı');
assert.strictEqual(feed(new AntigravityLineParser(() => true, AGY_SID), agyLines).length, 0, 'agy yönetilen görev atlanmalı');
assert.strictEqual(
  extractAntigravityPrompt('<USER_REQUEST>Dosyayı düzelt</USER_REQUEST>\n<ADDITIONAL_METADATA>{"x":1}</ADDITIONAL_METADATA>'),
  'Dosyayı düzelt',
  'USER_REQUEST etiketi temizlenmeli'
);
const wrapped = feed(new AntigravityLineParser(() => false, AGY_SID), [
  { type: 'USER_INPUT', content: '<USER_REQUEST>Merhaba</USER_REQUEST>', timestamp: '2026-10-28T11:00:00.000Z' }
]);
assert.strictEqual(wrapped.length, 1, 'USER_REQUEST sarmalı kullanıcı istemi atlanmamalı');
assert.strictEqual(wrapped[0].data.prompt, 'Merhaba');

// ---------- Tekrar yazma güvenliği ve enjekte metin ----------
const mem = new SqliteStore(':memory:');
for (let round = 0; round < 2; round++) cl.forEach((e) => mem.recordEvent(toTaskEvent(e)));
assert.strictEqual(mem.getEvents('ext_claude_024d25c1eb_1').length, 7, 'aynı satır iki kez yazılmamalı');
assert.strictEqual(mem.getTask('ext_claude_024d25c1eb_1')?.status, 'completed');
assert.ok(isInjectedText('<recommended_plugins>\nx\n</recommended_plugins>'), 'etiketli bağlam bloğu enjekte sayılmalı');
assert.ok(!isInjectedText('Normal bir istem'), 'normal istem enjekte sayılmamalı');
assert.ok(isInjectedText('[Image: source: C:/Users/x/1.png]'), 'ekran görüntüsü yol satırı yeni istem sayılmamalı');
assert.ok(!isInjectedText('<USER_REQUEST>merhaba</USER_REQUEST>'), 'Antigravity kullanıcı istemi enjekte sayılmamalı');

// Verify camelCase usage normalization reaches SqliteStore for claude, codex, and opencode
assert.strictEqual(mem.getTask('ext_claude_024d25c1eb_1')?.usage.inputTokens, 20, 'claude ingest usage.inputTokens');
assert.strictEqual(mem.getTask('ext_claude_024d25c1eb_1')?.usage.outputTokens, 7, 'claude ingest usage.outputTokens');
cxOk.forEach((e) => mem.recordEvent(toTaskEvent(e)));
assert.strictEqual(mem.getTask('ext_codex_01a16a9207_1')?.usage.inputTokens, 100, 'codex ingest usage.inputTokens');
assert.strictEqual(mem.getTask('ext_codex_01a16a9207_1')?.usage.outputTokens, 9, 'codex ingest usage.outputTokens');
ocEv.forEach((e) => mem.recordEvent(toTaskEvent(e)));
assert.strictEqual(mem.getTask('ext_opencode_sesabcdef1_1')?.usage.inputTokens, 50, 'opencode ingest usage.inputTokens');
assert.strictEqual(mem.getTask('ext_opencode_sesabcdef1_1')?.usage.outputTokens, 3, 'opencode ingest usage.outputTokens');
console.log('✔ ingest: claude / codex (kota hatası dahil) / opencode / antigravity ayrıştırma, tekrar yazma güvenliği');
