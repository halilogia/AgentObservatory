import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { exec } from 'node:child_process';

export interface DiscoveredModel {
  id: string;
  name: string;
  description?: string;
  isDefault?: boolean;
}

// In-memory cache with 60s TTL
const cache: Record<string, { timestamp: number; models: DiscoveredModel[] }> = {};
const CACHE_TTL_MS = 60_000;

/**
 * Discover models available for a specific agent CLI
 */
export async function getAvailableModelsForAgent(agent: string): Promise<DiscoveredModel[]> {
  const normAgent = agent.toLowerCase().trim();
  const now = Date.now();

  if (cache[normAgent] && (now - cache[normAgent].timestamp < CACHE_TTL_MS)) {
    return cache[normAgent].models;
  }

  let models: DiscoveredModel[] = [];

  switch (normAgent) {
    case 'claude':
      models = discoverClaudeModels();
      break;
    case 'codex':
      models = discoverCodexModels();
      break;
    case 'opencode':
      models = await discoverOpenCodeModels();
      break;
    case 'agy':
    case 'antigravity':
      models = discoverAntigravityModels();
      break;
    default:
      models = [
        { id: 'default', name: 'Varsayılan Model', isDefault: true }
      ];
      break;
  }

  cache[normAgent] = { timestamp: now, models };
  return models;
}

/**
 * Automatically discover Claude Code models from local ~/.claude.json cache & official aliases
 */
function discoverClaudeModels(): DiscoveredModel[] {
  const models: DiscoveredModel[] = [
    {
      id: 'claude-fable-5-2',
      name: 'Claude Fable 5.2 (Varsayılan / En Güçlü)',
      description: 'Frontier model: Zorlu otonom iş akışları ve monorepo mühendisliği için optimize',
      isDefault: true
    },
    {
      id: 'claude-fable-5-2[1m]',
      name: 'Claude Fable 5.2 [1M]',
      description: '1 Milyon token bağlam pencereli Fable 5.2'
    },
    {
      id: 'claude-sonnet-5-5',
      name: 'Claude Sonnet 5.5',
      description: 'Yüksek hızlı, güçlü kodlama ve mimari yeteneği'
    },
    {
      id: 'claude-opus-5-5',
      name: 'Claude Opus 5.5',
      description: 'Derin muhakeme ve karmaşık tasarım analizi'
    },
    {
      id: 'claude-haiku-5-5',
      name: 'Claude Haiku 5.5',
      description: 'Hafif, ultra hızlı ve ekonomik'
    },
    {
      id: 'fable',
      name: 'fable (Alias)',
      description: 'En güncel Fable modeline dinamik yönlendirme'
    },
    {
      id: 'sonnet',
      name: 'sonnet (Alias)',
      description: 'En güncel Sonnet modeline dinamik yönlendirme'
    },
    {
      id: 'opus',
      name: 'opus (Alias)',
      description: 'En güncel Opus modeline dinamik yönlendirme'
    }
  ];

  // Try reading ~/.claude.json to extract dynamically cached models
  try {
    const claudeJsonPath = path.join(os.homedir(), '.claude.json');
    if (fs.existsSync(claudeJsonPath)) {
      const data = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf-8'));
      if (Array.isArray(data.additionalModelOptionsCache)) {
        for (const opt of data.additionalModelOptionsCache) {
          if (opt?.value && !models.some(m => m.id === opt.value)) {
            models.push({
              id: opt.value,
              name: opt.label || opt.value,
              description: opt.description
            });
          }
        }
      }
    }
  } catch {
    // Non-blocking fallback to predefined models
  }

  return models;
}

/**
 * Automatically discover Codex models from ~/.codex/config.toml & OpenAI fleet
 */
