import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BaseAdapter } from './base_adapter.ts';
import type { BuiltCommand, CommandOptions } from './base_adapter.ts';
import type { EventStore } from '../core/event_store.ts';
import type { AgentCapability, AgentDescriptor } from '../core/mission_types.ts';
import { createEvent } from '../core/types.ts';
import { failureData } from '../core/failure.ts';
import { resolveBinary, validateCwd } from '../core/paths.ts';

function readCodexConfigModel(): string | null {
  try {
    const cfgPath = path.join(os.homedir(), '.codex', 'config.toml');
    if (!fs.existsSync(cfgPath)) return null;
    const match = fs.readFileSync(cfgPath, 'utf8').match(/^\s*model\s*=\s*["']([^"']+)["']/m);
    return match?.[1] || null;
  } catch {
    return null;
  }
}

/** Codex sunucu hatasını JSON metni olarak verir; kullanıcıya içindeki açıklama gösterilir. */
function readableError(text: string): string {
  try { return JSON.parse(text)?.error?.message || text; } catch { return text; }
}

export class CodexAdapter extends BaseAdapter {
  // Task-level session isolation to prevent cross-task collision in parallel runs
  private taskSessions: Map<string, string> = new Map();
  private itemErrors: Map<string, string> = new Map();

  constructor() {
    super('codex');
  }

  override getCapabilities(): AgentCapability[] {
    return [
      'code.read',
      'code.write',
      'terminal.execute',
      'git.inspect',
      'git.modify',
      'session.pause',
      'approval.structured',
      'diff.inspect',
      'review.readonly',
      'model.switch'
    ];
  }

  override async probe(forceRefresh = false): Promise<AgentDescriptor> {
    if (!forceRefresh && this.cachedDescriptor) {
      return this.cachedDescriptor;
    }
    const info = this.probeBinary('codex');
    const desc: AgentDescriptor = {
      agent: 'codex',
      displayName: 'OpenAI Codex CLI',
      version: info.version,
      executablePath: info.exePath,
      isAvailable: info.isAvailable,
      capabilities: this.getCapabilities(),
      supportedControls: {
        canPause: true,
        canResume: true,
        canInspectDiff: true,
        supportsStructuredApproval: true,
        supportsStreamingJson: true,
        supportsModelSwitching: true
      },
      supportedModels: Array.from(new Set(
        [readCodexConfigModel(), 'gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6-astra', 'gpt-6.1-sol', 'o3'].filter(Boolean) as string[]
      )),
      probedAt: Date.now()
    };
    this.cachedDescriptor = desc;
    return desc;
  }

  buildCommand(opts: CommandOptions): BuiltCommand {
    const { taskId, prompt, cwd, sessionId, sandbox = 'workspace-write' } = opts;

    if (taskId && sessionId) {
      this.taskSessions.set(taskId, sessionId);
    }

    const validatedCwd = validateCwd(cwd);

    let args: string[];
    if (sessionId) {
      args = ['exec', 'resume', sessionId, prompt, '--json', '--skip-git-repo-check', '--sandbox', sandbox];
    } else {
      args = ['exec', prompt, '--json', '--skip-git-repo-check', '--sandbox', sandbox];
    }

    // ~/.codex/config.toml varsayılanı (gpt-6.1-sol) ChatGPT hesabında 400 verir; açık model şart
    args.push('--model', opts.model || process.env.CODEX_DEFAULT_MODEL || 'gpt-6-astra');

    if (opts.effort) {
      // Codex gpt-6-astra: low, medium, high, xhigh, max, ultra doğrudan kabul edilir (2026-10-24'te xhigh ve ultra canlı denendi)
      args.push('-c', `model_reasoning_effort="${opts.effort}"`);
    }

    // Only bypass approvals/sandbox if explicitly set to true
    if (opts.dangerouslySkipPermissions === true) {
      args.push('--dangerously-bypass-approvals-and-sandbox');
    }

    return {
      exe: resolveBinary('codex'),
      args,
      cwd: validatedCwd,
      env: Object.assign({}, process.env)
    };
  }

