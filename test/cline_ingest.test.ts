import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ClineSessionSource, clineUserText } from '../src/ingest/cline.ts';

function writeSession(root: string, id: string, meta: Record<string, unknown>, messages: unknown[]): void {
  const dir = path.join(root, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify({ session_id: id, ...meta }, null, 1));
  fs.writeFileSync(path.join(dir, id + '.messages.json'), JSON.stringify(messages, null, 1));
}

test('cline ingest: oturum dosyalarından olay üretir, tekrar yazmaz', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cline-ingest-'));
  try {
    const now = Date.now();
    writeSession(root, '1793661489682_xrsvb', {
      cwd: 'C:\\projeler\\demo',
      prompt: '<user_input mode="act">note.txt ne diyor?</user_input>',
      model: 'cline-free/nemotron-3.5-super-vl',
      status: 'completed',
      started_at: now - 5000,
      ended_at: now - 1000
    }, [
      { id: 'm1', role: 'user', content: [{ type: 'text', text: '<user_input mode="act">note.txt ne diyor?</user_input>' }], ts: now - 5000 },
      { id: 'm2', role: 'assistant', content: [{ type: 'tool_use', id: 'call-1', name: 'read_files', input: { files: [{ path: 'note.txt' }] } }], ts: now - 4000, metrics: { inputTokens: 100, outputTokens: 10, cacheReadTokens: 5 } },
      { id: 'm3', role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call-1', name: 'read_files', content: [{ result: 'MERHABA-42', success: true }] }], ts: now - 3500 },
      { id: 'm4', role: 'assistant', content: [{ type: 'text', text: 'MERHABA-42' }], ts: now - 3000 }
    ]);

    const source = new ClineSessionSource({ dir: root, activeMinutes: 30, backfill: true });
    const events = source.poll();
    const types = events.map((e) => e.type);
    assert.deepEqual(types, ['task.started', 'tool.invoked', 'usage.updated', 'tool.completed', 'message.delta', 'task.completed']);
    assert.equal(events[0].agent, 'cline');
    assert.equal(events[0].data.prompt, 'note.txt ne diyor?');
    assert.equal(events[0].data.cwd, 'C:\\projeler\\demo');
    assert.equal(events[1].data.name, 'read_files');
    assert.match(String(events[3].data.result), /MERHABA-42/);
    assert.equal(events[4].data.text, 'MERHABA-42');
    assert.ok(events.every((e) => e.taskId.startsWith('ext_cline_')), 'görev kimliği ext_cline_ ile başlar');

    // Aynı dosya tekrar okunur: yeni olay yok.
    assert.deepEqual(source.poll(), []);

    // Yeni mesaj eklenirse yalnızca o yazılır.
    const msgsPath = path.join(root, '1793661489682_xrsvb', '1793661489682_xrsvb.messages.json');
    const messages = JSON.parse(fs.readFileSync(msgsPath, 'utf8'));
    messages.push({ id: 'm5', role: 'assistant', content: [{ type: 'text', text: 'ek yanıt' }], ts: now });
    fs.writeFileSync(msgsPath, JSON.stringify(messages));
    const delta = source.poll();
    assert.deepEqual(delta.map((e) => e.type), ['message.delta']);
    assert.equal(delta[0].data.text, 'ek yanıt');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('cline ingest: Observatory kendi başlattığı oturumu atlar', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cline-ingest-managed-'));
  try {
    const now = Date.now();
    writeSession(root, 'sess-managed', {
      cwd: 'C:\\projeler\\demo',
      prompt: '<user_input mode="act">kendi görevim</user_input>',
      status: 'completed',
      started_at: now - 2000,
      ended_at: now - 1000
    }, [
      { id: 'x1', role: 'user', content: [{ type: 'text', text: '<user_input mode="act">kendi görevim</user_input>' }], ts: now - 2000 },
      { id: 'x2', role: 'assistant', content: [{ type: 'text', text: 'tamam' }], ts: now - 1500 }
    ]);

    const source = new ClineSessionSource({ dir: root, backfill: true, isManaged: (agent, prompt) => agent === 'cline' && prompt === 'kendi görevim' });
    assert.deepEqual(source.poll(), [], 'Observatory görevi Tier 3 kaydı üretmemeli');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('cline ingest: kullanıcı metni sarmaldan temizlenir', () => {
  assert.equal(clineUserText('<user_input mode="act">merhaba</user_input>'), 'merhaba');
  assert.equal(clineUserText('  düz metin  '), 'düz metin');
});
