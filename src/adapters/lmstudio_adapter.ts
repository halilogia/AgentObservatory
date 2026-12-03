// LM Studio bir CLI değil: yerel OpenAI uyumlu sunucu. Bu adaptör süreç başlatmaz,
// AgentRunner `transport === 'http'` görünce görevi doğrudan HTTP sohbetiyle yürütür.
import { BaseAdapter } from './base_adapter.ts';
import type { BuiltCommand } from './base_adapter.ts';
import type { AgentCapability, AgentDescriptor } from '../core/mission_types.ts';
import type { EventStore } from '../core/event_store.ts';
import { probeLmStudio } from '../core/lmstudio.ts';

export class LmStudioAdapter extends BaseAdapter {
  /** Süreç yok: görev HTTP ile yürür (agent_runner startHttpTask). */
  readonly transport = 'http' as const;

  constructor() {
    super('lmstudio');
  }

  override getCapabilities(): AgentCapability[] {
    // Yerel sohbet motoru: dosya yazmaz, kabuk komutu çalıştırmaz.
    return ['code.read', 'review.readonly'];
  }

  override async probe(forceRefresh = false): Promise<AgentDescriptor> {
    if (!forceRefresh && this.cachedDescriptor) return this.cachedDescriptor;
    const st = await probeLmStudio();
    this.cachedDescriptor = {
      agent: 'lmstudio',
      displayName: 'LM Studio (yerel)',
      version: st.up ? `${st.models.length} model yüklü` : undefined,
      executablePath: st.baseUrl,
      isAvailable: st.up,
      capabilities: this.getCapabilities(),
      supportedControls: {
        canPause: false,
        canResume: true,
        canInspectDiff: false,
        supportsStructuredApproval: false,
        supportsStreamingJson: true,
        supportsModelSwitching: true
      },
      supportedModels: st.models.map((m) => m.id),
      probedAt: Date.now()
    };
    return this.cachedDescriptor;
  }

  buildCommand(): BuiltCommand {
    throw new Error('LM Studio HTTP üzerinden çalışır; komut satırı süreci başlatmaz.');
  }

  handleStdoutLine(_line: string, _taskId: string, _store: EventStore): void {
    // Akış olayları AgentRunner tarafında doğrudan yazılır.
  }
}
