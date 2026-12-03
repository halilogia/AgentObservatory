// LM Studio yerel model sunucusu: OpenAI uyumlu uç (varsayılan http://127.0.0.1:1234/v1).
// Süreç başlatmaz, API anahtarı istemez; durum + model listesi + akışlı sohbet yalnızca HTTP üzerinden yürür.
// Adres OBS_LMSTUDIO_URL ile değiştirilebilir (LM Link ile uzak makine de olabilir).

export interface LmModel { id: string; label: string }
export interface LmStatus { up: boolean; baseUrl: string; models: LmModel[]; error?: string; latencyMs?: number }

export const DEFAULT_LMSTUDIO_URL = 'http://127.0.0.1:1234/v1';

export type FetchLike = (url: string, init?: any) => Promise<any>;

/** Sondaki eğik çizgiler atılır: uçlar `base + '/models'` biçiminde birleştirilir. */
export function lmStudioBase(override?: string): string {
  return String(override || process.env.OBS_LMSTUDIO_URL || DEFAULT_LMSTUDIO_URL).replace(/\/+$/, '');
}

/** Model kimliğinden okunur ad: 'qwen3.5-4b' → 'Qwen3.5 4B'. Kimlik korunur, yalnızca etiket türetilir. */
export function lmModelLabel(id: string): string {
  return String(id)
    .replace(/\.gguf$/i, '')
    .split(/[/\-_]/)
    .filter(Boolean)
    .map((t) => (/^\d+b$/i.test(t) ? t.toUpperCase() : t.charAt(0).toUpperCase() + t.slice(1)))
    .join(' ');
}

/** Sunucu ayakta mı, hangi modeller yüklü? Hata durumunda up:false + error döner, fırlatmaz. */
export async function probeLmStudio(o: { baseUrl?: string; timeoutMs?: number; fetchImpl?: FetchLike } = {}): Promise<LmStatus> {
  const base = lmStudioBase(o.baseUrl);
  const f = o.fetchImpl || (globalThis.fetch as FetchLike | undefined);
  if (!f) return { up: false, baseUrl: base, models: [], error: 'fetch yok' };
  const t0 = Date.now();
  try {
    const r = await f(base + '/models', { signal: AbortSignal.timeout(o.timeoutMs ?? 2500), headers: { accept: 'application/json' } });
    if (!r || !r.ok) return { up: false, baseUrl: base, models: [], error: `HTTP ${r?.status ?? '?'}` };
    const j = await r.json();
    const ids: string[] = (Array.isArray(j?.data) ? j.data : [])
      .map((m: any) => String(m?.id ?? ''))
      .filter(Boolean);
    return { up: true, baseUrl: base, models: ids.map((id) => ({ id, label: lmModelLabel(id) })), latencyMs: Date.now() - t0 };
  } catch (e: any) {
    return { up: false, baseUrl: base, models: [], error: e?.message || 'ulaşılamadı' };
  }
}

export interface LmChatOptions {
  model: string;
  prompt: string;
  system?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
  onDelta?: (text: string) => void;
  signal?: AbortSignal;
}

export interface LmChatResult { text: string; usage?: any }

async function safeText(r: any): Promise<string> {
  try { return String(await r.text()); } catch { return ''; }
}

/** Akışlı sohbet: her parça onDelta'ya düşer, birleşik metin döner. HTTP hatası fırlatır (çağıran task.failed yazar). */
export async function chatLmStudio(o: LmChatOptions): Promise<LmChatResult> {
  const base = lmStudioBase(o.baseUrl);
  const f = o.fetchImpl || (globalThis.fetch as FetchLike | undefined);
  if (!f) throw new Error('LM Studio: fetch yok');
  const messages = [
    ...(o.system ? [{ role: 'system', content: o.system }] : []),
    { role: 'user', content: o.prompt }
  ];
  const signal = o.signal ?? AbortSignal.timeout(o.timeoutMs ?? 600000);
  const r = await f(base + '/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
    body: JSON.stringify({ model: o.model || undefined, messages, stream: true, temperature: 0.2 }),
    signal
  });
  if (!r || !r.ok) {
    const body = r ? await safeText(r) : '';
    throw new Error(`LM Studio HTTP ${r?.status ?? '?'}${body ? ': ' + body.slice(0, 200) : ''}`);
  }
  // Sunucu akış yerine tek yanıt döndürdüyse (stream desteklenmiyorsa) gövdeyi doğrudan oku.
  if (!r.body || typeof r.body.getReader !== 'function') {
    const j = await r.json().catch(() => null);
    const text = String(j?.choices?.[0]?.message?.content ?? '');
    if (text) o.onDelta?.(text);
    return { text, usage: j?.usage };
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let text = '';
  let usage: any;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      let j: any;
      try { j = JSON.parse(payload); } catch { continue; }
      if (j?.usage) usage = j.usage;
      const delta = j?.choices?.[0]?.delta?.content ?? j?.choices?.[0]?.text ?? '';
      if (!delta) continue;
      const s = String(delta);
      text += s;
      o.onDelta?.(s);
    }
  }
  return { text, usage };
}
