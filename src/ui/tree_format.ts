import type { TaskSummary } from '../core/types.ts';
import { cleanText, describeTool, hms, paint, truncate } from './tui_format.ts';

export const STALE_MS = 60 * 60 * 1000; // bir saatten uzun "çalışıyor" görünen kayıtlar büyük olasılıkla bitmemiş eski oturumlardır
export const TASK_LIMIT = 80;

export type Color = Parameters<typeof paint>[0];

export const AGENT_COLOR: Record<string, Color> = {
  claude: 'magenta',
  codex: 'cyan',
  agy: 'blue',
  opencode: 'yellow',
  commandcode: 'gray',
  cline: 'cyan',
  hermes: 'green',
  ollama: 'white',
  freebuff: 'white'
};

export const DEFAULT_AGENT_MODEL: Record<string, string> = {
  codex: 'gpt-6-astra',
  claude: 'claude-sonnet-5-5',
  agy: 'gemini-4-hydrogen',
  opencode: 'opencode/big-pickle',
  commandcode: 'commandcode',
  cline: 'cline'
};

/** Takım rozeti: renkli nokta + takım adı (emoji değil). Takımlar: turuncu=claude, mavi=agy, kırmızı=codex, siyah=opencode. */
const AGENT_TEAM: Record<string, { name: string; color: Color }> = {
  claude: { name: 'turuncu', color: 'orange' },
  agy: { name: 'mavi', color: 'blue' },
  codex: { name: 'kırmızı', color: 'red' },
  opencode: { name: 'siyah', color: 'gray' },
  commandcode: { name: 'siyah', color: 'gray' },
  cline: { name: 'siyah', color: 'gray' }
};

/** Ekranda çalışan bir görev var mı: animasyon zamanlayıcısı yalnızca o zaman sık çizer (son çizimden). */
let hasLive = false;

export function getHasLive(): boolean {
  return hasLive;
}

export function setHasLive(value: boolean): void {
  hasLive = value;
}