function discoverCodexModels(): DiscoveredModel[] {
  let activeModel = 'gpt-6.1-sol';

  try {
    const codexConfigPath = path.join(os.homedir(), '.codex', 'config.toml');
    if (fs.existsSync(codexConfigPath)) {
      const content = fs.readFileSync(codexConfigPath, 'utf-8');
      const match = content.match(/model\s*=\s*["']([^"']+)["']/);
      if (match && match[1]) {
        activeModel = match[1];
      }
    }
  } catch {
    // Non-blocking fallback
  }

  const codexModels: DiscoveredModel[] = [
    {
      id: 'gpt-6.2-sol',
      name: 'GPT-6.2 Sol (Flagship Reasoning)',
      description: 'OpenAI en güncel amiral gemisi: En yüksek akıl yürütme gücü',
      isDefault: activeModel === 'gpt-6.2-sol'
    },
    {
      id: 'gpt-6.2-astra',
      name: 'GPT-6.2 Astra',
      description: 'Yeni nesil hızlı frontier model',
      isDefault: activeModel === 'gpt-6.2-astra'
    },
    {
      id: 'gpt-6.1-sol',
      name: 'GPT-6.1 Sol (Flagship Reasoning)',
      description: 'OpenAI amiral gemisi: En yüksek akıl yürütme ve otonom icra gücü',
      isDefault: activeModel === 'gpt-6.1-sol'
    },
    {
      id: 'gpt-6-astra',
      name: 'GPT-6 Astra',
      description: 'Yüksek TPS hızlı frontier model',
      isDefault: activeModel === 'gpt-6-astra'
    },
    {
      id: 'gpt-5.3-codex',
      name: 'GPT-5.3 Codex',
      description: 'Özelleştirilmiş kod üretim ve tamamlama motoru',
      isDefault: activeModel === 'gpt-5.3-codex'
    },
    {
      id: 'o3',
      name: 'o3 (Frontier Reasoning)',
      description: 'Derin matematik ve algoritmik düşünce zinciri',
      isDefault: activeModel === 'o3'
    },
    {
      id: 'gpt-5.6-luna',
      name: 'GPT-5.6 Luna',
      description: 'Dengeli ve düşük gecikmeli genel model',
      isDefault: activeModel === 'gpt-5.6-luna'
    }
  ];

  if (!codexModels.some(m => m.id === activeModel)) {
    codexModels.unshift({
      id: activeModel,
      name: `${activeModel} (Yapılandırılmış)`,
      description: 'Kullanıcının config.toml dosyasında tanımlı model',
      isDefault: true
    });
  }

  return codexModels;
}

/**
 * Automatically discover OpenCode models via `opencode models` CLI
 */
async function discoverOpenCodeModels(): Promise<DiscoveredModel[]> {
  const fallbackModels: DiscoveredModel[] = [
    { id: 'opencode/claude-fable-5-2', name: 'opencode/claude-fable-5-2', isDefault: true },
    { id: 'opencode-go/deepseek-v4.1-flash', name: 'opencode-go/deepseek-v4.1-flash' },
    { id: 'google/gemini-4-argon', name: 'google/gemini-4-argon' },
    { id: 'openai/gpt-6.1-sol', name: 'openai/gpt-6.1-sol' },
    { id: 'opencode-go/claude-haiku-5-5', name: 'opencode-go/claude-haiku-5-5' }
  ];

  return new Promise((resolve) => {
    exec('opencode models', { timeout: 3500 }, (err, stdout) => {
      if (err || !stdout) {
        return resolve(fallbackModels);
      }

      const lines = stdout.split(/\r?\n/)
        .map(l => l.trim())
        .filter(l => l && !l.startsWith('(') && !l.startsWith('DESCRIPTION'));

      if (lines.length === 0) {
        return resolve(fallbackModels);
      }

      // Filter and prioritize popular models
      const popular = lines.filter(l =>
        l.includes('fable') || l.includes('argon') || l.includes('gpt-6') || l.includes('deepseek') || l.includes('opus')
      );

      const result: DiscoveredModel[] = [];
      const seen = new Set<string>();

      for (const id of [...popular, ...lines].slice(0, 35)) {
        if (!seen.has(id)) {
          seen.add(id);
          result.push({
            id,
            name: id,
            isDefault: id === 'opencode/claude-fable-5-2' || id === lines[0]
          });
        }
      }

      resolve(result.length > 0 ? result : fallbackModels);
    });
  });
}

/**
 * Antigravity models fleet
 */
function discoverAntigravityModels(): DiscoveredModel[] {
  return [
    {
      id: 'gemini-4-argon',
      name: 'Gemini 4 Argon',
      description: 'Antigravity varsayılan flagship modeli',
      isDefault: true
    },
    {
      id: 'gemini-4-carbon',
      name: 'Gemini 4 Carbon',
      description: 'Kod ve mühendislik odaklı model'
    },
    {
      id: 'gemini-3.8-flash',
      name: 'Gemini 3.8 Flash',
      description: 'Ultra hızlı ve düşük token maliyetli model'
    },
    {
      id: 'gemini-3.5-pro',
      name: 'Gemini 3.5 Pro',
      description: 'Derin çok modlu analiz modeli'
    }
  ];
}
