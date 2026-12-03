import { globalSqlite } from '../core/sqlite_store.ts';
import type { TaskEvent, TaskSummary } from '../core/types.ts';
import { TranscriptRenderer } from './transcript.ts';
import { cleanText, hms, paint, truncate } from './tui_format.ts';
import {
  AGENT_COLOR,
  fmtDuration,
  isLive,
  liveBar,
  modelName,
  setHasLive,
  statusGlyph,
  wrapAnsi
} from './tree_format.ts';

/** Ayrıntı sayfasında en fazla bu kadar en yeni olay yüklenir (yüz binlerce olaylı oturumda açılış saniyeler sürmesin). */
export const DETAIL_EVENT_LIMIT = 5000;

/** Son çizilen ayrıntı sayfasının kaydırma çubuğu geometrisi (fare sürükleme için): üst satır (0 tabanlı), görünür satır, toplam satır. */
let detailGeom = { top: 3, room: 0, total: 0 };

/** Çubuk üzerindeki fare satırından (1 tabanlı terminal satırı) kaydırma değerini hesaplar; sığan içerikte null. */
export function scrollFromBarRow(y: number, g: { top: number; room: number; total: number } = detailGeom): number | null {
  if (g.total <= g.room) return null;
  const thumb = Math.max(1, Math.round((g.room * g.room) / g.total));
  const y0 = Math.min(g.room - 1, Math.max(0, y - 1 - g.top));
  const ratio = g.room === thumb ? 0 : Math.min(1, Math.max(0, (y0 - thumb / 2) / (g.room - thumb)));
  const start = Math.round(ratio * (g.total - g.room));
  return g.total - g.room - start;
}

/** Oturumun alt ajanları: ana akışın altında girintili, etiketli blok (görev, durum, süre, araçlar, son yanıt). */
export function subagentLines(subs: TaskSummary[], width: number, now: number): string[] {
  const out: string[] = [];
  for (const s of subs) {
    const dur = fmtDuration(isLive(s, now) ? now - s.startTime : s.durationMs);
    out.push('');
    out.push(`  ${statusGlyph(s, now)} ${paint('bold', paint('magenta', 'alt ajan'))} ${paint('gray', modelName(s) + ' · ' + dur + ' · ' + s.toolsUsed.length + ' araç')}`);
    out.push(`  │ ${paint('gray', 'görev:')} ${truncate(cleanText(s.prompt), Math.max(10, width - 14))}`);
    const names = [...new Set(s.toolsUsed.map((x) => x.name))].slice(0, 8).join(', ');
    if (names) out.push(`  │ ${paint('gray', 'araçlar: ' + truncate(names, Math.max(10, width - 16)))}`);
    const last = cleanText(s.assistantText);
    if (s.error) out.push(`  └ ${paint('red', 'hata: ' + truncate(cleanText(s.error), Math.max(10, width - 14)))}`);
    else if (last) out.push(`  └ ${truncate(last, Math.max(10, width - 8))}`);
  }
  return out;
}

/**
 * Ayrıntı sayfasının sohbet metni, artımlı: olaylar bir kez işlenir, tamamlanan satırlar genişlik başına bir kez sarılır.
 * Eskiden her kare (çalışırken 200 ms'de bir) tüm olaylar baştan çiziliyordu: 958 turluk oturumda kare başına ~2 sn.
 */
export class TranscriptView {
  private raw = '';
  private tail = '';            // son '\n'den sonraki yarım satır (henüz sarılmadı)
  private wrapped: string[] = [];
  private width = 0;
  private readonly r: TranscriptRenderer;
  private readonly model: string;

  constructor(model?: string, omitted = 0) {
    this.model = model || '';
    this.r = new TranscriptRenderer((x) => this.append(x), { color: true, fullPrompt: true });
    if (omitted > 0) this.append(paint('gray', `… önceki ${omitted} olay gösterilmiyor (yalnızca en yeni ${DETAIL_EVENT_LIMIT} olay)`) + '\n\n');
  }

  push(events: TaskEvent[]): void {
    for (const e of events) {
      if (e.type === 'task.started' && !e.data?.model && this.model) e.data = { ...e.data, model: this.model };
      this.r.push(e);
    }
  }

