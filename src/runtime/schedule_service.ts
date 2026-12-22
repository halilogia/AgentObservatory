// Zamanlanmış görev ekleme/silmenin tek kapısı: MCP, terminal ve web aynı yolu kullanır (liste + Windows kaydı).
import { createScheduledTask, deleteScheduledTask, getScheduledTasks, recoverInterruptedTasks, updateScheduledTask } from '../core/scheduled_tasks.ts';
import type { ScheduledTask } from '../core/scheduled_tasks.ts';
import { registerWindowsTask, unregisterWindowsTask } from './windows_schedule.ts';

export function addSchedule(params: Parameters<typeof createScheduledTask>[0]): { task: ScheduledTask; warning: string | null } {
  const task = createScheduledTask(params);
  const problem = registerWindowsTask(task);
  if (!problem) return { task: updateScheduledTask(task.id, { osTask: true }) ?? task, warning: null };
  return { task, warning: `Windows'a kaydedilemedi; görev yalnız watch, daemon veya web açıkken çalışır. (${problem})` };
}

export function removeSchedule(id: string): boolean {
  const removed = deleteScheduledTask(id);
  if (removed) unregisterWindowsTask(id);
  return removed;
}

const STATUS: Record<string, string> = { PENDING: 'bekliyor', RUNNING: 'çalışıyor', COMPLETED: 'tamamlandı', FAILED: 'başarısız', CANCELLED: 'iptal' };

export function describeSchedule(t: ScheduledTask): string {
  const when = new Date(t.nextRunAt).toLocaleString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const repeat = t.scheduleType === 'daily' ? ', her gün' : t.scheduleType === 'weekly' ? ', her hafta' : '';
  const lines = [`- ${t.id} | ${t.agent} | ${STATUS[t.status] ?? t.status} | ${when}${repeat}`, `  İş: ${t.prompt.replace(/\s+/g, ' ').slice(0, 120)}`, `  Klasör: ${t.cwd}`];
  if (t.lastTaskId) lines.push(`  Son görev kaydı: ${t.lastTaskId}`);
  if (t.lastResult) lines.push(`  Son sonuç: ${t.lastResult.replace(/\s+/g, ' ').trim().slice(-300)}`);
  return lines.join('\n');
}

export function describeSchedules(): string {
  recoverInterruptedTasks();
  const tasks = getScheduledTasks();
  return tasks.length ? tasks.map(describeSchedule).join('\n') : 'Zamanlanmış görev yok.';
}
