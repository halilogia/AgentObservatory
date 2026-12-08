import { spawn, execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { toShortPath } from '../core/paths.ts';

const CANDIDATE_LAUNCH_PS1 = [
  process.env.OBSERVATORY_LAUNCH_GUI,
  path.join(os.homedir(), '.gemini', 'config', 'skills', 'windows-gui-launcher', 'scripts', 'launch_gui.ps1'),
  path.join(os.homedir(), 'MasterBrain', 'tools', 'launch_gui.ps1')
].filter(Boolean) as string[];

export function getLaunchGuiScript(): string | null {
  for (const c of CANDIDATE_LAUNCH_PS1) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

const LAUNCH_GUI_PS1 = getLaunchGuiScript() || path.join(os.homedir(), 'MasterBrain', 'tools', 'launch_gui.ps1');
const LOCK_FILE = path.join(os.tmpdir(), 'agent_observatory_tui.lock');
const DEBOUNCE_MS = 15000;

// Açılan pencere: varsayılan "tree" = birden fazla ajanı ajan başına 2 satırla gösteren ağaç paneli (Enter ayrıntı, O tam sohbet).
// OBSERVATORY_TUI_MODE=chat: son oturumu ajanın CLI görünümünde canlı gösterir; =watch: eski pano.
const VIEW_ARGS = process.env.OBSERVATORY_TUI_MODE === 'watch' ? 'watch'
  : process.env.OBSERVATORY_TUI_MODE === 'chat' ? 'chat latest --follow'
  : 'tree';

let lastLaunchAt = 0;

function resolveCliPath(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, '..', 'cli.ts');
}

/** Unconditionally spawns the visible TUI watcher window (non-blocking). */
export function launchTuiWindow(): void {
  const tuiPath = resolveCliPath();
  const dir = path.resolve(path.dirname(tuiPath), '..');

  const spawnFallback = () => {
    if (fs.existsSync(LAUNCH_GUI_PS1)) {
      const psProc = spawn('powershell.exe', [
        '-NoProfile',
        '-ExecutionPolicy', 'Bypass',
        '-File', LAUNCH_GUI_PS1,
        '-ExePath', 'C:\\Windows\\System32\\cmd.exe',
        '-Arguments', `/k node --experimental-strip-types "${tuiPath}" ${VIEW_ARGS}`
      ], { stdio: 'ignore', windowsHide: false, detached: true });
      psProc.on('error', () => {
        const cmdProc = spawn('cmd.exe', ['/c', 'start', 'node', '--experimental-strip-types', tuiPath, ...VIEW_ARGS.split(' ')], { stdio: 'ignore', windowsHide: false, detached: true });
        cmdProc.on('error', () => undefined);
        cmdProc.unref();
      });
      psProc.unref();
    } else {
      const cmdProc = spawn('cmd.exe', ['/c', 'start', 'node', '--experimental-strip-types', tuiPath, ...VIEW_ARGS.split(' ')], { stdio: 'ignore', windowsHide: false, detached: true });
      cmdProc.on('error', () => undefined);
      cmdProc.unref();
    }
  };

  // Modern Windows Terminal: Tam TTY, interaktif klavye (Esc/Enter) ve 24-bit TrueColor desteği sağlar
  try {
    const wtProc = spawn('wt.exe', [
      '-w', 'new',
      '-d', dir,
      'node', '--experimental-strip-types', tuiPath, ...VIEW_ARGS.split(' ')
    ], { stdio: 'ignore', windowsHide: false, detached: true });
    wtProc.on('error', (err) => {
      if (process.env.DEBUG) {
        console.warn('[tui_launcher] Windows Terminal başlatılamadı, fallback deneniyor:', err);
      }
      spawnFallback();
    });
    wtProc.unref();
    return;
  } catch (err: unknown) {
    if (process.env.DEBUG) {
      console.warn('[tui_launcher] Windows Terminal başlatılamadı, fallback deneniyor:', err);
    }
    spawnFallback();
  }
}

function isDisabled(): boolean {
  // Otomatik TUI/pencere açma varsayılan olarak devre dışı (kullanıcı talebiyle kapatıldı).
  // Yalnızca OBSERVATORY_AUTO_TUI === '1' açıkça tanımlanmışsa otomatik açılır.
  if (process.env.OBSERVATORY_AUTO_TUI !== '1') return true;
  if (process.env.OBSERVATORY_NO_AUTO_TUI === '1') return true;
  if (process.env.NODE_ENV === 'test') return true;
  if (process.platform !== 'win32') return true;
  // Test suite entry points (npm test / test:integration) run files under test/
  const entry = String(process.argv[1] || '').replace(/\\/g, '/');
  if (/\/test\//.test(entry) || process.execArgv.includes('--test')) return true;
  return false;
}

function isLockFresh(): boolean {
  try {
    return Date.now() - fs.statSync(LOCK_FILE).mtimeMs < DEBOUNCE_MS;
  } catch {
    return false;
  }
}

/**
 * Opens the TUI monitor when a task starts, unless a watcher is already running
 * or was just spawned. Never throws, never blocks.
 */
export function autoLaunchTui(): void {
  // Otomatik TUI/pencere açma kalıcı olarak tamamen devre dışı bırakıldı.
  // Kullanıcı gerek gördüğünde `launch_observatory_tui` aracı veya `observatory` CLI ile manuel açabilir.
  return;
}

/**
 * Kullanıcının fiziksel masaüstünde (WinSta0\Default) interaktif bir terminal penceresi açar.
 * Claude, Codex, OpenCode veya Agy oturumlarına doğrudan bağlanmak için kullanılır.
 */
export function launchInteractiveDesktopConsole(options: {
  command: string;
  cwd?: string;
  title?: string;
}): boolean {
  const launchScript = getLaunchGuiScript();
  const rawCwd = options.cwd || process.env.USERPROFILE || os.homedir();
  const cwd = toShortPath(rawCwd);
  const title = (options.title || 'Agent Session').replace(/[\r\n&|<>^%"]/g, ' ').trim() || 'Agent Session';

  if (launchScript && process.platform === 'win32') {
    const tempLauncher = path.join(os.tmpdir(), `launch_session_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.cmd`);
    const cmdContent = `@echo off\r\nchcp 65001 >nul\r\ntitle ${title}\r\ncd /d "${cwd}"\r\necho ========================================================\r\necho  Agent Observatory - Canli Oturum Devam Baglantisi\r\necho  Dizin: ${cwd}\r\necho  Komut: ${options.command}\r\necho ========================================================\r\necho.\r\n${options.command}\r\ncmd /k\r\ndel "%~f0" >nul 2>&1\r\n`;
    fs.writeFileSync(tempLauncher, cmdContent, 'utf8');

    const psProc = spawn('powershell.exe', [
      '-NoProfile',
      '-ExecutionPolicy', 'Bypass',
      '-File', launchScript,
      '-ExePath', 'C:\\Windows\\System32\\cmd.exe',
      '-Arguments', `/c "${tempLauncher}"`,
      '-WorkingDirectory', cwd,
      '-WindowTitleMatch', title
    ], { stdio: 'ignore', windowsHide: false, detached: true });
    psProc.on('error', () => {
      try { fs.unlinkSync(tempLauncher); } catch {}
    });
    psProc.unref();

    return true;
  }

  // Fallback: doğrudan spawn
  const fallbackProc = spawn('cmd.exe', ['/c', 'start', title, 'cmd.exe', '/k', `cd /d "${cwd}" && ${options.command}`], {
    cwd,
    stdio: 'ignore',
    windowsHide: false,
    detached: true
  });
  fallbackProc.on('error', () => undefined);
  fallbackProc.unref();
  return true;
}
