import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { globalRunner } from '../runtime/agent_runner.ts';
import { globalSqlite } from '../core/sqlite_store.ts';
import { registerTaskTools } from './task_notifier.ts';
import { registerUiTools } from './tools_ui.ts';
import { registerAgentTools } from './tools_agent.ts';
import { registerWorktreeTools } from './tools_worktree.ts';
import { registerAccountTools } from './tools_accounts.ts';
import { registerScheduleTools } from './tools_schedule.ts';

export { formatTaskReport } from './mcp_server_format.ts';

export async function startMcpServer(): Promise<void> {
  const server = new McpServer({
    name: 'AgentObservatory',
    version: '1.0.0-alpha'
  });

  registerUiTools(server);
  registerAgentTools(server);
  // Task tools: start_task, get_task, wait_task (with stop-hook & auto-notify)
  registerTaskTools(server, globalRunner, globalSqlite);
  registerWorktreeTools(server);
  registerAccountTools(server);
  registerScheduleTools(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[AgentObservatory] MCP Server initialized on stdio transport via official @modelcontextprotocol/sdk');

  // Elle başlatılan Claude/Codex/OpenCode oturumlarını da kaydet (Tier 3, salt okunur); kapatmak için OBSERVATORY_NO_INGEST=1
  try {
    const { startBackgroundIngest } = await import('../ingest/index.ts');
    startBackgroundIngest();
  } catch (err: any) {
    console.error('[AgentObservatory] ingest başlatılamadı: ' + err.message);
  }
}