  private append(x: string): void {
    this.raw += x;
    this.tail += x;
    if (!this.width || !x.includes('\n')) return;
    const parts = this.tail.split('\n');
    this.tail = parts.pop() ?? '';
    for (const p of parts) for (const w of wrapAnsi(p, this.width)) this.wrapped.push(w);
  }

  /** Sarılmış satırlar; sondaki boşluk/boş satırlar atılır (tam çizimdeki trimEnd ile aynı görünüm). */
  lines(width: number): string[] {
    if (width !== this.width) {
      this.width = width;
      const parts = this.raw.split('\n');
      this.tail = parts.pop() ?? '';
      this.wrapped = [];
      for (const p of parts) for (const w of wrapAnsi(p, width)) this.wrapped.push(w);
    }
    const out = this.wrapped.slice();
    const tail = this.tail.replace(/\s+$/, '');
    if (tail) {
      out.push(...wrapAnsi(tail, width));
    } else {
      while (out.length && !out[out.length - 1].trim()) out.pop();
      if (out.length) out[out.length - 1] = out[out.length - 1].replace(/\s+$/, '');
    }
    return out;
  }
}

export function renderDetail(
  t: TaskSummary,
  events: TaskEvent[],
  opts: { cols: number; rows: number; now: number; scroll?: number; subs?: TaskSummary[]; view?: TranscriptView }
): string {
  const { cols, rows, now } = opts;
  const width = Math.max(40, cols - 2); // son iki sütun: boşluk + kaydırma çubuğu
  const live = isLive(t, now);
  const out: string[] = [];
  const tag = paint(AGENT_COLOR[t.agent] || 'white', paint('bold', modelName(t)));
  out.push(`${paint('bold', 'Sohbet')}  ${paint('gray', hms(now))}   ${paint('gray', '[Esc] geri  [↑↓] kaydır  [O] Ofis Yönetimi  [W] Web paneli  [Q] çıkış')}`);
  out.push(`${statusGlyph(t, now)} ${tag}   ${paint('gray', t.taskId + ' · ' + fmtDuration(live ? now - t.startTime : t.durationMs))}`);
  setHasLive(live);
  if (live) out.push(liveBar(t, now, width));
  out.push(paint('gray', '─'.repeat(Math.min(width, 120))));

  let tv = opts.view;
  if (!tv) { tv = new TranscriptView(t.model); tv.push(events); }
  const lines = tv.lines(width);
  if (opts.subs?.length) for (const l of subagentLines(opts.subs, width, now)) lines.push(...wrapAnsi(l, width));
  const room = Math.max(4, rows - out.length - 1);
  detailGeom = { top: out.length, room, total: lines.length };
  const maxScroll = Math.max(0, lines.length - room);
  const scroll = Math.min(Math.max(0, opts.scroll ?? 0), maxScroll);
  const end = lines.length - scroll;
  const view = lines.slice(Math.max(0, end - room), end);
  if (scroll > 0 && view.length) view[view.length - 1] = paint('gray', `… ${scroll} satır aşağıda (↓ ile in)`);
  // sağ kenarda kaydırma çubuğu: yalnızca içerik ekrana sığmıyorsa (iz: gri, tutamaç: parlak)
  if (lines.length > room) {
    const start = Math.max(0, end - room);
    const thumb = Math.max(1, Math.round((room * room) / lines.length));
    const top = Math.round((start / (lines.length - room)) * (room - thumb));
    view.forEach((l, i) => {
      const on = i >= top && i < top + thumb;
      // önce satır sonunu sil, sonra çubuğu sondan bir önceki sütuna koy (son sütunda yazma sonrası silme çubuğu da silerdi)
      view[i] = l + '\x1b[0m\x1b[K' + `\x1b[${cols - 1}G` + (on ? paint('white', '┃') : paint('gray', '│'));
    });
  }
  out.push(...view);
  return out.join('\n');
}

/** Oturumun tüm turlarını tek sohbet akışına birleştirir; alt ajan olayları ve sahte "Interrupted for 0s" kayıtları çıkarılır. */
export function sessionTranscript(sessionId: string): { task: TaskSummary; events: TaskEvent[]; subs: TaskSummary[] } | null {
  const meta = sessionMeta(sessionId);
  if (!meta) return null;
  return { task: meta.task, events: globalSqlite.getEventsForSession(sessionId).filter(meta.keep), subs: meta.subs };
}

