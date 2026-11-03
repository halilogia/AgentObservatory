// GitHub Copilot CLI adaptörü.
// Headless kullanım: `copilot --allow-all-tools -s -p "<prompt>"` (2026-11-03'te copilot 1.0.105 ile doğrulandı).
// Not: GitHub Education/Pro hesaplarında yalnızca `--model auto` yanıt veriyor; diğer modeller API'de reddediliyor.
import { BaseAdapter } from './base_adapter.ts';
import type { BuiltCommand, CommandOptions } from './base_adapter.ts';
import type { EventStore } from '../core/event_store.ts';
import type { AgentCapability, AgentDescriptor } from '../core/mission_types.ts';
import { createEvent } from '../core/types.ts';
import { resolveBinary, validateCwd } from '../core/paths.ts';

export const COPILOT_DEFAULT_MODEL = 'auto';

export class CopilotAdapter extends BaseAdapter {
  constructor() {
    super('copilot');
  }

  override getCapabilities(): AgentCapability[] {
    return [
      'code.read',
      'code.write',
      'review.readonly',
      'batch.process'
    ];
  }

  override async probe(forceRefresh = false): Promise<AgentDescriptor> {
    if (!forceRefresh && this.cachedDescriptor) {
      return this.cachedDescriptor;
    }
    const info = this.probeBinary('copilot');
    const desc: AgentDescriptor = {
      agent: 'copilot',
      displayName: 'GitHub Copilot CLI',
      version: info.version,
      executablePath: info.exePath,
      isAvailable: info.isAvailable,
      capabilities: this.getCapabilities(),
      supportedControls: {
        canPause: false,
        canResume: true,
        canInspectDiff: false,
        supportsStructuredApproval: false,
        supportsStreamingJson: false,
        supportsModelSwitching: true
      },
      supportedModels: [COPILOT_DEFAULT_MODEL],
      probedAt: Date.now()
    };
    this.cachedDescriptor = desc;
    return desc;
  }

  buildCommand(opts: CommandOptions): BuiltCommand {
    const { prompt, cwd, sessionId, model, dangerouslySkipPermissions = true } = opts;
    const validatedCwd = validateCwd(cwd);

    const args: string[] = [];

    // Etkileşimsiz modda araç onayı olmadığı için bu bayrak zorunlu.
    if (dangerouslySkipPermissions === true) {
      args.push('--allow-all-tools');
    } else {
      throw new Error('Copilot headless modda araç onayı veremez; dangerouslySkipPermissions=true gerekli.');
    }

    // Yalnızca ajan yanıtı: istatistik/banner satırları olay akışını kirletmesin.
    args.push('--silent');
    args.push('--model', model && model.trim() ? model.trim() : COPILOT_DEFAULT_MODEL);

    if (sessionId) {
      args.push('--resume', sessionId);
    }
    if (validatedCwd) {
      args.push('-C', validatedCwd);
    }

    args.push('-p', prompt);

    const exe = resolveBinary('copilot');
    // npm paketi .js loader: EINVAL'i önlemek için node ile çalıştırılır.
    const isJsLoader = /\.js$/i.test(exe);

    return {
      exe: isJsLoader ? process.execPath : exe,
      args: isJsLoader ? [exe, ...args] : args,
      cwd: validatedCwd,
      env: Object.assign({}, process.env)
    };
  }

  handleStdoutLine(line: string, taskId: string, store: EventStore): void {
    const trimmed = line.trimEnd();
    if (!trimmed) return;

    const task = store.getTask(taskId);
    const sessionId = task ? task.sessionId : null;

    store.recordEvent(createEvent({
      taskId,
      sessionId,
      agent: 'copilot',
      tier: 1,
      type: 'message.delta',
      data: { text: trimmed + '\n' }
    }));
  }
}
