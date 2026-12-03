import { resolveSessionTitle } from '../core/title_generator.ts';
import { globalSqlite } from '../core/sqlite_store.ts';
import type { TaskEvent, TaskSummary } from '../core/types.ts';
import { TranscriptRenderer } from './transcript.ts';
import {
  PAGE_SIZE,
  cleanText,
  clearScreen,
  computeWindow,
  formatDuration,
  hms,
  paint,
  shortId,
  statusLabel,
  truncate
} from './tui_format.ts';
import { getViewMode, setViewMode } from './tui_state.ts';

let pickerTasks: TaskSummary[] = [];
const PICKER_LIMIT = 15;
let selectedIndex = 0;
let scrollOffset = 0;

export function getScrollOffset(): number {
  return scrollOffset;
}

// Seçili satırın indeksini liste sınırları içinde tutar (boş listede 0).
function clampSelection(): void {
  if (pickerTasks.length === 0) {
    selectedIndex = 0;
    return;
  }
  selectedIndex = Math.min(Math.max(0, selectedIndex), pickerTasks.length - 1);
}

export function getSelectedIndex(): number {
  return selectedIndex;
}

// Seçimi delta kadar kaydırır (döngüsel); liste boşsa güvenli no-op.
// clamp=true ise uçlarda durur (PageUp/PageDown), aksi halde döngüsel.
export function moveSelection(delta: number, clamp: boolean = false): void {
  const n = pickerTasks.length;
  if (n === 0 || !Number.isFinite(delta)) return;
  if (clamp) {
    selectedIndex = Math.min(Math.max(0, selectedIndex + delta), n - 1);
  } else {
    selectedIndex = (((selectedIndex + delta) % n) + n) % n;
  }
  renderSessionPicker();
}

// Seçimi mutlak bir indekse (liste sınırlarına kırpılarak) taşır; liste boşsa no-op.
export function jumpSelection(index: number): void {
  const n = pickerTasks.length;
  if (n === 0 || Number.isNaN(index)) return;
  selectedIndex = Math.min(Math.max(0, index), n - 1);
  renderSessionPicker();
}

// Yalnızca test için: seçici listesini doğrudan ayarlar (render etmez).
export function setPickerTasksForTest(tasks: TaskSummary[]): void {
  pickerTasks = tasks;
  selectedIndex = 0;
  scrollOffset = 0;
}

// Son görevleri yükler ve ok tuşlarıyla gezilebilir seçim moduna geçer.
export function showSessionPicker(): TaskSummary[] {
  setViewMode('picker');
  try {
    pickerTasks = globalSqlite.getRecentTasks(PICKER_LIMIT);
  } catch {
    pickerTasks = [];
  }
  renderSessionPicker();
  return pickerTasks;
}

// Yüklü görev listesini sabit yükseklikte (en fazla 15 satır) çizer.
function renderSessionPicker(): void {
  clampSelection();
  const width = Math.max(40, (process.stdout.columns || 80) - 1);
  const total = pickerTasks.length;
  const win = computeWindow(selectedIndex, scrollOffset, total);
  scrollOffset = win.offset;
  const rule = (label = ''): string => {
    const head = label ? `─── ${label} ` : '';
    return paint('gray', head + '─'.repeat(Math.max(0, width - head.length)));
  };
  const lines: string[] = [];

  lines.push(truncate(` 🔭 AGENT OBSERVATORY · Oturum / Görev Seçici · Son ${total} görev`, width));
  lines.push(paint('cyan', '═'.repeat(width)));
  lines.push(win.hasAbove ? paint('gray', `   ▲ daha fazla (${win.offset} görev yukarıda)`) : '');

  if (total === 0) lines.push(paint('gray', ' Kayıtlı görev bulunamadı.'));
  for (let i = win.offset; i < win.end; i++) {
    const t = pickerTasks[i];
    const selected = i === selectedIndex;
    const running = t.status === 'running' || t.status === 'pending';
    const duration = formatDuration(running ? Date.now() - t.startTime : t.durationMs);
    const icon = t.status === 'completed' ? '✔' : running ? '▶' : t.status === 'cancelled' ? '⏹' : '✖';
    const prefix = `${selected ? ' ▶ ' : '   '}[${String(i + 1).padStart(2)}] ${hms(t.startTime).slice(0, 5)} [${t.agent.toUpperCase()}] ${icon} ${duration} │ `;
    const prompt = cleanText(t.prompt) || '(boş prompt)';
    const row = prefix + truncate(prompt, Math.max(4, width - prefix.length));
    if (selected) {
      lines.push(paint('bold', paint('cyan', row)));
    } else {
      const color = t.status === 'completed' ? 'green' : running ? 'yellow' : t.status === 'cancelled' ? 'yellow' : 'red';
      lines.push(row.replace(icon, paint(color, icon)));
    }
  }

  lines.push(win.hasBelow
    ? paint('gray', `   ▼ daha fazla (${total} görevden ${selectedIndex + 1}'üncüsü)`)
    : (total > 0 ? paint('gray', `   (${total} görevden ${selectedIndex + 1}'üncüsü)`) : ''));

  const sel = total > 0 ? pickerTasks[selectedIndex] : null;
  lines.push(rule('Seçili Görev Detayı'));
  lines.push(sel
    ? truncate(` ID: ${shortId(sel.taskId, 14)} │ Oturum: ${shortId(sel.sessionId, 8)} │ Model: ${sel.model || '-'}`, width)
    : ' -');
  const selTitle = sel ? resolveSessionTitle(sel.sessionId, sel.agent, [sel.prompt]) : '';
  if (sel && selTitle && selTitle !== 'Yeni sohbet') {
    lines.push(truncate(` Başlık: ${paint('yellow', selTitle)}`, width));
  }
  lines.push(sel ? truncate(` Prompt: ${cleanText(sel.prompt) || '(boş prompt)'}`, width) : ' -');
  lines.push(paint('yellow', truncate('[↑ / ↓] Gezin · [Enter] İncele · [Esc / C] Canlı Akış · [Q] Çıkış', width)));

  clearScreen();
  process.stdout.write(lines.join('\n') + '\n');
}

