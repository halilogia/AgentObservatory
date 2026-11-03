import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { BaseAdapter } from './base_adapter.ts';
import type { BuiltCommand, CommandOptions } from './base_adapter.ts';
import type { EventStore } from '../core/event_store.ts';
import type { AgentCapability, AgentDescriptor } from '../core/mission_types.ts';
import { createEvent } from '../core/types.ts';
import { resolveBinary, validateCwd } from '../core/paths.ts';

const TERMINAL = new Set(['completed', 'failed', 'cancelled']);

/** Cline'ın --thinking seviyeleri: none|low|medium|high|xhigh. */
const EFFORT_MAP: Record<string, string> = {
  low: 'low',
  medium: 'medium',
  high: 'high',
  xhigh: 'xhigh',
  max: 'xhigh',
  ultra: 'xhigh'
};

/**
 * Cline CLI (npm `cline`, doğrulanmış sürüm 3.0.74).
 *
 * `--json` akışı satır bazlı üç zarf üretir (gerçek çıktıdan alındı):
 *   {"type":"hook_event","hookEventName":"agent_start"|"tool_call"|"tool_result"|"agent_end", ...}
 *   {"type":"agent_event","event":{"type":"content_start","contentType":"text"|"tool", ...}}
 *   {"type":"agent_event","event":{"type":"usage"|"iteration_start"|"iteration_end"|"done", ...}}
 *   {"type":"run_result","finishReason":"completed","text":"...","model":{...}}
 *
 * Metin `content_start` ile parça parça gelir, `content_end` aynı metni tekrar taşır:
 * bu yüzden yalnızca `content_start` delta olarak yazılır (çift metin olmasın).
 */
export class ClineAdapter extends BaseAdapter {
  constructor() {
    super('cline');
  }

  override getCapabilities(): AgentCapability[] {
    return [
      'code.read',
      'code.write',
      'terminal.execute',
      'git.inspect',
      'git.modify',
      'diff.inspect',
      'review.readonly',
      'batch.process',
      'model.switch'
    ];
  }

  override async probe(forceRefresh = false): Promise<AgentDescriptor> {
    if (!forceRefresh && this.cachedDescriptor) {
      return this.cachedDescriptor;
    }
    const info = this.probeBinary('cline');
    const desc: AgentDescriptor = {
      agent: 'cline',
      displayName: 'Cline CLI',
      version: info.version,
      executablePath: info.exePath,
      isAvailable: info.isAvailable,
      capabilities: this.getCapabilities(),
      supportedControls: {
        canPause: false,
        canResume: false,
        canInspectDiff: true,
        supportsStructuredApproval: false,
        supportsStreamingJson: true,
        supportsModelSwitching: true
      },
      probedAt: Date.now()
    };
    this.cachedDescriptor = desc;
    return desc;
  }

  buildCommand(opts: CommandOptions): BuiltCommand {
    const cwd = validateCwd(opts.cwd);
    const args: string[] = [opts.prompt, '--json', '--cwd', cwd];

    // Plan modu hiçbir dosyayı değiştirmez; act modu Cline'ın kendi varsayılanıdır
    // (headless çalıştırmada otomatik onay açık, aksi halde araç onayı bekleyip asılı kalır).
    if (opts.sandbox === 'read-only') args.push('--plan');

    if (opts.sessionId) args.push('--id', opts.sessionId);
    if (opts.model) args.push('--model', opts.model);
    if (opts.effort && EFFORT_MAP[opts.effort]) args.push('--thinking', EFFORT_MAP[opts.effort]);

    const exe = resolveBinary('cline');
    const env: NodeJS.ProcessEnv = { ...process.env };
    delete env.CLINE_NO_UPDATE;
    env.CLINE_NO_UPDATE = '1';

    // Node, npm'in .cmd kabuğunu shell olmadan başlatamaz (EINVAL): paket girişini node ile çalıştır.
    if (/\.(cmd|bat)$/i.test(exe)) {
      const pkgDir = path.join(path.dirname(exe), 'node_modules', 'cline');
      const manifest = path.join(pkgDir, 'package.json');
      if (fs.existsSync(manifest)) {
        const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
        const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.cline;
        if (typeof bin === 'string' && fs.existsSync(path.resolve(pkgDir, bin))) {
          return { exe: process.execPath, args: [path.resolve(pkgDir, bin), ...args], cwd, env };
        }
      }
      throw new Error('Cline npm giriş noktası bulunamadı; CLINE_BIN ile çalıştırılabilir bir yol verin veya paketi yeniden kurun.');
    }

    return { exe, args, cwd, env };
  }

