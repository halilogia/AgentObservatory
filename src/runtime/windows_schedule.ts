// Zamanlanmış görevi Windows Görev Zamanlayıcı'ya yazar: hiçbir Observatory penceresi açık olmasa da saatinde başlar.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ScheduledTask } from '../core/scheduled_tasks.ts';

const ENTRY = path.resolve(import.meta.dirname, '..', '..', 'bin', 'observatory.js');
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const taskName = (id: string): string => `\\AgentObservatory\\${id}`;
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Yalıtılmış listeyle (testler) çalışırken Windows'a kayıt açılmaz. */
const enabled = (): boolean => process.platform === 'win32' && !process.env.OBSERVATORY_SCHEDULE_DIR;

function localStamp(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function buildTaskXml(task: ScheduledTask, user = `${process.env.USERDOMAIN || os.hostname()}\\${os.userInfo().username}`): string {
  const at = new Date(task.nextRunAt);
  const start = `<StartBoundary>${localStamp(at)}</StartBoundary>`;
  // Tek seferlik kayıt, çalışsa da kaçırılsa da 30 gün sonra Windows'tan kendiliğinden silinir
  const trigger = task.scheduleType === 'once'
    ? `<TimeTrigger>${start}<EndBoundary>${localStamp(new Date(at.getTime() + 30 * 86400000))}</EndBoundary></TimeTrigger>`
    : `<CalendarTrigger>${start}${task.scheduleType === 'daily'
      ? '<ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay>'
      : `<ScheduleByWeek><DaysOfWeek><${DAYS[at.getDay()]} /></DaysOfWeek><WeeksInterval>1</WeeksInterval></ScheduleByWeek>`}</CalendarTrigger>`;
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>${esc(`Agent Observatory: ${task.title}`)}</Description></RegistrationInfo>
  <Triggers>${trigger}</Triggers>
  <Principals><Principal id="Author"><UserId>${esc(user)}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    ${task.scheduleType === 'once' ? '<DeleteExpiredTaskAfter>PT0S</DeleteExpiredTaskAfter>' : ''}
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <Priority>5</Priority>
  </Settings>
  <Actions Context="Author"><Exec>
    <Command>${esc(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'conhost.exe'))}</Command>
    <Arguments>${esc(`--headless "${process.execPath}" "${ENTRY}" schedule run ${task.id}`)}</Arguments>
  </Exec></Actions>
</Task>`;
}

/** Kaydı açar; açılamazsa hata metnini döner (görev yine listede kalır, açık bir Observatory penceresi çalıştırır). */
export function registerWindowsTask(task: ScheduledTask): string | null {
  if (!enabled()) return 'Windows Görev Zamanlayıcı kullanılmıyor.';
  const file = path.join(os.tmpdir(), `${task.id}.xml`);
  try {
    fs.writeFileSync(file, '\ufeff' + buildTaskXml(task), 'utf16le');
    execFileSync('schtasks.exe', ['/create', '/tn', taskName(task.id), '/xml', file, '/f'], { stdio: 'pipe', timeout: 15000, windowsHide: true });
    return null;
  } catch (err: any) {
    return String(err.stderr || err.message).trim();
  } finally {
    fs.rmSync(file, { force: true });
  }
}

export function unregisterWindowsTask(id: string): void {
  if (!enabled()) return;
  try {
    execFileSync('schtasks.exe', ['/delete', '/tn', taskName(id), '/f'], { stdio: 'ignore', timeout: 15000, windowsHide: true });
  } catch {
    // Kayıt hiç açılmamış veya süresi dolup silinmiş olabilir
  }
}