/** Oturumun özet görevi + olay süzgeci (ana tur olayları; "Interrupted for 0s" iptalleri hariç). */
function sessionMeta(sessionId: string): { task: TaskSummary; subs: TaskSummary[]; turnKey: string; keep: (e: TaskEvent) => boolean } | null {
  // yüzlerce turlu oturumda tüm görev satırlarını (araç listesi + yanıt metni) okumak revizyon başına ~250 ms sürüyordu:
  // tur yapısı hafif dökümden, tam özet yalnızca son tur ve alt ajanlar için okunur
  const index = globalSqlite.getSessionTaskIndex(sessionId);
  const turns = index.filter((t) => !t.parentTaskId);
  if (turns.length === 0) return null;
  const lastTurn = globalSqlite.getTask(turns[turns.length - 1].taskId);
  if (!lastTurn) return null;
  const subs = index.filter((t) => !!t.parentTaskId).map((t) => globalSqlite.getTask(t.taskId)).filter((t): t is TaskSummary => !!t);
  const started = new Map(turns.map((t) => [t.taskId, t.startTime]));
  const keep = (e: TaskEvent) => {
    if (e.parentTaskId || !started.has(e.taskId)) return false;
    if (e.type === 'task.cancelled') return e.taskId === lastTurn.taskId && e.timestamp - (started.get(e.taskId) ?? 0) >= 1000;
    return true;
  };
  const task: TaskSummary = {
    ...lastTurn,
    taskId: `${sessionId.slice(0, 8)} · ${turns.length} mesaj`,
    startTime: turns[0].startTime,
    durationMs: turns.reduce((a, t) => a + t.durationMs, 0)
  };
  return { task, subs, turnKey: `${turns.length}:${lastTurn.taskId}`, keep };
}

/** Açık ayrıntı sayfasının durumu: veritabanı revizyonu değişince yalnızca son okunan seq'ten sonraki olaylar eklenir. */
export interface DetailState {
  id: string;
  task: TaskSummary;
  subs: TaskSummary[];
  view: TranscriptView;
  lastSeq: number;
  turnKey: string;
}

export function loadDetail(id: string): DetailState | null {
  const bySession = id.startsWith('session:');
  const key = bySession ? id.slice(8) : id;
  const meta = bySession ? sessionMeta(key) : null;
  const task = bySession ? meta?.task : globalSqlite.getTask(key);
  if (!task) return null;
  const by = bySession ? 'session' : 'task';
  const events = globalSqlite.getEventsTail(by, key, DETAIL_EVENT_LIMIT);
  const omitted = events.length >= DETAIL_EVENT_LIMIT ? Math.max(0, globalSqlite.countEvents(by, key) - events.length) : 0;
  const view = new TranscriptView(task.model, omitted);
  view.push(meta ? events.filter(meta.keep) : events);
  return { id, task, subs: meta?.subs ?? [], view, lastSeq: events.length ? events[events.length - 1].seq : 0, turnKey: meta?.turnKey ?? '' };
}

/** Yeni olayları mevcut görünüme ekler; oturumda yeni tur başladıysa (süzgeç değişir) baştan yükler. */
export function refreshDetail(d: DetailState): DetailState | null {
  if (!d.id.startsWith('session:')) {
    const task = globalSqlite.getTask(d.id);
    if (!task) return null;
    const events = globalSqlite.getEventsTail('task', d.id, DETAIL_EVENT_LIMIT, d.lastSeq);
    d.view.push(events);
    if (events.length) d.lastSeq = events[events.length - 1].seq;
    d.task = task;
    return d;
  }
  const meta = sessionMeta(d.id.slice(8));
  if (!meta) return null;
  if (meta.turnKey !== d.turnKey) return loadDetail(d.id);
  const events = globalSqlite.getEventsTail('session', d.id.slice(8), DETAIL_EVENT_LIMIT, d.lastSeq);
  d.view.push(events.filter(meta.keep));
  if (events.length) d.lastSeq = events[events.length - 1].seq;
  d.task = meta.task;
  d.subs = meta.subs;
  return d;
}