  /**
   * Cline oturum kimliğini akışta vermez; süreç bittiğinde `~/.cline/data/sessions` altından
   * bu göreve ait oturum bulunup göreve yazılır. Böylece arayüzden "devam et" (`--id`) çalışır.
   */
  override handleExit(code: number | null, taskId: string, store: EventStore, stderr: string): void {
    try {
      const task = store.getTask(taskId);
      const startedEvent = store.getEvents(taskId).find((e) => e.type === 'task.started');
      const cwd = String(startedEvent?.data?.cwd || '');
      const sessionId = task ? this.findSessionId(cwd, task.prompt ?? '', task.startTime ?? 0) : null;
      if (sessionId) store.setTaskSessionId(taskId, sessionId);
    } catch (err: any) {
      process.stderr.write(`[ClineAdapter] Oturum kimliği yazılamadı (${taskId}): ${err.message}\n`);
    }
    super.handleExit(code, taskId, store, stderr);
  }

  /** cwd + istem + zaman eşleşen en yeni Cline oturumunu bulur. */
  findSessionId(cwd: string, prompt: string, since: number): string | null {
    const root = process.env.CLINE_SESSIONS_DIR || path.join(os.homedir(), '.cline', 'data', 'sessions');
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch (err: any) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') process.stderr.write(`[ClineAdapter] Oturum klasörü okunamadı: ${err.message}\n`);
      return null;
    }
    const wantedCwd = path.resolve(cwd || '.').toLowerCase();
    const wantedPrompt = String(prompt || '').trim().slice(0, 80);
    let best: { id: string; started: number } | null = null;

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const metaPath = path.join(root, entry.name, entry.name + '.json');
      let meta: any;
      try {
        meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      } catch {
        continue; // yarım yazılmış dosya
      }
      const started = Number(meta?.started_at) || 0;
      if (since && started && started < since - 10_000) continue;
      if (wantedCwd && String(meta?.cwd || '').toLowerCase() && path.resolve(String(meta.cwd)).toLowerCase() !== wantedCwd) continue;
      const metaPrompt = String(meta?.prompt || '');
      if (wantedPrompt && metaPrompt && !metaPrompt.includes(wantedPrompt)) continue;
      if (!best || started >= best.started) best = { id: String(meta?.session_id || entry.name), started };
    }
    return best?.id ?? null;
  }

  handleStdoutLine(line: string, taskId: string, store: EventStore): void {    const trimmed = line.trim();
    if (!trimmed) return;
    if (TERMINAL.has(store.getTask(taskId)?.status || '')) return;

    let frame: any;
    try {
      frame = JSON.parse(trimmed);
    } catch {
      store.recordEvent(createEvent({
        taskId,
        sessionId: store.getTask(taskId)?.sessionId ?? null,
        agent: this.name,
        type: 'message.delta',
        data: { text: trimmed + '\n' }
      }));
      return;
    }

    if (!frame || typeof frame !== 'object') return;
    const sessionId = store.getTask(taskId)?.sessionId ?? null;
    const record = (type: 'turn.started' | 'message.delta' | 'tool.invoked' | 'tool.completed' | 'usage.updated', data: Record<string, any> = {}) =>
      store.recordEvent(createEvent({ taskId, sessionId, agent: this.name, type, data }));

    if (frame.type === 'hook_event') {
      // agent_start/tool_call/tool_result/agent_end yalnızca işaret; gövdeler agent_event içinde.
      return;
    }

    if (frame.type === 'run_result') {
      // Süreç çıkışı handleExit'te işlenir; burada yalnızca hiç metin akmadıysa son metni yaz.
      const text = typeof frame.text === 'string' ? frame.text.trim() : '';
      const task = store.getTask(taskId);
      if (text && task && !task.assistantText) record('message.delta', { text });
      return;
    }

    if (frame.type !== 'agent_event' || !frame.event || typeof frame.event !== 'object') return;
    const event = frame.event;

    switch (event.type) {
      case 'iteration_start':
        record('turn.started');
        break;

      case 'content_start':
        if (event.contentType === 'text' && typeof event.text === 'string' && event.text) {
          record('message.delta', { text: event.text });
        } else if (event.contentType === 'tool') {
          record('tool.invoked', {
            name: event.toolName || 'unknown',
            input: event.input || {}
          });
        }
        break;

      case 'content_end':
        if (event.contentType === 'tool') {
          const output = Array.isArray(event.output)
            ? event.output.map((o: any) => (typeof o === 'string' ? o : o?.result ?? '')).join('\n')
            : (typeof event.output === 'string' ? event.output : '');
          const failed = Array.isArray(event.output) && event.output.some((o: any) => o && o.success === false);
          record('tool.completed', {
            name: event.toolName || 'unknown',
            result: output,
            ...(failed ? { error: true } : {})
          });
        }
        // contentType 'text': aynı metin content_start ile zaten akıtıldı.
        break;

      case 'usage': {
        const usage = {
          inputTokens: Number(event.totalInputTokens ?? event.inputTokens ?? 0),
          cachedTokens: Number(event.totalCacheReadTokens ?? event.cacheReadTokens ?? 0),
          outputTokens: Number(event.totalOutputTokens ?? event.outputTokens ?? 0),
          reasoningTokens: Number(event.reasoningTokenCount ?? 0)
        };
        if (usage.inputTokens || usage.outputTokens) record('usage.updated', { usage });
        break;
      }

      default:
        // iteration_end / done: terminal durum handleExit tarafından yazılır.
        break;
    }
  }
}
