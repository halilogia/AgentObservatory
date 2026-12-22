// observatory web_engines: Canlı OpenCode/LM Studio model keşfi ve motor kota durumu (tanımlar: src/core/engines.ts).
import fs from 'node:fs';
import { ENGINES, listOpenCodeViaCli, parseOpenCodeModels } from '../../src/core/engines.ts';
import type { EngineDef, ModelDef } from '../../src/core/engines.ts';
export * from '../../src/core/engines.ts';
import { resolveBinary } from '../../src/core/paths.ts';
import { probeLmStudio } from '../../src/core/lmstudio.ts';
import type { LmStatus } from '../../src/core/lmstudio.ts';
import type { AccountPoolManager } from '../../src/core/account_pool.ts';
import type { ExtraCtx } from '../../src/commands/serve.ts';

const OPENCODE_TTL_MS = 10 * 60 * 1000;
const LM_TTL_MS = 5000;

export interface EngineRegistry {
  enginesNow: () => Promise<EngineDef[]>;
  engineStatus: (db: ExtraCtx['db'], e: EngineDef) => { installed: boolean; limitedUntil: number | null };
}

/** Canlı OpenCode / LM Studio model keşfi ve motor kurulum/kota durumu önbelleği oluşturur. */
export function createEngineRegistry(pool: AccountPoolManager, opencodeListing?: () => Promise<string>): EngineRegistry {
  let ocModels: ModelDef[] | null = null;
  let ocAt = 0;
  let ocPending: Promise<void> | null = null;
  const listing = opencodeListing || listOpenCodeViaCli;

  let lmStatus: LmStatus | null = null;
  let lmAt = 0;

  async function lmStudioNow(): Promise<LmStatus> {
    if (!lmStatus || Date.now() - lmAt > LM_TTL_MS) {
      lmStatus = await probeLmStudio({ timeoutMs: 1500 });
      lmAt = Date.now();
    }
    return lmStatus;
  }

  async function enginesNow(): Promise<EngineDef[]> {
    if (!ocModels || Date.now() - ocAt > OPENCODE_TTL_MS) {
      ocPending = ocPending || listing().then(
        (t) => { const m = parseOpenCodeModels(t); if (m.length) ocModels = m; ocAt = Date.now(); },
        () => { ocAt = Date.now() - OPENCODE_TTL_MS + 30000; }
      ).finally(() => { ocPending = null; });
      if (!ocModels) await ocPending;
    }
    const lm = await lmStudioNow();
    return ENGINES.map((e) => {
      if (e.id === 'opencode' && ocModels) return { ...e, models: ocModels };
      if (e.id === 'lmstudio' && lm.models.length) {
        return { ...e, models: lm.models.map((m) => ({ id: m.id, label: m.label, sub: 'models.local' })) };
      }
      return e;
    });
  }

  function engineStatus(db: ExtraCtx['db'], e: EngineDef): { installed: boolean; limitedUntil: number | null } {
    const installed = e.id === 'lmstudio' ? lmStatus?.up === true : fs.existsSync(resolveBinary(e.id));
    let limitedUntil: number | null = null;
    try {
      const fail = db.prepare("SELECT data, timestamp FROM events WHERE agent = ? AND type = 'task.failed' ORDER BY timestamp DESC LIMIT 1").get(e.id) as any;
      if (fail) {
        const d = JSON.parse(fail.data);
        if (d.errorKind === 'rate_limit') {
          const until = Number(fail.timestamp) + (Number(d.cooldownMs) || 30 * 60000);
          const ok = db.prepare("SELECT 1 FROM events WHERE agent = ? AND type = 'task.completed' AND timestamp > ? LIMIT 1").get(e.id, fail.timestamp);
          if (until > Date.now() && !ok) limitedUntil = until;
        }
      }
      if (e.id === 'agy' || e.id === 'claude') {
        const pooled = pool.listAccounts(e.id);
        if (pooled.length > 0) {
          if (pooled.some((a) => a.isAvailable)) {
            limitedUntil = null;
          } else {
            const minUntil = Math.min(...pooled.map((a) => a.cooldownUntil || 0).filter((u) => u > Date.now()));
            if (Number.isFinite(minUntil) && minUntil > Date.now()) limitedUntil = minUntil;
          }
        }
      }
    } catch (err) {
      if (process.env.DEBUG_ACCOUNTS) console.error('[web] engineStatus error:', err);
    }
    return { installed, limitedUntil };
  }

  return { enginesNow, engineStatus };
}
