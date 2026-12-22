// LM Studio bir CLI değil: yerel OpenAI uyumlu sunucu. Bu adaptör süreç başlatmaz,
// AgentRunner `transport === 'http'` görünce görevi doğrudan HTTP sohbetiyle yürütür.
import { BaseAdapter } from './base_adapter.ts';
import type { BuiltCommand } from './base_adapter.ts';
import type { EventStore } from '../core/event_store.ts';

export class LmStudioAdapter extends BaseAdapter {
  /** Süreç yok: görev HTTP ile yürür (agent_runner startHttpTask). */
  readonly transport = 'http' as const;

  constructor() {
    super('lmstudio');
  }

  buildCommand(): BuiltCommand {
    throw new Error('LM Studio HTTP üzerinden çalışır; komut satırı süreci başlatmaz.');
  }

  handleStdoutLine(_line: string, _taskId: string, _store: EventStore): void {
    // Akış olayları AgentRunner tarafında doğrudan yazılır.
  }
}
