import path from 'node:path';
import { executeScheduledTask, getScheduledTasks } from '../core/scheduled_tasks.ts';
import { addSchedule, describeSchedule, describeSchedules, removeSchedule } from '../runtime/schedule_service.ts';
import { scheduleParams } from '../mcp/tools_schedule.ts';

const USAGE = 'Kullanım: observatory schedule list | cancel <id> | add <ajan> --at "yarın 14:00" [--daily | --weekly <0-6, 0=Pazar>] [--cwd <yol>] [--model <ad>] -- "<iş>"';

export async function runSchedule(argv: string[]): Promise<number> {
  const [sub = 'list', target] = argv;
  if (sub === 'list') {
    console.log(describeSchedules());
    return 0;
  }
  if (sub === 'cancel' && target) {
    const ok = removeSchedule(target);
    console.log(ok ? `Silindi: ${target}` : `Bulunamadı: ${target}`);
    return ok ? 0 : 1;
  }
  // Windows Görev Zamanlayıcı bunu çağırır; başka süreç aldıysa sessizce çıkar
  if (sub === 'run' && target) {
    process.env.OBSERVATORY_NO_AUTO_TUI = '1';
    if (!getScheduledTasks().some((t) => t.id === target)) return 1;
    return (await executeScheduledTask({ id: target }, { force: false })) === false ? 1 : 0;
  }
  const sep = argv.indexOf('--');
  if (sub !== 'add' || !target || sep < 0) {
    console.error(USAGE);
    return 1;
  }
  const flags = argv.slice(2, sep);
  const value = (f: string): string | undefined => (flags.includes(f) ? flags[flags.indexOf(f) + 1] : undefined);
  try {
    const { task, warning } = addSchedule(scheduleParams({
      agent: target,
      prompt: argv.slice(sep + 1).join(' '),
      cwd: path.resolve(value('--cwd') || process.cwd()),
      at: value('--at') || '',
      repeat: flags.includes('--daily') ? 'daily' : flags.includes('--weekly') ? 'weekly' : 'once',
      weekday: flags.includes('--weekly') ? Number(value('--weekly')) : undefined,
      model: value('--model')
    }));
    console.log(`Zamanlandı.\n${describeSchedule(task)}`);
    if (warning) console.log(`Uyarı: ${warning}`);
    return 0;
  } catch (err: any) {
    console.error(err.message);
    return 1;
  }
}
