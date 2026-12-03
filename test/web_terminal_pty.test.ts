// Tarayıcı içi terminal: uçtan uca (HTTP open -> WS -> PTY -> çıktı -> kill) ve güvenlik kapıları.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startWeb } from '../src/commands/web.ts';
import { createTerminalHub, TerminalError } from '../src/commands/web_terminal.ts';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { createEvent } from '../src/core/types.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'obs-pty-'));
const root = path.join(dir, 'GitHub');
fs.mkdirSync(path.join(root, 'proj'), { recursive: true });
const dbPath = path.join(dir, 'test.sqlite');
const writer = new SqliteStore(dbPath);
writer.recordEvent(createEvent({ taskId: 'task_seed', agent: 'opencode', type: 'task.started', data: { prompt: 'x' } }));
writer.close();
const PORT = 18990 + Math.floor(Math.random() * 9);
const TOKEN = 'c'.repeat(48);

const { server } = startWeb({
  port: PORT, dbPath, roots: [root], configPath: path.join(dir, 'web.json'),
  token: TOKEN, pollMs: 50, ingest: false,
  runner: { startTask: () => ({ taskId: 't', promise: Promise.resolve() }) }
} as any);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${PORT}`;

const post = (p: string, body: unknown, headers: Record<string, string> = { 'x-observatory-token': TOKEN }) =>
  fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

// 1. Jeton olmadan açılmaz
const noToken = await post('/api/terminal/open', { cwd: root }, {});
assert.strictEqual(noToken.status, 403);

// 2. İzinli kök dışındaki klasör reddedilir
const outside = await post('/api/terminal/open', { cwd: os.tmpdir() });
assert.strictEqual(outside.status, 400);

// 3. Aç -> WS ile bağlan -> komut yaz -> çıktı gör -> resize -> kill
const opened = await post('/api/terminal/open', { cwd: path.join(root, 'proj'), cols: 100, rows: 24 });
assert.strictEqual(opened.status, 200, 'terminal açılamadı');
const info = await opened.json() as any;
assert.match(info.id, /^term_[a-f0-9]{12}$/);
assert.strictEqual(info.agent, 'shell');

const { WebSocket } = await import('ws');

// 3b. Yabancı Origin reddedilir (cross-site WebSocket hijacking)
const badOrigin = new WebSocket(`ws://127.0.0.1:${PORT}/api/terminal/ws?termId=${info.id}&token=${TOKEN}`, { origin: 'http://evil.example' });
const badOriginStatus = await new Promise<number>((resolve, reject) => {
  badOrigin.on('unexpected-response', (_req: any, res: any) => resolve(res.statusCode));
  badOrigin.on('open', () => reject(new Error('yabancı Origin kabul edildi')));
  badOrigin.on('error', () => undefined);
});
assert.strictEqual(badOriginStatus, 403);

const ws = new WebSocket(`ws://127.0.0.1:${PORT}/api/terminal/ws?termId=${info.id}&token=${TOKEN}`, { origin: `http://127.0.0.1:${PORT}` });
let output = '';
const sawOutput = new Promise<void>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('PTY çıktısı gelmedi: ' + JSON.stringify(output.slice(-200)))), 15000);
  ws.on('message', (raw: any) => {
    const msg = JSON.parse(String(raw));
    if (msg.t === 'o') {
      output += msg.d;
      if (output.includes('PTY_E2E_OK')) {
        clearTimeout(timer);
        resolve();
      }
    }
  });
  ws.on('error', (err: any) => { clearTimeout(timer); reject(err); });
});
await new Promise((r) => ws.once('open', r));
ws.send(JSON.stringify({ t: 'r', c: 90, r: 20 }));
ws.send(JSON.stringify({ t: 'i', d: 'echo PTY_E2E_OK\r\n' }));
await sawOutput;

// 4. Kill ucu oturumu kapatır
const killed = await post('/api/terminal/kill', { termId: info.id });
assert.strictEqual(killed.status, 200);
assert.strictEqual((await killed.json() as any).ok, true);
await new Promise((r) => setTimeout(r, 150));

// 5. Geçersiz kimlikler reddedilir (enjeksiyon denemesi dahil)
for (const bad of ['', 'term_ZZZ', 'term_1;rm -rf /', '../etc']) {
  const r = await post('/api/terminal/kill', { termId: bad });
  assert.strictEqual(r.status, 400, 'geçersiz kimlik kabul edildi: ' + bad);
}

// 6. Hub: kapalıyken ve kök dışındayken hata kodu döner
process.env.OBS_TERMINAL = '0';
const offHub = createTerminalHub({ attach: () => null, allowedDir: () => true, tokenOk: () => true });
await assert.rejects(() => offHub.open({ cwd: root }), (err: any) => err instanceof TerminalError && err.status === 403);
offHub.close();
delete process.env.OBS_TERMINAL;

const strictHub = createTerminalHub({ attach: () => null, allowedDir: () => false, tokenOk: () => true });
await assert.rejects(() => strictHub.open({ cwd: root }), (err: any) => err.code === 'cwd_not_allowed');
strictHub.close();

ws.close();
await new Promise((r) => server.close(r));
console.log('web_terminal_pty: 7/7 test gecti');
