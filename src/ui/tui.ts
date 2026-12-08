import { EventStore, globalStore } from '../core/event_store.ts';
import { globalSqlite } from '../core/sqlite_store.ts';
import type { TaskEvent } from '../core/types.ts';
import { openWebPanel } from '../commands/web_opener.ts';
import { openOfficeTui } from '../commands/office_opener.ts';
import { startSchedulerDaemon, stopSchedulerDaemon } from '../core/scheduled_tasks.ts';
import { hms, paint, printEvent, type ToolInfo } from './tui_format.ts';
import { getViewMode, setViewMode } from './tui_state.ts';
import { handlePickerKey, showSessionPicker } from './tui_picker.ts';
import {
  handleAutoKey,
  handleQuotaKey,
  handleScheduleKey,
  handleTasteKey,
  showAutoView,
  showQuotaView,
  showScheduleView
} from './tui_views.ts';

export {
  COLORS,
  PAGE_SIZE,
  cleanText,
  closeMessageBlockIfNeeded,
  computeWindow,
  describeTool,
  formatToolCall,
  formatToolCompleted,
  hms,
  paint,
  shortPath,
  truncate,
  type ToolInfo
} from './tui_format.ts';

export { getViewMode, resetViewMode, type ViewMode } from './tui_state.ts';

export {
  getScrollOffset,
  getSelectedIndex,
  handlePickerKey,
  inspectTask,
  jumpSelection,
  moveSelection,
  openSelected,
  selectSession,
  setPickerTasksForTest,
  showSessionPicker
} from './tui_picker.ts';

export {
  formatConfidenceBar,
  getTasteSelectedIndex,
  handleAutoKey,
  handleQuotaKey,
  handleScheduleKey,
  handleTasteKey,
  renderAutoView,
  renderQuotaView,
  renderScheduleView,
  renderTasteView,
  showAutoView,
  showQuotaView,
  showScheduleView,
  showTasteView
} from './tui_views.ts';

const MAX_SEEN_EVENTS = 20000;

const SUBVIEW_HANDLERS: Record<string, (key: string) => 'live' | 'handled' | null> = {
  taste: handleTasteKey,
  auto: handleAutoKey,
  schedule: handleScheduleKey,
  quota: handleQuotaKey
};

export class TerminalUI {
  private store: EventStore;
  private pendingTools: Map<string, ToolInfo> = new Map();
  private boundOnEvent: (evt: TaskEvent) => void;
  private pollInterval: NodeJS.Timeout | null = null;
  private lastSeq: number = 0;
  private seenEventIds: Set<string> = new Set();
  private keyListener: ((chunk: Buffer | string) => void) | null = null;

  constructor(store: EventStore = globalStore) {
    this.store = store;
    this.boundOnEvent = this.onEvent.bind(this);
  }

  start(): void {
    this.renderHeader();
    this.store.on('event', this.boundOnEvent);
  }

  startWatchMode(intervalMs: number = 300, clean: boolean = true): void {
    startSchedulerDaemon();
    try {
      console.clear();
    } catch {}
    this.renderHeader();
    this.store.on('event', this.boundOnEvent);

    this.lastSeq = clean ? globalSqlite.getMaxSeq() : 0;
    if (!clean) {
      this.pollSqlite();
    }

    this.pollInterval = setInterval(() => {
      this.pollSqlite();
    }, intervalMs);

    this.setupKeyboard();
  }

  private loadHistory(limit = 30): void {
    console.log(paint('yellow', `\n📜 [GEÇMİŞ] Son  olay yükleniyor...\n`));
    this.seenEventIds.clear();
    const maxSeq = globalSqlite.getMaxSeq();
    this.lastSeq = Math.max(0, maxSeq - limit);
    this.pollSqlite();
  }

  private returnToLive(debugLog = false): void {
    setViewMode('live');
    try {
      console.clear();
    } catch (err) {
      if (debugLog && process.env.DEBUG_TUI) console.error(err);
    }
    this.renderHeader();
  }

