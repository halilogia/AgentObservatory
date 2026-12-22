// web/public/sessions.js + web/server/web_sessions.ts: TUI/terminal oturumunun web sohbetine dönüşmesi
import assert from 'node:assert';
import fs from 'node:fs';
import '../public/sessions.js';
import { groupSessions, sessionEvents, subagentsOf } from '../server/web_sessions.ts';

const NOW = 2_000_000_000;
// 1) oturum listesi: satırlar yeniden eskiye; başlık en eski istemden, canlılık saat sınırıyla
const rows = [
  { task_id: 't3', session_id: 'S1', agent: 'claude', model: 'sonnet', status: 'running', prompt: 'üçüncü', start_time: NOW - 1000, end_time: null },
  { task_id: 't2', session_id: 'S1', agent: 'claude', model: 'sonnet', status: 'completed', prompt: 'ikinci', start_time: NOW - 5000, end_time: NOW - 4000 },
  { task_id: 't1', session_id: 'S1', agent: 'claude', model: 'sonnet', status: 'completed', prompt: 'ilk istem', start_time: NOW - 9000, end_time: NOW - 8000 },
  { task_id: 'o1', session_id: 'S2', agent: 'codex', model: 'gpt', status: 'running', prompt: 'eski', start_time: NOW - 3 * 3600_000, end_time: null }
];
const list = groupSessions(rows, NOW);
assert.strictEqual(list.length, 2);
assert.deepStrictEqual([list[0].id, list[0].turns, list[0].title, list[0].running], ['S1', 3, 'ilk istem', true]);
assert.strictEqual(list[1].running, false, 'bir saatten eski çalışıyor kaydı canlı sayılmaz');

// 2) olay süzme: son tur dışındaki / 1 sn'den kısa iptaller ve oturum dışı görevler atılır
const tasks = [{ task_id: 'a', start_time: 1000 }, { task_id: 'b', start_time: 5000 }];
const raw = [
  { task_id: 'a', type: 'task.started', data: '{"prompt":"merhaba"}', timestamp: 1000 },
  { task_id: 'a', type: 'task.cancelled', data: '{}', timestamp: 1100 },
  { task_id: 'zzz', type: 'message.delta', data: '{"text":"x"}', timestamp: 1200 },
  { task_id: 'b', type: 'task.started', data: '{"prompt":"devam"}', timestamp: 5000 },
  { task_id: 'b', type: 'message.delta', data: '{bozuk', timestamp: 5100 }
];
const ev = sessionEvents(tasks, raw);
assert.deepStrictEqual(ev.map((e) => e.type), ['task.started', 'task.started', 'message.delta']);
assert.deepStrictEqual(ev[2].data, {}, 'bozuk JSON boş nesneye düşer');

// 3) olaylar → web mesajları
const S = (globalThis as any).ObsSessions;
assert.ok(S, 'ObsSessions yüklenmeli');
const h = { toolKind: (n: string) => (n === 'Bash' ? 'term' : 'generic'), toolSummary: (n: string, i: any) => (i && i.command) || n, color: () => '#f60' };
const sess = {
  tasks: [{ task_id: 'a', agent: 'claude', model: 'sonnet', prompt: 'listele', start_time: 0 }],
  events: [
    { taskId: 'a', type: 'task.started', data: { prompt: 'listele', cwd: 'C:/x' }, timestamp: 0 },
    { taskId: 'a', type: 'message.delta', data: { text: 'Bakıyorum. ' }, timestamp: 10 },
    { taskId: 'a', type: 'message.delta', data: { text: 'Tamam.' }, timestamp: 20 },
    { taskId: 'a', type: 'tool.invoked', data: { id: 'u1', name: 'Bash', input: { command: 'ls' } }, timestamp: 30 },
    { taskId: 'a', type: 'tool.completed', data: { toolUseId: 'u1', output: 'a\nb' }, timestamp: 40 },
    { taskId: 'a', type: 'message.delta', data: { text: 'Bitti.' }, timestamp: 50 },
    { taskId: 'a', type: 'usage.updated', data: { usage: { input_tokens: 5, output_tokens: 7 } }, timestamp: 55 },
    { taskId: 'a', type: 'task.completed', data: {}, timestamp: 3000 }
  ]
};
const msgs = S.toChat(sess, h);
assert.strictEqual(msgs.length, 2);
assert.deepStrictEqual(msgs[0], { r: 'u', text: 'listele' });
const bot = msgs[1];
assert.deepStrictEqual(bot.parts.map((p: any) => p.k), ['text', 'tool', 'text']);
assert.strictEqual(bot.parts[0].v, 'Bakıyorum. Tamam.');
assert.deepStrictEqual([bot.parts[1].kind, bot.parts[1].summary, bot.parts[1].out], ['term', 'ls', 'a\nb']);
assert.deepStrictEqual(bot.meta, { sec: 3, tin: 5, tout: 7 });
assert.strictEqual(bot.cwd, 'C:/x');
assert.ok(!('_cur' in bot) && !('_tools' in bot), 'iç alanlar temizlenmeli');

