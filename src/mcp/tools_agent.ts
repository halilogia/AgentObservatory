import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { globalRunner } from '../runtime/agent_runner.ts';
import { globalSqlite } from '../core/sqlite_store.ts';
import { validateCwd } from '../core/paths.ts';
import { launchInteractiveDesktopConsole, launchTuiWindow } from '../runtime/tui_launcher.ts';
import { formatTaskReport } from './mcp_server_format.ts';

interface ExecuteAgentOptions {
  agent: 'claude' | 'codex' | 'agy' | 'opencode' | 'freebuff' | 'commandcode' | 'cline' | 'lmstudio';
  prompt: string;
  cwd?: string;
  session_id?: string;
  dangerously_skip_permissions?: boolean;
  sandbox?: 'workspace-write' | 'read-only' | 'danger-full-access';
  timeout_seconds?: number;
  detailed?: boolean;
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  model?: string;
  account?: string;
  errorPrefix: string;
}

async function executeAgentTool(opts: ExecuteAgentOptions) {
  try {
    const validatedCwd = validateCwd(opts.cwd);
    const summary = await globalRunner.runTask({
      agent: opts.agent,
      prompt: opts.prompt,
      cwd: validatedCwd,
      sessionId: opts.session_id,
      dangerouslySkipPermissions: opts.dangerously_skip_permissions,
      sandbox: opts.sandbox,
      timeoutSeconds: typeof opts.timeout_seconds === 'number' ? opts.timeout_seconds : 1800,
      effort: opts.effort,
      model: opts.model,
      account: opts.account
    });
    return {
      content: [{ type: 'text' as const, text: formatTaskReport(summary, opts.detailed) }]
    };
  } catch (err: any) {
    return {
      isError: true,
      content: [{ type: 'text' as const, text: `${opts.errorPrefix}: ${err.message}` }]
    };
  }
}

const SESSION_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

function buildResumeCommand(agent: string, sessionId?: string): string {
  if (sessionId && !SESSION_ID_RE.test(sessionId)) {
    throw new Error(`Geçersiz oturum kimliği: ${sessionId}`);
  }
  switch (agent) {
    case 'claude':
      return sessionId ? `claude --resume ${sessionId}` : 'claude';
    case 'codex':
      return sessionId ? `codex resume ${sessionId}` : 'codex';
    case 'agy':
      return sessionId ? `agy --resume ${sessionId}` : 'agy';
    case 'opencode':
      return sessionId ? `opencode -s ${sessionId}` : 'opencode';
    default:
      return agent;
  }
}

/**
 * Registers agent execution, task listing/cancellation, session launch, and TUI tools.
 */
