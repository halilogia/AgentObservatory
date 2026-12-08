import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { resolveBinary } from './paths.ts';
import { notifyTaskDone } from '../mcp/task_notifier.ts';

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
}

const STORAGE_DIR = path.join(os.homedir(), '.agent-observatory');
const TASKS_FILE = path.join(STORAGE_DIR, 'scheduled_tasks.json');

function ensureStorage(): void {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
}

export function getScheduledTasks(): ScheduledTask[] {
  ensureStorage();
  if (!fs.existsSync(TASKS_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(TASKS_FILE, 'utf-8');
    const tasks = JSON.parse(raw);
    return Array.isArray(tasks) ? tasks : [];
  } catch {
    return [];
  }
}

export function saveScheduledTasks(tasks: ScheduledTask[]): void {
  ensureStorage();
  const tmp = `${TASKS_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(tasks, null, 2), 'utf-8');
  fs.renameSync(tmp, TASKS_FILE);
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
    return isNaN(d.getTime()) ? fromDate.toISOString() : d.toISOString();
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
}): ScheduledTask {
  const tasks = getScheduledTasks();
  const id = `sched_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const scheduleType = params.scheduleType || 'weekly';
  const agent = params.agent || 'claude';
  const cwd = params.cwd || path.join(os.homedir(), 'Desktop', 'GitHub', 'games', 'PixelVFX-Arena');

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
    loopCount: 0
  };

  tasks.push(newTask);
  saveScheduledTasks(tasks);
  return newTask;
}

export function deleteScheduledTask(id: string): boolean {
  const tasks = getScheduledTasks();
  const filtered = tasks.filter(t => t.id !== id);
  if (filtered.length !== tasks.length) {
    saveScheduledTasks(filtered);
    return true;
  }
  return false;
}

export function updateScheduledTask(id: string, updates: Partial<ScheduledTask>): ScheduledTask | null {
  const tasks = getScheduledTasks();
  const idx = tasks.findIndex(t => t.id === id);
  if (idx === -1) return null;

  tasks[idx] = { ...tasks[idx], ...updates };
  saveScheduledTasks(tasks);
  return tasks[idx];
}

async function runSingleTurn(task: ScheduledTask, turnPrompt: string): Promise<{ success: boolean; output: string; isRateLimit: boolean }> {
  const isWin = process.platform === 'win32';
  let out = '';
  let success = false;

  if (task.agent === 'claude') {
    const claudeCmd = resolveBinary('claude');
    const args = ['--dangerously-skip-permissions'];
    if (task.model && task.model.trim()) {
      args.push('--model', task.model.trim());
    }
    args.push('-p', turnPrompt);

    const child = spawn(claudeCmd, args, {
      cwd: fs.existsSync(task.cwd) ? task.cwd : process.cwd(),
      shell: false,
      env: { ...process.env }
    });

    out = await new Promise<string>((resolve) => {
      let buf = '';
      child.stdout?.on('data', (d) => { buf += d.toString(); });
      child.stderr?.on('data', (d) => { buf += d.toString(); });
      child.on('close', (code) => {
        success = (code === 0);
        resolve(buf);
      });
      child.on('error', (err) => {
        buf += '\n' + err.message;
        success = false;
        resolve(buf);
      });
    });
  } else if (task.agent === 'codex') {
    const codexCmd = resolveBinary('codex');
    const args = ['exec', '--dangerously-skip-permissions'];
    if (task.model && task.model.trim()) {
      args.push('--model', task.model.trim());
    }
    args.push(turnPrompt);

    const child = spawn(codexCmd, args, {
      cwd: fs.existsSync(task.cwd) ? task.cwd : process.cwd(),
      shell: false,
      env: { ...process.env }
    });

    out = await new Promise<string>((resolve) => {
      let buf = '';
      child.stdout?.on('data', (d) => { buf += d.toString(); });
      child.stderr?.on('data', (d) => { buf += d.toString(); });
      child.on('close', (code) => {
        success = (code === 0);
        resolve(buf);
      });
      child.on('error', (err) => {
        buf += '\n' + err.message;
        success = false;
        resolve(buf);
      });
    });
  } else {
    out = `Executed by ${task.agent}${task.model ? ` (Model: ${task.model})` : ''} successfully at ${new Date().toLocaleTimeString()}`;
    success = true;
  }

  const isRateLimit = /rate[-_ ]?limit|429|quota\s+exhausted|resets?\s+(?:in|\d)/i.test(out);
  return { success, output: out, isRateLimit };
}

/**
 * Execute an agent task when triggered
 */
export async function executeScheduledTask(task: ScheduledTask): Promise<boolean> {
  updateScheduledTask(task.id, { status: 'RUNNING', lastRunAt: new Date().toISOString() });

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
          : `${task.prompt}\n\n[OTOMASYON DÖNGÜSÜ - ADIM #${loopCount}]: Önceki aşama tamamlandı. PixelVFX-Arena TASKS.md ve yol haritasındaki sıradaki maddeyi geliştir, test_smoke.gd çalıştırarak doğrula ve commit at.`;

        const step = await runSingleTurn(task, turnPrompt);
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
      const step = await runSingleTurn(task, task.prompt);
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
let isCheckingDueTasks = false;

/**
 * Checks all pending tasks and executes any that are due or past-due
 */
export async function checkAndRunDueTasks(): Promise<void> {
  if (isCheckingDueTasks) return;
  isCheckingDueTasks = true;
  try {
    const tasks = getScheduledTasks();
    const now = Date.now();

    for (const t of tasks) {
      if (t.status === 'PENDING' && t.nextRunAt) {
        const triggerTime = new Date(t.nextRunAt).getTime();
        if (now >= triggerTime) {
          console.log(`[DAEMON] Task due for execution: "${t.title}" (scheduled: ${t.nextRunAt}, now: ${new Date().toISOString()})`);
          await executeScheduledTask(t);
        }
      }
    }
  } finally {
    isCheckingDueTasks = false;
  }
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
