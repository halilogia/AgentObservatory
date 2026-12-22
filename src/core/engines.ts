// Motor/takım tanımları ve OpenCode model listesi. Terminal arayüzü de web modülü de buradan okur.
import { execFile } from 'node:child_process';
import { resolveBinary } from './paths.ts';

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
  { id: 'claude', team: 'turuncu', label: 'Claude Code', color: '#D97757', write: true, efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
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
  // Kimlikler `agy models` çıktısındaki taban adlardır; çaba ayrı verilir (--effort).
  { id: 'agy', team: 'mavi', label: 'Antigravity (agy)', color: '#4285F4', write: true, efforts: ['low', 'medium', 'high'],
    note: 'engines.agy.note',
    models: [
      { id: 'gemini-4-hydrogen', label: 'Gemini Hydrogen', sub: 'models.agy' },
      { id: 'gemini-4-carbon', label: 'Gemini Carbon', sub: 'models.agy' },
      { id: 'gemini-4-neon', label: 'Gemini Neon', sub: 'models.agy' },
      { id: 'gemini-helium', label: 'Gemini Helium', sub: 'models.agy' },
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', sub: 'models.agy' },
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', sub: 'models.agy' }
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

export function listOpenCodeViaCli(): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(resolveBinary('opencode'), ['models'], { timeout: 20000, windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout) => (err ? reject(err) : resolve(String(stdout))));
  });
}
