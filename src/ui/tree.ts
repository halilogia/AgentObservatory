import { globalSqlite } from '../core/sqlite_store.ts';
import type { TaskSummary } from '../core/types.ts';
import { openWebPanel } from '../commands/web_opener.ts';
import { renderOfficeView } from './office_view.ts';
import { startIngest } from '../ingest/index.ts';
import { paint } from './tui_format.ts';
import { TASK_LIMIT, getHasLive, sessionKey } from './tree_format.ts';
import {
  loadDetail,
  refreshDetail,
  renderDetail,
  scrollFromBarRow,
  type DetailState
} from './tree_detail.ts';
import {
  diffTreeLines,
  getTreeScroll,
  renderTree,
  treeGeom,
  treeLineMap
} from './tree_render.ts';

export {
  DEFAULT_AGENT_MODEL,
  modelName,
  sessionKey,
  teamBadge,
  visibleLen
} from './tree_format.ts';

export {
  DETAIL_EVENT_LIMIT,
  TranscriptView,
  loadDetail,
  refreshDetail,
  renderDetail,
  scrollFromBarRow,
  sessionTranscript,
  subagentLines,
  type DetailState
} from './tree_detail.ts';

export {
  diffTreeLines,
  renderTree,
  treeGeom,
  treeLineMap,
  type TreeFrame
} from './tree_render.ts';

