// observatory web_routes_scheduled: Zamanlanmış görevler (Google Schedule) REST API yönlendiricileri.
import {
  getScheduledTasks,
  executeScheduledTask
} from '../../src/core/scheduled_tasks.ts';
import { addSchedule, removeSchedule } from '../../src/runtime/schedule_service.ts';

export const SCHEDULED_POST_PATHS = [
  '/api/scheduled/create',
  '/api/scheduled/delete',
  '/api/scheduled/trigger'
];

export function handleScheduledGet(
  url: URL,
  json: (status: number, body: unknown) => void
): boolean {
  if (url.pathname === '/api/scheduled/tasks' || url.pathname === '/api/scheduled/list') {
    const tasks = getScheduledTasks();
    json(200, { tasks, total: tasks.length });
    return true;
  }
  return false;
}

export function handleScheduledPost(
  url: URL,
  b: any,
  json: (status: number, body: unknown) => void,
  fail: (status: number, code: string, error: string, params?: Record<string, unknown>) => boolean
): boolean {
  if (url.pathname === '/api/scheduled/create') {
    try {
      json(200, { success: true, ...addSchedule(b) });
    } catch (err: any) {
      return fail(400, 'bad_schedule', err.message);
    }
    return true;
  }
  if (url.pathname === '/api/scheduled/delete') {
    const ok = removeSchedule(b?.id);
    json(ok ? 200 : 404, { success: ok });
    return true;
  }
  if (url.pathname === '/api/scheduled/trigger') {
    const tasks = getScheduledTasks();
    const t = tasks.find((x) => x.id === b?.id);
    if (!t) return fail(404, 'not_found', 'Görev bulunamadı');
    void executeScheduledTask(t).catch((err) => console.error('[Scheduled]', err.message));
    json(200, { success: true, message: 'Görev tetiklendi' });
    return true;
  }
  return false;
}
