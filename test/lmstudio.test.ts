// LM Studio: yerel OpenAI uyumlu sunucu sonda/akış testleri (ağ yok — sahte fetch ya da yerel test sunucusu).
import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { EventStore } from '../src/core/event_store.ts';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { AgentRunner } from '../src/runtime/agent_runner.ts';
import { chatLmStudio, lmModelLabel, probeLmStudio } from '../src/core/lmstudio.ts';

const jsonRes = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

test('probeLmStudio: yüklü modelleri etiketleriyle listeler', async () => {
  const st = await probeLmStudio({ fetchImpl: async () => jsonRes({ data: [{ id: 'qwen3.5-4b' }, { id: 'text-embedding' }] }) });
  assert.equal(st.up, true);
  assert.deepEqual(st.models.map((m) => m.id), ['qwen3.5-4b', 'text-embedding']);
  assert.equal(st.models[0].label, 'Qwen3.5 4B');
  assert.match(st.baseUrl, /^http:\/\/127\.0\.0\.1:1234\/v1$/);
});

test('probeLmStudio: sunucu kapalıyken fırlatmaz, error döner', async () => {
  const st = await probeLmStudio({ fetchImpl: async () => { throw new Error('ECONNREFUSED'); } });
  assert.equal(st.up, false);
  assert.deepEqual(st.models, []);
  assert.match(String(st.error), /ECONNREFUSED/);
});

test('lmModelLabel: gguf uzantısını atar, 4b → 4B', () => {
  assert.equal(lmModelLabel('qwen3.5-4b.gguf'), 'Qwen3.5 4B');
});

test('chatLmStudio: SSE parçalarını birleştirir ve onDelta çağırır', async () => {
  const enc = new TextEncoder();
  const chunks = [
    'data: {"choices":[{"delta":{"content":"Mer"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"haba"}}]}\n\ndata: [DONE]\n\n'
  ];
  let i = 0;
  const body = { getReader: () => ({ read: async () => (i < chunks.length ? { done: false, value: enc.encode(chunks[i++]) } : { done: true, value: undefined }) }) };
  const seen: string[] = [];
  const res = await chatLmStudio({ model: 'qwen3.5-4b', prompt: 'selam', fetchImpl: async () => ({ ok: true, status: 200, body }), onDelta: (t) => seen.push(t) });
  assert.equal(res.text, 'Merhaba');
  assert.deepEqual(seen, ['Mer', 'haba']);
});

test('AgentRunner lmstudio: yerel sunucu akışını göreve yazar (süreç yok)', async () => {
  const srv = http.createServer((req, res) => {
    if (req.url && req.url.endsWith('/models')) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'qwen3.5-4b' }] }));
      return;
    }
    if (req.url && req.url.endsWith('/chat/completions')) {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('data: {"choices":[{"delta":{"content":"OK"}}]}\n\n');
      res.end('data: [DONE]\n\n');
      return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const base = `http://127.0.0.1:${(srv.address() as any).port}/v1`;
  const prev = process.env.OBS_LMSTUDIO_URL;
  process.env.OBS_LMSTUDIO_URL = base;
  try {
    const store = new EventStore({ sqliteStore: new SqliteStore(':memory:') });
    const runner = new AgentRunner(store);
    const desc = await runner.getAdapter('lmstudio')!.probe(true);
    assert.equal(desc.isAvailable, true);
    assert.deepEqual(desc.supportedModels, ['qwen3.5-4b']);
    const summary = await runner.runTask({ agent: 'lmstudio', prompt: 'selam', model: 'qwen3.5-4b', repoLease: 'off' });
    assert.equal(summary.status, 'completed');
    assert.equal(summary.assistantText, 'OK');
    assert.equal(summary.agent, 'lmstudio');
  } finally {
    if (prev === undefined) delete process.env.OBS_LMSTUDIO_URL;
    else process.env.OBS_LMSTUDIO_URL = prev;
    await new Promise<void>((r) => srv.close(() => r()));
  }
});