export function runTree(args: string[], opts?: { onSwitchToLive?: () => void }): void {
  globalSqlite.reapStaleTasks();
  const once = args.includes('--once');
  let onlyRunning = false;
  let selectedId: string | null = null;
  let detailId: string | null = null;
  let detailScroll = 0;
  let lastOrder: string[] = [];
  const expanded = new Set<string>();
  const collapsed = new Set<string>(); // alt ajan dalı kapatılmış görevler (varsayılan: açık)
  let lastFoldable: string[] = [];
  let statusBanner: string | null = null;
  let statusTimer: NodeJS.Timeout | null = null;
  let officeActive = false;
  let ingest: { stop: () => void } | null = null;

  // Animation reads only cached data; poll SQLite revisions every 800 ms.
  let cachedTasks: TaskSummary[] = [];
  let cacheAt = 0;
  let revision = '';
  let animationOnly = false;
  let detail: DetailState | null = null;
  let detailStale = false;
  const refreshTasks = (force = false): TaskSummary[] => {
    const now = Date.now();
    if (force || (!animationOnly && now - cacheAt >= 800)) {
      const nextRevision = globalSqlite.getTaskRevision();
      if (force || revision !== nextRevision) {
        cachedTasks = globalSqlite.getRecentTasks(TASK_LIMIT);
        detailStale = true;
        revision = nextRevision;
      }
      cacheAt = now;
    }
    return cachedTasks;
  };

  const setStatus = (msg: string) => {
    statusBanner = paint('cyan', '🌐 ' + msg);
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      statusBanner = null;
      redraw();
    }, 5000);
    redraw();
  };

  // Otomatik web acilisi kaldirildi; kullanici [W] ile acar.
  const sessionOf = (id: string | null): string | null =>
    !id ? null : id.startsWith('session:') ? id.slice(8) : globalSqlite.getTask(id)?.sessionId ?? null;

  const frame = (): string => {
    const cols = process.stdout.columns || 120;
    const rows = process.stdout.rows || 40;
    const now = Date.now();
    refreshTasks();
    if (officeActive) return renderOfficeView({ cols, rows, now, tasks: refreshTasks(), statusBanner });
    if (detailId) {
      // açılışta son DETAIL_EVENT_LIMIT olay yüklenir; sonra yalnızca revizyon değişince yeni olaylar eklenir
      if (!detail || detail.id !== detailId) detail = loadDetail(detailId);
      else if (detailStale) detail = refreshDetail(detail);
      detailStale = false;
      if (detail) return renderDetail(detail.task, [], { cols, rows, now, scroll: detailScroll, subs: detail.subs, view: detail.view });
      detailId = null;
    }
    detail = null;
    const tasks = refreshTasks();
    const f = renderTree(tasks, { onlyRunning, cols, rows, now, selectedId, expanded, collapsed, statusBanner });
    lastOrder = f.order;
    lastFoldable = f.foldable;
    if (!selectedId || !f.order.includes(selectedId)) {
      selectedId = f.order[0] ?? null;
      if (selectedId && !once) return renderTree(tasks, { onlyRunning, cols, rows, now, selectedId, expanded, collapsed, statusBanner }).text;
    }
    return f.text;
  };

  if (once || !process.stdin.isTTY) {
    console.log(frame());
    process.exit(0);
  }
  // Canlı TUI açıkken harici oturumlar (Antigravity/agy, Claude, Codex, OpenCode) SQLite'a aksın.
  if (!once && process.env.NODE_ENV !== 'test') {
    try {
      ingest = startIngest({ sources: ['claude', 'codex', 'opencode', 'agy'], activeMinutes: 60, backfill: true, follow: true });
    } catch (err) {
      statusBanner = paint('red', 'otomatik ingest başlatılamadı: ' + (err as Error).message);
    }
  }
  const restoreScreen = () => {
    process.stdout.write('\x1b[?1006l\x1b[?1002l\x1b[?1000l\x1b[?1049l');
  };
  const onExitCleanup = () => {
    ingest?.stop();
    restoreScreen();
    process.stdout.off('resize', handleResize);
    clearInterval(animTimer);
  };
  process.on('exit', onExitCleanup);

  // Kare terminal yüksekliğine kırpılır, sona satır sonu basılmaz: aksi halde her çizimde ekran bir satır kayar ve başlık alta yığılır.
  // Kirli kontrolü: içerik değişmediyse terminale hiç yazılmaz (kare üretimi ucuz, yazım+flush pahalı).
  let lastDrawn: string[] = [];
  const draw = () => {
    const content = frame();
    const lines = content.split('\n').slice(0, Math.max(4, (process.stdout.rows || 40) - 1));
    const payload = diffTreeLines(lastDrawn, lines);
    lastDrawn = lines;
    if (payload) process.stdout.write(payload);
  };
  process.stdout.write('\x1b[?1049h');
  // fare: tekerlek + çubuğu sürükleme (SGR kipi). Bu kipte metin seçmek için Shift+sürükle gerekir.
  process.stdout.write('\x1b[?1000h\x1b[?1002h\x1b[?1006h');
  const redraw = () => { process.stdout.write('\x1b[2J\x1b[H'); lastDrawn = []; draw(); };
  // Terminal yeniden boyutlandırıldığında (büyütme/küçültme) çerçeveyi tazele: aksi halde eski boyutla
  // çizilen satırlar kayar ve başlık ekrandan silinir.
  const handleResize = () => redraw();
  process.stdout.on('resize', handleResize);
  redraw();
  const timer = setInterval(draw, 800);
  // animasyon: çalışan görev varken dönen ikon / ışık çubuğu için daha sık çiz (yoksa 800 ms'lik çizim yeter)
  const animTimer = setInterval(() => {
    if (!getHasLive() || officeActive) return;
    animationOnly = true;
    try { draw(); } finally { animationOnly = false; }
  }, 200);
  process.stdin.setRawMode(true);
  process.stdin.resume();

  const move = (d: number) => {
    if (lastOrder.length === 0) return;
    const i = Math.max(0, Math.min(lastOrder.length - 1, (selectedId ? lastOrder.indexOf(selectedId) : 0) + d));
    selectedId = lastOrder[i];
    draw();
  };
  const cleanupTree = () => {
    clearInterval(timer);
    clearInterval(animTimer);
    if (statusTimer) clearTimeout(statusTimer);
    ingest?.stop();
    ingest = null;
    process.stdout.off('resize', handleResize);
    process.stdin.off('data', onData);
    process.off('exit', onExitCleanup);
    restoreScreen();
  };
  const switchToLive = async () => {
    cleanupTree();
    if (opts?.onSwitchToLive) {
      opts.onSwitchToLive();
      return;
    }
    const [{ TerminalUI }, { globalStore }] = await Promise.all([
      import('./tui.ts'),
      import('../core/event_store.ts')
    ]);
    new TerminalUI(globalStore).startWatchMode(300, true);
  };

  const onData = (buf: Buffer | string) => {
    const k = buf.toString();
    if (k.includes('\x1b[<')) {
      const cols = process.stdout.columns || 120;
      for (const m of k.matchAll(/\x1b\[<(\d+);(\d+);(\d+)([Mm])/g)) {
        const b = Number(m[1]), x = Number(m[2]), y = Number(m[3]);
        const wheel = b === 64 ? -1 : b === 65 ? 1 : 0; // -1 yukarı, 1 aşağı
        if (wheel) {
          if (detailId) detailScroll = Math.max(0, detailScroll - wheel * 3);
          else if (!officeActive) move(wheel * 3);
        } else if (detailId && !officeActive && m[4] === 'M' && (b === 0 || b === 32) && x >= cols - 2) {
          const s = scrollFromBarRow(y);
          if (s !== null) detailScroll = s;
        } else if (!detailId && !officeActive && m[4] === 'M' && (b === 0 || b === 32) && x >= cols - 2) {
          // ağaç modunda çubuğa tıklama/sürükleme: imleç satırını gövde indeksine çevir, seçimi taşı
          const y0 = Math.min(treeGeom.room - 1, Math.max(0, y - 1 - treeGeom.top));
          const ratio = treeGeom.room <= 1 ? 0 : Math.min(1, Math.max(0, y0 / (treeGeom.room - 1)));
          const targetIdx = Math.min(lastOrder.length - 1, Math.max(0, Math.round(ratio * (lastOrder.length - 1))));
          if (lastOrder[targetIdx]) selectedId = lastOrder[targetIdx];
        } else if (!detailId && !officeActive && m[4] === 'M' && b === 0 && x < cols - 2) {
          // ağaç gövdesine tıklama: tıklanan satırın görevini seç
          const clickedId = treeLineMap[getTreeScroll() + (y - 1 - treeGeom.top)];
          if (clickedId) selectedId = clickedId;
        }
      }
      draw();
      return;
    }
    if (k === 'q' || k === 'Q' || k === '\x03') {
      cleanupTree();
      process.stdout.write('\x1b[2J\x1b[H');
      process.exit(0);
    }
    if (k === 'c' || k === 'C') {
      void switchToLive();
      return;
    }
    if (officeActive) {
      if (k === 'o' || k === 'O' || k === '\x1b' || k === ' ' || k === '\b') { officeActive = false; redraw(); return; }
      if (k === 'w' || k === 'W') {
        setStatus('Web paneli açılıyor (http://127.0.0.1:8788)...');
        openWebPanel(8788, setStatus);
      }
      return;
    }
    if (detailId) {
      if (k === 'o' || k === 'O') { officeActive = true; detailId = null; redraw(); return; }
      if (k === 'w' || k === 'W') {
        setStatus('Web paneli açılıyor (http://127.0.0.1:8788)...');
        openWebPanel(8788, setStatus);
        return;
      }
      if (k === '\x1b' || k === '\x7f' || k === '\b') { detailId = null; redraw(); }
      else if (k === '\x1b[A' || k === 'k' || k === 'K') { detailScroll += 1; draw(); }
      else if (k === '\x1b[B' || k === 'j' || k === 'J') { detailScroll = Math.max(0, detailScroll - 1); draw(); }
      else if (k === '\x1b[5~') { detailScroll += 10; draw(); }
      else if (k === '\x1b[6~') { detailScroll = Math.max(0, detailScroll - 10); draw(); }
      else if (k === '\x1b[F' || k === 'G') { detailScroll = 0; draw(); }
      return;
    }
    if (k === '\x1b') {
      if (opts?.onSwitchToLive) { void switchToLive(); return; }
      cleanupTree();
      process.stdout.write('\x1b[2J\x1b[H');
      process.exit(0);
    }
    if (k === 'r' || k === 'R') { refreshTasks(true); redraw(); return; }
    else if (k === '\x1b[A' || k === 'k' || k === 'K') move(-1);
    else if (k === '\x1b[B' || k === 'j' || k === 'J') move(1);
    else if (k === '\x1b[5~') move(-10);
    else if (k === '\x1b[6~') move(10);
    else if (k === '\r' || k === '\n') { if (selectedId) { detailId = selectedId; detailScroll = 0; redraw(); } }
    else if (k === ' ' || k === '\x1b[C' || k === '\x1b[D') {
      const sid = sessionOf(selectedId);
      // alt ajanı olan görev: kendi dalı açılır/kapanır (oturum turu olsa bile önce görev dalı)
      if (selectedId && lastFoldable.includes(selectedId)) {
        const shut = collapsed.has(selectedId);
        if (k === '\x1b[D' ? !shut : k === '\x1b[C' ? shut : true) {
          if (shut) collapsed.delete(selectedId); else collapsed.add(selectedId);
          redraw();
        }
      } else if (sid && lastOrder.includes(sessionKey(sid))) {
        const open = expanded.has(sid);
        if (k === '\x1b[D' ? open : k === '\x1b[C' ? !open : true) {
          if (open) expanded.delete(sid); else expanded.add(sid);
          if (!expanded.has(sid)) selectedId = sessionKey(sid);
          redraw();
        }
      }
    }
    else if (k === 'a' || k === 'A') { onlyRunning = !onlyRunning; redraw(); }
    else if (k === 'o' || k === 'O') { officeActive = true; redraw(); return; }
    else if (k === 'w' || k === 'W') {
      setStatus('Web paneli açılıyor (http://127.0.0.1:8788)...');
      openWebPanel(8788, setStatus);
    }
  };
  process.stdin.on('data', onData);
}
