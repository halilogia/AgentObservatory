import fs from 'node:fs';
import path from 'node:path';
import type { EventStore } from '../core/event_store.ts';
import type { AgentType } from '../core/types.ts';
import { classifyFailure } from '../core/failure.ts';

export interface CommandOptions {
  taskId?: string;
  prompt: string;
  cwd?: string;
  sessionId?: string | null;
  dangerouslySkipPermissions?: boolean;
  sandbox?: string;
  timeoutSeconds?: number;
  effort?: string;
  model?: string;
}

export interface BuiltCommand {
  exe: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
}

const TERMINAL_STATUSES = new Set(['completed', 'failed', 'cancelled']);

export abstract class BaseAdapter {
  readonly name: AgentType;
  /** 'spawn' = CLI süreci (varsayılan), 'http' = süreçsiz yerel sunucu (LM Studio). */
  readonly transport: 'spawn' | 'http' = 'spawn';

  constructor(name: AgentType) {
    this.name = name;
  }

  abstract buildCommand(opts: CommandOptions): BuiltCommand;

  abstract handleStdoutLine(line: string, taskId: string, store: EventStore): void;

  cleanupTask(_taskId: string): void {}

  protected resolveNpmCmdEntry(exe: string, pkgNames: string[], binNames: string[] = []): string | null {
    if (!/\.(cmd|bat)$/i.test(exe)) return null;
    for (const pkgName of pkgNames) {
      const pkgDir = path.join(path.dirname(exe), 'node_modules', ...pkgName.split('/'));
      const manifest = path.join(pkgDir, 'package.json');
      if (!fs.existsSync(manifest)) continue;
      try {
        const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
        let bin = typeof pkg.bin === 'string' ? pkg.bin : undefined;
        if (!bin && pkg.bin && typeof pkg.bin === 'object') {
          for (const k of [...binNames, pkgName, path.basename(pkgName)]) {
            if (typeof pkg.bin[k] === 'string') { bin = pkg.bin[k]; break; }
          }
        }
        if (typeof bin === 'string') {
          const entry = path.resolve(pkgDir, bin);
          if (fs.existsSync(entry)) return entry;
        }
      } catch { /* ignore malformed manifest */ }
    }
    return null;
  }

  handleExit(code: number | null, taskId: string, store: EventStore, stderr: string): void {
    const task = store.getTask(taskId);
    if (!task) return;

    // Do NOT overwrite immutable terminal states (e.g. if the task was already cancelled)
    if (TERMINAL_STATUSES.has(task.status)) {
      return;
    }

    if (code === 0) {
      store.recordEvent({
        id: `evt_exit_${taskId}`,
        taskId,
        sessionId: task.sessionId,
        agent: this.name,
        tier: 1,
        type: 'task.completed',
        data: { exitCode: code, result: task.assistantText },
        timestamp: Date.now()
      });
    } else {
      // Kota / kimlik / model hatası ayrımı: orkestratör ve 3D ofis "bozuk" ile "bekliyor"u ayırt eder
      const failure = classifyFailure(`${stderr}\n${task.assistantText || ''}`);
      store.recordEvent({
        id: `evt_err_${taskId}`,
        taskId,
        sessionId: task.sessionId,
        agent: this.name,
        tier: 1,
        type: 'task.failed',
        data: { exitCode: code, error: stderr.trim() || `Süreç çıkış kodu: ${code}`, errorKind: failure.kind, ...(failure.cooldownMs ? { cooldownMs: failure.cooldownMs } : {}) },
        timestamp: Date.now()
      });
    }
  }
}
