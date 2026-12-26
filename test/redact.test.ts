// Bilinen anahtar biçimleri kayda girmez; sıradan kod ve metin bozulmaz.
import assert from 'node:assert/strict';
import { redactSecrets, redactText } from '../src/core/redact.ts';
import { SqliteStore } from '../src/core/sqlite_store.ts';
import { createEvent } from '../src/core/types.ts';

// Örnekler parçalı yazılır: depo tarayıcıları bunları gerçek anahtar sanmasın
const x = 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8s9T0';
const secrets = ['sk-' + 'ant-api03-' + x, 'gh' + 'p_' + x, 'AK' + 'IA' + 'ABCDEFGHIJKLMNOP', 'AI' + 'za' + x, 'xox' + 'b-1234567890-abc'];
for (const s of secrets) assert.ok(!redactText('anahtar: ' + s + ' son').includes(s.slice(8)), s.slice(0, 6));
assert.equal(redactText('DB_PASSWORD=cokgizli123\nPORT=8080'), 'DB_PASSWORD=***\nPORT=8080');
assert.equal(redactText('{"password": "cokgizli123"}'), '{"password": "***"}');
assert.equal(redactText('{\\"apiKey\\":\\"cokgizli123\\"}'), '{\\"apiKey\\":\\"***\\"}');
assert.equal(redactText('postgres://ali:gizli1@db/x'), 'postgres://ali:***@db/x');
assert.ok(!redactText('-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----').includes('MIIabc'));

const plain = ['const password = getPassword();', 'apiKey: process.env.API_KEY', 'MAX_TOKENS=100000000', 'tas' + 'k-force-of-many-agents-working', 'PWD=/c/Users/x/projects', 'http://127.0.0.1:8788/a', 'inputTokens: 123456789', 'kısa s' + 'k-learn-pipeline-with-long-name'];
for (const p of plain) assert.equal(redactText(p), p);
const same = { a: ['b', { c: 1 }] };
assert.equal(redactSecrets(same), same);

const store = new SqliteStore(':memory:');
const ev = (type: any, data: any) => store.recordEvent(createEvent({ taskId: 't', agent: 'claude', type, data }));
ev('task.started', { prompt: 'kullan ' + secrets[0] });
ev('tool.invoked', { name: 'Bash', input: { command: 'API_KEY=' + x + ' node a.js' } });
ev('message.delta', { text: 'anahtar ' + secrets[1].slice(0, 15) });
ev('message.delta', { text: secrets[1].slice(15) + ' bitti' });
const task = store.getTask('t')!;
assert.ok(!JSON.stringify([task, store.getEvents('t')]).includes(x));
assert.match(task.assistantText, new RegExp('anahtar ' + 'gh' + 'p_' + '\\*\\*\\* bitti'));
store.close();

const big = 'const deger = hesapla(satir, 42); // yorum\n'.repeat(1200);
const t0 = performance.now();
for (let i = 0; i < 20; i++) redactText(big);
const ms = (performance.now() - t0) / 20;
assert.ok(ms < 40, `50 KB metin ${ms.toFixed(1)} ms sürdü`);
console.log(`redact OK (50 KB: ${ms.toFixed(2)} ms)`);
