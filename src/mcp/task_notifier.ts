import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { z } from 'zod';
import { formatTaskReport } from './mcp_server_format.ts';
import { validateCwd } from '../core/paths.ts';

export function notifyTaskDone(summary: any, stopHook?: string): void {
  const notifyDir = path.join(os.homedir(), '.gemini', 'antigravity', 'notifications');
  try {
    if (!fs.existsSync(notifyDir)) {
      fs.mkdirSync(notifyDir, { recursive: true });
    }
    const payload = JSON.stringify({
      timestamp: new Date().toISOString(),
      taskId: summary.taskId,
      agent: summary.agent,
      status: summary.status,
      durationMs: summary.durationMs,
      error: summary.error || null
    });
    // 1. Kalıcı JSONL geçmişine ekle
    fs.appendFileSync(path.join(notifyDir, 'agent_tasks.jsonl'), payload + '\n', 'utf8');

    // 2. Antigravity Sessiz Bekçisi için Kilit Bayrağı Dosyasını Oluştur (Flag)
    if (summary.taskId) {
      const taskFlag = path.join(notifyDir, `${summary.taskId}.done`);
      fs.writeFileSync(taskFlag, payload, 'utf8');
    }
    const latestFlag = path.join(notifyDir, 'latest_agent.done');
    fs.writeFileSync(latestFlag, payload, 'utf8');

    // 3. Windows Masaüstü Bildirimi (Non-blocking Tray Balloon Tip)
    try {
      const toastTitle = `[Agent Observatory] ${summary.agent ? summary.agent.toUpperCase() : 'Ajan'} Görevi`;
      const toastMsg = `${summary.status === 'completed' ? 'TAMAMLANDI' : 'DURDU'}: ${summary.title || summary.taskId}${summary.loopCount ? ` (${summary.loopCount} döngü)` : ''}`;
      const psScript = `
Add-Type -AssemblyName System.Windows.Forms;
$notify = New-Object System.Windows.Forms.NotifyIcon;
$notify.Icon = [System.Drawing.SystemIcons]::Information;
$notify.Visible = $true;
$notify.ShowBalloonTip(5000, '${toastTitle.replace(/'/g, "''")}', '${toastMsg.replace(/'/g, "''")}', [System.Windows.Forms.ToolTipIcon]::Info);
Start-Sleep -Seconds 6;
$notify.Dispose();
`.trim().replace(/\r?\n/g, ' ');

      const notifyChild = spawn('powershell', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', psScript], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      });
      notifyChild.unref();
    } catch {
      // sessiz yut
    }
  } catch (err: any) {
    console.warn('[AgentObservatory] Notification file write error:', err.message);
  }

  const hookCmd = stopHook || process.env.OBSERVATORY_STOP_HOOK;
  if (hookCmd) {
    try {
      const child = spawn(hookCmd, {
        shell: true,
        detached: true,
        stdio: 'ignore',
        env: {
          ...process.env,
          OBSERVATORY_TASK_ID: summary.taskId,
          OBSERVATORY_STATUS: summary.status,
          OBSERVATORY_AGENT: summary.agent || '',
          OBSERVATORY_ERROR: summary.error || ''
        }
      });
      child.unref();
    } catch (e: any) {
      console.error('[AgentObservatory] stop_hook execution error:', e.message);
    }
  }
}

export async function waitForTask(
  globalRunner: any,
  globalSqlite: any,
  taskId: string,
  timeoutSeconds: number = 300,
  detailed: boolean = false
): Promise<{ isError?: boolean; text: string }> {
  const start = Date.now();
  const maxMs = timeoutSeconds * 1000;
  while (true) {
    const summary = globalRunner.getTask(taskId) || globalSqlite.getTask(taskId);
    if (!summary) {
      return { isError: true, text: `Görev \`${taskId}\` bulunamadı.` };
    }
    if (summary.status === 'completed' || summary.status === 'failed' || summary.status === 'cancelled') {
      return { text: formatTaskReport(summary, detailed) };
    }
    if (Date.now() - start >= maxMs) {
      return {
        text: `⏳ Görev \`${taskId}\` henüz devam ediyor (${Math.round((Date.now() - start) / 1000)}s beklendi). Mevcut durum: \`${summary.status}\`.\n\n${formatTaskReport(summary, detailed)}`
      };
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

export function registerTaskTools(server: any, globalRunner: any, globalSqlite: any): void {
  // Tool 1.5: start_task (Asynchronous task start)
  server.tool(
    'start_task',
    'Starts an agent task in the background and returns the taskId immediately. Use get_task or wait_task to check status.',
    {
      agent: z.enum(['claude', 'codex', 'agy', 'opencode', 'commandcode', 'cline', 'lmstudio']).describe('The target CLI agent'),
      prompt: z.string().describe('Instruction or task prompt'),
      cwd: z.string().optional().describe('Optional working directory'),
      session_id: z.string().optional().describe('Optional session ID to resume'),
      dangerously_skip_permissions: z.boolean().optional().default(false).describe('Explicitly skip permission prompts (default: false)'),
      sandbox: z.enum(['workspace-write', 'read-only', 'danger-full-access']).optional().default('workspace-write').describe('Permission level for all agents that support it: read-only = no file changes, workspace-write = may edit files (default), danger-full-access = Codex only'),
      timeout_seconds: z.number().optional().default(1800).describe('Execution timeout in seconds (default 1800s / 30m; 0 for unlimited)'),
      parent_task_id: z.string().optional().describe('Optional parent task ID (hierarchy)'),
      effort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).optional().describe('Reasoning effort level for agents that support it (low, medium, high, xhigh, max).'),
      model: z.string().optional().describe('Optional model override. For OpenCode, pass a model ID returned by opencode models (example: opencode/deepseek-v4.1-flash-free).'),
      account: z.string().optional().describe('Optional named account from the multi-account pool (for agy or claude).'),
      share_workspace: z.boolean().optional().default(false).describe('Swarm use: work directly in cwd alongside other writers instead of an isolated worktree. Only when every worker owns different files.'),
      stop_hook: z.string().optional().describe('Optional shell command to execute automatically when task finishes (stop-hook callback)')
    },
    async ({ agent, prompt, cwd, session_id, dangerously_skip_permissions, sandbox, timeout_seconds, parent_task_id, effort, model, account, share_workspace, stop_hook }: any) => {
      try {
        const validatedCwd = validateCwd(cwd);
        const { taskId, promise } = globalRunner.startTask({
          agent,
          prompt,
          cwd: validatedCwd,
          sessionId: session_id,
          parentTaskId: parent_task_id,
          dangerouslySkipPermissions: dangerously_skip_permissions,
          sandbox,
          timeoutSeconds: typeof timeout_seconds === 'number' ? timeout_seconds : 1800,
          effort,
          model,
          account,
          repoLease: share_workspace && sandbox !== 'read-only' ? 'off' : undefined
        });

        promise.then((summary: any) => {
          notifyTaskDone(summary, stop_hook);
        }).catch((err: any) => {
          console.error(`[AgentObservatory] Background task ${taskId} error:`, err.message);
          notifyTaskDone({ taskId, agent, status: 'failed', durationMs: 0, error: err.message }, stop_hook);
        });

        return {
          content: [{
            type: 'text',
            text: `Görev başarıyla arka planda başlatıldı.\n- **Görev ID**: \`${taskId}\`\n- **Ajan**: \`${agent.toUpperCase()}\`\n- **Durum**: \`running\`\n\nDurumu sorgulamak için \`get_task\` veya \`wait_task\` aracını kullanabilirsiniz.`
          }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Görev başlatma hatası: ${err.message}` }]
        };
      }
    }
  );

  // Tool 1.6: get_task (Query task status)
  server.tool(
    'get_task',
    'Gets the current status, progress, tools used, and output of a running or completed task by task_id.',
    {
      task_id: z.string().describe('The task ID to query'),
      detailed: z.boolean().optional().default(false).describe('Return verbose tool logs and full output (default false)')
    },
    async ({ task_id, detailed }: any) => {
      const summary = globalRunner.getTask(task_id) || globalSqlite.getTask(task_id);
      if (!summary) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Görev \`${task_id}\` bulunamadı.` }]
        };
      }

      return {
        content: [{ type: 'text', text: formatTaskReport(summary, detailed) }]
      };
    }
  );

  // Tool 1.7: wait_task (Synchronously wait for a background task to complete)
  server.tool(
    'wait_task',
    'Waits synchronously for a running background task to finish (completed, failed, or cancelled) and returns the full task report.',
    {
      task_id: z.string().describe('The task ID to wait for'),
      timeout_seconds: z.number().optional().default(300).describe('Max seconds to wait before returning early (default: 300)'),
      detailed: z.boolean().optional().default(false).describe('Return verbose tool logs and full output (default false)')
    },
    async ({ task_id, timeout_seconds, detailed }: any) => {
      const res = await waitForTask(globalRunner, globalSqlite, task_id, timeout_seconds, detailed);
      if (res.isError) {
        return { isError: true, content: [{ type: 'text', text: res.text }] };
      }
      return { content: [{ type: 'text', text: res.text }] };
    }
  );
}
