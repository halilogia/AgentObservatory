import path from 'node:path';
import { globalTasteStore, type TasteRule } from '../core/taste_store.ts';
import { getQueueStatus, startOrResumeLoop, stopLoop, type QueueStatus } from '../core/autonomous_queue.ts';
import { getScheduledTasks, type ScheduledTask } from '../core/scheduled_tasks.ts';
import { getTriQuotaTelemetry, type QuotaData } from '../core/quota_telemetry.ts';
import { COLORS, cleanText, clearScreen, computeWindow, paint, truncate } from './tui_format.ts';
import { getViewMode, setViewMode } from './tui_state.ts';

let tasteRules: TasteRule[] = [];
let tasteSelectedIndex = 0;
let tasteScrollOffset = 0;

export function getTasteSelectedIndex(): number {
  return tasteSelectedIndex;
}

export function formatConfidenceBar(conf: number): string {
  const filled = Math.min(10, Math.max(0, Math.round(conf * 10)));
  const empty = 10 - filled;
  const bar = '█'.repeat(filled) + '░'.repeat(empty);
  const color = conf >= 0.85 ? 'green' : conf >= 0.70 ? 'yellow' : 'cyan';
  return paint(color, `[${bar}] ${conf.toFixed(2)}`);
}

export function showTasteView(): TasteRule[] {
  setViewMode('taste');
  globalTasteStore.reload();
  tasteRules = globalTasteStore.getRules();
  tasteSelectedIndex = 0;
  tasteScrollOffset = 0;
  renderTasteView();
  return tasteRules;
}

export function handleTasteKey(key: string): 'live' | 'handled' | null {
  if (getViewMode() !== 'taste') return null;

  if (key === '\u001b[A' || key === '\u001bOA' || key === 'k' || key === 'K') {
    if (tasteRules.length > 0) {
      tasteSelectedIndex = (tasteSelectedIndex - 1 + tasteRules.length) % tasteRules.length;
      renderTasteView();
    }
    return 'handled';
  }
  if (key === '\u001b[B' || key === '\u001bOB' || key === 'j' || key === 'J') {
    if (tasteRules.length > 0) {
      tasteSelectedIndex = (tasteSelectedIndex + 1) % tasteRules.length;
      renderTasteView();
    }
    return 'handled';
  }
  if (key === 'd' || key === 'D') {
    if (tasteRules.length > 0 && tasteRules[tasteSelectedIndex]) {
      const sel = tasteRules[tasteSelectedIndex];
      globalTasteStore.deleteRule(sel.category, sel.text);
      tasteRules = globalTasteStore.getRules();
      if (tasteSelectedIndex >= tasteRules.length) {
        tasteSelectedIndex = Math.max(0, tasteRules.length - 1);
      }
      renderTasteView();
    }
    return 'handled';
  }
  if (key === 'r' || key === 'R') {
    globalTasteStore.reload();
    tasteRules = globalTasteStore.getRules();
    renderTasteView();
    return 'handled';
  }
  if (key === '\u001b' || key === 'c' || key === 'C' || key === 't' || key === 'T') {
    return 'live';
  }
  return null;
}