  private setupKeyboard(): void {
    const stdin = process.stdin;
    if (!stdin.isTTY || this.keyListener) return;
    try {
      stdin.setRawMode(true);
    } catch {
      return;
    }
    stdin.resume();
    this.keyListener = (chunk: Buffer | string) => {
      const key = chunk.toString();
      const mode = getViewMode();
      if (key === '\u0003' || key === 'q' || key === 'Q') {
        this.stop();
        process.exit(0);
      } else if (mode === 'picker' || mode === 'inspect') {
        const res = handlePickerKey(key);
        if (res === 'live') this.returnToLive();
        else if (res === null && (key === 'w' || key === 'W')) {
          openWebPanel(8788, (msg) => console.log(paint('cyan', `🌐 ${msg}`)));
        }
      } else if (mode in SUBVIEW_HANDLERS) {
        const res = SUBVIEW_HANDLERS[mode](key);
        if (res === 'live') this.returnToLive(true);
        else if (res === null && (key === 'w' || key === 'W')) {
          openWebPanel(8788, (msg) => console.log(paint('cyan', `🌐 ${msg}`)));
        } else if (res === null && (key === 'o' || key === 'O')) {
          openOfficeTui((msg) => console.log(paint('green', `🏢 ${msg}`)));
        }
      } else if (mode === 'live') {
        if (key === 'a' || key === 'A') {
          showAutoView();
        } else if (key === 'p' || key === 'P') {
          showScheduleView();
        } else if (key === 'k' || key === 'K') {
          showQuotaView();
        } else if (key === 't' || key === 'T') {
          this.openTreeView();
        } else if (key === 's' || key === 'S') {
          showSessionPicker();
        } else if (key === 'o' || key === 'O') {
          openOfficeTui((msg) => console.log(paint('green', `🏢 ${msg}`))); // harici pencere yok; yalnızca yönlendirme mesajı
        } else if (key === 'w' || key === 'W') {
          openWebPanel(8788, (msg) => console.log(paint('cyan', `🌐 ${msg}`)));
        } else if (key === 'c' || key === 'C' || key === '\u001b') {
          // Canlı akışa dön: seçici/inceleme modundan çık, ekranı temizle.
          this.returnToLive();
        } else if (key === 'h' || key === 'H') {
          setViewMode('live');
          this.loadHistory();
        }
      }
    };
    stdin.on('data', this.keyListener);
  }

  stop(): void {
    stopSchedulerDaemon();
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.store.off('event', this.boundOnEvent);
    if (this.keyListener) {
      process.stdin.off('data', this.keyListener);
      this.keyListener = null;
      try {
        if (process.stdin.isTTY) process.stdin.setRawMode(false);
      } catch {}
      process.stdin.pause();
    }
  }

  private pollSqlite(): void {
    // Seçici/inceleme açıkken ekranı bozmamak için bekle; canlı moda dönünce birikenler basılır.
    if (getViewMode() !== 'live') return;
    try {
      const newEvents = globalSqlite.getEventsSinceSeq(this.lastSeq);
      for (const evt of newEvents) {
        if (!this.seenEventIds.has(evt.id)) {
          this.seenEventIds.add(evt.id);
          this.lastSeq = Math.max(this.lastSeq, evt.seq);
          this.renderEvent(evt);
        }
      }
    } catch {
      // Ignore concurrent file lock reads in SQLite WAL
    }
  }

  private openTreeView(): void {
    setViewMode('tree');
    if (this.keyListener) {
      process.stdin.off('data', this.keyListener);
    }
    import('./tree.ts').then(({ runTree }) => {
      runTree([], {
        onSwitchToLive: () => {
          setViewMode('live');
          try {
            if (process.stdin.isTTY) process.stdin.setRawMode(true);
          } catch {}
          process.stdin.resume();
          if (this.keyListener) {
            process.stdin.on('data', this.keyListener);
          }
          try {
            console.clear();
          } catch {}
          this.renderHeader();
          this.pollSqlite();
        }
      });
    }).catch((err) => {
      setViewMode('live');
      if (this.keyListener) {
        process.stdin.on('data', this.keyListener);
      }
      console.error(paint('red', `Ağaç görünümü açılamadı: ${err?.message || err}`));
    });
  }

  renderHeader(): void {
    console.log(paint('cyan', '═'.repeat(80)));
    console.log(` ${paint('bold', '🔭 AGENT OBSERVATORY')} · ${paint('green', 'Canlı Olay Akışı')} · ${paint('gray', hms())}`);
    console.log(` ${paint('gray', 'Kısayollar: [T] Ağaç · [S] Oturum · [A] Otonom · [P] Planlar · [K] Kotalar · [H] Geçmiş · [C] Canlı · [W] Web · [Q] Çıkış')}`);
    console.log(paint('cyan', '═'.repeat(80)));
  }

  onEvent(evt: TaskEvent): void {
    if (getViewMode() !== 'live') return;
    if (this.seenEventIds.has(evt.id)) return;
    this.seenEventIds.add(evt.id);
    this.renderEvent(evt);
  }

  private renderEvent(evt: TaskEvent): void {
    // SQLite tarafını lastSeq zaten süzer; küme yalnızca yakın tekrarlar için gerekir, saatlerce açık kalan izlemede şişmesin
    if (this.seenEventIds.size > MAX_SEEN_EVENTS) {
      for (const id of this.seenEventIds) {
        this.seenEventIds.delete(id);
        if (this.seenEventIds.size <= MAX_SEEN_EVENTS / 2) break;
      }
    }
    printEvent(evt, this.pendingTools);
  }
}
