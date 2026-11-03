import test from 'node:test';
import assert from 'node:assert/strict';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { EventStore } from '../src/core/event_store.ts';
import { ClineAdapter } from '../src/adapters/cline_adapter.ts';

// Gerçek `cline ... --json` çıktısından alınmış satırlar (3.0.74).
const FRAMES = [
  '{"ts":"2026-11-02T23:18:11.038Z","type":"hook_event","hookEventName":"agent_start","agentId":"agent_79d6","taskId":"conv_1793661491033_0iof2i4","parentAgentId":null}',
  '{"ts":"2026-11-02T23:18:11.041Z","type":"agent_event","event":{"type":"iteration_start","iteration":1}}',
  '{"ts":"2026-11-02T23:18:12.647Z","type":"agent_event","event":{"type":"usage","inputTokens":10598,"outputTokens":53,"cacheReadTokens":0,"cacheWriteTokens":0,"cost":0,"reasoningTokenCount":23,"totalInputTokens":10598,"totalOutputTokens":53,"totalCacheReadTokens":0,"totalCost":0}}',
  '{"ts":"2026-11-02T23:18:12.656Z","type":"agent_event","event":{"type":"content_start","contentType":"tool","toolCallId":"call-84ff","toolName":"read_files","input":{"files":[{"path":"note.txt"}]}}}',
  '{"ts":"2026-11-02T23:18:12.667Z","type":"agent_event","event":{"type":"content_end","contentType":"tool","toolCallId":"call-84ff","toolName":"read_files","output":[{"query":"note.txt","result":"1 | MERHABA-42","success":true}]}}',
  '{"ts":"2026-11-02T23:18:15.850Z","type":"agent_event","event":{"type":"content_start","contentType":"text","text":"MERHABA-"}}',
  '{"ts":"2026-11-02T23:18:15.866Z","type":"agent_event","event":{"type":"content_start","contentType":"text","text":"42"}}',
  '{"ts":"2026-11-02T23:18:15.893Z","type":"agent_event","event":{"type":"content_end","contentType":"text","text":"MERHABA-42"}}',
  '{"ts":"2026-11-02T23:18:15.900Z","type":"agent_event","event":{"type":"done","reason":"completed","text":"MERHABA-42","iterations":2}}',
  '{"ts":"2026-11-02T23:18:16.212Z","type":"run_result","finishReason":"completed","iterations":2,"usage":{"inputTokens":21309,"outputTokens":61},"text":"MERHABA-42","model":{"id":"cline-free/nemotron-3.5-super-vl","provider":"cline"}}'
];

test('cline adapter: argv (plan/model/effort/session) ve JSON akışı olaylara doğru çevrilir', () => {
  const previous = process.env.CLINE_BIN;
  process.env.CLINE_BIN = process.execPath;
  const sqlite = new SqliteStore(':memory:');
  const store = new EventStore({ sqliteStore: sqlite });
  const adapter = new ClineAdapter();
  try {
    const built = adapter.buildCommand({
      prompt: 'note.txt ne diyor?',
      cwd: process.cwd(),
      sandbox: 'read-only',
      model: 'cline-free/nemotron-3.5-super-vl',
      effort: 'max',
      sessionId: '1793661489682_xrsvb'
    });
    assert.equal(built.exe, process.execPath);
    assert.equal(built.args[0], 'note.txt ne diyor?');
    assert.ok(built.args.includes('--json'));
    assert.ok(built.args.includes('--plan'), 'salt okuma plan moduna eşlenmeli');
    assert.ok(built.args.includes('--model'));
    assert.equal(built.args[built.args.indexOf('--model') + 1], 'cline-free/nemotron-3.5-super-vl');
    assert.equal(built.args[built.args.indexOf('--thinking') + 1], 'xhigh', 'max -> xhigh');
    assert.equal(built.args[built.args.indexOf('--id') + 1], '1793661489682_xrsvb');

    const taskId = 'task_cline_test';
    for (const line of FRAMES) adapter.handleStdoutLine(line, taskId, store);

    const events = store.getEvents(taskId);
    const text = events.filter((e) => e.type === 'message.delta').map((e) => e.data.text).join('');
    assert.equal(text, 'MERHABA-42', 'content_end metni tekrar yazılmamalı');

    const invoked = events.filter((e) => e.type === 'tool.invoked');
    assert.equal(invoked.length, 1);
    assert.equal(invoked[0].data.name, 'read_files');
    assert.deepEqual(invoked[0].data.input, { files: [{ path: 'note.txt' }] });

    const completed = events.filter((e) => e.type === 'tool.completed');
    assert.equal(completed.length, 1);
    assert.match(String(completed[0].data.result), /MERHABA-42/);

    const usage = events.filter((e) => e.type === 'usage.updated');
    assert.equal(usage.length, 1);
    assert.equal(usage[0].data.usage.inputTokens, 10598);
    assert.equal(usage[0].data.usage.outputTokens, 53);
    assert.equal(usage[0].data.usage.reasoningTokens, 23);

    // run_result tekrar metin basmamalı: yalnızca iki gerçek parça (content_end tekrarı yok).
    assert.equal(events.filter((e) => e.type === 'message.delta').length, 2);
  } finally {
    if (previous === undefined) delete process.env.CLINE_BIN;
    else process.env.CLINE_BIN = previous;
    sqlite.close();
  }
});
