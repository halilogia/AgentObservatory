// Tarayıcı içi terminal: oturum başına bir PTY (node-pty / ConPTY) + WebSocket köprüsü.
// Gerçek TTY: xterm.js istemcide çizer, resize ve Ctrl+C PTY'ye iletilir.
// node-pty ve ws isteğe bağlı: yalnızca terminal açılırken dinamik yüklenir, sunucu onlarsız da çalışır.
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

export interface AttachCommand {
  bin: string;
  args: string[];
}

export interface TerminalOpenInput {
  agent?: string;
  sessionId?: string;
  cwd?: string;
  cols?: number;
  rows?: number;
}

export interface TerminalInfo {
  id: string;
  agent: string;
  sessionId: string | null;
  cwd: string;
  cols: number;
  rows: number;
  createdAt: number;
}

export interface TerminalHubOptions {
  /** Motorun kendi oturum devam komutu (yoksa kabuk açılır). */
  attach: (agent: string, sessionId: string) => AttachCommand | null;
  /** Çalışma dizini izinli köklerin içinde mi. */
  allowedDir: (dir: string) => boolean;
  /** Arayüz jetonu denetimi (WS sorgu parametresi dahil). */
  tokenOk: (given: unknown) => boolean;
  /** Origin denetimi: cross-site WebSocket hijacking'e karşı. */
  originOk?: (origin: string) => boolean;
  /** true: yalnızca loopback istemciler. */
  loopbackOnly?: boolean;
  /** OBS_TERMINAL=0 ile tümden kapatılır. */
  enabled?: boolean;
  maxSessions?: number;
  ringBytes?: number;
  idleKillMs?: number;
  shell?: string;
}

