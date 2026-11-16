import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

export interface MilestoneItem {
  id: string;
  title: string;
  completed: boolean;
  timeout?: number;
  test_script?: string;
  commit_msg?: string;
  prompt?: string;
  completed_at?: string;
}

export interface QueueStatus {
  projectPath: string;
  projectName: string;
  queueFile: string;
  logFile: string;
  items: MilestoneItem[];
  total: number;
  completedCount: number;
  pendingCount: number;
  activeItem: MilestoneItem | null;
  isRunning: boolean;
  recentLogs: string[];
}

let activeRunnerPid: number | null = null;

const KNOWN_PROJECT_PATHS = [
  process.cwd(),
  path.join(os.homedir(), 'Desktop', 'GitHub', 'games', 'PixelVFX-Arena'),
  path.join(os.homedir(), '.agent-observatory')
];

export function resolveProjectPath(preferredPath?: string): string {
  if (preferredPath && fs.existsSync(preferredPath)) {
    return preferredPath;
  }
  for (const candidate of KNOWN_PROJECT_PATHS) {
    if (fs.existsSync(candidate)) {
      const q = path.join(candidate, 'data', 'autonomous_queue.json');
      const o = path.join(candidate, 'tools', 'autonomous_orchestrator.py');
      if (fs.existsSync(q) || fs.existsSync(o)) {
        return candidate;
      }
    }
  }
  return KNOWN_PROJECT_PATHS[1] || process.cwd();
}

export function getQueueStatus(targetPath?: string): QueueStatus {
  const proj = resolveProjectPath(targetPath);
  const queueFile = path.join(proj, 'data', 'autonomous_queue.json');
  const logFile = path.join(proj, 'autonomous_loop.log');
  const projectName = path.basename(proj);

  let items: MilestoneItem[] = [];
  if (fs.existsSync(queueFile)) {
    try {
      const content = fs.readFileSync(queueFile, 'utf-8');
      items = JSON.parse(content);
    } catch {
      items = [];
    }
  }

  const completedCount = items.filter((i) => i.completed).length;
  const pendingCount = items.filter((i) => !i.completed).length;
  const activeItem = items.find((i) => !i.completed) || null;

  let recentLogs: string[] = [];
  if (fs.existsSync(logFile)) {
    try {
      const logContent = fs.readFileSync(logFile, 'utf-8');
      const lines = logContent.split(/\r?\n/).filter(Boolean);
      recentLogs = lines.slice(-25);
    } catch {
      recentLogs = [];
    }
  }

  // Check running status via pid or log activity
  let isRunning = false;
  if (activeRunnerPid) {
    try {
      // test process existence
      process.kill(activeRunnerPid, 0);
      isRunning = true;
    } catch {
      activeRunnerPid = null;
      isRunning = false;
    }
  }

  return {
    projectPath: proj,
    projectName,
    queueFile,
    logFile,
    items,
    total: items.length,
    completedCount,
    pendingCount,
    activeItem,
    isRunning,
    recentLogs
  };
}

export function startOrResumeLoop(targetPath?: string): { success: boolean; message: string; pid?: number } {
  const proj = resolveProjectPath(targetPath);
  const scriptPath = path.join(proj, 'tools', 'autonomous_orchestrator.py');

  if (!fs.existsSync(scriptPath)) {
    return { success: false, message: `Orchestrator script bulunamadı: ${scriptPath}` };
  }

  try {
    const child = spawn('python', [scriptPath], {
      cwd: proj,
      detached: true,
      stdio: 'ignore'
    });
    child.unref();
    activeRunnerPid = child.pid || null;
    return {
      success: true,
      message: `Otonom döngü başlatıldı (PID: ${child.pid})`,
      pid: child.pid
    };
  } catch (err: any) {
    return { success: false, message: `Başlatılamadı: ${err.message}` };
  }
}

export function stopLoop(): { success: boolean; message: string } {
  if (!activeRunnerPid) {
    return { success: true, message: 'Çalışan otonom döngü bulunamadı.' };
  }
  try {
    process.kill(activeRunnerPid);
    activeRunnerPid = null;
    return { success: true, message: 'Otonom döngü durduruldu.' };
  } catch (err: any) {
    activeRunnerPid = null;
    return { success: false, message: `Durdurulamadı: ${err.message}` };
  }
}

export function addMilestone(item: Partial<MilestoneItem>, targetPath?: string): { success: boolean; message: string } {
  const proj = resolveProjectPath(targetPath);
  const queueFile = path.join(proj, 'data', 'autonomous_queue.json');

  let items: MilestoneItem[] = [];
  if (fs.existsSync(queueFile)) {
    try {
      items = JSON.parse(fs.readFileSync(queueFile, 'utf-8'));
    } catch {
      items = [];
    }
  }

  const id = item.id || `M${String(items.length + 1).padStart(2, '0')}-TASK`;
  const newItem: MilestoneItem = {
    id,
    title: item.title || 'Yeni Kilometre Taşı',
    completed: false,
    timeout: item.timeout || 900,
    test_script: item.test_script || '',
    commit_msg: item.commit_msg || `feat: ${item.title}`,
    prompt: item.prompt || `GÖREV: ${item.title}`
  };

  items.push(newItem);
  try {
    fs.mkdirSync(path.dirname(queueFile), { recursive: true });
    fs.writeFileSync(queueFile, JSON.stringify(items, null, 2), 'utf-8');
    return { success: true, message: `Milestone eklendi: ${newItem.id}` };
  } catch (err: any) {
    return { success: false, message: `Yazılamadı: ${err.message}` };
  }
}
