// web/session terminal: oturum devam komutu haritası, kimlik doğrulaması ve uç kapıları
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startWeb, terminalAttachCommand } from '../server/web.ts';
import { SqliteStore } from '../../src/core/sqlite_store.ts';
import { createEvent } from '../../src/core/types.ts';

// motor başına sabit komut: süreç attach değil, aynı oturuma yeni istemci
assert.deepStrictEqual(terminalAttachCommand('opencode', 'ses_e5f011542ffe'), { bin: 'opencode', args: ['-s', 'ses_e5f011542ffe'] });
assert.deepStrictEqual(terminalAttachCommand('claude', '6ae90fd3-3b94'), { bin: 'claude', args: ['--resume', '6ae90fd3-3b94'] });
assert.deepStrictEqual(terminalAttachCommand('codex', 'thr_123'), { bin: 'codex', args: ['resume', 'thr_123'] });

// büyük/küçük harf ve boşluk toleransı
assert.deepStrictEqual(terminalAttachCommand(' OpenCode ', ' ses_1 '), { bin: 'opencode', args: ['-s', 'ses_1'] });

// oturum devamı olmayan motorlar kabuk açar (null → endpoint düz terminal)
for (const agent of ['agy', 'cline', 'commandcode', 'lmstudio', '']) {
  assert.strictEqual(terminalAttachCommand(agent, 'ses_1'), null, 'desteklenmeyen motor: ' + agent);
}

// kimlik doğrulaması: kabuk metakarakteri, boşluk, aşırı uzunluk reddedilir
for (const bad of ['', ' ', 'a b', 'ses_1;rm -rf /', 'ses_1&&calc', 'x'.repeat(129), 'ses_1\nwhoami', 'ses_1|whoami']) {
  assert.strictEqual(terminalAttachCommand('opencode', bad), null, 'geçersiz kimlik kabul edildi: ' + JSON.stringify(bad));
}
assert.strictEqual(terminalAttachCommand('opencode', undefined as unknown as string), null);