export function renderTasteView(): void {
  const width = Math.max(40, (process.stdout.columns || 80) - 1);
  const total = tasteRules.length;
  const win = computeWindow(tasteSelectedIndex, tasteScrollOffset, total, 10);
  tasteScrollOffset = win.offset;

  const lines: string[] = [];
  lines.push(truncate(` 🧠 AGENT OBSERVATORY · Kod Zevki (Taste) · ${total} Kural Kayıtlı`, width));
  lines.push(paint('cyan', '═'.repeat(width)));
  lines.push(win.hasAbove ? paint('gray', `   ▲ daha fazla (${win.offset} kural yukarıda)`) : '');

  if (total === 0) {
    lines.push(paint('gray', ' Henüz kaydedilmiş kodlama zevki bulunamadı.'));
  }

  for (let i = win.offset; i < win.end; i++) {
    const r = tasteRules[i];
    const selected = i === tasteSelectedIndex;
    const catTag = `[${r.category.toUpperCase()}]`;
    const bar = formatConfidenceBar(r.confidence);
    const prefix = `${selected ? ' ▶ ' : '   '}${paint('cyan', catTag.padEnd(12))} `;
    const row = prefix + truncate(r.text, Math.max(10, width - prefix.length - 18)) + ' ' + bar;

    if (selected) {
      lines.push(paint('bold', paint('yellow', row)));
    } else {
      lines.push(row);
    }
  }

  lines.push(win.hasBelow
    ? paint('gray', `   ▼ daha fazla (${total} kuraldan ${tasteSelectedIndex + 1}'üncüsü)`)
    : (total > 0 ? paint('gray', `   (${total} kuraldan ${tasteSelectedIndex + 1}'üncüsü)`) : ''));

  lines.push(paint('gray', '─'.repeat(width)));
  if (total > 0 && tasteRules[tasteSelectedIndex]) {
    const sel = tasteRules[tasteSelectedIndex];
    lines.push(` Kategori: ${paint('cyan', sel.category)} │ Güven: ${paint('green', String(sel.confidence))} │ Kaynak: ${path.basename(sel.sourceFile)}`);
    lines.push(` Kural: ${paint('bold', sel.text)}`);
  } else {
    lines.push(' -');
  }
  lines.push(paint('gray', '─'.repeat(width)));
  lines.push(paint('yellow', '[↑ / ↓] Gezin · [D] Tercihi Sil · [R] Yenile · [Esc / C / T] Canlı Akış'));

  clearScreen();
  process.stdout.write(lines.join('\n') + '\n');
}

let scheduleTasks: ScheduledTask[] = [];
let scheduleSelectedIndex = 0;
let scheduleScrollOffset = 0;

export function showScheduleView(): ScheduledTask[] {
  setViewMode('schedule');
  scheduleTasks = getScheduledTasks().sort((a, b) => new Date(a.nextRunAt).getTime() - new Date(b.nextRunAt).getTime());
  scheduleSelectedIndex = 0;
  scheduleScrollOffset = 0;
  renderScheduleView();
  return scheduleTasks;
}

export function handleScheduleKey(key: string): 'live' | 'handled' | null {
  if (getViewMode() !== 'schedule') return null;
  const items = scheduleTasks;
  if (key === '\u001b[A' || key === '\u001bOA' || key === 'k' || key === 'K') {
    if (items.length > 0) {
      scheduleSelectedIndex = (scheduleSelectedIndex - 1 + items.length) % items.length;
      renderScheduleView();
    }
    return 'handled';
  }
  if (key === '\u001b[B' || key === '\u001bOB' || key === 'j' || key === 'J') {
    if (items.length > 0) {
      scheduleSelectedIndex = (scheduleSelectedIndex + 1) % items.length;
      renderScheduleView();
    }
    return 'handled';
  }
  if (key === 'r' || key === 'R') {
    scheduleTasks = getScheduledTasks().sort((a, b) => new Date(a.nextRunAt).getTime() - new Date(b.nextRunAt).getTime());
    renderScheduleView();
    return 'handled';
  }
  if (key === '\u001b' || key === 'c' || key === 'C' || key === 'p' || key === 'P') {
    return 'live';
  }
  return null;
}