// Seçici listesindeki n. (1 tabanlı) görevi açar; geçersizse false döner.
export function selectSession(n: number): boolean {
  if (!Number.isInteger(n) || n < 1 || n > pickerTasks.length) return false;
  selectedIndex = n - 1;
  inspectTask(pickerTasks[n - 1].taskId);
  return true;
}

// Enter: vurgulanan görevi inceler; liste boşsa no-op.
export function openSelected(): boolean {
  clampSelection();
  if (pickerTasks.length === 0) return false;
  inspectTask(pickerTasks[selectedIndex].taskId);
  return true;
}

// Seçici/inceleme modu tuş işleyicisi. 'live': canlı akışa dönülmeli, 'handled': işlendi, null: ilgisiz tuş.
// Ok tuşları yalnızca picker modunda çalışır.
export function handlePickerKey(key: string): 'live' | 'handled' | null {
  const mode = getViewMode();
  if (mode === 'picker') {
    if (key === '\u001b[A' || key === '\u001bOA' || key === 'k' || key === 'K') { moveSelection(-1); return 'handled'; }
    if (key === '\u001b[B' || key === '\u001bOB' || key === 'j' || key === 'J') { moveSelection(1); return 'handled'; }
    if (key === '\u001b[5~') { moveSelection(-PAGE_SIZE, true); return 'handled'; }
    if (key === '\u001b[6~') { moveSelection(PAGE_SIZE, true); return 'handled'; }
    if (key === '\u001b[H' || key === '\u001b[1~') { jumpSelection(0); return 'handled'; }
    if (key === '\u001b[F' || key === '\u001b[4~') { jumpSelection(pickerTasks.length - 1); return 'handled'; }
    if (key === '\r' || key === '\n') { openSelected(); return 'handled'; }
    if (/^[1-9]$/.test(key)) { selectSession(Number(key)); return 'handled'; }
    if (key === '\u001b' || key === 'c' || key === 'C') return 'live';
  } else if (mode === 'inspect') {
    if (key === 's' || key === 'S' || key === '\u001b') { showSessionPicker(); return 'handled'; }
    if (key === 'c' || key === 'C') return 'live';
  }
  return null;
}

// Bir görevin özetini ve tüm olaylarını adım adım basar.
export function inspectTask(taskId: string): void {
  setViewMode('inspect');
  clearScreen();

  let task: TaskSummary | null = null;
  let events: TaskEvent[] = [];
  try {
    task = globalSqlite.getTask(taskId);
    events = globalSqlite.getEvents(taskId);
  } catch (err: any) {
    console.log(paint('red', `Hata: ${err.message}`));
  }

  console.log(paint('cyan', '═'.repeat(80)));
  console.log(` ${paint('bold', '🔍 GÖREV İNCELEME')} · ${paint('gray', taskId)}`);
  console.log(paint('cyan', '═'.repeat(80)));

  if (!task && events.length === 0) {
    console.log(paint('red', ' Görev bulunamadı.'));
  } else {
    if (task) {
      const running = task.status === 'running' || task.status === 'pending';
      const duration = formatDuration(running ? Date.now() - task.startTime : task.durationMs);
      console.log(` Ajan: ${paint('cyan', `[${task.agent.toUpperCase()}]`)} · Durum: ${statusLabel(task.status)} · Süre: ${duration} · Başlangıç: ${hms(task.startTime)}`);
      console.log(` Oturum ID: ${paint('yellow', task.sessionId || '-')}${task.model ? ` · Model: ${task.model}` : ''}`);
      if (task.parentTaskId) console.log(` Üst görev: ${paint('gray', task.parentTaskId)}`);
      console.log(` Prompt: ${paint('bold', cleanText(task.prompt))}`);
      if (task.usage) {
        console.log(` ${paint('magenta', '📊 TOKEN')}: Girdi: ${task.usage.inputTokens || 0} · Önbellek: ${task.usage.cachedTokens || 0} · Çıktı: ${task.usage.outputTokens || 0}`);
      }
      if (task.error) console.log(` ${paint('red', 'Hata')}: ${task.error}`);
    }
    console.log(paint('gray', '─'.repeat(80)));
    console.log(paint('bold', ` Sohbet (${events.length} olay)`) + '\n');

    // Sohbet görünümü: görevi başlatan CLI'ın kendi ekranı (Claude/Codex/agy/OpenCode skin'i).
    const renderer = new TranscriptRenderer((s) => process.stdout.write(s), { color: true });
    for (const evt of events) {
      if (evt.type === 'task.started' && !evt.data?.model && task?.model) evt.data = { ...evt.data, model: task.model };
      renderer.push(evt);
    }
    renderer.end();
  }

  console.log(paint('cyan', '═'.repeat(80)));
  console.log(paint('yellow', '[Esc / S] Oturum Listesine Dön · [C] Canlı Akış'));
}
