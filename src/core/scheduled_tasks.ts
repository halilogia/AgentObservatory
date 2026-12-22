import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { validateCwd } from './paths.ts';
import { classifyFailure } from './failure.ts';
import { notifyTaskDone } from '../mcp/task_notifier.ts';

/** Arka planda iş yapabilen ajanlar (freebuff ve copilot başsız çalışmaz). */
export const SCHEDULABLE_AGENTS = ['claude', 'codex', 'agy', 'opencode', 'commandcode', 'cline', 'lmstudio'] as const;

export type ScheduleType = 'once' | 'weekly' | 'daily';
export type TaskStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export interface ScheduledTask {
  id: string;
  title: string;
  agent: 'claude' | 'codex' | 'opencode' | 'agy' | string;
  model?: string;         // e.g. 'claude-fable-5-2', 'claude-3-5-sonnet'
  prompt: string;
  cwd: string;
  scheduleType: ScheduleType;
  scheduledTime?: string; // "YYYY-MM-DDTHH:mm" for 'once'
  weekday?: number;       // 0=Pazar, 1=Pzt, 2=Salı, 3=Çrş, 4=Per, 5=Cum, 6=Cmt
  timeOfDay?: string;     // "13:30"
  nextRunAt: string;      // ISO 8601 string
  status: TaskStatus;
  createdAt: string;
  lastRunAt?: string;
  lastResult?: string;
  runCount: number;
  lastTaskId?: string;
  loopUntilRateLimit?: boolean; // Limits bitene kadar döngüde çalış
  loopCount?: number;           // Kaç döngü tamamlandı
  /** Tüm araç onaylarını kaldırır; yalnız açıkça istenirse. */
  dangerouslySkipPermissions?: boolean;
  /** Windows Görev Zamanlayıcı'da kaydı var: açık pencereler ona öncelik tanır. */
  osTask?: boolean;
  runnerPid?: number;           // İşi yürüten süreç; ölürse görev yarıda kalmış sayılır
}

const storageDir = (): string => process.env.OBSERVATORY_SCHEDULE_DIR || path.join(os.homedir(), '.agent-observatory');
const tasksFile = (): string => path.join(storageDir(), 'scheduled_tasks.json');
const sleepSync = (ms: number): void => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };

