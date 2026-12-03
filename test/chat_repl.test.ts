import assert from 'node:assert';
import path from 'node:path';
import { parseState, REPL_AGENTS } from '../src/ui/chat_repl.ts';

// 1. Varsayilanlar: claude ajani, auto lease, mevcut dizin, oturum yok
const base = parseState([]);
assert.strictEqual(base.agent, 'claude');
assert.strictEqual(base.lease, 'auto');
assert.strictEqual(base.cwd, process.cwd());
assert.strictEqual(base.sessionId, null);
assert.strictEqual(base.model, '');
assert.ok(base.timeoutSeconds > 0);

// 2. Bayraklar ayrisir ve deger bayraklari tuketilir
const flags = parseState([
  '--agent', 'codex',
  '--model', 'gpt-6.1-sol',
  '--cwd', '.',
  '--lease', 'worktree',
  '--timeout', '90',
  '--read-only',
  '--plain'
]);
assert.strictEqual(flags.agent, 'codex');
assert.strictEqual(flags.model, 'gpt-6.1-sol');
assert.strictEqual(flags.cwd, path.resolve('.'));
assert.strictEqual(flags.lease, 'worktree');
assert.strictEqual(flags.timeoutSeconds, 90);
assert.strictEqual(flags.readOnly, true);
assert.strictEqual(flags.color, false);

// 3. Gecersiz skin sessizce yok sayilir, gecerli skin korunur
assert.strictEqual(parseState(['--skin', 'bogus']).skin, undefined);
assert.strictEqual(parseState(['--skin', 'codex']).skin, 'codex');

// 4. Ajan listesi REPL'de secilebilir olmali
assert.ok(REPL_AGENTS.includes('claude'));
assert.ok(REPL_AGENTS.includes('opencode'));
assert.strictEqual(REPL_AGENTS.length, 7);

// 5. Gecersiz timeout varsayilana duser
assert.ok(parseState(['--timeout', 'abc']).timeoutSeconds > 0);

// 6. Caba seviyesi: gecerli deger korunur, gecersiz sessizce varsayilana doner
assert.strictEqual(parseState(['--effort', 'high']).effort, 'high');
assert.strictEqual(parseState(['--effort', 'ultra-mega']).effort, '');

console.log('chat_repl: 6/6 test gecti');
