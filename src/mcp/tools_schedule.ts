import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { parseWhen, SCHEDULABLE_AGENTS } from '../core/scheduled_tasks.ts';
import { addSchedule, describeSchedule, describeSchedules, removeSchedule } from '../runtime/schedule_service.ts';

export function registerScheduleTools(server: McpServer): void {
  server.tool(
    'schedule_task',
    'Schedules an agent task for LATER (e.g. "tomorrow at 14:00", "every day at 09:00"), lists or cancels schedules. Persistent: registered in Windows Task Scheduler, so it runs even after this session closes. Prefer this over session-only timers (such as CronCreate) when the user wants another agent to do something at a given time. The PC must be on and the user signed in; missed runs start once it is available.',
    {
      action: z.enum(['create', 'list', 'cancel']).default('create'),
      agent: z.enum(SCHEDULABLE_AGENTS).optional().describe('Agent that will do the work (agy = Antigravity). Required for create'),
      prompt: z.string().optional().describe('Self-contained instruction; the agent will not see this conversation. Required for create'),
      cwd: z.string().optional().describe('Absolute project folder. Required for create'),
      at: z.string().optional().describe('Local time: "YYYY-MM-DD HH:mm", "tomorrow HH:mm" or "HH:mm" (next occurrence). For daily/weekly use "HH:mm". Required for create'),
      repeat: z.enum(['once', 'daily', 'weekly']).optional().default('once'),
      weekday: z.number().int().min(0).max(6).optional().describe('For weekly: 0=Sunday ... 6=Saturday'),
      model: z.string().optional().describe('Optional model override'),
      dangerously_skip_permissions: z.boolean().optional().default(false).describe('Default false: the agent may edit files but shell commands can be denied. Set true only if the user explicitly approves unattended full access'),
      id: z.string().optional().describe('Schedule ID (sched_...) for cancel')
    },
    async (p) => {
      try {
        if (p.action === 'list') return { content: [{ type: 'text', text: describeSchedules() }] };
        if (p.action === 'cancel') {
          if (!p.id) throw new Error('İptal için `id` gerekli.');
          const ok = removeSchedule(p.id);
          return { isError: !ok, content: [{ type: 'text', text: ok ? `Zamanlama silindi: ${p.id}. (Çalışmaya başlamış bir görevi durdurmak için cancel_task kullanın.)` : `Zamanlama bulunamadı: ${p.id}` }] };
        }
        if (!p.agent || !p.prompt || !p.cwd || !p.at) throw new Error('`agent`, `prompt`, `cwd` ve `at` zorunlu.');
        const { task, warning } = addSchedule(scheduleParams({ ...p, agent: p.agent, prompt: p.prompt, cwd: p.cwd, at: p.at, skip: p.dangerously_skip_permissions }));
        return { content: [{ type: 'text', text: `Zamanlandı.\n${describeSchedule(task)}${warning ? `\n\nUyarı: ${warning}` : '\n\nBu oturum kapansa da çalışır; bilgisayar açık ve oturum açılmış olmalı.'}` }] };
      } catch (err: any) {
        return { isError: true, content: [{ type: 'text', text: `Zamanlama hatası: ${err.message}` }] };
      }
    }
  );
}

/** MCP ve terminal girdisini tek biçime çevirir. */
export function scheduleParams(p: { agent: string; prompt: string; cwd: string; at: string; repeat?: 'once' | 'daily' | 'weekly'; weekday?: number; model?: string; skip?: boolean }): Parameters<typeof addSchedule>[0] {
  const repeat = p.repeat ?? 'once';
  if (repeat === 'weekly' && p.weekday === undefined) throw new Error('Haftalık görev için gün (weekday, 0=Pazar) gerekli.');
  if (repeat !== 'once' && !/^\d{1,2}:\d{2}$/.test(p.at.trim())) throw new Error('Tekrarlayan görevde saat "HH:mm" biçiminde olmalı.');
  const when = parseWhen(p.at);
  return {
    title: p.prompt.replace(/\s+/g, ' ').slice(0, 60), agent: p.agent, prompt: p.prompt, cwd: p.cwd, model: p.model,
    scheduleType: repeat, scheduledTime: repeat === 'once' ? when : undefined, timeOfDay: when.slice(11), weekday: p.weekday,
    dangerouslySkipPermissions: p.skip
  };
}