export function registerAgentTools(server: McpServer): void {
  // Tool 1: run_agent
  server.tool(
    'run_agent',
    'Executes a task using a local CLI agent (claude, codex, agy, opencode, freebuff, commandcode) with real-time stream ingestion and session support.',
    {
      agent: z.enum(['claude', 'codex', 'agy', 'opencode', 'freebuff', 'commandcode', 'cline', 'lmstudio']).describe('The target CLI agent'),
      prompt: z.string().describe('Instruction or task prompt'),
      cwd: z.string().optional().describe('Optional working directory (validated)'),
      session_id: z.string().optional().describe('Optional session / thread ID to resume (multi-turn context)'),
      dangerously_skip_permissions: z.boolean().optional().default(false).describe('Explicitly skip permission prompts (default: false, safe)'),
      sandbox: z.enum(['workspace-write', 'read-only', 'danger-full-access']).optional().default('workspace-write').describe('Codex sandbox mode'),
      timeout_seconds: z.number().optional().default(1800).describe('Execution timeout in seconds (default 1800s / 30m; 0 for unlimited)'),
      detailed: z.boolean().optional().default(false).describe('Return verbose tool logs and full output (default false)'),
      effort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).optional().describe('Reasoning effort level (low, medium, high, xhigh, max). Used by Claude.'),
      model: z.string().optional().describe('Optional model override. For OpenCode, pass a model ID returned by opencode models (example: opencode/deepseek-v4.1-flash-free).'),
      account: z.string().optional().describe('Optional named account from the multi-account pool (for agy or claude).')
    },
    (params) => executeAgentTool({ ...params, errorPrefix: 'Görev yürütme hatası' })
  );

  // Tool 2: run_claude (Specialized Claude Code shortcut)
  server.tool(
    'run_claude',
    'Executes a task directly using Claude Code CLI with local OAuth subscription.',
    {
      prompt: z.string().describe('Instruction or task prompt for Claude Code'),
      cwd: z.string().optional().describe('Optional working directory'),
      session_id: z.string().optional().describe('Optional session ID to resume'),
      dangerously_skip_permissions: z.boolean().optional().default(false).describe('Explicitly bypass tool prompts (default: false)'),
      timeout_seconds: z.number().optional().default(1800).describe('Execution timeout in seconds (default 1800s / 30m; 0 for unlimited)'),
      detailed: z.boolean().optional().default(false).describe('Return verbose tool logs and full output (default false)'),
      effort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).optional().default('medium').describe('Reasoning effort level (low, medium, high, xhigh, max). Default: medium.'),
      model: z.string().optional().describe('Model override (e.g. sonnet, opus, haiku). Default: sonnet.')
    },
    (params) => executeAgentTool({ ...params, agent: 'claude', errorPrefix: 'Claude görevi hatası' })
  );

  // Tool 3: run_codex (Specialized Codex CLI shortcut)
  server.tool(
    'run_codex',
    'Executes a task directly using OpenAI Codex CLI with JSON-RPC event stream.',
    {
      prompt: z.string().describe('Instruction or task prompt for Codex'),
      cwd: z.string().optional().describe('Optional working directory'),
      session_id: z.string().optional().describe('Optional session/thread ID to resume'),
      sandbox: z.enum(['workspace-write', 'read-only', 'danger-full-access']).optional().default('workspace-write').describe('Codex sandbox mode'),
      timeout_seconds: z.number().optional().default(1800).describe('Execution timeout in seconds (default 1800s / 30m; 0 for unlimited)'),
      detailed: z.boolean().optional().default(false).describe('Return verbose tool logs and full output (default false)'),
      effort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).optional().describe('Reasoning effort level (mapped to model_reasoning_effort in Codex).'),
      model: z.string().optional().describe('Model override for Codex (e.g. o3, o3-mini, gpt-4o, gpt-6-astra).'),
      dangerously_skip_permissions: z.boolean().optional().default(false).describe('Explicitly bypass tool prompts (default: false)')
    },
    (params) => executeAgentTool({ ...params, agent: 'codex', errorPrefix: 'Codex görevi hatası' })
  );

  // Tool 4: run_agy (Specialized Antigravity CLI shortcut)
  server.tool(
    'run_agy',
    'Executes a task directly using Google Antigravity CLI (agy).',
    {
      prompt: z.string().describe('Instruction or task prompt for Antigravity agy'),
      cwd: z.string().optional().describe('Optional working directory'),
      session_id: z.string().optional().describe('Optional session ID to resume'),
      dangerously_skip_permissions: z.boolean().optional().default(false).describe('Explicitly bypass permissions (default: false)'),
      timeout_seconds: z.number().optional().default(1800).describe('Execution timeout in seconds (default 1800s / 30m; 0 for unlimited)'),
      detailed: z.boolean().optional().default(false).describe('Return verbose tool logs and full output (default false)'),
      model: z.string().optional().describe('Model override for Antigravity agy.'),
      account: z.string().optional().describe('Optional named account from the agy multi-account pool.')
    },
    (params) => executeAgentTool({ ...params, agent: 'agy', errorPrefix: 'Agy görevi hatası' })
  );

  // Tool 5: cancel_task
  server.tool(
    'cancel_task',
    'Aborts a currently running agent task by task ID (terminates process tree via taskkill).',
    {
      task_id: z.string().describe('The task ID to cancel')
    },
    async ({ task_id }) => {
      const success = globalRunner.cancelTask(task_id);
      return {
        content: [{
          type: 'text',
          text: success
            ? `Görev \`${task_id}\` başarıyla iptal edildi (süreç ağacı sonlandırıldı).`
            : `Görev \`${task_id}\` bulunamadı veya zaten tamamlanmış.`
        }]
      };
    }
  );

  // Tool 6: list_tasks (with filtering and search)
  server.tool(
    'list_tasks',
    'Lists active or recent agent tasks in the Observatory with optional filtering.',
    {
      limit: z.number().optional().default(10).describe('Maximum number of tasks to return (default: 10)'),
      active_only: z.boolean().optional().default(false).describe('Show only currently running tasks'),
      agent: z.enum(['claude', 'codex', 'agy', 'opencode', 'freebuff', 'commandcode', 'cline', 'lmstudio']).optional().describe('Filter by agent CLI'),
      search: z.string().optional().describe('Search filter in prompt, task ID, or session ID')
    },
    async ({ limit, active_only, agent, search }) => {
      const tasks = globalSqlite.queryTasks({ limit: limit || 10, activeOnly: active_only, agent, search });
      if (tasks.length === 0) {
        return {
          content: [{ type: 'text', text: 'Kriterlere uygun kayıtlı görev bulunamadı.' }]
        };
      }

      const lines = ['| Görev ID | Ajan | Durum | Süre | İlk İstek |', '|---|---|---|---|---|'];
      for (const t of tasks) {
        const promptPreview = (t.prompt || '').replace(/\r?\n/g, ' ').slice(0, 40);
        lines.push(`| \`${t.taskId}\` | ${t.agent} | ${t.status} | ${(t.durationMs / 1000).toFixed(1)}s | ${promptPreview} |`);
      }
      return {
        content: [{ type: 'text', text: lines.join('\n') }]
      };
    }
  );

  server.tool(
    'list_agent_sessions',
    'Lists recent agent tasks and multi-turn sessions with full un-truncated session IDs for resumption.',
    {
      limit: z.number().optional().default(15).describe('Maximum number of sessions to return (default: 15)'),
      agent: z.enum(['claude', 'codex', 'agy', 'opencode', 'freebuff', 'commandcode', 'cline', 'lmstudio']).optional().describe('Filter by agent CLI'),
      search: z.string().optional().describe('Search filter in prompt, session ID, or task ID'),
      active_only: z.boolean().optional().default(false).describe('Show only running sessions')
    },
    async ({ limit, agent, search, active_only }) => {
      const tasks = globalSqlite.queryTasks({ limit: limit || 15, agent, search, activeOnly: active_only });
      if (tasks.length === 0) {
        return { content: [{ type: 'text', text: 'Kriterlere uygun kayıtlı oturum bulunamadı.' }] };
      }
      const lines = [
        '| Görev ID | Ajan | Durum | Oturum ID (Full Session ID) | Süre | İstek Özeti |',
        '|---|---|---|---|---|---|'
      ];
      for (const t of tasks) {
        const promptPreview = (t.prompt || '').replace(/\r?\n/g, ' ').slice(0, 35);
        const sessId = t.sessionId ? `\`${t.sessionId}\`` : '`-`';
        lines.push(`| \`${t.taskId}\` | ${t.agent} | ${t.status} | ${sessId} | ${(t.durationMs / 1000).toFixed(1)}s | ${promptPreview} |`);
      }
      return { content: [{ type: 'text', text: lines.join('\n') }] };
    }
  );

  // Tool: open_agent_session
  server.tool(
    'open_agent_session',
    'Directly opens an interactive CLI agent session (Claude, Codex, Agy, OpenCode) in a visible console window on the physical user desktop (WinSta0\\Default).',
    {
      agent: z.enum(['claude', 'codex', 'agy', 'opencode', 'commandcode', 'cline']).optional().describe('Agent CLI to resume'),
      session_id: z.string().optional().describe('The session ID (UUID or thread hash) to attach/resume'),
      task_id: z.string().optional().describe('Observatory task ID (resolves agent, session_id, and cwd automatically)'),
      cwd: z.string().optional().describe('Optional working directory (defaults to task cwd or user home)')
    },
    async ({ agent, session_id, task_id, cwd }) => {
      let targetAgent: string = agent || '';
      let targetSessionId = session_id;
      let targetCwd = cwd;
      let promptSnippet = '';

      if (task_id) {
        const t = globalSqlite.getTask(task_id);
        if (t) {
          if (!targetAgent) targetAgent = t.agent;
          if (!targetSessionId && t.sessionId) targetSessionId = t.sessionId;
          if (!targetCwd) targetCwd = globalSqlite.getTaskCwd(task_id) || undefined;
          promptSnippet = (t.prompt || '').slice(0, 30);
        }
      }

      if (!targetAgent) {
        const recent = globalSqlite.queryTasks({ limit: 1 });
        if (recent.length > 0) {
          targetAgent = recent[0].agent;
          if (!targetSessionId && recent[0].sessionId) targetSessionId = recent[0].sessionId;
          if (!targetCwd) targetCwd = globalSqlite.getTaskCwd(recent[0].taskId) || undefined;
        } else {
          targetAgent = 'claude';
        }
      }

      if (!targetSessionId) {
        const agentTasks = globalSqlite.queryTasks({ agent: targetAgent, limit: 5 });
        const withSession = agentTasks.find((x) => x.sessionId);
        if (withSession && withSession.sessionId) {
          targetSessionId = withSession.sessionId;
          if (!targetCwd) targetCwd = globalSqlite.getTaskCwd(withSession.taskId) || undefined;
          if (!promptSnippet) promptSnippet = (withSession.prompt || '').slice(0, 30);
        }
      }

      try {
        if (targetCwd) targetCwd = validateCwd(targetCwd);
        const resumeCmd = buildResumeCommand(targetAgent, targetSessionId);
        const winTitle = `[${targetAgent.toUpperCase()}] ${targetSessionId ? targetSessionId.slice(0, 8) : 'Session'} - ${promptSnippet || 'Interactive'}`;
        const success = launchInteractiveDesktopConsole({
          command: resumeCmd,
          cwd: targetCwd,
          title: winTitle
        });

        if (!success) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Pencere açılamadı. Komut: ${resumeCmd}` }]
          };
        }

        return {
          content: [{
            type: 'text',
            text: `[Masaüstü Penceresi Açıldı] ${targetAgent.toUpperCase()} oturumu fiziksel masaüstünüzde (WinSta0\\Default) başlatıldı.\n- Oturum ID: ${targetSessionId || '(yeni)'}\n- Çalışma Dizini: ${targetCwd || '(varsayılan)'}\n- Yürütülen Komut: \`${resumeCmd}\``
          }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Oturum açma hatası: ${err.message}` }]
        };
      }
    }
  );

  // Tool 7: launch_observatory_tui
  server.tool(
    'launch_observatory_tui',
    'Opens the live Agent Observatory telemetry dashboard in a visible console window on the physical desktop (WinSta0\\Default).',
    {},
    async () => {
      launchTuiWindow();
      return {
        content: [{
          type: 'text',
          text: 'Agent Observatory canlı terminali (TUI) fiziksel masaüstünde (WinSta0\\Default) açıldı.'
        }]
      };
    }
  );

  server.tool(
    'launch_agent_watch',
    'Alias for launch_observatory_tui.',
    {},
    async () => {
      launchTuiWindow();
      return {
        content: [{
          type: 'text',
          text: 'Agent Observatory canlı terminali (TUI) fiziksel masaüstünde (WinSta0\\Default) açıldı.'
        }]
      };
    }
  );
}