/** Listeyi süreçler arası kilitle değiştirir: TUI, web ve Windows görevi aynı dosyaya yazar. */
function mutateTasks<T>(fn: (tasks: ScheduledTask[]) => T): T {
  fs.mkdirSync(storageDir(), { recursive: true });
  const lock = tasksFile() + '.lock';
  const deadline = Date.now() + 5000;
  for (;;) {
    try {
      fs.closeSync(fs.openSync(lock, 'wx'));
      break;
    } catch (err: any) {
      if (err.code !== 'EEXIST' && err.code !== 'EPERM') throw err;
      try {
        if (Date.now() - fs.statSync(lock).mtimeMs > 10000) { fs.rmSync(lock, { force: true }); continue; }
      } catch {}
      if (Date.now() > deadline) throw new Error('Zamanlanmış görev listesi kilitli, tekrar deneyin.');
      sleepSync(25);
    }
  }
  try {
    const tasks = getScheduledTasks();
    const result = fn(tasks);
    saveScheduledTasks(tasks);
    return result;
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

export function getScheduledTasks(): ScheduledTask[] {
  if (!fs.existsSync(tasksFile())) {
    return [];
  }
  try {
    const raw = fs.readFileSync(tasksFile(), 'utf-8');
    const tasks = JSON.parse(raw);
    return Array.isArray(tasks) ? tasks : [];
  } catch {
    return [];
  }
}

export function saveScheduledTasks(tasks: ScheduledTask[]): void {
  fs.mkdirSync(storageDir(), { recursive: true });
  const tmp = `${tasksFile()}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(tasks, null, 2), 'utf-8');
  fs.renameSync(tmp, tasksFile());
}

/**
 * Calculates the next trigger timestamp based on schedule configuration
 */
export function calculateNextRun(
  type: ScheduleType,
  scheduledTime?: string,
  weekday?: number,
  timeOfDay?: string,
  fromDate: Date = new Date()
): string {
  if (type === 'once' && scheduledTime) {
    const d = new Date(scheduledTime);
    if (isNaN(d.getTime())) throw new Error(`Geçersiz tarih: "${scheduledTime}"`);
    return d.toISOString();
  }

  const [hours, minutes] = (timeOfDay || '13:30').split(':').map(Number);
  const target = new Date(fromDate);
  target.setHours(hours || 0, minutes || 0, 0, 0);

  if (type === 'daily') {
    if (target.getTime() <= fromDate.getTime()) {
      target.setDate(target.getDate() + 1);
    }
    return target.toISOString();
  }

  if (type === 'weekly') {
    const targetDay = (weekday !== undefined && weekday >= 0 && weekday <= 6) ? weekday : 2; // Default 2 = Salı
    const currentDay = fromDate.getDay();
    let daysUntil = (targetDay - currentDay + 7) % 7;

    if (daysUntil === 0 && target.getTime() <= fromDate.getTime()) {
      daysUntil = 7; // Next week
    }

    target.setDate(fromDate.getDate() + daysUntil);
    return target.toISOString();
  }

  return target.toISOString();
}

/** "2026-12-23 14:00", "14:00" (bir sonraki o saat) veya "yarın 14:00" → yerel "YYYY-MM-DDTHH:mm". Geçmiş zaman kabul edilmez. */
export function parseWhen(text: string, now: Date = new Date()): string {
  const m = /^(?:(\d{4})-(\d{2})-(\d{2})[T ]|(bugün|today|yarın|tomorrow)\s+)?(\d{1,2}):(\d{2})$/i.exec(String(text || '').trim());
  if (!m || Number(m[5]) > 23 || Number(m[6]) > 59) {
    throw new Error(`Zaman anlaşılamadı: "${text}". Örnek: "2026-12-23 14:00", "yarın 14:00" veya "14:00"`);
  }
  const d = m[1] ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (m[1] && (d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3]))) throw new Error(`Geçersiz tarih: "${text}"`);
  if (/^(yarın|tomorrow)$/i.test(m[4] || '')) d.setDate(d.getDate() + 1);
  d.setHours(Number(m[5]), Number(m[6]), 0, 0);
  if (!m[1] && !m[4] && d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  if (d.getTime() <= now.getTime()) throw new Error(`Bu zaman geçmiş: "${text}"`);
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function createScheduledTask(params: {
  title: string;
  agent?: string;
  model?: string;
  prompt: string;
  cwd?: string;
  scheduleType?: ScheduleType;
  scheduledTime?: string;
  weekday?: number;
  timeOfDay?: string;
  loopUntilRateLimit?: boolean;
  dangerouslySkipPermissions?: boolean;
}): ScheduledTask {
  const id = `sched_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const scheduleType = params.scheduleType || 'weekly';
  const agent = params.agent || 'claude';
  if (!(SCHEDULABLE_AGENTS as readonly string[]).includes(agent)) throw new Error(`Bu ajan zamanlanamaz: "${agent}". Seçenekler: ${SCHEDULABLE_AGENTS.join(', ')}`);
  if (!params.prompt?.trim()) throw new Error('Görev metni boş olamaz.');
  if (!params.cwd?.trim()) throw new Error('Çalışma klasörü (cwd) belirtilmeli.');
  if (scheduleType === 'once' && !params.scheduledTime) throw new Error('Tek seferlik görev için tarih ve saat belirtilmeli.');
  const cwd = validateCwd(params.cwd);

  const nextRunAt = calculateNextRun(
    scheduleType,
    params.scheduledTime,
    params.weekday,
    params.timeOfDay
  );

  const newTask: ScheduledTask = {
    id,
    title: params.title || 'Planlanmış Ajan Görevi',
    agent,
    model: params.model ? params.model.trim() : undefined,
    prompt: params.prompt,
    cwd,
    scheduleType,
    scheduledTime: params.scheduledTime,
    weekday: params.weekday !== undefined ? params.weekday : 2,
    timeOfDay: params.timeOfDay || '13:30',
    nextRunAt,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
    runCount: 0,
    loopUntilRateLimit: !!params.loopUntilRateLimit,
    loopCount: 0,
    dangerouslySkipPermissions: params.dangerouslySkipPermissions === true
  };

  mutateTasks((tasks) => tasks.push(newTask));
  return newTask;
}

export function deleteScheduledTask(id: string): boolean {
  return mutateTasks((tasks) => {
    const i = tasks.findIndex((t) => t.id === id);
    if (i >= 0) tasks.splice(i, 1);
    return i >= 0;
  });
}

export function updateScheduledTask(id: string, updates: Partial<ScheduledTask>): ScheduledTask | null {
  return mutateTasks((tasks) => {
    const t = tasks.find((x) => x.id === id);
    return t ? Object.assign(t, updates) : null;
  });
}

/** Görevi bu sürece ayırır. Başka süreç aldıysa veya zamanı gelmediyse null: aynı iş iki kez çalışmaz. */
function claimTask(id: string, force: boolean): ScheduledTask | null {
  return mutateTasks((tasks) => {
    const t = tasks.find((x) => x.id === id);
    if (!t || t.status === 'RUNNING') return null;
    if (!force && (t.status !== 'PENDING' || new Date(t.nextRunAt).getTime() > Date.now() + 5000)) return null;
    return { ...Object.assign(t, { status: 'RUNNING', runnerPid: process.pid, lastRunAt: new Date().toISOString() }) };
  });
}

/** Süreci ölmüş (bilgisayar kapandı, pencere kapatıldı) RUNNING görevleri sonsuza dek öyle bırakmaz. */
export function recoverInterruptedTasks(): void {
  const dead = (t: ScheduledTask): boolean => {
    if (t.status !== 'RUNNING') return false;
    if (!t.runnerPid) return Date.now() - new Date(t.lastRunAt || 0).getTime() > 86400000;
    try { process.kill(t.runnerPid, 0); return false; } catch (err: any) { return err.code === 'ESRCH'; }
  };
  if (!getScheduledTasks().some(dead)) return;
  mutateTasks((tasks) => {
    for (const t of tasks.filter(dead)) {
      t.lastResult = 'Yarıda kesildi: işi yürüten süreç kapandı.';
      t.status = t.scheduleType === 'once' ? 'FAILED' : 'PENDING';
      if (t.scheduleType !== 'once') t.nextRunAt = calculateNextRun(t.scheduleType, t.scheduledTime, t.weekday, t.timeOfDay);
    }
  });
}

interface RunnerLike { startTask(o: any): { taskId: string; promise: Promise<any>; lease?: { mode: string; branch: string | null; worktreePath: string | null } | null } }

async function runSingleTurn(task: ScheduledTask, turnPrompt: string, runner?: RunnerLike): Promise<{ success: boolean; output: string; isRateLimit: boolean }> {
  // Döngüsel yüklemeyi önlemek ve TUI açılışını hafif tutmak için koşucu yalnız iş başlarken yüklenir
  const r: RunnerLike = runner ?? (await import('../runtime/agent_runner.ts')).globalRunner;
  const started = r.startTask({
    agent: task.agent,
    prompt: turnPrompt,
    cwd: task.cwd,
    model: task.model,
    sandbox: 'workspace-write',
    dangerouslySkipPermissions: task.dangerouslySkipPermissions === true
  });
  updateScheduledTask(task.id, { lastTaskId: started.taskId });
  const summary = await started.promise;
  const success = summary.status === 'completed';
  const where = started.lease?.mode === 'worktree' ? `\n[Ayrı kopyada çalıştı: ${started.lease.worktreePath} (dal: ${started.lease.branch})]` : '';
  return {
    success,
    output: [summary.assistantText, success ? '' : summary.error || summary.status].filter(Boolean).join('\n') + where,
    isRateLimit: !success && classifyFailure(summary.error || '').kind === 'rate_limit'
  };
}

/**
 * Görevi çalıştırır. `force` (elle tetikleme) zamanı beklemez. Başka süreç zaten aldıysa null döner.
 */
export async function executeScheduledTask(
  { id }: Pick<ScheduledTask, 'id'>,
  { force = true, runner }: { force?: boolean; runner?: RunnerLike } = {}
): Promise<boolean | null> {
  const task = claimTask(id, force);
  if (!task) return null;

  console.log(`[SCHEDULED TASK TRIGGERED] "${task.title}" -> Target: ${task.agent}${task.model ? ` (Model: ${task.model})` : ''} (CWD: ${task.cwd})${task.loopUntilRateLimit ? ' [LOOP MODE]' : ''}`);

  let success = false;
  let resultOutput = '';
  let loopCount = 0;

  try {
    if (task.loopUntilRateLimit) {
      // Loop until quota/rate limit is reached (or error)
      let accumulatedOutput = '';
      let isRateLimited = false;

      while (loopCount < 50) {
        loopCount++;
        console.log(`[SCHEDULED LOOP] "${task.title}" -> Adım #${loopCount} başlatılıyor...`);

        const turnPrompt = loopCount === 1
          ? task.prompt
          : `${task.prompt}\n\n[OTOMASYON DÖNGÜSÜ - ADIM #${loopCount}]: Önceki aşama tamamlandı. Aynı görevin sıradaki maddesiyle devam et.`;

        const step = await runSingleTurn(task, turnPrompt, runner);
        accumulatedOutput += `\n--- Adım #${loopCount} Çıktısı ---\n` + step.output.slice(-800);

        if (step.isRateLimit) {
          isRateLimited = true;
          accumulatedOutput += `\n[DÖNGÜ BİTTİ] Kota sınırına (Rate Limit) ulaşıldı. Toplam ${loopCount} adım başarıyla tamamlandı.`;
          success = true;
          break;
        }

        if (!step.success) {
          accumulatedOutput += `\n[DÖNGÜ DURDU] Hata ile karşılaşıldı.`;
          success = false;
          break;
        }

        updateScheduledTask(task.id, {
          loopCount,
          lastResult: accumulatedOutput.slice(-2000)
        });

        // 5 saniye bekle ve devam et
        await new Promise(r => setTimeout(r, 5000));
      }

      resultOutput = accumulatedOutput.slice(-2000);
      if (!isRateLimited && loopCount >= 50) {
        resultOutput += '\n[BİLGİ] Güvenlik tavanı olan 50 döngüye ulaşıldı.';
        success = true;
      }
    } else {
      // Single turn run
      const step = await runSingleTurn(task, task.prompt, runner);
      success = step.success;
      resultOutput = step.output.slice(-2000);
    }
  } catch (err: any) {
    success = false;
    resultOutput = `Error executing task: ${err.message}`;
  }

  const finalStatus: TaskStatus = success ? 'COMPLETED' : 'FAILED';
  const latest = getScheduledTasks().find((t) => t.id === task.id);
  const newRunCount = ((latest?.runCount ?? task.runCount) || 0) + 1;

  if (task.scheduleType === 'weekly' || task.scheduleType === 'daily') {
    // Re-schedule next recurrence
    const nextRun = calculateNextRun(
      task.scheduleType,
      task.scheduledTime,
      task.weekday,
      task.timeOfDay,
      new Date(Date.now() + 60000) // from 1 min in future
    );

    updateScheduledTask(task.id, {
      status: 'PENDING',
      nextRunAt: nextRun,
      lastResult: resultOutput,
      runCount: newRunCount,
      loopCount
    });
  } else {
    updateScheduledTask(task.id, {
      status: finalStatus,
      lastResult: resultOutput,
      runCount: newRunCount,
      loopCount
    });
  }

  // Antigravity & Sistem Bildirimi Tetikle
  try {
    notifyTaskDone({
      taskId: task.id,
      agent: task.agent,
      status: finalStatus.toLowerCase(),
      durationMs: Date.now() - new Date(task.lastRunAt || Date.now()).getTime(),
      error: success ? null : resultOutput.slice(-300),
      loopCount,
      title: task.title
    });
  } catch (notifyErr: any) {
    console.warn('[ScheduledTasks] notifyTaskDone hatası:', notifyErr?.message);
  }

  return success;
}

let daemonTimer: NodeJS.Timeout | null = null;

/** Zamanı gelen görevleri başlatır. Windows kaydı olanlara bir dakika öncelik tanır: o, pencere kapansa da sürer. */
export async function checkAndRunDueTasks(): Promise<void> {
  recoverInterruptedTasks();
  const now = Date.now();
  const due = getScheduledTasks().filter((t) => t.status === 'PENDING' && t.nextRunAt
    && now >= new Date(t.nextRunAt).getTime() + (t.osTask ? 60000 : 0));
  await Promise.all(due.map((t) => executeScheduledTask(t, { force: false })));
}

/**
 * Starts the in-process scheduler daemon that evaluates pending tasks immediately and then every 10s
 */
export function startSchedulerDaemon(): void {
  if (daemonTimer) return;

  // Run immediate catch-up pass on startup
  checkAndRunDueTasks().catch(err => console.error('[DAEMON ERROR]', err));

  daemonTimer = setInterval(() => {
    checkAndRunDueTasks().catch(err => console.error('[DAEMON ERROR]', err));
  }, 10000);
  daemonTimer.unref?.();
}

export function stopSchedulerDaemon(): void {
  if (daemonTimer) {
    clearInterval(daemonTimer);
    daemonTimer = null;
  }
}
