// NASIL_CALISIR.md güncel kalsın: her MCP aracı ve CLI komutu rehberde, rehberdeki araç sayısı kodda olduğu gibi.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const guide = read('NASIL_CALISIR.md');
const mcp = fs.readdirSync(path.join(root, 'src/mcp')).map((f) => read('src/mcp/' + f)).join('\n');
const tools = [...mcp.matchAll(/server\.tool\(\s*'([a-z_]+)'/g)].map((m) => m[1]);
// takma adlar (repl, account, scheduler, reconcile) yerine asıl komut yazılır
const commands = [...read('src/cli.ts').matchAll(/(?:if|else if) \(command === '([a-z-]+)'/g)].map((m) => m[1]);
assert.ok(tools.length > 10 && commands.length > 10, 'araç/komut listesi okunamadı');
assert.deepStrictEqual([...tools, ...commands].filter((n) => !guide.includes('`' + n + '`')), [], 'NASIL_CALISIR.md içinde eksik');
assert.ok(guide.includes(`${tools.length} MCP aracı`), `rehberde araç sayısı ${tools.length} olmalı`);
console.log('guide_sync OK');
