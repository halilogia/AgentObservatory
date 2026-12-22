// observatory web [--port 8788]: Claude Code, Codex, OpenCode, Antigravity (agy) ve yerel LM Studio için sohbet arayüzü.
// serve.ts'in salt okunur API'sine ek olarak: statik arayüz, görev başlatma (POST /api/run) ve iptal.
// Güvenlik: yalnızca 127.0.0.1; Host + tam Origin denetimi; yazma uçları rastgele jeton ister (sayfaya meta etiketiyle verilir);
// çalışma klasörü izinli köklerle sınırlı; varsayılan salt okunur; dangerously_skip_permissions ve danger-full-access yok.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { AccountPoolManager, globalAccountPool } from '../../src/core/account_pool.ts';
import { startSchedulerDaemon, stopSchedulerDaemon } from '../../src/core/scheduled_tasks.ts';
import { SqliteStore } from '../../src/core/sqlite_store.ts';
import { startServer } from '../../src/commands/serve.ts';
import {
  createEngineRegistry,
  ENGINES,
  humanizeModel,
  listOpenCodeViaCli,
  parseOpenCodeModels,
  TEAMS
} from './web_engines.ts';
import type { EngineDef, ModelDef, TeamId } from './web_engines.ts';
import {
  CONFIG_PATH,
  defaultRoots,
  insideRoots,
  openTerminalTab,
  readConfig,
  terminalAttachCommand,
  tooBroad,
  writeConfig
} from './web_helpers.ts';
import type { RunnerLike, TerminalAttach, WebOptions } from './web_helpers.ts';
import { Remote } from './web_remote.ts';
import { handleWebGet } from './web_routes_get.ts';
import { createLibraryHandler } from './web_routes_library.ts';
import { handleWebPost } from './web_routes_post.ts';
import { serveStaticFile, WEB_DIR } from './web_static.ts';
import { createTerminalHub } from './web_terminal.ts';

export {
  ENGINES,
  humanizeModel,
  insideRoots,
  listOpenCodeViaCli,
  openTerminalTab,
  parseOpenCodeModels,
  TEAMS,
  terminalAttachCommand,
  tooBroad
};
export type { EngineDef, ModelDef, RunnerLike, TeamId, TerminalAttach, WebOptions };

