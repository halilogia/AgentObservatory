// observatory web_helpers: Yapılandırma, klasör güvenlik denetimi, JSON okuma ve terminal yardımcıları.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AccountPoolManager } from '../../src/core/account_pool.ts';

export const MAX_BODY = 256 * 1024;
export const MAX_ACTIVE = 4;

/** Oturum kimliği: yalnızca harf, rakam, `_` ve `-`. Kabuk enjeksiyonunu bu tek kapı keser. */
export const SESSION_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

export interface TerminalAttach { bin: string; args: string[] }

export interface RunnerLike {
  startTask(o: any): { taskId: string; promise: Promise<unknown> };
  cancelTask?(taskId: string, reason?: string): unknown;
  approveTask?(taskId: string, approved: boolean): boolean;
}

export interface WebOptions {
  opencodeListing?: () => Promise<string>;
  port?: number;
  dbPath?: string;
  roots?: string[];
  runner?: RunnerLike;
  token?: string;
  pollMs?: number;
  ingest?: boolean;
  webDir?: string;
  configPath?: string;
  home?: string;
  detectTailscale?: () => Promise<import('./web_remote.ts').TsInfo>;
  accountPool?: AccountPoolManager;
  sidecar?: boolean;
}

export interface WebConfig { roots?: string[]; folders?: string[] }

export const CONFIG_PATH = process.env.OBSERVATORY_CONFIG || path.join(os.homedir(), '.agent-observatory', 'web.json');

export function readConfig(file: string): WebConfig {
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8'));
    const strs = (a: unknown) => (Array.isArray(a) ? a.filter((s) => typeof s === 'string' && s) : undefined);
    return { roots: strs(v.roots), folders: strs(v.folders) };
  } catch { return {}; }
}

export function writeConfig(file: string, cfg: WebConfig): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2), 'utf8');
}

/** çok geniş klasör: sürücü kökü, kullanıcı klasörü ya da onun üstü. Ajana tüm bilgisayarı açmamak için reddedilir. */
export function tooBroad(dir: string): boolean {
  const norm = (p: string) => path.resolve(p).toLowerCase();
  const d = norm(dir), home = norm(os.homedir());
  return d === norm(path.parse(d).root) || d === home || home.startsWith(d + path.sep);
}

/** Kök seçimi: --root / OBSERVATORY_WEB_ROOTS > ayar dosyası. */
export function defaultRoots(cfg: WebConfig, _cwd = process.cwd()): string[] {
  const env = process.env.OBSERVATORY_WEB_ROOTS;
  if (env) return env.split(';').map((s) => s.trim()).filter(Boolean);
  if (cfg.roots && cfg.roots.length) return cfg.roots;
  return []; // Asla kendiliginden ust klasore cikip disk taramasi yapmaz
}

export function insideRoots(dir: string, roots: string[]): boolean {
  let real: string;
  try { real = fs.realpathSync(dir); } catch { return false; }
  const norm = (p: string) => path.resolve(p).toLowerCase();
  return roots.some((r) => {
    let rr: string; try { rr = fs.realpathSync(r); } catch { return false; }
    const a = norm(real), b = norm(rr);
    return a === b || a.startsWith(b + path.sep);
  });
}

export function listProjects(roots: string[]): Array<{ name: string; path: string }> {
  const out: Array<{ name: string; path: string }> = [];
  const dirs = (d: string) => {
    try {
      return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => path.join(d, e.name));
    } catch { return []; }
  };
  for (const root of roots) {
    for (const c of dirs(root)) {
      out.push({ name: path.basename(c), path: c });
    }
  }
  const mtime = (p: string) => { try { return fs.statSync(p).mtimeMs; } catch { return 0; } };
  return out.sort((a, b) => mtime(b.path) - mtime(a.path)).slice(0, 50);
}

export async function readJson(req: http.IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) throw Object.assign(new Error('gövde çok büyük'), { status: 413 });
    chunks.push(c as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw Object.assign(new Error('geçersiz JSON'), { status: 400 });
  }
}

/**
 * Motorun kendi "aynı oturuma yeni istemci" komutu. Süreç attach değildir: ConPTY sonradan
 * verilemez, bu yüzden CLI'nin kendi oturum devam bayrağı kullanılır.
 */
export function terminalAttachCommand(agent: string, sessionId: string): TerminalAttach | null {
  const id = String(sessionId || '').trim();
  if (!SESSION_ID_RE.test(id)) return null;
  switch (String(agent || '').trim().toLowerCase()) {
    case 'opencode': return { bin: 'opencode', args: ['-s', id] };
    case 'claude': return { bin: 'claude', args: ['--resume', id] };
    case 'codex': return { bin: 'codex', args: ['resume', id] };
    default: return null;
  }
}

/**
 * Windows Terminal'de yeni sekme açar (wt yoksa `cmd /c start`).
 */
export function openTerminalTab(cwd: string, attach: TerminalAttach | null): Promise<'wt' | 'cmd' | 'shell'> {
  const launch = (cmd: string, argv: string[]): Promise<void> => new Promise((resolve, reject) => {
    const child = spawn(cmd, argv, { cwd, stdio: 'ignore', windowsHide: false, detached: true });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });

  if (process.platform === 'win32') {
    const argv = attach ? [attach.bin, ...attach.args] : [];
    return launch('wt.exe', ['-w', '0', 'nt', '-d', cwd, ...argv])
      .then(() => 'wt' as const)
      .catch(() => launch('cmd.exe', ['/c', 'start', 'Observatory', 'cmd.exe', '/k',
        attach ? [attach.bin, ...attach.args].join(' ') : 'echo.'])
        .then(() => 'cmd' as const));
  }
  const shell = process.env.SHELL || 'sh';
  const line = attach ? `exec ${[attach.bin, ...attach.args].join(' ')}` : 'exec $SHELL';
  return launch(shell, ['-lc', line]).then(() => 'shell' as const);
}

export function openNativeFolderPicker(): Promise<string | null> {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(null);
    const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const exePath = path.join(rootDir, 'bin', 'pick_folder.exe');
    const ps1Path = path.join(rootDir, 'src', 'runtime', 'pick_folder.ps1');

    const finish = (chosen: string | null) => {
      resolve(chosen && fs.existsSync(chosen) ? chosen : null);
    };

    const tryPs1 = () => {
      if (!fs.existsSync(ps1Path)) return resolve(null);
      execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-STA', '-File', ps1Path, 'Select Project Root'], { timeout: 120000, encoding: 'utf8' }, (pErr, pStdout) => {
        if (pErr) return resolve(null);
        finish(pStdout ? pStdout.trim() : null);
      });
    };

    if (fs.existsSync(exePath)) {
      execFile(exePath, ['Select Project Root'], { timeout: 120000, encoding: 'utf8' }, (err, stdout) => {
        if (!err && stdout && stdout.trim() && fs.existsSync(stdout.trim())) {
          return finish(stdout.trim());
        }
        if (err && typeof err === 'object' && 'code' in err && (err as { code?: number }).code === 1) {
          return resolve(null);
        }
        tryPs1();
      });
      return;
    }

    tryPs1();
  });
}
