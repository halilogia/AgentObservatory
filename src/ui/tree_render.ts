import type { TaskSummary } from '../core/types.ts';
import { hms, paint } from './tui_format.ts';
import {
  TASK_LIMIT,
  clipAnsi,
  isLive,
  nodeLines,
  sessionKey,
  sessionLine,
  setHasLive,
  subBadge,
  todayOrLatest
} from './tree_format.ts';

/** `foldable`: alt ajanı olan (dalı açılıp kapanabilen) görevler. */
export interface TreeFrame {
  text: string;
  order: string[];
  foldable: string[];
}

/** Son çizilen ağacın gövde satırı -> görev kimliği eşlemesi (fare tıklamasında seçim için). */
export let treeLineMap: (string | null)[] = [];

/** Son çizilen ağaç gövdesinin dikey kaydırma ofseti (fare tıklamasında satır eşlemesi için). */
let treeScroll = 0;

export function getTreeScroll(): number {
  return treeScroll;
}

/** Son çizilen ağaç görünümünün kaydırma çubuğu geometrisi (fare sürükleme için): üst satır (0 tabanlı), görünür satır, toplam satır. */
export let treeGeom = { top: 2, room: 0, total: 0 };

/** Ağaç: metin + ekrandaki görev sırası (seçim için). */
export function renderTree(
  tasks: TaskSummary[],
  opts: {
    onlyRunning: boolean;
    cols: number;
    rows: number;
    now: number;
    selectedId?: string | null;
    expanded?: Set<string>;
    collapsed?: Set<string>;
    statusBanner?: string | null;
  }
): TreeFrame {
  const { cols, now } = opts;
  const running = (t: TaskSummary) => isLive(t, now);
  // [A]: yalnızca çalışanlar <-> bugünün görevleri (yoksa kayıtlı en yeni görevler, TASK_LIMIT'e kadar)
  const shown = opts.onlyRunning ? tasks.filter(running).slice(0, TASK_LIMIT) : todayOrLatest(tasks, now);
  const byId = new Map(shown.map((t) => [t.taskId, t]));
  const children = new Map<string, TaskSummary[]>();
  const roots: TaskSummary[] = [];
  for (const t of shown) {
    if (t.parentTaskId && byId.has(t.parentTaskId)) {
      const list = children.get(t.parentTaskId) ?? [];
      list.push(t);
      children.set(t.parentTaskId, list);
    } else {
      roots.push(t);
    }
  }
  // en yeni etkinlik üstte: çalışanlar şu an, biten görevler bitiş (yoksa başlangıç) zamanıyla
  const lastActive = (t: TaskSummary) => (running(t) ? now : t.endTime ?? t.startTime);
  const order = (a: TaskSummary, b: TaskSummary) => lastActive(b) - lastActive(a) || b.startTime - a.startTime;
  roots.sort(order);
  // alt ajan sayısı tüm alt dalları kapsar (alt ajanın alt ajanı da sayılır)
  const descendants = (id: string, depth = 0): number =>
    depth > 16 ? 0 : (children.get(id) ?? []).reduce((n, k) => n + 1 + descendants(k.taskId, depth + 1), 0);

  const counts = { run: 0, ok: 0, fail: 0 };
  let liveFound = false;
  for (const t of shown) {
    if (running(t)) { counts.run++; liveFound = true; }
    else if (t.status === 'completed') counts.ok++;
    else counts.fail++;
  }
  setHasLive(liveFound);

  const header: string[] = [];
  // Dar terminallerde kısa kısayol metni: başlık ikinci satıra sarılıp kaydırma çubuğunu bozmasın.
  const shortcuts = cols < 130
    ? '[↑↓] seç  [Space] aç  [Enter] detay  [A] filtre  [C] Canlı  [O] Ofis  [W] Web  [Q] çıkış'
    : '[↑↓] seç  [Space/→/←] aç/kapat  [Enter] ayrıntı  [A] ' + (opts.onlyRunning ? 'hepsini göster' : 'sadece çalışanları göster') + '  [C] Canlı  [O] Ofis Yönetimi  [W] Web paneli  [Q] çıkış';
  const headLine = `${paint('bold', 'Observatory · Ağaç')}  ${paint('gray', hms(now))}   ${paint('yellow', '● ' + counts.run + ' çalışıyor')}  ${paint('green', '✔ ' + counts.ok)}  ${paint('red', '✖ ' + counts.fail)}   ${paint('gray', shortcuts)}`;
  header.push(clipAnsi(headLine, Math.max(20, cols - 1)));
  header.push(paint('gray', '─'.repeat(Math.max(20, Math.min(cols, 120)))));
  if (opts.statusBanner) {
    header.push(opts.statusBanner);
    header.push(paint('gray', '─'.repeat(Math.max(20, Math.min(cols, 120)))));
  }

  const body: string[] = [];
  const ids: string[] = [];
  const lineToId: (string | null)[] = [];
  let selectedLine = -1;
  if (roots.length === 0) {
    body.push(paint('gray', '(gösterilecek görev yok)'));
    lineToId.push(null);
  }

  const walk = (t: TaskSummary, prefix: string, childPrefix: string, label?: string, inSession = false) => {
    ids.push(t.taskId);
    if (t.taskId === opts.selectedId) selectedLine = body.length;
    const folded = !!opts.collapsed?.has(t.taskId);
    const open = children.has(t.taskId) && !folded;
    body.push(...nodeLines(t, prefix, childPrefix + (open ? '│ ' : '  '), cols, now, t.taskId === opts.selectedId, label, subBadge(descendants(t.taskId), folded)));
    lineToId.push(t.taskId, t.taskId);
    const kids = open ? (children.get(t.taskId) ?? []).sort(order) : [];
    kids.forEach((k, i) => {
      const last = i === kids.length - 1;
      walk(k, childPrefix + (last ? '└─ ' : '├─ '), childPrefix + (last ? '   ' : '│  '), '[ALT AJAN]', inSession);
    });
  };

  // aynı oturumun (≥2) kök turları tek satırda toplanır; sessionId'siz / tekil görevler olduğu gibi kalır
  const bySession = new Map<string, TaskSummary[]>();
  for (const r of roots) {
    if (!r.sessionId) continue;
    const list = bySession.get(r.sessionId) ?? [];
    list.push(r);
    bySession.set(r.sessionId, list);
  }
  const done = new Set<string>();
  for (const r of roots) {
    const turns = r.sessionId ? bySession.get(r.sessionId) : undefined;
    if (!turns || turns.length < 2) {
      walk(r, '', '');
      body.push('');
      lineToId.push(null);
      continue;
    }
    if (done.has(r.sessionId!)) continue;
    done.add(r.sessionId!);
    turns.sort((a, b) => a.startTime - b.startTime);
    const key = sessionKey(r.sessionId!);
    const open = !!opts.expanded?.has(r.sessionId!);
    ids.push(key);
    if (key === opts.selectedId) selectedLine = body.length;
    body.push(sessionLine(turns, cols, now, key === opts.selectedId, open, turns.reduce((n, t) => n + descendants(t.taskId), 0)));
    lineToId.push(key);
    if (open) {
      turns.forEach((t, i) => {
        const lastTurn = i === turns.length - 1;
        walk(t, lastTurn ? ' └─ ' : ' ├─ ', lastTurn ? '    ' : ' │  ', `Turn ${i + 1}`, true);
      });
    }
    body.push('');
    lineToId.push(null);
  }

  // Görünüm penceresi: başlık sabit kalır, yalnızca gövde kayar. Seçili görev pencere içinde ortalanır.
  // Alt satır (taşma bilgisi) ve terminalin son satırı için pay bırakılır; başlık asla yukarı kaymaz.
  let overflow = body.length > Math.max(4, opts.rows - header.length - 2);
  let bodyRoom = Math.max(4, opts.rows - header.length - (overflow ? 1 : 0) - 2);
  overflow = body.length > bodyRoom;
  const scrollOffset = overflow && selectedLine >= 0
    ? Math.min(Math.max(0, selectedLine - Math.floor(bodyRoom / 2)), body.length - bodyRoom)
    : 0;
  treeLineMap = lineToId;
  treeScroll = scrollOffset;
  treeGeom = { top: header.length, room: bodyRoom, total: body.length };
  const view = body.slice(scrollOffset, scrollOffset + bodyRoom);
  // sağ kenarda dikey kaydırma çubuğu: yalnızca gövde ekrana sığmıyorsa (iz: gri, tutamaç: parlak)
  if (overflow) {
    const thumb = Math.max(1, Math.round((bodyRoom * bodyRoom) / body.length));
    const top = Math.round((scrollOffset / (body.length - bodyRoom)) * (bodyRoom - thumb));
    const barCol = Math.max(2, cols - 1);
    view.forEach((l, i) => {
      const on = i >= top && i < top + thumb;
      // satır cols - 3'ü geçmesin: kaydırma çubuğu sütununa sarılmadan yerleşsin
      view[i] = clipAnsi(l, Math.max(1, cols - 3)) + '\x1b[0m\x1b[K' + `\x1b[${barCol}G` + (on ? paint('white', '█') : paint('gray', '│'));
    });
  }
  const out = [...header, ...view];
  if (overflow) {
    const hiddenAbove = scrollOffset;
    const hiddenBelow = body.length - scrollOffset - view.length;
    out.push(paint('gray', `… ${hiddenAbove} yukarıda · ${hiddenBelow} aşağıda (↑↓ ile kaydır)`));
  }
  return { text: out.join('\n'), order: ids, foldable: [...children.keys()].filter((id) => ids.includes(id)) };
}

/** Cursor-addressed updates also erase rows removed from a shorter frame. */
export function diffTreeLines(previous: string[], next: string[]): string {
  let output = '';
  for (let i = 0; i < Math.max(previous.length, next.length); i++) {
    if (previous[i] === next[i]) continue;
    output += `\x1b[${i + 1};1H\x1b[2K${next[i] ?? ''}\x1b[0m`;
  }
  return output;
}