export function startWeb(opts: WebOptions = {}): { server: http.Server; token: string; port: number } {
  // Web'den başlatılan görevler konsol penceresi açmasın (arayüz zaten canlı gösterir)
  process.env.OBSERVATORY_NO_AUTO_TUI = '1';
  startSchedulerDaemon();

  const isSidecar = Boolean(opts.sidecar || process.env.ANTIGRAVITY_SIDECAR_WEB_PORT);
  const port = opts.port ?? (Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT) || 8788);
  const token = opts.token || crypto.randomBytes(24).toString('hex');
  const configPath = opts.configPath || CONFIG_PATH;
  const remote = new Remote(configPath, opts.port ?? 8788, opts.detectTailscale);
  const cfg = readConfig(configPath);
  const roots = (opts.roots || defaultRoots(cfg)).filter((r) => fs.existsSync(r));
  let folders = (cfg.folders || []).filter((f) => fs.existsSync(f) && !tooBroad(f));
  const scratchDir = path.join(os.homedir(), '.agent-observatory', 'scratch');

  const allowedDir = (dir: string): boolean => {
    if (insideRoots(dir, roots)) return true;
    if (folders.some((f) => insideRoots(dir, [f]))) return true;
    if (insideRoots(dir, [scratchDir])) return true;
    const here = path.resolve(process.cwd());
    if (fs.existsSync(here) && !tooBroad(here) && insideRoots(dir, [here])) return true;
    return false;
  };

  const saveFolders = () => writeConfig(configPath, { ...readConfig(configPath), folders });
  const webDir = opts.webDir || WEB_DIR;
  let uiWriter: SqliteStore | undefined;
  const getUiWriter = () => {
    uiWriter ||= new SqliteStore(opts.dbPath || process.env.OBSERVATORY_DB);
    return uiWriter;
  };
  const active = new Set<string>();
  let runnerPromise: Promise<RunnerLike> | null = null;
  const getRunner = (): Promise<RunnerLike> => {
    if (opts.runner) return Promise.resolve(opts.runner);
    runnerPromise = runnerPromise || import('../../src/runtime/agent_runner.ts').then((m) => m.globalRunner as unknown as RunnerLike);
    return runnerPromise;
  };

  const tokenOk = (given: unknown): boolean => {
    const a = Buffer.from(String(given || ''));
    const b = Buffer.from(token);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  };

  const terminalHub = createTerminalHub({
    attach: terminalAttachCommand,
    allowedDir,
    tokenOk,
    originOk: (origin) =>
      [`http://127.0.0.1:${port}`, `http://localhost:${port}`, ...remote.origins()].includes(origin) ||
      (isSidecar && (/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(origin) || /^vscode-webview:\/\//.test(origin))),
    loopbackOnly: process.env.OBS_TERMINAL !== 'remote'
  });

  const pool = opts.accountPool || (opts.configPath ? new AccountPoolManager({ baseDir: path.dirname(opts.configPath) }) : globalAccountPool);
  const safeAccounts = () => pool.listAccounts().map(({ credentialBase64: _secret, ...rest }) => rest);
  const engines = createEngineRegistry(pool, opts.opencodeListing);
  const handleLibraryGet = createLibraryHandler({ home: opts.home, roots, allowedDir });

  if (remote.enabled) void remote.refreshTs(true);
  const tsTimer = setInterval(() => { if (remote.enabled) void remote.refreshTs(); }, 60000);
  tsTimer.unref();

  const getCtx = {
    home: opts.home,
    roots,
    getFolders: () => folders,
    allowedDir,
    remote,
    pool,
    safeAccounts,
    engines,
    handleLibraryGet
  };

  const postCtx = {
    dbPath: opts.dbPath,
    tokenOk,
    remote,
    pool,
    safeAccounts,
    engines,
    terminalHub,
    active,
    getRunner,
    getUiWriter,
    allowedDir,
    defaultCwd: () => folders[0] || roots[0] || scratchDir,
    getFolders: () => folders,
    setFolders: (next: string[]) => { folders = next; },
    saveFolders
  };

  const server = startServer({
    port,
    dbPath: opts.dbPath,
    pollMs: opts.pollMs,
    ingest: opts.ingest,
    host: process.env.OBSERVATORY_HOST || '127.0.0.1',
    allowedOrigins: () => [`http://127.0.0.1:${port}`, `http://localhost:${port}`, ...remote.origins()],
    allowSidecarOrigins: isSidecar,
    autoInitDb: isSidecar,
    allowedHosts: remote.hosts,
    gate: (ctx) => remote.gate(ctx, () => fs.readFileSync(path.join(webDir, 'pair.html'), 'utf8'), () => fs.readFileSync(path.join(webDir, 'pair.js'), 'utf8')),
    extra: async (ctx) => {
      const method = ctx.req.method || 'GET';
      if (serveStaticFile(method, ctx.url, ctx.res, webDir, token, { sidecar: isSidecar })) return true;
      if (method === 'GET' && await handleWebGet(getCtx, ctx)) return true;
      if (method === 'POST' && await handleWebPost(postCtx, ctx)) return true;
      return false;
    }
  });

  server.on('close', () => {
    stopSchedulerDaemon();
    uiWriter?.close();
    terminalHub.close();
  });
  // WS yükseltmesi: HTTP istek zincirini atlar, bu yüzden jeton + loopback denetimi hub içinde yapılır.
  server.on('upgrade', (req, socket, head) => {
    void terminalHub.handleUpgrade(req, socket as any, head).catch((error: any) => {
      console.error('[terminal.ws]', error?.message || error);
      try { socket.destroy(); } catch { /* soket zaten kapanmış */ }
    });
  });
  return { server, token, port };
}

export async function runWeb(args: string[]): Promise<void> {
  const pIdx = args.indexOf('--port');
  const sidecar = args.includes('--sidecar') || Boolean(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT);
  const port = pIdx >= 0 ? Number(args[pIdx + 1]) : Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || process.env.OBSERVATORY_WEB_PORT) || 8788;
  // --root <klasör> (tekrarlanabilir): bu klasörlerin altındaki projeler listelenir
  const flagRoots = args.flatMap((a, i) => (a === '--root' && args[i + 1] ? [path.resolve(args[i + 1])] : []));
  const { server } = startWeb({ port, sidecar, roots: flagRoots.length ? flagRoots : undefined });
  await new Promise((r) => server.once('listening', r));
  console.log(`Observatory sohbet arayüzü: http://127.0.0.1:${port}`);
  // programın ad vermediği oturumlara Gemini ile başlık üretilir (yalnızca bu komutla açılan sunucuda; testler ağa çıkmaz)
  const { enableTitleGeneration, TITLE_MODEL } = await import('../../src/core/title_generator.ts');
  if (enableTitleGeneration()) console.log(`Oturum başlıkları: adı olmayan oturumlar ${TITLE_MODEL} ile adlandırılır (kapatmak için OBS_TITLE_GEN=0).`);
  const roots = flagRoots.length ? flagRoots : defaultRoots(readConfig(CONFIG_PATH));
  console.log(`Klasör kökleri: ${roots.join('; ') || '(yok)'}. Arayüzden "Klasör ekle" ile başka klasör ekleyebilirsin (ayar: ${CONFIG_PATH}). Varsayılan kip salt okunur.`);
}