export class TerminalError extends Error {
  status: number;
  code: string;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

interface PtyProc {
  pid: number;
  onData: (cb: (d: string) => void) => void;
  onExit: (cb: (e: { exitCode: number; signal?: number }) => void) => void;
  write: (d: string) => void;
  resize: (cols: number, rows: number) => void;
  kill: () => void;
}

interface Socket {
  send: (data: string) => void;
  close: () => void;
  on: (event: string, cb: (...args: any[]) => void) => void;
  readyState: number;
}

interface Session {
  info: TerminalInfo;
  proc: PtyProc;
  ring: string;
  clients: Set<Socket>;
  idleTimer: NodeJS.Timeout | null;
  exited: boolean;
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function deny(socket: Duplex, status: number, reason: string): void {
  try {
    socket.write(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  } catch {
    // soket zaten kapanmış olabilir
  }
  socket.destroy();
}

export interface TerminalHub {
  open(input: TerminalOpenInput): Promise<TerminalInfo>;
  kill(id: string): boolean;
  list(): TerminalInfo[];
  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): Promise<void>;
  close(): void;
}

export function createTerminalHub(opts: TerminalHubOptions): TerminalHub {
  const enabled = opts.enabled !== false && process.env.OBS_TERMINAL !== '0';
  const loopbackOnly = opts.loopbackOnly !== false && process.env.OBS_TERMINAL !== 'remote';
  const maxSessions = opts.maxSessions ?? 4;
  const ringBytes = opts.ringBytes ?? 64 * 1024;
  const idleKillMs = opts.idleKillMs ?? 10 * 60 * 1000;
  const shell = opts.shell || process.env.ComSpec || process.env.SHELL || '/bin/sh';
  const sessions = new Map<string, Session>();
  let wss: any = null;

  function requireEnabled(): void {
    if (!enabled) throw new TerminalError('terminal_disabled', 'Terminal kapalı (OBS_TERMINAL=0).', 403);
  }

  function broadcast(session: Session, payload: object): void {
    const text = JSON.stringify(payload);
    for (const client of session.clients) {
      try {
        client.send(text);
      } catch {
        session.clients.delete(client);
      }
    }
  }

  function scheduleIdleKill(session: Session): void {
    if (session.idleTimer) clearTimeout(session.idleTimer);
    if (idleKillMs <= 0) return;
    session.idleTimer = setTimeout(() => {
      if (session.clients.size === 0) kill(session.info.id);
    }, idleKillMs);
    session.idleTimer.unref?.();
  }

  function kill(id: string): boolean {
    const session = sessions.get(id);
    if (!session) return false;
    session.exited = true;
    if (session.idleTimer) clearTimeout(session.idleTimer);
    // Önce nazik kapanış (kabuk/ajan durumunu kaydetsin), sonra zorla.
    try {
      session.proc.write('\x03');
      session.proc.write('exit\r\n');
    } catch {
      // süreç zaten bitmiş olabilir
    }
    const proc = session.proc;
    const force = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // süreç zaten bitmiş olabilir
      }
    }, 250);
    force.unref?.();
    broadcast(session, { t: 'x', c: -1, r: 'killed' });
    for (const client of session.clients) {
      try {
        client.close();
      } catch {
        // istemci zaten kapanmış
      }
    }
    session.clients.clear();
    sessions.delete(id);
    return true;
  }

  async function open(input: TerminalOpenInput): Promise<TerminalInfo> {
    requireEnabled();
    if (sessions.size >= maxSessions) {
      throw new TerminalError('too_many_terminals', `En fazla ${maxSessions} terminal açık olabilir.`, 429);
    }
    const cwd = path.resolve(String(input.cwd || process.cwd()));
    if (!opts.allowedDir(cwd)) {
      throw new TerminalError('cwd_not_allowed', 'Klasör izinli köklerin dışında.', 403);
    }
    const agent = String(input.agent || '').trim().toLowerCase();
    const sessionId = String(input.sessionId || '').trim();
    const attach = agent && sessionId ? opts.attach(agent, sessionId) : null;
    const bin = attach ? attach.bin : shell;
    const args = attach ? attach.args : [];
    const cols = clampInt(input.cols, 20, 400, 120);
    const rows = clampInt(input.rows, 5, 200, 30);

    const pty = (await import('node-pty')) as any;
    const spawn = pty.spawn || pty.default?.spawn;
    if (typeof spawn !== 'function') throw new TerminalError('pty_unavailable', 'node-pty yüklenemedi.', 500);

    const proc = spawn(bin, args, {
      name: 'xterm-256color',
      cols,
      rows,
      cwd,
      env: { ...process.env, TERM: 'xterm-256color' }
    }) as PtyProc;

    const info: TerminalInfo = {
      id: 'term_' + randomUUID().replace(/-/g, '').slice(0, 12),
      agent: attach ? agent : 'shell',
      sessionId: attach ? sessionId : null,
      cwd,
      cols,
      rows,
      createdAt: Date.now()
    };
    const session: Session = { info, proc, ring: '', clients: new Set(), idleTimer: null, exited: false };
    sessions.set(info.id, session);

    proc.onData((chunk) => {
      session.ring = (session.ring + chunk).slice(-ringBytes);
      broadcast(session, { t: 'o', d: chunk });
    });
    proc.onExit(({ exitCode }) => {
      session.exited = true;
      broadcast(session, { t: 'x', c: exitCode, r: 'exit' });
      for (const client of session.clients) {
        try {
          client.close();
        } catch {
          // istemci zaten kapanmış
        }
      }
      session.clients.clear();
      if (session.idleTimer) clearTimeout(session.idleTimer);
      sessions.delete(info.id);
    });
    scheduleIdleKill(session);
    return info;
  }

  async function handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    if (!enabled) return deny(socket, 403, 'terminal-disabled');
    if (loopbackOnly && !LOOPBACK.has(String(req.socket.remoteAddress || ''))) {
      return deny(socket, 403, 'loopback-only');
    }
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname !== '/api/terminal/ws') return deny(socket, 404, 'not-found');
    const origin = String(req.headers.origin || '');
    if (origin && opts.originOk && !opts.originOk(origin)) return deny(socket, 403, 'bad-origin');
    if (!opts.tokenOk(url.searchParams.get('token'))) return deny(socket, 403, 'bad-token');
    const session = sessions.get(String(url.searchParams.get('termId') || ''));
    if (!session) return deny(socket, 404, 'no-terminal');

    const ws = (await import('ws')) as any;
    const WebSocketServer = ws.WebSocketServer || ws.default?.WebSocketServer;
    if (!wss) wss = new WebSocketServer({ noServer: true });

    wss.handleUpgrade(req, socket as any, head, (client: Socket) => {
      if (session.idleTimer) {
        clearTimeout(session.idleTimer);
        session.idleTimer = null;
      }
      session.clients.add(client);
      client.send(JSON.stringify({ t: 'o', d: session.ring }));
      client.on('message', (raw: any) => {
        let msg: any;
        try {
          msg = JSON.parse(String(raw));
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;
        if (msg.t === 'i' && typeof msg.d === 'string') {
          if (!session.exited) session.proc.write(msg.d);
        } else if (msg.t === 'r') {
          const cols = clampInt(msg.c, 20, 400, session.info.cols);
          const rows = clampInt(msg.r, 5, 200, session.info.rows);
          session.info.cols = cols;
          session.info.rows = rows;
          try {
            session.proc.resize(cols, rows);
          } catch {
            // süreç kapanmış olabilir
          }
        } else if (msg.t === 'k') {
          kill(session.info.id);
        }
      });
      client.on('close', () => {
        session.clients.delete(client);
        if (session.clients.size === 0) scheduleIdleKill(session);
      });
      client.on('error', () => {
        session.clients.delete(client);
      });
    });
  }

  return {
    open,
    kill,
    list: () => [...sessions.values()].map((s) => ({ ...s.info })),
    handleUpgrade,
    close: () => {
      for (const id of [...sessions.keys()]) kill(id);
      if (wss) {
        try {
          wss.close();
        } catch {
          // sunucu zaten kapanmış
        }
        wss = null;
      }
    }
  };
}