// 3b) regresyon: bitiş olayı olmayan tur "0 sn" göstermez; her tur kendi süresini/belirtecini taşır; araçlara t0/t1 eklenir
const mk = (status: string) => ({
  tasks: [
    { task_id: 'a', agent: 'claude', model: 'm', prompt: 'bir', start_time: 1_000, status: 'completed' },
    { task_id: 'b', agent: 'claude', model: 'm', prompt: 'iki', start_time: 100_000, status }
  ],
  events: [
    { taskId: 'a', type: 'task.started', data: { prompt: 'bir' }, timestamp: 1_000 },
    { taskId: 'a', type: 'usage.updated', data: { usage: { input_tokens: 2, output_tokens: 100 } }, timestamp: 2_000 },
    { taskId: 'a', type: 'message.delta', data: { text: 'x' }, timestamp: 3_000 },
    { taskId: 'a', type: 'task.completed', data: {}, timestamp: 41_000 },
    { taskId: 'b', type: 'task.started', data: { prompt: 'iki' }, timestamp: 100_000 },
    { taskId: 'b', type: 'tool.invoked', data: { id: 'k', name: 'Bash', input: { command: 'ls' } }, timestamp: 110_000 },
    { taskId: 'b', type: 'tool.completed', data: { toolUseId: 'k', output: 'ok' }, timestamp: 112_500 },
    { taskId: 'b', type: 'tool.invoked', data: { id: 'k2', name: 'Bash', input: { command: 'pwd' } }, timestamp: 113_000 },
    { taskId: 'b', type: 'usage.updated', data: { usage: { input_tokens: 4, output_tokens: 900 } }, timestamp: 130_000 }
  ]
});
const bots = (x: any, now: number) => S.toChat(x, { ...h, now }).filter((m: any) => m.r === 'b');
let [b1, b2] = bots(mk('running'), 200_000);
assert.deepStrictEqual(b1.meta, { sec: 40, tin: 2, tout: 100 }, 'biten tur: kendi süresi ve belirteci');
assert.strictEqual(b2.live, true, 'çalışan oturumun bitmemiş turu canlı');
assert.strictEqual(b2.meta, null, 'canlı turda sabit "0 sn" meta yazılmaz');
assert.strictEqual(b2.t0, 100_000);
assert.deepStrictEqual([b2.parts[0].t0, b2.parts[0].t1, b2.parts[1].t0, b2.parts[1].t1], [110_000, 112_500, 113_000, 0], 'araç parçalarında t0/t1');
[, b2] = bots(mk('failed'), 200_000);
assert.ok(!b2.live && b2.meta.sec === 30 && b2.meta.tout === 900, 'bitmemiş ama canlı olmayan tur: süre son olaya kadar (0 değil)');
[, b2] = bots(mk('running'), 100_000 + 2 * 3600_000);
assert.ok(!b2.live && b2.meta.sec === 30, 'bir saatten eski çalışıyor kaydı canlı sayılmaz');

