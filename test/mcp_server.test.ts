import assert from 'node:assert';
import { formatTaskReport } from '../src/mcp/mcp_server.ts';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const summary = {
  agent: 'claude',
  model: 'sonnet',
  status: 'completed',
  durationMs: 4200,
  taskId: 'task-mcp-test',
  sessionId: 'sess-mcp-test',
  usage: { inputTokens: 500, cachedTokens: 0, outputTokens: 250, reasoningTokens: 50, totalTokens: 800 },
  toolsUsed: [
    { name: 'Edit', input: { file_path: 'src/file1.ts', old_string: 'a' } },
    { name: 'Write', input: { path: 'src/file2.ts', content: 'b' } }
  ],
  assistantText: 'Test yanıt metni'
};

const report = formatTaskReport(summary);
assert.ok(report.includes('CLAUDE'), 'Ajan adı raporda yer almalı');
assert.ok(report.includes('task-mcp-test'), 'Görev ID raporda yer almalı');
assert.ok(report.includes('src/file1.ts'), 'Değiştirilen dosya raporda yer almalı');
assert.ok(report.includes('Test yanıt metni'), 'Yanıt metni raporda yer almalı');

assert.ok(!report.includes('Ayrı çalışma kopyası'));
assert.ok(formatTaskReport({ ...summary, cwd: 'C:\\u\\.agent-observatory\\worktrees\\p\\t' }).includes('Ayrı çalışma kopyası'), 'Ayrı kopya raporda belirtilmeli');

console.log('✔ mcp_server.test.ts başarıyla geçti!');

// Exercise the advertised schema and both handlers over a real stdio connection.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'obs-mcp-commandcode-'));
const client = new Client({ name: 'commandcode-test', version: '1.0.0' });
const transport = new StdioClientTransport({ command: process.execPath,
  args: ['--experimental-strip-types', path.resolve('src/cli.ts'), 'mcp'],
  env: { ...Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)),
    OBSERVATORY_DB: path.join(dir, 'test.sqlite'), OBSERVATORY_NO_INGEST: '1', OBSERVATORY_NO_AUTO_TUI: '1' }, stderr: 'pipe' });
transport.stderr?.on('data', () => {});
try {
  await client.connect(transport);
  const { tools } = await client.listTools();
  for (const name of ['ui', 'ui_patch', 'ui_read', 'ui_delete']) assert.ok(tools.some(t => t.name === name), name);
  assert.ok(!tools.some(t => t.name === 'ui_publish' || t.name === 'ui_update'), 'eski JSON araçları kaldırılmalı');
  // ad alanı bekçisi: ui* araçları yalnızca bu dörtlü; yeni bir ui aracı sözleşmeyi büyütür (bkz. docs/intelligent-ui.md)
  const uiTools = tools.map((t) => t.name).filter((n) => n === 'ui' || n.startsWith('ui_'));
  assert.deepStrictEqual(uiTools.sort(), ['ui', 'ui_delete', 'ui_patch', 'ui_read'], 'ui araç ad alanı sabit');
  const dsl = 'title: MCP visual\nsummary: Real stdio test\ncard | Merhaba | Gövde | success';
  const published = await client.callTool({ name: 'ui', arguments: { id: 'mcp-ui', agent: 'codex', dsl } });
  assert.ok(!published.isError, JSON.stringify(published));
  assert.equal((published.structuredContent as any).document.revision, 1);
  assert.equal((published.structuredContent as any).document.spec.blocks[0].text, 'Gövde');
  const updated = await client.callTool({ name: 'ui', arguments: { id: 'mcp-ui', expectedRevision: 1, agent: 'codex', dsl: dsl.replace('Real stdio test', 'Updated') } });
  assert.equal((updated.structuredContent as any).document.revision, 2);
  const stale = await client.callTool({ name: 'ui', arguments: { id: 'mcp-ui', expectedRevision: 1, agent: 'codex', dsl } });
  assert.equal(stale.isError, true);
  const patched = await client.callTool({ name: 'ui_patch', arguments: { id: 'mcp-ui', expectedRevision: 2, dsl: 'add table | Tablo | A; B\nrow | 1; 2' } });
  assert.ok(!patched.isError, JSON.stringify(patched));
  assert.equal((patched.structuredContent as any).document.revision, 3);
  assert.equal((patched.structuredContent as any).document.spec.blocks.length, 2);
  const read = await client.callTool({ name: 'ui_read', arguments: { id: 'mcp-ui' } });
  assert.equal((read.structuredContent as any).document.spec.summary, 'Updated');
  for (const name of ['run_agent', 'start_task']) {
    const schema = tools.find((tool) => tool.name === name)!.inputSchema;
    assert.ok((schema.properties!.agent as any).enum.includes('commandcode'), `${name} advertises commandcode`);
    const result = await client.callTool({ name, arguments: { agent: 'commandcode', prompt: 'x', cwd: path.join(dir, 'missing') } });
    assert.strictEqual(result.isError, true);
    assert.match(JSON.stringify(result.content), /cwd/, `${name} accepts the agent and reaches cwd validation`);
    assert.doesNotMatch(JSON.stringify(result.content), /Invalid arguments|Unsupported agent/);
  }
  console.log('✔ MCP stdio: Command Code accepted by run_agent and start_task');

  const badSession = await client.callTool({ name: 'open_agent_session', arguments: { agent: 'claude', session_id: 'abc & calc', cwd: dir } });
  assert.strictEqual(badSession.isError, true, 'open_agent_session must reject unsafe session_id');

  const victimDir = path.join(dir, 'victim-keep');
  fs.mkdirSync(victimDir, { recursive: true });
  const badCleanup = await client.callTool({ name: 'cleanup_worktree', arguments: { repo_path: dir, worktree_path: victimDir } });
  assert.strictEqual(badCleanup.isError, true, 'cleanup_worktree must reject non-worktree directory');
  assert.ok(fs.existsSync(victimDir), 'cleanup_worktree must not delete arbitrary directories');
} finally {
  await client.close();
  await transport.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
