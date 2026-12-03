// observatory web_engines: Motor/takım tanımları, OpenCode/LM Studio model keşfi ve motor kota durumu.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { resolveBinary } from '../core/paths.ts';
import { probeLmStudio } from '../core/lmstudio.ts';
import type { LmStatus } from '../core/lmstudio.ts';
import type { AccountPoolManager } from '../core/account_pool.ts';
import type { ExtraCtx } from './serve.ts';

export interface ModelDef { id: string; label: string; sub: string }
export type TeamId = 'turuncu' | 'mavi' | 'kirmizi' | 'siyah';

/** Takım meta bilgisi tek yerde: renk + dil anahtarı (ad, lang-tr/lang-en içindeki team.<id> anahtarından gelir) */
export const TEAMS: Array<{ id: TeamId; color: string; labelKey: string }> = [
  { id: 'turuncu', color: '#D97757', labelKey: 'team.turuncu' },
  { id: 'mavi', color: '#4285F4', labelKey: 'team.mavi' },
  { id: 'kirmizi', color: '#E5484D', labelKey: 'team.kirmizi' },
  { id: 'siyah', color: '#3A3A3C', labelKey: 'team.siyah' }
];

export interface EngineDef {
  id: 'claude' | 'codex' | 'agy' | 'opencode' | 'commandcode' | 'cline' | 'lmstudio' | 'copilot';
  team: TeamId;
  label: string;
  color: string;
  models: ModelDef[];
  efforts: string[];
  write: boolean;
  note?: string;
}

export const ENGINES: EngineDef[] = [
  { id: 'claude', team: 'turuncu', label: 'Claude Code', color: '#D97757', write: false, efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
    note: 'engines.claude.note',
    models: [
      { id: 'sonnet', label: 'Claude Sonnet 5.5', sub: 'models.sonnet' },
      { id: 'opus', label: 'Claude Opus 5.5', sub: 'models.opus' },
      { id: 'haiku', label: 'Claude Haiku 5.5', sub: 'models.haiku' }
    ] },
  { id: 'codex', team: 'kirmizi', label: 'Codex', color: '#E5484D', write: true, efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'],
    models: [{ id: 'gpt-6-astra', label: 'GPT-6 Astra', sub: 'models.gpt6astra' }] },
  { id: 'opencode', team: 'siyah', label: 'OpenCode', color: '#3A3A3C', write: true, efforts: [],
    note: 'engines.opencode.note',
    models: [
      { id: 'opencode/deepseek-v4.1-flash-free', label: 'DeepSeek V4.1 Flash', sub: 'models.free' },
      { id: 'opencode/big-pickle', label: 'Big Pickle', sub: 'models.free' }
    ] },
  { id: 'commandcode', team: 'siyah', label: 'Command Code', color: '#3A3A3C', write: false, efforts: [],
    note: 'engines.commandcode.note', models: [{ id: '', label: 'Command Code', sub: 'models.cliDefault' }] },
  { id: 'cline', team: 'siyah', label: 'Cline', color: '#0EA5E9', write: true, efforts: ['low', 'medium', 'high', 'xhigh'],
    note: 'engines.cline.note',
    models: [
      { id: '', label: 'Cline (varsayılan)', sub: 'models.cliDefault' },
      { id: 'cline-free/nemotron-3.5-super-vl', label: 'Nemotron 3.5 Super VL', sub: 'models.free' }
    ] },
  { id: 'lmstudio', team: 'siyah', label: 'LM Studio', color: '#7C3AED', write: false, efforts: [],
    note: 'engines.lmstudio.note',
    // Modeller çalışma anında yerel sunucudan okunur; sunucu kapalıysa bu yedek satır görünür ama motor "kurulu değil" sayılır.
    models: [{ id: '', label: 'LM Studio (yerel sunucu)', sub: 'models.local' }] },
  // GitHub Copilot: Education/Pro hesapta yalnızca 'auto' modeli yanıt veriyor (API diğer modelleri reddediyor).
  { id: 'copilot', team: 'siyah', label: 'GitHub Copilot', color: '#6E40C9', write: true, efforts: ['low', 'medium', 'high'],
    models: [
      { id: 'auto', label: 'Copilot Auto', sub: 'models.cliDefault' }
    ] },
  { id: 'agy', team: 'mavi', label: 'Antigravity (agy)', color: '#4285F4', write: false, efforts: ['low', 'medium', 'high'],
    note: 'engines.agy.note',
    models: [
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', sub: 'models.gemini38flash' },
      { id: 'gemini-4-argon', label: 'Gemini 4 Argon', sub: 'models.gemini4argon' }
    ] }
];

const UPPER = new Set(['vl', 'glm', 'gpt', 'llm', 'ai']);

export function humanizeModel(id: string): string {
  return id.replace(/^[^/]*\//, '').replace(/-free$/, '').split('-').filter(Boolean)
    .map((t) => (UPPER.has(t) || /^\d+b$/i.test(t) ? t.toUpperCase() : t.charAt(0).toUpperCase() + t.slice(1))).join(' ');
}

/** `opencode models` çıktısından ücretsiz OpenCode (Zen) modelleri: 'opencode/...' satırları, big-pickle önce */
export function parseOpenCodeModels(text: string): ModelDef[] {
  const ids = Array.from(new Set(String(text).split(/\r?\n/).map((l) => l.trim()).filter((l) => /^opencode\/[\w.-]+$/.test(l))));
  ids.sort((a, b) => {
    const aDeep = a.toLowerCase().includes('deepseek');
    const bDeep = b.toLowerCase().includes('deepseek');
    if (aDeep && !bDeep) return -1;
    if (!aDeep && bDeep) return 1;
    if (a === 'opencode/big-pickle') return -1;
    if (b === 'opencode/big-pickle') return 1;
    return a.localeCompare(b);
  });
  return ids.map((id) => ({ id, label: humanizeModel(id), sub: 'models.free' }));
}

const OPENCODE_TTL_MS = 10 * 60 * 1000;
const LM_TTL_MS = 5000;

export function listOpenCodeViaCli(): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(resolveBinary('opencode'), ['models'], { timeout: 20000, windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout) => (err ? reject(err) : resolve(String(stdout))));
  });
}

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