  handleStdoutLine(line: string, taskId: string, store: EventStore): void {
    const trimmed = line.trim();
    if (!trimmed) return;

    let event: any;
    try {
      event = JSON.parse(trimmed);
    } catch {
      return;
    }

    const dtype = event.type;
    const currentSession = this.taskSessions.get(taskId) || null;

    if (dtype === 'thread.started') {
      const threadId = event.thread_id;
      if (threadId) {
        this.taskSessions.set(taskId, threadId);
      }
      store.recordEvent(createEvent({
        taskId,
        sessionId: threadId,
        agent: 'codex',
        tier: 1,
        type: 'task.started',
        data: { threadId }
      }));
    } else if (dtype === 'turn_context') {
      if (event.model) {
        store.recordEvent(createEvent({
          taskId,
          sessionId: currentSession,
          agent: 'codex',
          tier: 1,
          type: 'task.started',
          data: { model: event.model }
        }));
      }
    } else if (dtype === 'item.started' || dtype === 'item.created') {
      const item = event.item || {};
      const itype = item.type;
      if (itype === 'command_execution' || itype === 'tool_call' || itype === 'mcp_tool_call') {
        const toolName = item.name || (itype === 'command_execution' ? 'bash' : itype);
        const inputCmd = item.command || (item.input ? JSON.stringify(item.input) : '') || '';
        store.recordEvent(createEvent({
          taskId,
          sessionId: currentSession,
          agent: 'codex',
          tier: 1,
          type: 'tool.invoked',
          data: {
            name: toolName,
            input: { command: inputCmd }
          }
        }));
      }
    } else if (dtype === 'item.completed') {
      const item = event.item || {};
      const itype = item.type;

      if (itype === 'agent_message') {
        const rawText = item.text || '';
        const cleanedText = rawText.replace(/<\/?(?:citation_entries|rollout_ids|oai-mem-citation)[^>]*>/gi, '').trim();
        store.recordEvent(createEvent({
          taskId,
          sessionId: currentSession,
          agent: 'codex',
          tier: 1,
          type: 'message.delta',
          data: { text: cleanedText || rawText }
        }));
      } else if (itype === 'command_execution' || itype === 'tool_call' || itype === 'mcp_tool_call') {
        const toolName = item.name || (itype === 'command_execution' ? 'bash' : itype);
        const rawOutput = item.aggregated_output || item.output || (item.result ? JSON.stringify(item.result) : '') || '';
        store.recordEvent(createEvent({
          taskId,
          sessionId: currentSession,
          agent: 'codex',
          tier: 1,
          type: 'tool.completed',
          data: {
            name: toolName,
            exitCode: item.exit_code,
            output: String(rawOutput).slice(0, 300)
          }
        }));
      } else if (itype === 'error' || itype === 'error_message') {
        // Öğe düzeyindeki hata ölümcül değildir (ör. "Model metadata not found" uyarısı); süreç hatayla kapanırsa neden olarak yazılır
        this.itemErrors.set(taskId, item.message || JSON.stringify(item));
      }
    } else if (dtype === 'turn.failed') {
      const err = readableError((event.error && event.error.message) || event.reason || 'Codex turn failed');
      store.recordEvent(createEvent({
        taskId,
        sessionId: currentSession,
        agent: 'codex',
        tier: 1,
        type: 'task.failed',
        data: failureData(err)
      }));
    } else if (dtype === 'turn.completed') {
      const usage = event.usage || {};
      store.recordEvent(createEvent({
        taskId,
        sessionId: currentSession,
        agent: 'codex',
        tier: 1,
        type: 'usage.updated',
        data: {
          usage: {
            inputTokens: usage.input_tokens || 0,
            cachedTokens: usage.cached_input_tokens || 0,
            outputTokens: usage.output_tokens || 0,
            reasoningTokens: usage.reasoning_output_tokens || 0
          }
        }
      }));
    }
  }

  override cleanupTask(taskId: string): void {
    this.taskSessions.delete(taskId);
    this.itemErrors.delete(taskId);
  }

  override handleExit(code: number | null, taskId: string, store: EventStore, stderr: string): void {
    super.handleExit(code, taskId, store, [this.itemErrors.get(taskId), stderr.trim()].filter(Boolean).join('\n'));
    this.cleanupTask(taskId);
  }
}