// 4) sayfa bağlantıları
const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
for (const id of ['projectMenu', 'modelMenu', 'attachMenu', 'slashMenu', 'runCard', 'history']) assert.ok(html.includes(`id="${id}"`), `index.html #${id} içermeli`);
assert.ok(html.includes('src="/sessions.js'));
assert.ok(!/\sstyle="/.test(html), 'satır içi style CSP tarafından engellenir');
// app.js'in $('#...') ile eriştiği her öğe HTML'de olmalı (başlatma çökmesini önler)
const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const missing = [...new Set([...app.matchAll(/\$\('#([A-Za-z0-9_-]+)'\)/g)].map((m) => m[1]))].filter((i) => !html.includes(`id="${i}"`) && !new RegExp(`\\.id = '${i}'|id: '${i}'`).test(app));
assert.deepStrictEqual(missing, [], 'app.js bu öğelere erişiyor ama index.html içinde yok');
// 5) alt ajan sayacı ve oturum başlığı
{
const SID = 'sess-1', parentId = 'parent-1', subId = 'sub-1';
// web: oturum listesi sayacı ve /api/session subs biçimi
const rows = [{ task_id: parentId, session_id: SID, agent: 'claude', model: 'm', status: 'completed', prompt: 'araştır', start_time: 1, end_time: 9 }];
const g = groupSessions(rows, 100, [{ session_id: SID, status: 'running', start_time: 50 }, { session_id: SID, status: 'completed', start_time: 40 }]);
assert.strictEqual(g[0].subs, 2);
assert.strictEqual(g[0].subsRunning, 1);
assert.strictEqual(groupSessions(rows, 100)[0].subs, 0);
const so = subagentsOf([{ task_id: subId, parent_task_id: parentId, agent: 'claude', model: 'm', status: 'completed', prompt: 'p', start_time: 1, end_time: 2 }], [{ task_id: subId, type: 'tool.invoked', data: '{"name":"Read"}', timestamp: 1 }, { task_id: 'baska', type: 'x', data: '{}', timestamp: 1 }]);
assert.strictEqual(so.length, 1);
assert.strictEqual(so[0].events.length, 1);
assert.strictEqual(so[0].events[0].data.name, 'Read');
}
{
// 6. web_sessions.groupSessions Entegrasyonu
const NOW = Date.now();
const rows = [
  { task_id: 't1', session_id: 'custom-session-1', agent: 'claude', model: 'sonnet', status: 'completed', prompt: 'Veri Analizi Görevi', start_time: NOW - 5000, end_time: NOW - 1000 }
];
const sessions = groupSessions(rows, NOW);
assert.strictEqual(sessions.length, 1);
assert.strictEqual(sessions[0].title, 'Veri Analizi Görevi');
}

// 6) [+] ekle menüsü
// Hantal projectBtn kaldırılmış olmalı
assert.ok(!html.includes('id="projectBtn"'), 'Hantal #projectBtn HTML içinden tamamen kaldırılmış olmalı');

// Yeni [+] düğmesi ve ekle menüsü bulunmalı
assert.ok(html.includes('id="attachBtn"'), '#attachBtn butonu bulunmalı');
assert.ok(html.includes('id="attachMenu"'), '#attachMenu menüsü bulunmalı');
assert.ok(html.includes('id="attachFiles"'), '#attachFiles öğesi bulunmalı');
assert.ok(html.includes('id="attachFolder"'), '#attachFolder öğesi bulunmalı');
assert.ok(html.includes('id="filePicker"'), '#filePicker dosya seçici bulunmalı');

// Önbellek kırıcı sürüm parametreleri bulunmalı
assert.ok(html.includes('/app.js?v='), 'app.js önbellek kırma parametresine sahip olmalı');
assert.ok(html.includes('/app.css?v='), 'app.css önbellek kırma parametresine sahip olmalı');

console.log('web_sessions OK');