export function renderScheduleView(): void {
  clearScreen();
  const width = Math.min(process.stdout.columns || 80, 110);
  const items = scheduleTasks;
  const total = items.length;

  const lines: string[] = [];
  lines.push(truncate(` 📅 AGENT OBSERVATORY · Planlanmış Görevler Takvimi (Observatory Monitor)`, width));
  lines.push(paint('cyan', '═'.repeat(width)));
  lines.push(` Toplam Planlanan: ${paint('bold', String(total))} │ Mod: ${paint('green', 'Gözlemevi (İzleme / Read-Only)')}`);
  lines.push(paint('gray', ` ℹ Görev eklemek / yönetmek için Web HUD kullanın: [W] tuşuna basın`));
  lines.push(paint('gray', '─'.repeat(width)));

  if (total === 0) {
    lines.push('');
    lines.push(paint('yellow', '   Henüz planlanmış bir görev bulunmuyor.'));
    lines.push(paint('gray', '   Web HUD üzerinden (http://127.0.0.1:8788/) yeni zamanlanmış görev ekleyebilirsiniz.'));
    lines.push('');
  } else {
    const win = computeWindow(scheduleSelectedIndex, scheduleScrollOffset, total, 5);
    scheduleScrollOffset = win.offset;
    if (win.hasAbove) lines.push(paint('gray', `   ▲ daha fazla (${win.offset} görev yukarıda)`));
    for (let i = win.offset; i < win.end; i++) {
      const task = items[i];
      const selected = i === scheduleSelectedIndex;
      const targetDate = new Date(task.nextRunAt);
      const diffMs = targetDate.getTime() - Date.now();
      const diffHours = Math.round(diffMs / (1000 * 60 * 60));
      const countdown = diffMs > 0 ? (diffHours > 24 ? `${Math.floor(diffHours / 24)}g ${diffHours % 24}s kaldı` : `${diffHours} saat kaldı`) : paint('yellow', 'Tetikte');

      const agentModel = task.model ? `/${task.model}` : '';
      const agentBadge = paint('magenta', `[${task.agent.toUpperCase()}${agentModel}]`);
      const loopBadge = task.loopUntilRateLimit ? paint('yellow', ` [🔁 LOOP${task.loopCount ? ` #${task.loopCount}` : ''}]`) : '';
      const statusMark = task.status === 'RUNNING' ? paint('yellow', '[▶ ÇALIŞIYOR]') : (task.status === 'COMPLETED' ? paint('green', '[✔ TAMAM]') : paint('cyan', '[⏳ BEKLİYOR]'));

      const prefix = `${selected ? ' ▶ ' : '   '}${statusMark} ${agentBadge}${loopBadge} ${paint('bold', task.title)}`;
      lines.push(prefix);

      const subInfo = `     Zamanlama: ${task.scheduleType === 'weekly' ? `Haftalık Gün #${task.weekday} @ ${task.timeOfDay}` : (task.scheduleType === 'daily' ? `Her Gün @ ${task.timeOfDay}` : task.scheduledTime)} │ Kalan: ${countdown} │ Sonraki: ${targetDate.toLocaleString('tr-TR')}`;
      lines.push(paint('gray', subInfo));

      if (selected && task.prompt) {
        lines.push(paint('yellow', `     Talimat: "${truncate(cleanText(task.prompt), width - 18)}"`));
        if (task.lastResult) {
          lines.push(paint('gray', `     Son Sonuç: ${truncate(cleanText(task.lastResult), width - 20)}`));
        }
      }
      lines.push(paint('gray', '·'.repeat(width)));
    }
    if (win.hasBelow) lines.push(paint('gray', `   ▼ daha fazla (${total} görevden ${scheduleSelectedIndex + 1}'üncüsü)`));
  }

  lines.push(paint('cyan', '═'.repeat(width)));
  lines.push(paint('yellow', ' [↑ / ↓] Gezin · [R] Yenile · [W] Web HUD Aç · [Esc / C / P] Canlı Akışa Dön'));
  process.stdout.write(lines.join('\n') + '\n');
}

let quotaData: QuotaData | null = null;

export async function showQuotaView(): Promise<void> {
  setViewMode('quota');
  quotaData = await getTriQuotaTelemetry();
  if (getViewMode() !== 'quota') return;
  renderQuotaView();
}

export function handleQuotaKey(key: string): 'live' | 'handled' | null {
  if (getViewMode() !== 'quota') return null;
  if (key === 'r' || key === 'R') {
    getTriQuotaTelemetry().then(q => {
      quotaData = q;
      if (getViewMode() !== 'quota') return;
      renderQuotaView();
    });
    return 'handled';
  }
  if (key === '\u001b' || key === 'c' || key === 'C' || key === 'k' || key === 'K') {
    return 'live';
  }
  return null;
}

export function renderQuotaView(): void {
  clearScreen();
  const width = Math.min(process.stdout.columns || 80, 100);
  const lines: string[] = [];
  lines.push(truncate(` 📊 AGENT OBSERVATORY · Tri-Agent Canlı Kota & Limit İzleyici`, width));
  lines.push(paint('cyan', '═'.repeat(width)));

  if (!quotaData) {
    lines.push('');
    lines.push(paint('yellow', '   Telemetri verisi alınıyor... Lütfen bekleyin. [R] Yenile'));
    lines.push('');
  } else {
    const q = quotaData;

    const makeBar = (percent: number, color: keyof typeof COLORS) => {
      const barLen = 22;
      const filled = Math.min(barLen, Math.max(0, Math.round((percent / 100) * barLen)));
      const empty = barLen - filled;
      return paint(color, '█'.repeat(filled)) + paint('gray', '░'.repeat(empty)) + ` ${paint('bold', percent.toFixed(1))}%`;
    };

    // 1. Claude Code
    lines.push('');
    lines.push(` ${paint('magenta', '🟣 CLAUDE CODE')} │ Model: ${paint('bold', q.claude.model)} │ Hesap: ${paint('gray', q.claude.account)} (${q.claude.tier})`);
    lines.push(`   5-Saatlik Kota:   [${makeBar(q.claude.usage_percent, 'magenta')}]`);
    lines.push(paint('gray', `   Tüketilen: ${q.claude.tokens_5h.toLocaleString('tr-TR')} / ${q.claude.token_limit_5h.toLocaleString('tr-TR')} token (${q.claude.calls_5h} istek) │ Sıfırlanma: ${q.claude.reset_clock} (⏳ ${q.claude.countdown_text})`));
    lines.push(paint('gray', '─'.repeat(width)));

    // 2. OpenAI Codex
    lines.push(` ${paint('green', '🟢 OPENAI CODEX')} │ Model: ${paint('bold', q.codex.model)} [akıl yürütme: ${q.codex.reasoning}]`);
    lines.push(`   5-Saatlik Blok:   [${makeBar(q.codex.usage_percent_5h, 'green')}] Durum: ${paint('green', q.codex.status)}`);
    lines.push(paint('gray', `   Haftalık Kullanım: ${(q.codex.tokens_7d / 1_000_000).toFixed(2)}M token │ Sıfırlanma: ${q.codex.countdown_text}`));
    lines.push(paint('gray', '─'.repeat(width)));

    // 3. Google Antigravity
    lines.push(` ${paint('cyan', '🔵 GOOGLE ANTIGRAVITY')} │ Model: ${paint('bold', q.antigravity.model)} │ Hesap: ${paint('gray', q.antigravity.account)} (${q.antigravity.account_status})`);
    lines.push(`   5-Saatlik Havuz:  [${makeBar(q.antigravity.five_hour_percent, 'cyan')}] (${q.antigravity.requests_5h} / ${q.antigravity.step_limit_5h} adım)`);
    lines.push(paint('gray', `   Günlük Kota (RPD): [${makeBar(q.antigravity.daily_percent, 'cyan')}] (${q.antigravity.requests_today} / ${q.antigravity.rpd_limit || 2000} istek) │ Sıfırlanma: ${q.antigravity.reset_clock} (⏳ ${q.antigravity.countdown_text})`));
  }

  lines.push('');
  lines.push(paint('cyan', '═'.repeat(width)));
  lines.push(paint('yellow', ' [R] Yenile · [W] Web HUD Aç · [Esc / C / K] Canlı Akışa Dön'));
  process.stdout.write(lines.join('\n') + '\n');
}

let autoStatus: QueueStatus | null = null;
let autoSelectedIndex = 0;
let autoScrollOffset = 0;

export function showAutoView(): QueueStatus {
  setViewMode('auto');
  autoStatus = getQueueStatus();
  autoSelectedIndex = 0;
  autoScrollOffset = 0;
  renderAutoView();
  return autoStatus;
}

export function handleAutoKey(key: string): 'live' | 'handled' | null {
  if (getViewMode() !== 'auto') return null;

  const items = autoStatus?.items || [];
  if (key === '\u001b[A' || key === '\u001bOA' || key === 'k' || key === 'K') {
    if (items.length > 0) {
      autoSelectedIndex = (autoSelectedIndex - 1 + items.length) % items.length;
      renderAutoView();
    }
    return 'handled';
  }
  if (key === '\u001b[B' || key === '\u001bOB' || key === 'j' || key === 'J') {
    if (items.length > 0) {
      autoSelectedIndex = (autoSelectedIndex + 1) % items.length;
      renderAutoView();
    }
    return 'handled';
  }
  if (key === 'b' || key === 'B') {
    startOrResumeLoop();
    autoStatus = getQueueStatus();
    renderAutoView();
    return 'handled';
  }
  if (key === 'd' || key === 'D') {
    stopLoop();
    autoStatus = getQueueStatus();
    renderAutoView();
    return 'handled';
  }
  if (key === 'r' || key === 'R') {
    autoStatus = getQueueStatus();
    renderAutoView();
    return 'handled';
  }
  if (key === '\u001b' || key === 'c' || key === 'C' || key === 'a' || key === 'A') {
    return 'live';
  }
  return null;
}

export function renderAutoView(): void {
  autoStatus = getQueueStatus();
  const width = Math.max(40, (process.stdout.columns || 80) - 1);
  const items = autoStatus.items;
  const total = items.length;
  const win = computeWindow(autoSelectedIndex, autoScrollOffset, total, 8);
  autoScrollOffset = win.offset;

  const lines: string[] = [];
  const statusBadge = autoStatus.isRunning
    ? paint('green', '● ÇALIŞIYOR (DÖNGÜ AKTİF)')
    : (autoStatus.pendingCount === 0 && total > 0 ? paint('cyan', '✔ TAMAMLANDI') : paint('yellow', '⏸ BOŞTA'));

  lines.push(truncate(` 🤖 AGENT OBSERVATORY · Otonom Görev Döngüsü · [${autoStatus.projectName}]`, width));
  lines.push(paint('cyan', '═'.repeat(width)));
  lines.push(` Durum: ${statusBadge} │ İlerleme: ${paint('bold', `${autoStatus.completedCount}/${total}`)} (%${total > 0 ? Math.round((autoStatus.completedCount / total) * 100) : 0}) │ Proje: ${autoStatus.projectName}`);
  lines.push(paint('gray', '─'.repeat(width)));
  lines.push(win.hasAbove ? paint('gray', `   ▲ daha fazla (${win.offset} görev yukarıda)`) : '');

  if (total === 0) {
    lines.push(paint('gray', '   Kuyrukta tanımlı kilometre taşı bulunamadı.'));
  }

  for (let i = win.offset; i < win.end; i++) {
    const item = items[i];
    const selected = i === autoSelectedIndex;
    const mark = item.completed ? paint('green', '[✔ TAMAM]') : (i === autoStatus.completedCount && autoStatus.isRunning ? paint('yellow', '[▶ ÇALIŞIYOR]') : paint('gray', '[⏳ BEKLİYOR]'));
    const prefix = `${selected ? ' ▶ ' : '   '}${mark} ${paint('bold', item.id)}: `;
    const row = prefix + truncate(item.title, Math.max(10, width - prefix.length - 2));

    if (selected) {
      lines.push(paint('bold', paint('yellow', row)));
    } else {
      lines.push(row);
    }
  }

  lines.push(win.hasBelow
    ? paint('gray', `   ▼ daha fazla (${total} görevden ${autoSelectedIndex + 1}'üncüsü)`)
    : (total > 0 ? paint('gray', `   (${total} görevden ${autoSelectedIndex + 1}'üncüsü)`) : ''));

  lines.push(paint('gray', '─'.repeat(width)));
  if (total > 0 && items[autoSelectedIndex]) {
    const sel = items[autoSelectedIndex];
    lines.push(` Seçili: ${paint('cyan', sel.id)} · ${paint('bold', sel.title)}`);
    if (sel.test_script) lines.push(` Test Script: ${paint('gray', sel.test_script)}`);
    if (sel.commit_msg) lines.push(` Commit: ${paint('green', sel.commit_msg)}`);
    if (sel.completed_at) lines.push(` Tamamlanma: ${paint('gray', sel.completed_at)}`);
  }

  if (autoStatus.recentLogs.length > 0) {
    lines.push(paint('gray', '─'.repeat(width)));
    lines.push(paint('bold', ' Son Döngü Logları:'));
    for (const logLine of autoStatus.recentLogs.slice(-3)) {
      lines.push(paint('gray', `   ${truncate(cleanText(logLine), width - 6)}`));
    }
  }

  lines.push(paint('gray', '─'.repeat(width)));
  lines.push(paint('yellow', '[↑ / ↓] Gezin · [B] Başlat/Devam Et · [D] Durdur · [R] Yenile · [Esc / C / A] Canlı'));

  clearScreen();
  process.stdout.write(lines.join('\n') + '\n');
}