// --- uç kapıları: geçersiz istek hiçbir süreç doğurmadan reddedilir ---
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'obs-term-'));
const root = path.join(dir, 'GitHub');
fs.mkdirSync(path.join(root, 'proj'), { recursive: true });
const PORT = 18970 + Math.floor(Math.random() * 9);
const TOKEN = 'b'.repeat(48);
const dbPath = path.join(dir, 'test.sqlite');
const writer = new SqliteStore(dbPath);
writer.recordEvent(createEvent({ taskId: 'task_seed', agent: 'opencode', type: 'task.started', data: { prompt: 'x' } }));
const { server } = startWeb({
  port: PORT, dbPath, roots: [root], configPath: path.join(dir, 'web.json'),
  token: TOKEN, pollMs: 50, ingest: false, runner: { startTask: () => ({ taskId: 't', promise: Promise.resolve() }) }
});
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${PORT}`;
const post = (body: unknown, headers: Record<string, string> = {}) => fetch(base + '/api/session/terminal', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-observatory-token': TOKEN, ...headers },
  body: JSON.stringify(body)
});
try {
  const noToken = await post({ sessionId: 'ses_1', agent: 'opencode' }, { 'x-observatory-token': 'yanlis' });
  assert.strictEqual(noToken.status, 403, 'jetonsuz istek 403: ' + noToken.status + ' ' + (await noToken.text()).slice(0, 120));

  const badSession = await post({ sessionId: 'ses_1; calc', agent: 'opencode' });
  assert.strictEqual(badSession.status, 400, 'kabuk metakarakteri 400');
  assert.strictEqual((await badSession.json() as any).code, 'bad_session');

  const badCwd = await post({ sessionId: 'ses_1', agent: 'opencode', cwd: path.join(os.homedir(), 'AppData') });
  assert.strictEqual(badCwd.status, 400, 'izinli kök dışı klasör 400');
  assert.strictEqual((await badCwd.json() as any).code, 'cwd_forbidden');
} finally {
  await new Promise((r) => server.close(r));
  writer.close();
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows: dosya tanıtıcısı geç kapanabilir */ }
}

// --- web/terminal.js istemci yarışı ve i18n sınaması ---
{
  const makeNode = () => ({
    id: '', className: '', textContent: '', hidden: false, onclick: null as any,
    classList: { add: () => {}, remove: () => {} },
    children: [] as any[],
    appendChild(c: any) { this.children.push(c); },
    replaceChildren() { this.children = []; },
    querySelector(sel: string) {
      if (!this._q) this._q = {
        '.obs-term-body': makeNode(),
        '.obs-term-title': makeNode(),
        '.obs-term-meta': makeNode(),
        '[data-act="kill"]': makeNode(),
        '[data-act="close"]': makeNode()
      } as Record<string, any>;
      return this._q[sel] || null;
    },
    _q: null as any,
    set innerHTML(_v: string) {}
  });
  const panel = makeNode();
  const killed: string[] = [];
  const openResolvers: Array<(v: any) => void> = [];
  const wsUrls: string[] = [];
  const origWin = (globalThis as any).window;
  const origDoc = (globalThis as any).document;
  const origLoc = (globalThis as any).location;
  const origFetch = globalThis.fetch;
  const origWs = (globalThis as any).WebSocket;
  try {
    (globalThis as any).document = {
      querySelector: () => ({ content: 'tok' }),
      getElementById: (id: string) => (id === 'obsTerm' ? panel : null),
      createElement: () => makeNode(),
      body: { appendChild: () => {} }
    };
    (globalThis as any).location = { protocol: 'http:', host: '127.0.0.1:8788' };
    (globalThis as any).WebSocket = class { constructor(url: string) { wsUrls.push(url); } };
    (globalThis as any).window = {
      ObsI18n: { t: (k: string) => (k === 'term.kill' ? 'stop' : k) },
      Terminal: class { cols = 80; rows = 24; loadAddon() {} open() {} onData() {} dispose() {} },
      FitAddon: { FitAddon: class { fit() {} } }
    };
    globalThis.fetch = (async (url: string, init: any) => {
      if (url === '/api/terminal/open') {
        return await new Promise((r) => openResolvers.push((data) => r({ ok: true, json: async () => data })));
      }
      if (url === '/api/terminal/kill') {
        killed.push(JSON.parse(init.body).termId);
        return { ok: true, json: async () => ({ ok: true }) } as any;
      }
      return { ok: true, json: async () => ({}) } as any;
    }) as any;

    const vm = await import('node:vm');
    vm.runInThisContext(fs.readFileSync(path.resolve('web/public/terminal.js'), 'utf8'));
    const ObsTerminal = (globalThis as any).window.ObsTerminal;
    const p1 = ObsTerminal.open({ agent: 'codex', sessionId: 's1' });
    const p2 = ObsTerminal.open({ agent: 'codex', sessionId: 's2' });
    assert.strictEqual(openResolvers.length, 2);
    openResolvers[0]({ id: 'pty-1', agent: 'codex', cwd: '/tmp' });
    openResolvers[1]({ id: 'pty-2', agent: 'codex', cwd: '/tmp' });
    await Promise.all([p1, p2]);

    assert.strictEqual(panel.querySelector('[data-act="kill"]').textContent, 'stop', 'ObsI18n term.kill kullanılmalı');
    assert.deepStrictEqual(killed, ['pty-1'], 'yarışan ilk PTY kapatılmalı');
    assert.strictEqual(wsUrls.length, 1, 'yalnızca güncel oturum WebSocket bağlamalı');
    assert.ok(wsUrls[0].includes('pty-2'));
  } finally {
    (globalThis as any).window = origWin;
    (globalThis as any).document = origDoc;
    (globalThis as any).location = origLoc;
    globalThis.fetch = origFetch;
    (globalThis as any).WebSocket = origWs;
  }
}

console.log('web_terminal: ok');
