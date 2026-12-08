import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ExtEvent, ManagedCheck } from './core.ts';
import { flattenOutput, shortId } from './core.ts';

/**
 * Cline CLI (Tier 3): `~/.cline/data/sessions/<id>/<id>.json` + `<id>.messages.json`.
 *
 * Cline kayıt dosyalarını her turda baştan yazar (append-only jsonl değil), bu yüzden
 * offset yerine mesaj kimlikleri izlenir: aynı mesaj iki kez olay üretmez.
 */
export interface ClineSessionMeta {
  session_id?: string;
  cwd?: string;
  prompt?: string;
  model?: string;
  status?: string;
  started_at?: number;
  ended_at?: number;
  interactive?: boolean;
  messages_path?: string;
  metadata?: { prompt?: string; mode?: string };
}

export function defaultClineSessionsDir(): string {
  return path.join(os.homedir(), '.cline', 'data', 'sessions');
}

/** `<user_input mode="act">…</user_input>` sarmalını ve enjeksiyon etiketlerini temizler. */
export function clineUserText(raw: string): string {
  const s = String(raw || '');
  const m = /<user_input[^>]*>([\s\S]*?)<\/user_input>/i.exec(s);
  return (m ? m[1] : s).trim();
}

export interface ClineSourceOptions {
  dir?: string;
  activeMinutes?: number;
  backfill?: boolean;
  isManaged?: ManagedCheck;
  log?: (s: string) => void;
}

interface ClineState {
  seen: Set<string>;
  taskId: string;
  sessionId: string;
  started: boolean;
  completed: boolean;
  skipped: boolean;
  prompt: string;
}

export class ClineSessionSource {
  private dir: string;
  private activeMinutes: number;
  private backfill: boolean;
  private isManaged?: ManagedCheck;
  private log: (s: string) => void;
  private states = new Map<string, ClineState>();
  private startedAt = Date.now();

  constructor(opts: ClineSourceOptions = {}) {
    this.dir = opts.dir || defaultClineSessionsDir();
    this.activeMinutes = opts.activeMinutes ?? 30;
    this.backfill = opts.backfill ?? false;
    this.isManaged = opts.isManaged;
    this.log = opts.log || (() => undefined);
  }

  /** Yeni/aktif oturumları okur; üretilen olayları döndürür (tekrar yazım yok). */
  poll(now = Date.now()): ExtEvent[] {
    const out: ExtEvent[] = [];
    const cutoff = this.backfill ? 0 : now - this.activeMinutes * 60000;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(this.dir, { withFileTypes: true });
    } catch (err: any) {
      // Klasör yoksa Cline kurulu değildir: sessizce atla.
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') this.log(`Cline klasörü okunamadı: ${err.message}`);
      return out;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const sessionDir = path.join(this.dir, entry.name);
      const metaPath = path.join(sessionDir, entry.name + '.json');
      let meta: ClineSessionMeta;
      let stat: fs.Stats;
      try {
        stat = fs.statSync(metaPath);
        if (stat.mtimeMs < cutoff) continue;
        meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      } catch {
        continue; // yarım yazılmış oturum dosyası
      }

      const sessionId = String(meta.session_id || entry.name);
      const messagesPath = meta.messages_path
        ? path.resolve(sessionDir, meta.messages_path)
        : path.join(sessionDir, entry.name + '.messages.json');
      let messages: any[];
      try {
        const parsed = JSON.parse(fs.readFileSync(messagesPath, 'utf8'));
        messages = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.messages) ? parsed.messages : [];
      } catch {
        continue;
      }
      if (!messages.length) continue;

      out.push(...this.consume(sessionId, meta, messages, stat));
    }
    return out;
  }

  private consume(sessionId: string, meta: ClineSessionMeta, messages: any[], stat: fs.Stats): ExtEvent[] {
    const out: ExtEvent[] = [];
    const state = this.states.get(sessionId) ?? {
      seen: new Set<string>(),
      taskId: 'ext_cline_' + shortId(sessionId) + '_1',
      sessionId,
      started: false,
      completed: false,
      skipped: false,
      prompt: ''
    };
    this.states.set(sessionId, state);
    if (state.skipped) return out;
    const cwd = String(meta.cwd || '');
    const model = String(meta.model || '');

    for (const msg of messages) {
      const id = String(msg?.id || '');
      if (!id || state.seen.has(id)) continue;
      const ts = Number(msg?.ts) || stat.mtimeMs;
      const content = Array.isArray(msg?.content) ? msg.content : [];

      if (msg.role === 'user') {
        const textBlocks = content.filter((c: any) => c?.type === 'text').map((c: any) => String(c.text || ''));
        const userText = clineUserText(textBlocks.join('\n'));
        const toolResults = content.filter((c: any) => c?.type === 'tool_result');
        if (toolResults.length) {
          for (const tr of toolResults) {
            out.push({
              taskId: state.taskId, sessionId, agent: 'cline', type: 'tool.completed',
              data: { name: String(tr.name || 'unknown'), result: flattenOutput(tr.content) },
              ts, seed: 'tool_result:' + id + ':' + String(tr.tool_use_id || '')
            });
          }
        }
        if (userText && !state.started) {
          if (this.isManaged?.('cline', userText, ts)) {
            // Observatory kendi başlattı: bu oturumun tamamı Tier 3 dışında kalır.
            state.skipped = true;
            state.seen.add(id);
            return out;
          }
          state.started = true;
          state.prompt = userText;
          out.push({
            taskId: state.taskId, sessionId, agent: 'cline', type: 'task.started',
            data: { prompt: userText, cwd, model }, ts, seed: 'start:' + id
          });
        }
        state.seen.add(id);
        continue;
      }

      if (msg.role === 'assistant') {
        for (const [i, block] of content.entries()) {
          if (block?.type === 'text' && block.text) {
            out.push({
              taskId: state.taskId, sessionId, agent: 'cline', type: 'message.delta',
              data: { text: String(block.text) }, ts, seed: 'text:' + id + ':' + i + ':' + shortId(String(block.text).slice(0, 40))
            });
          } else if (block?.type === 'tool_use') {
            out.push({
              taskId: state.taskId, sessionId, agent: 'cline', type: 'tool.invoked',
              data: { name: String(block.name || 'unknown'), input: block.input || {} },
              ts, seed: 'tool_use:' + String(block.id || id)
            });
          }
        }
        const metrics = msg?.metrics;
        if (metrics && (metrics.inputTokens || metrics.outputTokens)) {
          out.push({
            taskId: state.taskId, sessionId, agent: 'cline', type: 'usage.updated',
            data: { usage: {
              inputTokens: Number(metrics.inputTokens) || 0,
              cachedTokens: Number(metrics.cacheReadTokens) || 0,
              outputTokens: Number(metrics.outputTokens) || 0,
              reasoningTokens: 0
            } },
            ts, seed: 'usage:' + id
          });
        }
        state.seen.add(id);
        continue;
      }

      state.seen.add(id);
    }

    const finished = String(meta.status || '') === 'completed' || Number(meta.ended_at || 0) > 0;
    if (finished && state.started && !state.completed) {
      state.completed = true;
      out.push({
        taskId: state.taskId, sessionId, agent: 'cline', type: 'task.completed',
        data: { exitCode: 0 }, ts: Number(meta.ended_at) || stat.mtimeMs, seed: 'completed:' + sessionId
      });
    }
    return out;
  }
}