export function fmtDuration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}d${String(sec % 60).padStart(2, '0')}s`;
}

export function fmtTokens(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1000) return Math.round(n / 1000) + 'k';
  return String(n);
}

/** Oturum satırı süresi: dk/sa biçimi ("12dk"). */
export function fmtSpan(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  return min < 60 ? `${min}dk` : `${Math.floor(min / 60)}sa${String(min % 60).padStart(2, '0')}dk`;
}

export function isLive(t: TaskSummary, now: number): boolean {
  return (t.status === 'running' || t.status === 'pending') && now - t.startTime < STALE_MS;
}

const ANSI_RE = /\x1b\[[0-9;?]*[A-Za-z]/g;
const ANSI_AT = /\x1b\[[0-9;?]*[A-Za-z]/y;

/** ANSI kaçış dizilerini saymadan görünür karakter uzunluğu. */
export function visibleLen(s: string): number {
  return s.replace(ANSI_RE, '').length;
}

/** ANSI kodlarını koruyarak satırı görünür genişliğe göre keser; renk taşmasını sıfırlar. */
export function clipAnsi(s: string, max: number): string {
  if (max <= 0) return '';
  if (visibleLen(s) <= max) return s;
  const limit = Math.max(1, max - 1);
  let out = '';
  let vis = 0;
  for (let i = 0; i < s.length;) {
    // yapışkan (y) regex: her karakterde s.slice(i) kopyası yok (eski hali uzun satırda O(n²) idi)
    ANSI_AT.lastIndex = i;
    const m = s.charCodeAt(i) === 27 ? ANSI_AT.exec(s) : null;
    if (m) { out += m[0]; i += m[0].length; continue; }
    if (vis >= limit) break;
    out += s[i];
    vis++;
    i++;
  }
  return out + '…' + '\x1b[0m';
}

/** Görünür genişliğe göre (ANSI kaçışlarını saymadan) satırı böler; kare yüksekliği doğru kalsın diye. */
export function wrapAnsi(line: string, width: number): string[] {
  const out: string[] = [];
  let cur = '';
  let vis = 0;
  let active = ''; // açık renk/stil kodları: bölünen satırın devamı aynı renkte kalsın
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\x1b') {
      ANSI_AT.lastIndex = i;
      const m = ANSI_AT.exec(line);
      if (m) {
        if (m[0].endsWith('m')) active = m[0] === '\x1b[0m' || m[0] === '\x1b[m' ? '' : active + m[0];
        cur += m[0]; i += m[0].length - 1; continue;
      }
    }
    if (vis >= width) { out.push(cur + '\x1b[0m'); cur = active; vis = 0; }
    cur += line[i];
    vis++;
  }
  out.push(cur);
  return out;
}

/**
 * Yalnızca bugün etkin olan görevler (bitiş veya başlangıç zamanı bugüne ait) ya da şu an çalışanlar.
 * Bugün hiç görev yoksa geçmişi tamamen gizlemek yerine listedeki en yeni görevleri (TASK_LIMIT'e kadar) göster.
 */
export function todayOrLatest(tasks: TaskSummary[], now: number): TaskSummary[] {
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  const today = tasks.filter((t) => isLive(t, now) || t.startTime >= startOfToday || (t.endTime ?? t.startTime) >= startOfToday);
  return (today.length > 0 ? today : tasks).slice(0, TASK_LIMIT);
}

const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
export const spinFrame = (now: number): string => SPINNER[Math.floor(now / 200) % SPINNER.length];

/** Ayrıntı sayfası durum satırı: dönen ikon · son araç · süre · araç sayısı çubuğu (çalışırken kısa ışık hareketi). */
export function liveBar(t: TaskSummary, now: number, width: number): string {
  const n = t.toolsUsed.length;
  const tool = t.toolsUsed[n - 1];
  const label = tool ? toolLine(tool.name, tool.input) : 'başlıyor…';
  const SEG = 12;
  const filled = Math.min(n, SEG);
  const pulse = Math.floor(now / 250) % 2 === 0;
  const bar = '▰'.repeat(Math.max(0, filled - 1)) + (filled > 0 ? (pulse ? '▰' : '▱') : '') + '▱'.repeat(SEG - filled);
  const tail = ` ${fmtDuration(now - t.startTime)} ${paint('yellow', bar)} ${paint('gray', n + ' araç')}`;
  return `${paint('yellow', spinFrame(now))} ${truncate(label, Math.max(10, width - 32))}${tail}`;
}

export function statusGlyph(t: TaskSummary, now: number): string {
  if (isLive(t, now)) return paint('yellow', spinFrame(now));
  if (t.status === 'running' || t.status === 'pending') return paint('gray', '◌');
  if (t.status === 'completed') return paint('green', '✔');
  if (t.status === 'cancelled') return paint('gray', '■');
  return paint('red', '✖');
}

/** Kullanılan model adı; model belirtilmemişse veya ajan adıyla aynıysa ajanın varsayılan modeli. */
export function modelName(t: TaskSummary): string {
  if (t.model && t.model !== t.agent) return t.model;
  return DEFAULT_AGENT_MODEL[t.agent] || t.model || t.agent;
}

export function toolLine(name: string, input: any): string {
  const info = describeTool(name, input);
  return `${info.name} ${info.target}`.trim();
}

/** assistantText 50 KB'a kadar büyür: temizlenmiş hali görev nesnesi başına bir kez hesaplanır (animasyon her 200 ms'de çizer). */
const cleanedText = new WeakMap<TaskSummary, string>();
function cleanAssistant(t: TaskSummary): string {
  let v = cleanedText.get(t);
  if (v === undefined) { v = cleanText(t.assistantText); cleanedText.set(t, v); }
  return v;
}

export function lastActivity(t: TaskSummary, width: number): string {
  if (t.error) return paint('red', 'hata: ' + truncate(cleanText(t.error), width));
  const tool = t.toolsUsed[t.toolsUsed.length - 1];
  if (t.status === 'running' && tool) return paint('gray', '› ' + truncate(toolLine(tool.name, tool.input), width));
  const text = cleanAssistant(t);
  if (text) {
    // son söz: kelime ortasından başlamasın
    const tail = text.length > width ? text.slice(-width).replace(/^\S*\s/, '') : text;
    return paint('gray', '“' + truncate(tail, width) + '”');
  }
  if (tool) return paint('gray', '› ' + truncate(toolLine(tool.name, tool.input), width));
  return paint('gray', truncate(cleanText(t.prompt), width));
}

/** Alt ajan rozeti: `[N alt ajan]` (dal kapalıysa önünde ▸). */
export function subBadge(n: number, folded = false): string {
  return n > 0 ? ' ' + paint('magenta', (folded ? '▸ ' : '') + `[${n} alt ajan]`) : '';
}

export function nodeLines(
  t: TaskSummary,
  prefix: string,
  childPrefix: string,
  cols: number,
  now: number,
  selected: boolean,
  label?: string,
  badge = ''
): string[] {
  const contentWidth = Math.max(30, cols - 3);
  const dur = fmtDuration(isLive(t, now) ? now - t.startTime : t.durationMs);
  const tag = (label ? paint('gray', label + ' ') : '') + (teamBadge(t.agent) ? teamBadge(t.agent) + ' ' : '') + paint(AGENT_COLOR[t.agent] || 'white', paint('bold', modelName(t)));
  const tokens = t.usage?.totalTokens ? paint('gray', ' · ' + fmtTokens(t.usage.totalTokens) + ' tok') : '';
  const mark = selected ? paint('cyan', '▸') : ' ';
  const head = `${mark}${prefix}${statusGlyph(t, now)} ${tag} ${paint('gray', t.taskId.slice(-8))} ${paint('gray', 'başladı ' + hms(t.startTime) + ' · ' + (isLive(t, now) ? 'sürüyor ' : 'sürdü ') + dur)}${tokens}${badge}`;
  const act = lastActivity(t, Math.max(20, contentWidth - childPrefix.length - 5));
  return [clipAnsi(head, contentWidth), clipAnsi(` ${childPrefix}${act}`, contentWidth)];
}

export function teamBadge(agent: string): string {
  const tm = AGENT_TEAM[agent];
  return tm ? paint(tm.color, '●') : '';
}

export const sessionKey = (sessionId: string) => `session:${sessionId}`;

/** Aynı oturumun turları (eskiden yeniye) tek satırda: durum · ajan/model · oturum · mesaj sayısı · süre · token › son etkinlik. */
export function sessionLine(
  turns: TaskSummary[],
  cols: number,
  now: number,
  selected: boolean,
  expanded: boolean,
  subs = 0
): string {
  const contentWidth = Math.max(30, cols - 3);
  const last = turns[turns.length - 1];
  const live = turns.some((t) => isLive(t, now));
  const span = live ? now - turns[0].startTime : turns.reduce((a, t) => a + t.durationMs, 0);
  const tokens = turns.reduce((a, t) => a + (t.usage?.totalTokens || 0), 0);
  const name = modelName(last);
  const emoji = teamBadge(last.agent) ? teamBadge(last.agent) + ' ' : '';
  const glyph = live ? paint('yellow', spinFrame(now)) : statusGlyph(last, now);
  const fold = paint('gray', expanded ? '▾' : '▸');
  const mark = selected ? paint('cyan', '▸') : ' ';
  const startStr = turns[0]?.startTime ? `başladı ${hms(turns[0].startTime)} · ` : '';
  const head = `${mark}${fold} ${glyph} ${emoji}${paint(AGENT_COLOR[last.agent] || 'white', paint('bold', name))} ${paint('gray', String(last.sessionId).slice(0, 8) + ' ' + startStr + turns.length + ' mesaj · ' + (live ? 'sürüyor ' : 'sürdü ') + fmtSpan(span) + (tokens ? ' · ' + fmtTokens(tokens) + ' tok' : ''))}${subBadge(subs)}`;
  const room = Math.max(8, contentWidth - visibleLen(head) - 1);
  return clipAnsi(head + ' ' + lastActivity(last, room), contentWidth);
}
